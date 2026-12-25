// 先頭の次元だけに式インデックスを張り、元のベクトルで並べ直す SQL が動くことを確かめる
// ベクトルは乱数なので、精度は測らない。短縮に対応したモデルだけで使う書き方
import pgvector from 'pgvector'
import { pool } from './common.ts'
import { save } from './results.ts'

const random = () => pgvector.toSql(Array.from({ length: 3072 }, () => Math.random() - 0.5))!

await pool.query('CREATE EXTENSION IF NOT EXISTS vector')
await pool.query('DROP TABLE IF EXISTS big')
await pool.query('CREATE TABLE big (id serial PRIMARY KEY, embedding vector(3072))')
for (let i = 0; i < 100; i++) {
  await pool.query('INSERT INTO big (embedding) VALUES ($1)', [random()])
}

await pool.query(
  'CREATE INDEX ON big USING hnsw ((subvector(embedding, 1, 256)::vector(256)) vector_cosine_ops)',
)
const sql = `
  SELECT id FROM (
    SELECT id, embedding FROM big
    ORDER BY subvector(embedding, 1, 256)::vector(256) <=> subvector($1::vector, 1, 256)
    LIMIT 40
  ) AS candidates
  ORDER BY embedding <=> $1::vector LIMIT 10
`
const { rows } = await pool.query(sql, [random()])
console.log(`返った件数: ${rows.length}`)
save('subvector', { sql, returned: rows.length })
await pool.query('DROP TABLE big')
await pool.end()
