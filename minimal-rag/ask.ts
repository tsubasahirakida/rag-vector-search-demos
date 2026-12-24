import { pool } from './database.ts'
import { generateAnswer } from './generate.ts'
import { buildPrompt } from './prompt.ts'
import { searchChunks } from './search-chunks.ts'

const question = process.argv[2]
const k = Number(process.argv[3] ?? 5)
if (!question || !Number.isInteger(k) || k < 1) {
  console.error('使い方: npm run ask -- "質問" [件数]')
  process.exit(1)
}

// 1. 検索
const hits = await searchChunks(pool, question, k)
await pool.end()
console.log('検索結果')
hits.forEach((h, i) => {
  console.log(`  [${i + 1}] ${h.similarity.toFixed(3)} ${h.doc} > ${h.section}`)
})

// 2. プロンプトの組み立て
const prompt = buildPrompt(question, hits)

// 3. 生成。キーがなければ、組み立てたプロンプトを表示して終わる
if (!process.env.ANTHROPIC_API_KEY) {
  console.log(
    '\nANTHROPIC_API_KEY がないので、API は呼びません。渡す予定のプロンプトは次のとおりです。',
  )
  console.log(`\n=== system ===\n${prompt.system}`)
  console.log(`\n=== user ===\n${prompt.user}`)
} else {
  console.log(`\n回答\n${await generateAnswer(prompt)}`)
}
