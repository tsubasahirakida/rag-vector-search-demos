// 同じベクトルを vector の表と halfvec の表に入れて、大きさを比べる
import { loadVectors, pool, toParam } from './common.ts'
import { save } from './results.ts'

const vectors = loadVectors('base.f32')
const client = await pool.connect()
await client.query('CREATE EXTENSION IF NOT EXISTS vector')
await client.query('DROP TABLE IF EXISTS items, items_half')
await client.query('CREATE TABLE items (id int PRIMARY KEY, embedding vector(384) NOT NULL)')
const SIZE = 500
for (let start = 0; start < vectors.length; start += SIZE) {
  const values: string[] = []
  const params: unknown[] = []
  for (let i = start; i < Math.min(start + SIZE, vectors.length); i++) {
    values.push(`($${params.length + 1}, $${params.length + 2})`)
    params.push(i + 1, toParam(vectors[i]!))
  }
  await client.query(`INSERT INTO items (id, embedding) VALUES ${values.join(', ')}`, params)
}
await client.query('CREATE TABLE items_half (id int PRIMARY KEY, embedding halfvec(384) NOT NULL)')
await client.query('INSERT INTO items_half SELECT id, embedding::halfvec(384) FROM items')
await client.query('VACUUM ANALYZE items, items_half')

const { rows: column } = await client.query(`
  SELECT pg_column_size(embedding) AS vector,
         pg_column_size(embedding::halfvec(384)) AS halfvec,
         pg_column_size(binary_quantize(embedding)::bit(384)) AS bit
  FROM items WHERE id = 1
`)
console.log('1件の大きさ（バイト）')
console.table(column)
const { rows } = await client.query(`
  SELECT relname AS table, pg_size_pretty(pg_table_size(oid)) AS table_size
  FROM pg_class WHERE relname IN ('items', 'items_half') ORDER BY relname
`)
console.table(rows)
save('load', { columnBytes: column, tables: rows })
client.release()
await pool.end()
