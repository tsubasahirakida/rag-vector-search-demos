// インデックスが使われる書き方と、使われない書き方を EXPLAIN で比べる
import { pool, toParam } from './database.ts'
import { save } from './results.ts'
import { dataPath, loadVectors } from './vectors.ts'

const query = toParam(loadVectors(dataPath('queries.f32'))[0]!)

await pool.query(
  'CREATE INDEX IF NOT EXISTS chunks_hnsw ON chunks USING hnsw (embedding vector_cosine_ops)',
)

const cases: [string, string][] = [
  ['ORDER BY と LIMIT', 'SELECT id FROM chunks ORDER BY embedding <=> $1 LIMIT 10'],
  ['LIMIT がない', 'SELECT id FROM chunks ORDER BY embedding <=> $1'],
  ['類似度で並べる', 'SELECT id FROM chunks ORDER BY 1 - (embedding <=> $1) DESC LIMIT 10'],
  ['演算子が違う（L2）', 'SELECT id FROM chunks ORDER BY embedding <-> $1 LIMIT 10'],
]

const plans: Record<string, unknown>[] = []
for (const [label, sql] of cases) {
  const { rows } = await pool.query(`EXPLAIN (COSTS OFF) ${sql}`, [query])
  // 計画の中の長いベクトルは省略して表示する
  const plan = rows.map((row) => String(row['QUERY PLAN']).replace(/'\[[^\]]*\]'/g, "'[...]'"))
  console.log(`\n== ${label}\n${sql}`)
  for (const line of plan) console.log('  ' + line)
  plans.push({ label, sql, plan })
}
save('explain', { plans })
await pool.end()
