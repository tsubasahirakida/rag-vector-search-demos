import type pg from 'pg'
import pgvector from 'pgvector'
import { embedQuery } from '../shared/embed.ts'
import type { Visibility } from '../shared/corpus.ts'

export type Role = 'member' | 'manager' | 'hr'

// 役割ごとに読める範囲。この対応はアプリが持ち、質問の文やモデルの出力で変えない
export const READABLE: Record<Role, Visibility[]> = {
  member: ['all'],
  manager: ['all', 'managers'],
  hr: ['all', 'managers', 'hr'],
}

export type Hit = {
  doc: string
  section: string
  content: string
  visibility: Visibility
  similarity: number
}

export async function searchAs(
  db: pg.Pool | pg.PoolClient,
  role: Role,
  question: string,
  k = 5,
): Promise<Hit[]> {
  const embedding = pgvector.toSql(await embedQuery(question))
  const { rows } = await db.query<Hit>(
    `SELECT c.doc, c.section, c.content, d.visibility,
            1 - (c.embedding <=> $1) AS similarity
     FROM chunks c
     JOIN documents d ON d.doc = c.doc
     WHERE d.visibility = ANY($2)
     ORDER BY c.embedding <=> $1
     LIMIT $3`,
    [embedding, READABLE[role], k],
  )
  return rows
}

export function formatHits(hits: Hit[]): string {
  return hits
    .map(
      (h, i) => `  ${i + 1}  ${h.similarity.toFixed(3)}  [${h.visibility}] ${h.doc} > ${h.section}`,
    )
    .join('\n')
}
