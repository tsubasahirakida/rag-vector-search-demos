import { pool } from './database.ts'
import { WORK_DIR } from './source.ts'
import { sync } from './sync.ts'

const started = performance.now()
const result = await sync(pool, WORK_DIR, process.argv.includes('--force'))
const seconds = ((performance.now() - started) / 1000).toFixed(1)

console.log(
  `追加 ${result.added.length}、更新 ${result.updated.length}、` +
    `削除 ${result.deleted.length}、変更なし ${result.unchanged.length}、失敗 ${result.failed.length}`,
)
for (const doc of result.added) console.log(`  + ${doc}`)
for (const doc of result.updated) console.log(`  * ${doc}`)
for (const doc of result.deleted) console.log(`  - ${doc}`)
const { rows } = await pool.query<{ count: string }>('SELECT count(*) FROM chunks')
console.log(`埋め込みを作ったチャンク ${result.embeddedChunks}、表のチャンク ${rows[0]!.count}`)
console.log(`${seconds} 秒`)

await pool.end()
if (result.failed.length > 0) process.exitCode = 1
