import type pg from 'pg'
import pgvector from 'pgvector'
import { embedQuery } from '../shared/embed.ts'
import { createBm25 } from './bm25.ts'
import { rrf } from './rrf.ts'
import { tokenize } from './tokenize.ts'

export type Hit = { id: string; doc: string; section: string; content: string; score: number }

export type Search = (question: string, k: number) => Promise<Hit[]>

export function toTsquery(tokens: string[]): string {
  return tokens.map((t) => `'${t.replaceAll('\\', '\\\\').replaceAll("'", "''")}'`).join(' | ')
}

// LIKE の特殊文字を打ち消して、「含む」の形にする
function toPattern(word: string): string {
  return `%${word.replace(/[\\%_]/g, '\\$&')}%`
}

export type Options = { depth?: number; k?: number; vectorWeight?: number; textWeight?: number }

// ベクトル検索と全文検索（標準の tsvector）を、SQL 1本の中で RRF で混ぜる
export async function hybridSearch(
  pool: pg.Pool,
  question: string,
  limit: number,
  { depth = 20, k = 60, vectorWeight = 1, textWeight = 1 }: Options = {},
): Promise<Hit[]> {
  const embedding = pgvector.toSql(await embedQuery(question))
  const { rows } = await pool.query<Hit>(
    `WITH semantic AS (
       SELECT id, row_number() OVER (ORDER BY distance, id) AS rank
       FROM (
         SELECT id, embedding <=> $1 AS distance
         FROM chunks
         ORDER BY distance
         LIMIT $3
       ) AS nearest
     ),
     full_text AS (
       SELECT id, row_number() OVER (ORDER BY score DESC, id) AS rank
       FROM (
         SELECT id, ts_rank(tokens, $2::tsquery) AS score
         FROM chunks
         WHERE tokens @@ $2::tsquery
         ORDER BY score DESC, id
         LIMIT $3
       ) AS matched
     )
     SELECT c.id, c.doc, c.section, c.content,
            coalesce($4::float8 / ($6 + s.rank), 0)
          + coalesce($5::float8 / ($6 + f.rank), 0) AS score
     FROM semantic AS s
     FULL OUTER JOIN full_text AS f USING (id)
     JOIN chunks AS c USING (id)
     ORDER BY score DESC, s.rank NULLS LAST, c.id
     LIMIT $7`,
    [embedding, toTsquery(tokenize(question)), depth, vectorWeight, textWeight, k, limit],
  )
  return rows
}

export async function vectorSearch(pool: pg.Pool, question: string, k: number): Promise<Hit[]> {
  const embedding = pgvector.toSql(await embedQuery(question))
  const { rows } = await pool.query<Hit>(
    `SELECT id, doc, section, content, 1 - (embedding <=> $1) AS score
     FROM chunks
     ORDER BY embedding <=> $1
     LIMIT $2`,
    [embedding, k],
  )
  return rows
}

// 強さの違う4つの全文検索（第8章）
export async function createTextSearches(pool: pg.Pool): Promise<Record<string, Search>> {
  const run = async (sql: string, params: unknown[]) => (await pool.query<Hit>(sql, params)).rows
  const { rows: all } = await pool.query<Omit<Hit, 'score'>>(
    'SELECT id, doc, section, content FROM chunks ORDER BY id',
  )
  const bm25 = createBm25(all.map((row) => tokenize(row.content)))

  return {
    tsvector: (question, k) =>
      run(
        `SELECT id, doc, section, content, ts_rank(tokens, $1::tsquery) AS score
         FROM chunks
         WHERE tokens @@ $1::tsquery
         ORDER BY score DESC, id LIMIT $2`,
        [toTsquery(tokenize(question)), k],
      ),
    pg_trgm: (question, k) =>
      run(
        `SELECT id, doc, section, content, similarity(content, $1) AS score
         FROM chunks
         WHERE similarity(content, $1) > 0
         ORDER BY score DESC, id LIMIT $2`,
        [question, k],
      ),
    語の一致数: (question, k) =>
      run(
        `SELECT c.id, c.doc, c.section, c.content, count(*)::int AS score
         FROM unnest($1::text[]) AS w(pattern)
         JOIN chunks AS c ON lower(c.content) LIKE w.pattern
         GROUP BY c.id
         ORDER BY score DESC, c.id LIMIT $2`,
        [tokenize(question).map(toPattern), k],
      ),
    BM25: async (question, k) =>
      bm25
        .score(tokenize(question))
        .map((score, i) => ({ ...all[i]!, score }))
        .filter((hit) => hit.score > 0)
        .sort((a, b) => b.score - a.score)
        .slice(0, k),
  }
}

// 全文検索の側を差し替えられる版。ベクトル検索の順位表を先に渡すので、同点はベクトル側が上
export function combine(vector: Search, text: Search, options: Options = {}): Search {
  const { depth = 20, k = 60, vectorWeight = 1, textWeight = 1 } = options
  return async (question, limit) => {
    const [semantic, matched] = await Promise.all([vector(question, depth), text(question, depth)])
    const byId = new Map([...semantic, ...matched].map((hit) => [hit.id, hit]))
    return rrf(
      [
        { ids: semantic.map((hit) => hit.id), weight: vectorWeight },
        { ids: matched.map((hit) => hit.id), weight: textWeight },
      ],
      k,
    )
      .slice(0, limit)
      .map(({ id, score }) => ({ ...byId.get(id)!, score }))
  }
}
