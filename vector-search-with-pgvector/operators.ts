import pgvector from 'pgvector'
import { loadQuestions } from '../shared/corpus.ts'
import { embedQuery } from '../shared/embed.ts'
import { pool } from './database.ts'

const operators = ['<->', '<#>', '<=>'] as const

async function top5(operator: (typeof operators)[number], embedding: string) {
  // 演算子はプレースホルダーにできないので、上の固定の3つだけを埋め込む
  const { rows } = await pool.query<{ id: string; value: number }>(
    `SELECT id, embedding ${operator} $1 AS value FROM chunks
     ORDER BY embedding ${operator} $1 LIMIT 5`,
    [embedding],
  )
  return rows
}

const questions = loadQuestions()
let same = 0
for (const [i, { question }] of questions.entries()) {
  const embedding = pgvector.toSql(await embedQuery(question))!
  const results: Awaited<ReturnType<typeof top5>>[] = []
  for (const operator of operators) results.push(await top5(operator, embedding))
  const ids = results.map((rows) => rows.map((r) => r.id).join(','))
  if (new Set(ids).size === 1) same++
  if (i === 0) {
    console.log(`質問: ${question}`)
    operators.forEach((operator, j) => {
      console.log(
        `  ${operator}  1位の値: ${results[j]![0]!.value.toFixed(6)}  上位5件の id: ${ids[j]}`,
      )
    })
  }
}
console.log(`\n3つの演算子で上位5件の順番まで同じだった質問: ${same} / ${questions.length}`)
await pool.end()
