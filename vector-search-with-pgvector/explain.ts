import pgvector from 'pgvector'
import { embedQuery } from '../shared/embed.ts'
import { pool } from './database.ts'

const question = '赤ちゃんの世話で仕事を離れている間、お給料は出る？'

async function explain(table: string, embedding: string) {
  const { rows } = await pool.query<{ 'QUERY PLAN': string }>(
    `EXPLAIN ANALYZE
     SELECT doc, section FROM ${table} ORDER BY embedding <=> $1 LIMIT 5`,
    [embedding],
  )
  // 計画に出るベクトルの値は長いので省略する
  const plan = rows.map((r) => r['QUERY PLAN'].replace(/'\[.*?\]'::vector/g, "'[...]'::vector"))
  const time = Number(plan.join('\n').match(/Execution Time: ([\d.]+) ms/)![1])
  return { plan, time }
}

// 3回測って、時間が中央のものを返す
async function median(table: string, embedding: string) {
  const runs = []
  for (let i = 0; i < 3; i++) runs.push(await explain(table, embedding))
  return runs.sort((a, b) => a.time - b.time)[1]!
}

await embedQuery('ウォームアップ') // 初回はモデルの読み込みが入るので、測らない
const times: number[] = []
for (let i = 0; i < 3; i++) {
  const start = performance.now()
  await embedQuery(question)
  times.push(performance.now() - start)
}
console.log(`質問の埋め込みを作る時間: ${times.sort((a, b) => a - b)[1]!.toFixed(1)} ms\n`)
const embedding = pgvector.toSql(await embedQuery(question))!

console.log((await median('chunks', embedding)).plan.join('\n'))

console.log('\n行をコピーして増やした表で、同じ検索の時間を測る')
try {
  for (const copies of [100, 350]) {
    await pool.query('DROP TABLE IF EXISTS chunks_copy')
    await pool.query(
      `CREATE TABLE chunks_copy AS
       SELECT doc, section, content, embedding FROM chunks, generate_series(1, ${copies})`,
    )
    await pool.query('VACUUM ANALYZE chunks_copy')
    const { rows } = await pool.query<{ count: string }>('SELECT count(*) FROM chunks_copy')
    const { time, plan } = await median('chunks_copy', embedding)
    const parallel = plan.some((line) => line.includes('Parallel')) ? '（並列）' : ''
    console.log(`  ${Number(rows[0]!.count).toLocaleString()} 行: ${time.toFixed(1)} ms${parallel}`)
  }
} finally {
  await pool.query('DROP TABLE IF EXISTS chunks_copy')
  await pool.end()
}
