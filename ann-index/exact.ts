// インデックスなし（総当たり）の時間を、件数ごとに測る
import { pool, searchSql, TABLES } from './database.ts'
import { measureMs } from './measure.ts'
import { save } from './results.ts'
import { dataPath, loadVectors } from './vectors.ts'

const queries = loadVectors(dataPath('queries.f32'))
const client = await pool.connect()
const result: Record<string, unknown>[] = []
for (const table of TABLES) {
  const sql = searchSql(table)
  // HNSW などを作った後でも総当たりになるようにする
  await client.query('SET enable_indexscan = off')
  await client.query('SET max_parallel_workers_per_gather = 0')
  const single = await measureMs(client, sql, queries)
  await client.query('RESET max_parallel_workers_per_gather')
  const parallel = await measureMs(client, sql, queries)
  const { rows } = await client.query(`SELECT count(*)::int AS n FROM ${table}`)
  result.push({
    件数: rows[0].n,
    '並列なし(ms)': Number(single.toFixed(1)),
    '既定の設定(ms)': Number(parallel.toFixed(1)),
  })
}
console.table(result)
save('exact', { rows: result })
client.release()
await pool.end()
