// 第3章のベクトル検索と、第9章のハイブリッド検索
import type pg from 'pg'
import pgvector from 'pgvector'
import { embedQuery } from '../shared/embed.ts'
import { tokenize } from './tokenize.ts'

export type Hit = { id: string; doc: string; section: string; content: string; score: number }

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

// depth は、混ぜる前にそれぞれの検索から取る件数（第9章と同じ20件が下限）
export async function hybridSearch(pool: pg.Pool, question: string, k: number): Promise<Hit[]> {
  const embedding = pgvector.toSql(await embedQuery(question))
  const tsquery = tokenize(question)
    .map((t) => `'${t.replaceAll('\\', '\\\\').replaceAll("'", "''")}'`)
    .join(' | ')
  const depth = Math.max(20, k)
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
            coalesce(1.0 / (60 + s.rank), 0) + coalesce(1.0 / (60 + f.rank), 0) AS score
     FROM semantic AS s
     FULL OUTER JOIN full_text AS f USING (id)
     JOIN chunks AS c USING (id)
     ORDER BY score DESC, s.rank NULLS LAST, c.id
     LIMIT $4`,
    [embedding, tsquery, depth, k],
  )
  return rows
}
