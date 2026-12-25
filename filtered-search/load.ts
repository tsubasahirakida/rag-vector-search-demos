// ベクトルに tenant_id を付けて入れ、HNSW インデックスを作る
import { loadVectors, pool, toParam } from './common.ts'
import { save } from './results.ts'

// 乱数の種を固定して、何度入れても同じ割り当てになるようにする（mulberry32）
function random(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// 1: 50%、2: 10%、3: 1%、残り 39% を 4〜42 に 1% ずつ
function tenantOf(r: number): number {
  if (r < 0.5) return 1
  if (r < 0.6) return 2
  if (r < 0.61) return 3
  return 4 + Math.floor((r - 0.61) / 0.01)
}

const vectors = loadVectors('base.f32')
const next = random(1)
const client = await pool.connect()
await client.query('CREATE EXTENSION IF NOT EXISTS vector')
await client.query('DROP TABLE IF EXISTS chunks')
await client.query(`
  CREATE TABLE chunks (
    id int PRIMARY KEY,
    tenant_id int NOT NULL,
    embedding vector(384) NOT NULL
  )
`)
const SIZE = 500
for (let start = 0; start < vectors.length; start += SIZE) {
  const values: string[] = []
  const params: unknown[] = []
  for (let i = start; i < Math.min(start + SIZE, vectors.length); i++) {
    const n = params.length
    values.push(`($${n + 1}, $${n + 2}, $${n + 3})`)
    params.push(i + 1, tenantOf(next()), toParam(vectors[i]!))
  }
  await client.query(
    `INSERT INTO chunks (id, tenant_id, embedding) VALUES ${values.join(', ')}`,
    params,
  )
}
await client.query("SET maintenance_work_mem = '512MB'")
await client.query('CREATE INDEX chunks_hnsw ON chunks USING hnsw (embedding vector_cosine_ops)')
await client.query('VACUUM ANALYZE chunks')

const { rows } = await client.query(`
  SELECT tenant_id, count(*)::int AS rows FROM chunks
  WHERE tenant_id IN (1, 2, 3) GROUP BY tenant_id ORDER BY tenant_id
`)
console.table(rows)
save('load', { tenants: rows })
client.release()
await pool.end()
