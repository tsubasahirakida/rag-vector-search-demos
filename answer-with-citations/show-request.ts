// API を呼ばずに、送る予定のリクエストを表示する
import { pool } from './database.ts'
import { buildRequest, toSearchResult } from './request.ts'
import { searchChunks } from './search-chunks.ts'

const question = process.argv[2] ?? '契約社員の有給休暇は何日？'
const hits = await searchChunks(pool, question)
await pool.end()

console.log(`質問: ${question}\n`)
console.log('search_result の番号、出どころ、テキストのブロックの数')
for (const [i, hit] of hits.entries()) {
  const block = toSearchResult(hit)
  console.log(
    `  ${i}  ${hit.similarity.toFixed(3)}  ${block.title}  ${block.content.length} ブロック`,
  )
}

const request = buildRequest(question, hits)
console.log('\n=== 送る予定のリクエスト ===')
console.log(JSON.stringify(request, null, 2))
