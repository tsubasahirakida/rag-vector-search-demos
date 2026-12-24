import { loadQuestions } from '../shared/corpus.ts'
import { mean } from '../shared/metrics.ts'
import { pool } from './database.ts'
import { buildPrompt } from './prompt.ts'
import { searchChunks } from './search-chunks.ts'

// k を変えると、プロンプトがどれだけ長くなるか（50問の平均の文字数）
const questions = loadQuestions()
for (const k of [1, 3, 5, 10, 20]) {
  const lengths: number[] = []
  for (const { question } of questions) {
    const { system, user } = buildPrompt(question, await searchChunks(pool, question, k))
    lengths.push(system.length + user.length)
  }
  console.log(`k=${String(k).padStart(2)}: 平均 ${Math.round(mean(lengths)).toLocaleString()} 字`)
}
await pool.end()
