// B-tree、部分インデックス、パーティションの3つの直し方を測る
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
await client.query("SET maintenance_work_mem = '512MB'")

await client.query('DROP INDEX IF EXISTS chunks_tenant, chunks_hnsw_tenant3')
await client.query('DROP TABLE IF EXISTS chunks_partitioned')

await client.query('SET enable_indexscan = off')
await client.query('SET enable_bitmapscan = off')
const truth = new Map<number, number[][]>()
for (const { tenant } of MEASURED) {
  truth.set(tenant, await searchAll(client, searchSql(), queries, tenant))
}
await client.query('RESET enable_indexscan')
await client.query('RESET enable_bitmapscan')

const rows: Record<string, unknown>[] = []
const plans: Record<string, unknown>[] = []
const builds: Record<string, unknown> = {}

async function report(label: string, table: string) {
  for (const { tenant, label: share } of MEASURED) {
    const sql = searchSql(table)
    const found = await searchAll(client, sql, queries, tenant)
    const { count, recall } = summarize(truth.get(tenant)!, found)
    rows.push({
      方法: label,
      テナント: share,
      返った件数: count,
      '再現率@10': recall,
      '時間(ms)': Number((await measureMs(client, sql, queries, tenant)).toFixed(2)),
    })
    const plan = await explain(client, sql, queries[0]!, tenant)
    console.log(`== ${label} / テナント ${share}`)
    console.log(plan)
    plans.push({ 方法: label, テナント: share, plan })
  }
}

// 1. 条件の列に B-tree。プランナーが B-tree と総当たりを選べるようになる
await client.query('CREATE INDEX chunks_tenant ON chunks (tenant_id)')
await client.query('ANALYZE chunks')
await report('B-tree', 'chunks')
await client.query('DROP INDEX chunks_tenant')

// 2. テナント 3 だけの部分インデックス
let started = performance.now()
await client.query(`
  CREATE INDEX chunks_hnsw_tenant3 ON chunks USING hnsw (embedding vector_cosine_ops)
  WHERE (tenant_id = 3)
`)
builds['部分インデックスの秒'] = Number(((performance.now() - started) / 1000).toFixed(1))
console.log(`部分インデックスを作る時間: ${builds['部分インデックスの秒']} 秒`)
await client.query('ANALYZE chunks')
await report('部分インデックス', 'chunks')
const { rows: size } = await client.query(
  "SELECT pg_size_pretty(pg_relation_size('chunks_hnsw_tenant3')) AS size",
)
builds['部分インデックスの大きさ'] = size[0].size
console.log(`部分インデックスの大きさ: ${size[0].size}`)
await client.query('DROP INDEX chunks_hnsw_tenant3')

// 3. テナントごとのパーティション（1、2、3 は専用、残りはまとめる）
await client.query(`
  CREATE TABLE chunks_partitioned (
    id int NOT NULL,
    tenant_id int NOT NULL,
    embedding vector(384) NOT NULL
  ) PARTITION BY LIST (tenant_id);
  CREATE TABLE chunks_p1 PARTITION OF chunks_partitioned FOR VALUES IN (1);
  CREATE TABLE chunks_p2 PARTITION OF chunks_partitioned FOR VALUES IN (2);
  CREATE TABLE chunks_p3 PARTITION OF chunks_partitioned FOR VALUES IN (3);
  CREATE TABLE chunks_rest PARTITION OF chunks_partitioned DEFAULT;
  INSERT INTO chunks_partitioned SELECT id, tenant_id, embedding FROM chunks;
`)
started = performance.now()
await client.query('CREATE INDEX ON chunks_partitioned USING hnsw (embedding vector_cosine_ops)')
builds['パーティションの秒'] = Number(((performance.now() - started) / 1000).toFixed(1))
console.log(`パーティションのインデックスを作る時間: ${builds['パーティションの秒']} 秒`)
await client.query('ANALYZE chunks_partitioned')
await report('パーティション', 'chunks_partitioned')

console.table(rows)
save('fix', { rows, builds, plans })
client.release()
await pool.end()
