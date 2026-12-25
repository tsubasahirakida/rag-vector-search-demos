import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import pgvector from 'pgvector'
import { createPool } from '../shared/db.ts'
import { embedPassages, embedQuery } from '../shared/embed.ts'
import type { Chunk } from './chunker.ts'

export const pool = createPool('postgres://postgres:postgres@127.0.0.1:54306/postgres')

// chunks 表を作り直して、渡されたチャンクを入れる
export async function replaceChunks(chunks: Chunk[]): Promise<void> {
  const embeddings = await embedPassages(chunks.map((chunk) => chunk.content))

  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    await client.query(readFileSync(join(import.meta.dirname, 'schema.sql'), 'utf8'))
    for (const [i, { doc, section, content }] of chunks.entries()) {
      await client.query(
        'INSERT INTO chunks (doc, section, content, embedding) VALUES ($1, $2, $3, $4)',
        [doc, section, content, pgvector.toSql(embeddings[i]!)],
      )
    }
    await client.query('COMMIT')
  } catch (error) {
    await client.query('ROLLBACK')
    throw error
  } finally {
    client.release()
  }
}

export type Hit = Chunk & { similarity: number }

// 質問に近い順に k 件を返す（第3章と同じ SQL）
export async function searchChunks(question: string, k: number): Promise<Hit[]> {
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
