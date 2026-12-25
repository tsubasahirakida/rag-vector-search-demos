import type pg from 'pg'
import { createBm25 } from './bm25.ts'
import { tokenize } from './tokenize.ts'

export type Hit = { doc: string; section: string; content: string; score: number }

export type Search = (question: string, k: number) => Promise<Hit[]>

// 語のリストを、tsquery と PGroonga のクエリの「どれかを含む」の形にする
export function toTsquery(tokens: string[]): string {
  return tokens.map((t) => `'${t.replaceAll('\\', '\\\\').replaceAll("'", "''")}'`).join(' | ')
}

export function toPgroongaQuery(tokens: string[]): string {
  return tokens.map((t) => `"${t}"`).join(' OR ')
}

// どの方法も、点の高い順に k 件を返す。同じ点なら id の順にする
export async function createSearches(pool: pg.Pool) {
  const run = async (sql: string, params: unknown[]) => (await pool.query<Hit>(sql, params)).rows

  // BM25 は DB の外で計算するので、全件を一度読んでおく
  const { rows: all } = await pool.query<Omit<Hit, 'score'>>(
    'SELECT doc, section, content FROM chunks ORDER BY id',
  )
  const bm25 = createBm25(all.map((row) => tokenize(row.content)))

  const searches: Record<string, Search> = {
    // 質問の文を、そのまま部分一致で探す
    'LIKE（質問文そのまま）': (question, k) =>
      run(
        `SELECT doc, section, content, 1 AS score
         FROM chunks
         WHERE content LIKE likequery($1)
         ORDER BY id LIMIT $2`,
        [question, k],
      ),

    'pg_trgm（類似度）': (question, k) =>
      run(
        `SELECT doc, section, content, similarity(content, $1) AS score
         FROM chunks
         WHERE similarity(content, $1) > 0
         ORDER BY score DESC, id LIMIT $2`,
        [question, k],
      ),

    'pg_bigm（類似度）': (question, k) =>
      run(
        `SELECT doc, section, content, bigm_similarity(content, $1) AS score
         FROM chunks
         WHERE bigm_similarity(content, $1) > 0
         ORDER BY score DESC, id LIMIT $2`,
        [question, k],
      ),

    'pg_bigm（一致した語の数）': (question, k) =>
      run(
        `SELECT c.doc, c.section, c.content, count(*)::int AS score
         FROM unnest($1::text[]) AS w(word)
         JOIN chunks AS c ON lower(c.content) LIKE likequery(w.word)
         GROUP BY c.id
         ORDER BY score DESC, c.id LIMIT $2`,
        [tokenize(question), k],
      ),

    'PGroonga（語の OR）': (question, k) =>
      run(
        `SELECT doc, section, content, pgroonga_score(tableoid, ctid) AS score
         FROM chunks_pgroonga
         WHERE content &@~ $1
         ORDER BY score DESC, id LIMIT $2`,
        [toPgroongaQuery(tokenize(question)), k],
      ),

    'PGroonga（類似文書検索）': (question, k) =>
      run(
        `SELECT doc, section, content, pgroonga_score(tableoid, ctid) AS score
         FROM chunks_pgroonga
         WHERE content &@* $1
         ORDER BY score DESC, id LIMIT $2`,
        [question, k],
      ),

    '標準の tsvector（ts_rank）': (question, k) =>
      run(
        `SELECT doc, section, content, ts_rank(tokens, $1::tsquery) AS score
         FROM chunks
         WHERE tokens @@ $1::tsquery
         ORDER BY score DESC, id LIMIT $2`,
        [toTsquery(tokenize(question)), k],
      ),

    // 比較用。strip で語の位置を消すと、出現回数が使えなくなる（array_to_tsvector と同じ形）
    '標準の tsvector（位置なし）': (question, k) =>
      run(
        `SELECT doc, section, content, ts_rank(strip(tokens), $1::tsquery) AS score
         FROM chunks
         WHERE tokens @@ $1::tsquery
         ORDER BY score DESC, id LIMIT $2`,
        [toTsquery(tokenize(question)), k],
      ),

    'BM25（DB の外で計算）': async (question, k) =>
      bm25
        .score(tokenize(question))
        .map((score, i) => ({ ...all[i]!, score }))
        .filter((hit) => hit.score > 0)
        .sort((a, b) => b.score - a.score)
        .slice(0, k),
  }
  return searches
}
