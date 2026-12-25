// LIMIT が ef_search より大きいと何件返るかを、iterative scan の有無で比べる
import { pool, toParam } from './database.ts'
import { save } from './results.ts'
import { dataPath, loadVectors } from './vectors.ts'

const query = toParam(loadVectors(dataPath('queries.f32'))[0]!)
const sql = 'SELECT id FROM chunks ORDER BY embedding <=> $1 LIMIT 100'

const client = await pool.connect()
await client.query('DROP INDEX IF EXISTS chunks_ivfflat')
await client.query(
  'CREATE INDEX IF NOT EXISTS chunks_hnsw ON chunks USING hnsw (embedding vector_cosine_ops)',
)

const results: Record<string, unknown>[] = []
for (const [mode, ef] of [
  ['off', 40],
  ['off', 100],
  ['strict_order', 40],
] as const) {
  await client.query(`SET hnsw.iterative_scan = ${mode}`)
  await client.query(`SET hnsw.ef_search = ${ef}`)
  const { rows } = await client.query(sql, [query])
  results.push({ iterative_scan: mode, ef_search: ef, LIMIT: 100, 返った件数: rows.length })
}

console.table(results)
save('limit', { sql, results })
client.release()
await pool.end()
