// data/ の段落と埋め込みを chunks に入れ、件数を変えた表を2つ作る
import { readFileSync } from 'node:fs'
import { pool, toParam, transaction } from './database.ts'
import { save } from './results.ts'
import { dataPath, loadVectors } from './vectors.ts'

const vectors = loadVectors(dataPath('base.f32'))
const passages = readFileSync(dataPath('passages.jsonl'), 'utf8')
  .trim()
  .split('\n')
  .slice(0, vectors.length)
  .map((line) => JSON.parse(line) as { title: string; text: string })

await transaction(async (client) => {
  await client.query('CREATE EXTENSION IF NOT EXISTS vector')
  await client.query('DROP TABLE IF EXISTS chunks, chunks_10k, chunks_20k')
  // 第3章の chunks と同じ形。doc に記事名を入れ、section は使わない
  await client.query(`
    CREATE TABLE chunks (
      id int PRIMARY KEY,
      doc text NOT NULL,
      section text NOT NULL,
      content text NOT NULL,
      embedding vector(384) NOT NULL
    )
  `)
  const SIZE = 500
  for (let start = 0; start < vectors.length; start += SIZE) {
    const values: string[] = []
    const params: unknown[] = []
    for (let i = start; i < Math.min(start + SIZE, vectors.length); i++) {
      const n = params.length
      values.push(`($${n + 1}, $${n + 2}, '', $${n + 3}, $${n + 4})`)
      params.push(i + 1, passages[i]!.title, passages[i]!.text, toParam(vectors[i]!))
    }
    await client.query(
      `INSERT INTO chunks (id, doc, section, content, embedding) VALUES ${values.join(', ')}`,
      params,
    )
  }
  for (const [table, rows] of [
    ['chunks_10k', 10_000],
    ['chunks_20k', 20_000],
  ] as const) {
    await client.query(`CREATE TABLE ${table} (LIKE chunks INCLUDING ALL)`)
    await client.query(`INSERT INTO ${table} SELECT * FROM chunks WHERE id <= ${rows}`)
  }
})

await pool.query('VACUUM ANALYZE chunks, chunks_10k, chunks_20k')
const { rows } = await pool.query(`
  SELECT relname AS table, pg_size_pretty(pg_total_relation_size(oid)) AS size,
         reltuples::int AS rows
  FROM pg_class WHERE relname IN ('chunks_10k', 'chunks_20k', 'chunks') ORDER BY reltuples
`)
console.table(rows)
save('load', { tables: rows })
await pool.end()
