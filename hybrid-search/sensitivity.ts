// RRF の k と、それぞれの検索から取る件数を変える
import { loadQuestions } from '../shared/corpus.ts'
import { pool } from './database.ts'
import { evaluate, summarize } from './evaluate.ts'
import { hybridSearch } from './search.ts'

const questions = loadQuestions()
const rows = []
for (const [depth, k] of [
  [20, 1],
  [20, 10],
  [20, 60],
  [20, 1000],
  [50, 60],
  [100, 60],
] as const) {
  const results = await evaluate(questions, (question, limit) =>
    hybridSearch(pool, question, limit, { depth, k }),
  )
  const { hit, mrr10 } = summarize(results)
  rows.push({
    取る件数: depth,
    k,
    'Hit@1': hit[1]!.toFixed(3),
    'Hit@5': hit[5]!.toFixed(3),
    'MRR@10': mrr10.toFixed(3),
  })
}
console.table(rows)
await pool.end()
