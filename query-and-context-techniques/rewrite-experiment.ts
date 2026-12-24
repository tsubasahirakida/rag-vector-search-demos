// 質問を変えると、正解の順位がどう動くかを見る
import { loadQuestions } from '../shared/corpus.ts'
import { embedPassages, embedQuery } from '../shared/embed.ts'
import { isRelevant } from '../shared/metrics.ts'
import { pool } from './database.ts'
import { rankAll, rankOf } from './ranking.ts'
import { rewrites } from './rewrites.ts'
import { fuse } from './rrf.ts'

const questions = loadQuestions()
const table = []

for (const { id, rewrite, hypothetical } of rewrites) {
  const question = questions.find((q) => q.id === id)!
  const original = await rankAll(await embedQuery(question.question))
  const rewritten = await rankAll(await embedQuery(rewrite))
  // 仮の回答は「文書」なので、passage の接頭辞で埋め込む
  const [hypotheticalEmbedding] = await embedPassages([hypothetical])
  const hyde = await rankAll(hypotheticalEmbedding!)
  // 元の質問と書き直しの、上位20件ずつを RRF で混ぜる
  const fused = fuse([original.slice(0, 20), rewritten.slice(0, 20)], (row) => row.id)

  const rank = (rows: typeof original) => rankOf(rows, (r) => isRelevant(r, question)) ?? '圏外'
  table.push({
    id,
    元の質問: rank(original),
    書き直し: rank(rewritten),
    仮の回答: rank(hyde),
    '元+書き直し': rank(fused),
  })
}

console.table(table)
await pool.end()
