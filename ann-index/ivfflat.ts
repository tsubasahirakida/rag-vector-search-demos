// IVFFlat インデックスを作り、lists と probes を変えて再現率と時間を測る（3万件の表）
import { pool, searchSql } from './database.ts'
import { buildIndex, dropIndexes, exactTopIds, usesIndex } from './index-tools.ts'
import { measureMs, recall, searchAll } from './measure.ts'
import { save } from './results.ts'
import { dataPath, loadVectors } from './vectors.ts'

const queries = loadVectors(dataPath('queries.f32'))
const table = 'chunks'
const name = `${table}_ivfflat`
const client = await pool.connect()

await dropIndexes(client, table)
const truth = await exactTopIds(client, table, queries)
await client.query("SET maintenance_work_mem = '512MB'")

const builds: Record<string, unknown>[] = []
const results: Record<string, unknown>[] = []

// 30 は README の目安（行数 ÷ 1000）。100 は、かたまりを細かくした場合
for (const [lists, probesList] of [
  [30, [1, 3, -1, 10, 30]],
  [100, [1, 3, -1, 30, 100]],
] as const) {
  await dropIndexes(client, table)
  const build = await buildIndex(
    client,
    name,
    `CREATE INDEX ${name} ON ${table} USING ivfflat (embedding vector_cosine_ops) WITH (lists = ${lists})`,
  )
  builds.push({ 表: table, lists, ...build })

  for (const probes of probesList) {
    await client.query(`SET ivfflat.probes = ${probes}`)
    const found = await searchAll(client, searchSql(table), queries)
    const ms = await measureMs(client, searchSql(table), queries)
    results.push({
      lists,
      probes: probes === -1 ? '-1（既定 = √lists）' : probes,
      '再現率@10': Number(recall(truth, found).toFixed(3)),
      '時間(ms)': Number(ms.toFixed(2)),
      インデックス使用: await usesIndex(client, table, name, queries[0]!),
    })
  }
  await client.query('RESET ivfflat.probes')
}

console.table(builds)
console.table(results)
save('ivfflat', { builds, results })
client.release()
await pool.end()
