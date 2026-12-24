import { loadQuestions } from '../shared/corpus.ts'
import { pool } from './database.ts'
import { searchChunks } from './search-chunks.ts'

// 答えがある質問とない質問で、1位の類似度を比べる
const answerable: number[] = []
const unanswerable: { question: string; count: number; top: string; similarity: number }[] = []

for (const { type, question } of loadQuestions()) {
  const hits = await searchChunks(pool, question, 5)
  const { doc, section, similarity } = hits[0]!
  if (type === 'unanswerable') {
    unanswerable.push({ question, count: hits.length, top: `${doc} > ${section}`, similarity })
  } else {
    answerable.push(similarity)
  }
}
await pool.end()

console.log('文書に答えがない質問')
for (const u of unanswerable) {
  console.log(`  ${u.question}`)
  console.log(`    ${u.count} 件返る。1位 ${u.similarity.toFixed(3)} ${u.top}`)
}

const max = Math.max(...unanswerable.map((u) => u.similarity))
console.log(`\n答えがある質問（${answerable.length} 問）の1位の類似度:`)
console.log(
  `  最小 ${Math.min(...answerable).toFixed(3)}、最大 ${Math.max(...answerable).toFixed(3)}`,
)
console.log(
  `  答えがない質問の最大 ${max.toFixed(3)} を下回る質問: ${answerable.filter((s) => s < max).length} 問`,
)
