// vector、halfvec、バイナリ量子化（並べ直し）のインデックスで、大きさと再現率と時間を比べる
import type { PoolClient } from 'pg'
import { loadVectors, pool, recall, toParam } from './common.ts'
import { save } from './results.ts'

const queries = loadVectors('queries.f32')
const client = await pool.connect()
await client.query("SET maintenance_work_mem = '512MB'")
await client.query('DROP INDEX IF EXISTS items_vector, items_halfvec, items_bit')

async function search(sql: string): Promise<number[][]> {
  const results: number[][] = []
  for (const query of queries) {
    const { rows } = await client.query<{ id: number }>(sql, [toParam(query)])
    results.push(rows.map((row) => row.id))
  }
  return results
}

// EXPLAIN ANALYZE の Execution Time の平均。3回のうち中央の値
async function measureMs(c: PoolClient, sql: string): Promise<number> {
  await search(sql) // ウォームアップ
  const means: number[] = []
  for (let run = 0; run < 3; run++) {
    let total = 0
    for (const query of queries) {
      const { rows } = await c.query(`EXPLAIN (ANALYZE, TIMING OFF, FORMAT JSON) ${sql}`, [
        toParam(query),
      ])
      total += rows[0]['QUERY PLAN'][0]['Execution Time'] as number
    }
    means.push(total / queries.length)
  }
  return means.sort((a, b) => a - b)[1]!
}

async function usesIndex(sql: string, index: string): Promise<boolean> {
  const { rows } = await client.query(`EXPLAIN ${sql}`, [toParam(queries[0]!)])
  return rows.some((row) => String(row['QUERY PLAN']).includes(index))
}

// 正解は vector 列の総当たりの上位10件
const exactSql = 'SELECT id FROM items ORDER BY embedding <=> $1 LIMIT 10'
const truth = await search(exactSql)

const rows: Record<string, unknown>[] = []
async function report(label: string, sql: string, index: string | null) {
  const found = await search(sql)
  rows.push({
    方法: label,
    '再現率@10': Number(recall(truth, found).toFixed(3)),
    '時間(ms)': Number((await measureMs(client, sql)).toFixed(2)),
    インデックス使用: index ? await usesIndex(sql, index) : false,
  })
}

const builds: Record<string, unknown>[] = []
async function build(name: string, ddl: string) {
  const started = performance.now()
  await client.query(ddl)
  const seconds = ((performance.now() - started) / 1000).toFixed(1)
  const { rows: size } = await client.query(`SELECT pg_size_pretty(pg_relation_size($1)) AS size`, [
    name,
  ])
  builds.push({ インデックス: name, 秒: Number(seconds), 大きさ: size[0].size })
  console.log(`${name}: 作る時間 ${seconds} 秒、大きさ ${size[0].size}`)
}

const halfSql =
  'SELECT id FROM items ORDER BY embedding::halfvec(384) <=> $1::halfvec(384) LIMIT 10'
// ハミング距離で多めに取り、元のベクトルで並べ直す
const rerankSql = (candidates: number) => `
  SELECT id FROM (
    SELECT id, embedding FROM items
    ORDER BY binary_quantize(embedding)::bit(384) <~> binary_quantize($1::vector)
    LIMIT ${candidates}
  ) AS candidates
  ORDER BY embedding <=> $1::vector LIMIT 10
`

// インデックスなし（量子化そのもので失う分を見る）
await report('vector 総当たり', exactSql, null)
// 式（検索のたびに vector の列を halfvec に変換する）と、halfvec の列（load.ts の items_half）
await report('halfvec 総当たり（式で変換）', halfSql, null)
await report(
  'halfvec 総当たり（halfvec の列）',
  'SELECT id FROM items_half ORDER BY embedding <=> $1 LIMIT 10',
  null,
)
for (const candidates of [10, 40, 100, 200]) {
  await report(`bit 総当たり + 並べ直し ${candidates}`, rerankSql(candidates), null)
}

await build(
  'items_vector',
  'CREATE INDEX items_vector ON items USING hnsw (embedding vector_cosine_ops)',
)
await report('vector HNSW', exactSql, 'items_vector')
await client.query('DROP INDEX items_vector')

await build(
  'items_halfvec',
  'CREATE INDEX items_halfvec ON items USING hnsw ((embedding::halfvec(384)) halfvec_cosine_ops)',
)
await report('halfvec HNSW', halfSql, 'items_halfvec')
await client.query('DROP INDEX items_halfvec')

await build(
  'items_bit',
  'CREATE INDEX items_bit ON items USING hnsw ((binary_quantize(embedding)::bit(384)) bit_hamming_ops)',
)
for (const candidates of [10, 40, 100, 200]) {
  // HNSW が返せる件数は ef_search が目安なので、候補の数に合わせる
  await client.query(`SET hnsw.ef_search = ${Math.max(40, candidates)}`)
  await report(`bit HNSW + 並べ直し ${candidates}`, rerankSql(candidates), 'items_bit')
}
await client.query('RESET hnsw.ef_search')
await client.query('DROP INDEX items_bit')

console.table(rows)
save('compare', { builds, rows })
client.release()
await pool.end()
