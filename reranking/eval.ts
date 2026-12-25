// 使い方: node eval.ts [xsmall | bge]
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { loadDocuments, loadQuestions } from '../shared/corpus.ts'
import { isRelevant, mean } from '../shared/metrics.ts'
import { pool } from './database.ts'
import { evaluate, summarize, TYPES, type Result } from './evaluate.ts'
import { BGE_M3, JA_XSMALL, loadReranker } from './rerank.ts'
import { hybridSearch, vectorSearch, type Hit } from './search.ts'

const modelName = process.argv[2] === 'bge' ? 'bge' : 'xsmall'
const rerank = await loadReranker(modelName === 'bge' ? BGE_M3 : JA_XSMALL)
const questions = loadQuestions()
const titles = new Map(loadDocuments().map(({ doc, title }) => [doc, title]))

// 同じ質問と文章の点は、1回だけ計算して使い回す（時間は time.ts で別に測る）
const cache = new Map<string, number>()
async function reranked(question: string, hits: Hit[], withTitle = false): Promise<Hit[]> {
  const key = (hit: Hit) => `${withTitle}\n${question}\n${hit.id}`
  const unknown = hits.filter((hit) => !cache.has(key(hit)))
  const scored = await rerank(question, unknown, (hit) =>
    withTitle ? `${titles.get(hit.doc)}\n${hit.content}` : hit.content,
  )
  for (const hit of scored) cache.set(key(hit), hit.rerankScore)
  return [...hits].sort((a, b) => cache.get(key(b))! - cache.get(key(a))!)
}

const sources = { ベクトル: vectorSearch, ハイブリッド: hybridSearch }
const all: Record<string, Result[]> = {}
for (const [source, search] of Object.entries(sources)) {
  all[`${source}のみ`] = await evaluate(questions, (q, k) => search(pool, q, k))
  for (const candidates of [10, 20, 50]) {
    all[`${source}の${candidates}件を並べ直す`] = await evaluate(questions, async (q, k) =>
      (await reranked(q, await search(pool, q, candidates))).slice(0, k),
    )
  }
}
// 文書の題も渡して並べ直す（結果を見てから足した比較）
if (modelName === 'xsmall') {
  for (const candidates of [20, 50]) {
    all[`題も渡す：ベクトルの${candidates}件`] = await evaluate(questions, async (q, k) =>
      (await reranked(q, await vectorSearch(pool, q, candidates), true)).slice(0, k),
    )
  }
}

// 候補に正解が入っていた割合。並べ直しは、この値を超えられない
console.log('候補の N 件に正解が入った割合（並べ直しの上限）')
const coverage: Record<string, Record<string, string>> = {}
for (const [source, search] of Object.entries(sources)) {
  const row: Record<string, string> = {}
  for (const n of [10, 20, 50]) {
    const found = []
    for (const q of questions.filter((q) => q.type !== 'unanswerable')) {
      const hits = await search(pool, q.question, n)
      found.push(hits.some((hit) => isRelevant(hit, q)) ? 1 : 0)
    }
    row[`${n}件`] = mean(found).toFixed(3)
  }
  coverage[source] = row
}
console.table(coverage)
await pool.end()

console.log(`\nリランカー: ${modelName}（45問）`)
console.table(
  Object.fromEntries(
    Object.entries(all).map(([name, results]) => {
      const { hit, mrr10 } = summarize(results)
      return [
        name,
        {
          'Hit@1': hit[1]!.toFixed(3),
          'Hit@3': hit[3]!.toFixed(3),
          'Hit@5': hit[5]!.toFixed(3),
          'MRR@10': mrr10.toFixed(3),
        },
      ]
    }),
  ),
)

console.log('\n種類ごと（Hit@1 / Hit@5 / MRR@10）')
console.table(
  Object.fromEntries(
    Object.entries(all).map(([name, results]) => [
      name,
      Object.fromEntries(
        TYPES.map((type) => {
          const { hit, mrr10 } = summarize(results.filter((r) => r.type === type))
          return [type, [hit[1]!, hit[5]!, mrr10].map((v) => v.toFixed(3)).join(' / ')]
        }),
      ),
    ]),
  ),
)

const dir = join(import.meta.dirname, 'results')
mkdirSync(dir, { recursive: true })
writeFileSync(join(dir, `rerank-${modelName}.json`), JSON.stringify(all, null, 2) + '\n')
console.log(`\nresults/rerank-${modelName}.json に保存しました`)
