// HNSW インデックスを作り、ef_search を変えて再現率と時間を測る
import { pool, searchSql, TABLES } from './database.ts'
import { buildIndex, dropIndexes, exactTopIds, usesIndex } from './index-tools.ts'
import { measureMs, recall, searchAll } from './measure.ts'
import { save } from './results.ts'
import { dataPath, loadVectors } from './vectors.ts'

const queries = loadVectors(dataPath('queries.f32'))
const client = await pool.connect()
const notices: string[] = []
client.on('notice', (notice) => {
  console.log(`NOTICE: ${notice.message}`)
  notices.push(String(notice.message))
})

const builds: Record<string, unknown>[] = []
const results: Record<string, unknown>[] = []

for (const table of TABLES) {
  await dropIndexes(client, table)
  const truth = await exactTopIds(client, table, queries)
  const name = `${table}_hnsw`
  const ddl = `CREATE INDEX ${name} ON ${table} USING hnsw (embedding vector_cosine_ops)`

  // maintenance_work_mem が足りないときの様子も見る（最大の表だけ）
  if (table === 'chunks') {
    await client.query("SET maintenance_work_mem = '64MB'")
    builds.push({
      表: table,
      maintenance_work_mem: '64MB',
      ...(await buildIndex(client, name, ddl)),
    })
    await client.query(`DROP INDEX ${name}`)
  }
  await client.query("SET maintenance_work_mem = '512MB'")
  builds.push({
    表: table,
    maintenance_work_mem: '512MB',
    ...(await buildIndex(client, name, ddl)),
  })

  const used = await usesIndex(client, table, name, queries[0]!)
  const efValues = table === 'chunks' ? [10, 40, 100, 200] : [40]
  for (const ef of efValues) {
    await client.query(`SET hnsw.ef_search = ${ef}`)
    const found = await searchAll(client, searchSql(table), queries)
    const ms = await measureMs(client, searchSql(table), queries)
    results.push({
      表: table,
      ef_search: ef,
      '再現率@10': Number(recall(truth, found).toFixed(3)),
      '時間(ms)': Number(ms.toFixed(2)),
      インデックス使用: used,
    })
  }
  await client.query('RESET hnsw.ef_search')
}

console.table(builds)
console.table(results)
save('hnsw', { builds, results, notices })
client.release()
await pool.end()
