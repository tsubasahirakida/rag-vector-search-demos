import type pg from 'pg'
import pgvector from 'pgvector'
import { embedQuery } from '../shared/embed.ts'

export type Hit = {
  doc: string
  section: string
  content: string
  similarity: number
}

// 質問に近い順に k 件を返す。doc を渡すと、その文書の中だけを探す
export async function searchChunks(
  pool: pg.Pool,
  question: string,
  k = 5,
  doc?: string,
): Promise<Hit[]> {
  const embedding = pgvector.toSql(await embedQuery(question))
  const { rows } = await pool.query<Hit>(
    `SELECT doc, section, content, 1 - (embedding <=> $1) AS similarity
     FROM chunks
     WHERE $3::text IS NULL OR doc = $3
     ORDER BY embedding <=> $1
     LIMIT $2`,
    [embedding, k, doc ?? null],
  )
  return rows
}

export function formatHits(hits: Hit[]): string {
  return hits
    .map((h, i) => `  ${i + 1}. ${h.similarity.toFixed(3)} ${h.doc} > ${h.section}`)
    .join('\n')
}
