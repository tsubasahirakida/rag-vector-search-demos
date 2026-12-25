// 3072次元の列に HNSW を張るとどうなるかと、その回避策を確かめる
import { pool } from './common.ts'
import { save } from './results.ts'

await pool.query('CREATE EXTENSION IF NOT EXISTS vector')
await pool.query('DROP TABLE IF EXISTS big, big_half')
await pool.query('CREATE TABLE big (id int PRIMARY KEY, embedding vector(3072))')
await pool.query('CREATE TABLE big_half (id int PRIMARY KEY, embedding halfvec(4001))')

const results: { sql: string; result: string }[] = []

async function attempt(sql: string) {
  console.log(`> ${sql}`)
  let result = '成功'
  try {
    await pool.query(sql)
  } catch (error) {
    result = `ERROR:  ${(error as Error).message}`
  }
  console.log(`  ${result}`)
  results.push({ sql, result })
}

await attempt('CREATE INDEX ON big USING hnsw (embedding vector_cosine_ops)')
await attempt('CREATE INDEX ON big USING ivfflat (embedding vector_cosine_ops)')
await attempt('CREATE INDEX ON big USING hnsw ((embedding::halfvec(3072)) halfvec_cosine_ops)')
await attempt('CREATE INDEX ON big_half USING hnsw (embedding halfvec_cosine_ops)')

save('limits', { results })
await pool.query('DROP TABLE big, big_half')
await pool.end()
