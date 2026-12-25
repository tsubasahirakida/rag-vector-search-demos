import pgvector from 'pgvector'
import { createPool } from '../shared/db.ts'
import type { Embedder } from './models.ts'

export const pool = createPool('postgres://postgres:postgres@127.0.0.1:54307/postgres')

export type Chunk = { doc: string; section: string; content: string }
export type Hit = Chunk & { similarity: number }

// 表の名前と次元数は SQL の値にできないので、文字列で組み立てる。
// どちらも models.ts に書いた定数で、利用者の入力は入らない
export async function replaceChunks(
  embedder: Embedder,
  chunks: Chunk[],
  vectors: number[][],
): Promise<void> {
  const { table, name, dimensions } = embedder
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    await client.query('CREATE EXTENSION IF NOT EXISTS vector')
    await client.query(`DROP TABLE IF EXISTS ${table}`)
    await client.query(`
      CREATE TABLE ${table} (
        id        bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        doc       text NOT NULL,
        section   text NOT NULL,
        content   text NOT NULL,
        embedding vector(${dimensions}) NOT NULL,
        model     text NOT NULL  -- どのモデルで作った埋め込みか
      )`)
    for (const [i, { doc, section, content }] of chunks.entries()) {
      await client.query(
        `INSERT INTO ${table} (doc, section, content, embedding, model)
         VALUES ($1, $2, $3, $4, $5)`,
        [doc, section, content, pgvector.toSql(vectors[i]!), name],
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

export async function searchChunks(embedder: Embedder, question: string, k: number) {
  const embedding = pgvector.toSql(await embedder.query(question))
  const { rows } = await pool.query<Hit>(
    `SELECT doc, section, content, 1 - (embedding <=> $1) AS similarity
     FROM ${embedder.table}
     ORDER BY embedding <=> $1
     LIMIT $2`,
    [embedding, k],
  )
  return rows
}
