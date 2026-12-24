import type pg from 'pg'
import pgvector from 'pgvector'
import { embedQuery } from '../shared/embed.ts'

export type Hit = {
  doc: string
  section: string
  content: string
  similarity: number
}

// 質問に近い順に k 件を返す
export async function searchChunks(pool: pg.Pool, question: string, k = 5): Promise<Hit[]> {
  const embedding = pgvector.toSql(await embedQuery(question))
  const { rows } = await pool.query<Hit>(
    `SELECT doc, section, content, 1 - (embedding <=> $1) AS similarity
     FROM chunks
     ORDER BY embedding <=> $1
     LIMIT $2`,
    [embedding, k],
  )
  return rows
}
