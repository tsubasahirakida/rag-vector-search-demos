// 1質問あたりの時間。何問かの中央値を3回測り、その中央の値を出す
import { performance } from 'node:perf_hooks'
import { loadQuestions } from '../shared/corpus.ts'
import { pool } from './database.ts'
import { BGE_M3, JA_XSMALL, loadReranker } from './rerank.ts'
import { vectorSearch } from './search.ts'

// 型番の質問と言い換えの質問が混ざるように、等間隔に選ぶ。大きいモデルは時間がかかるので5問
const answerable = loadQuestions().filter((q) => q.type !== 'unanswerable')
const pick = (count: number) =>
  answerable.filter((_, i) => i % Math.floor(answerable.length / count) === 0).slice(0, count)

const median = (values: number[]) => {
  const sorted = [...values].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  return sorted.length % 2 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2
}

async function measure(
  questions: { question: string }[],
  run: (question: string) => Promise<unknown>,
): Promise<number> {
  const runs = []
  for (let i = 0; i < 3; i++) {
    const times = []
    for (const { question } of questions) {
      const start = performance.now()
      await run(question)
      times.push(performance.now() - start)
    }
    runs.push(median(times))
  }
  return median(runs)
}

const rerankers = [
  ['xsmall', await loadReranker(JA_XSMALL), pick(10)],
  ['bge', await loadReranker(BGE_M3), pick(5)],
] as const
await vectorSearch(pool, '準備', 1) // 埋め込みモデルの読み込みは時間に含めない

const searchOnly = await measure(pick(10), (q) => vectorSearch(pool, q, 20))
const rows: Record<string, Record<string, string>> = {
  '検索だけ（20件）': { 時間: `${searchOnly.toFixed(0)} ms` },
}
for (const [name, rerank, questions] of rerankers) {
  for (const candidates of [10, 20, 50]) {
    const ms = await measure(questions, async (q) =>
      rerank(q, await vectorSearch(pool, q, candidates)),
    )
    rows[`${name} で${candidates}件を並べ直す`] = { 時間: `${ms.toFixed(0)} ms` }
  }
}
console.table(rows)
await pool.end()
