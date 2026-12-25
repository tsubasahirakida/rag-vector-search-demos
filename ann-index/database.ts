import type { PoolClient } from 'pg'
import pgvector from 'pgvector'
import { createPool } from '../shared/db.ts'

export const pool = createPool('postgres://postgres:postgres@127.0.0.1:54312/postgres')

export async function transaction<T>(run: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    const result = await run(client)
    await client.query('COMMIT')
    return result
  } catch (error) {
    await client.query('ROLLBACK')
    throw error
  } finally {
    client.release()
  }
}

// 表の名前は SQL の値ではなく識別子なので、プレースホルダーで渡せない。決めた名前だけを許す
export const TABLES = ['chunks_10k', 'chunks_20k', 'chunks'] as const
export type Table = (typeof TABLES)[number]

export function searchSql(table: Table): string {
  return `SELECT id FROM ${table} ORDER BY embedding <=> $1 LIMIT 10`
}

export function toParam(vector: Float32Array): string {
  return pgvector.toSql(Array.from(vector))!
}
