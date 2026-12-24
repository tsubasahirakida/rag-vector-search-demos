import { pool } from './database.ts'
import { formatHits, searchChunks } from './search-chunks.ts'

const question = process.argv[2]
if (!question) {
  console.error('使い方: npm run search -- "質問" [ファイル名]')
  process.exit(1)
}

console.log(formatHits(await searchChunks(pool, question, 5, process.argv[3])))
await pool.end()
