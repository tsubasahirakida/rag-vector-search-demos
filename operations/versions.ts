// 古い版が残っていると何が返るかを見る
import { pool } from './database.ts'
import { formatHits, searchAs } from './search.ts'

const question = 'リモートワークは週に何日までできる？'
console.log(`質問: ${question}`)
console.log(formatHits(await searchAs(pool, 'member', question)))
await pool.end()
