// 件数が足りなくなる版（iterative scan を切る）と、入れた版を比べる
import {
  explain,
  loadVectors,
  MEASURED,
  measureMs,
  pool,
  searchAll,
  searchSql,
  summarize,
} from './common.ts'
import { save } from './results.ts'

const queries = loadVectors('queries.f32')
const client = await pool.connect()
const sql = searchSql()

// 正解（総当たり）を先に作る
await client.query('SET enable_indexscan = off')
await client.query('SET enable_bitmapscan = off')
const truth = new Map<number, number[][]>()
for (const { tenant } of MEASURED) truth.set(tenant, await searchAll(client, sql, queries, tenant))
await client.query('RESET enable_indexscan')
await client.query('RESET enable_bitmapscan')

// どのテナントでも HNSW インデックスが使われていることを確かめる
const plans: Record<string, string> = {}
for (const { tenant, label } of MEASURED) {
  plans[label] = await explain(client, sql, queries[0]!, tenant)
  console.log(`== テナント ${label} の実行計画`)
  console.log(plans[label])
}

const rows: Record<string, unknown>[] = []
for (const mode of ['off', 'strict_order', 'relaxed_order']) {
  await client.query(`SET hnsw.iterative_scan = ${mode}`)
  for (const { tenant, label } of MEASURED) {
    const found = await searchAll(client, sql, queries, tenant)
    const { count, recall } = summarize(truth.get(tenant)!, found)
    rows.push({
      iterative_scan: mode,
      テナント: label,
      返った件数: count,
      '再現率@10': recall,
      '時間(ms)': Number((await measureMs(client, sql, queries, tenant)).toFixed(2)),
    })
  }
}
console.table(rows)

// max_scan_tuples を小さくすると、iterative scan でも足りなくなる
await client.query('SET hnsw.iterative_scan = strict_order')
const limited: Record<string, unknown>[] = []
for (const max of [100, 500, 1000, 20000]) {
  await client.query(`SET hnsw.max_scan_tuples = ${max}`)
  const found = await searchAll(client, sql, queries, 3)
  const { count, recall } = summarize(truth.get(3)!, found)
  limited.push({ max_scan_tuples: max, 返った件数: count, '再現率@10': recall })
}
console.table(limited)
save('short', { plans, rows, maxScanTuples: limited })
client.release()
await pool.end()
