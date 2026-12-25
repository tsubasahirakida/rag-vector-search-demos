// 型番の例と、基準で20件に入らなかった2問の順位を見る
import { loadDocuments, loadQuestions } from '../shared/corpus.ts'
import { isRelevant } from '../shared/metrics.ts'
import { pool } from './database.ts'
import { BGE_M3, JA_XSMALL, loadReranker } from './rerank.ts'
import { hybridSearch, vectorSearch, type Hit } from './search.ts'

const titles = new Map(loadDocuments().map(({ doc, title }) => [doc, title]))
const questions = loadQuestions()
const cases = [
  {
    label: 'KX-200 の黒トナーの型番',
    question: 'KX-200 の黒トナーの型番',
    correct: (hit: Hit) => hit.doc === 'kx-200.md' && hit.section === '消耗品',
  },
  ...['p01', 'p18'].map((id) => {
    const q = questions.find((q) => q.id === id)!
    return { label: id, question: q.question, correct: (hit: Hit) => isRelevant(hit, q) }
  }),
]

const rank = (hits: Hit[], correct: (hit: Hit) => boolean) => {
  const index = hits.findIndex(correct)
  return index === -1 ? '候補になし' : `${index + 1}位`
}

const rows: Record<string, Record<string, string>> = {}
for (const [name, model] of [
  ['xsmall', JA_XSMALL],
  ['bge', BGE_M3],
] as const) {
  const rerank = await loadReranker(model)
  for (const { label, question, correct } of cases) {
    const vector = await vectorSearch(pool, question, 50)
    const hybrid = await hybridSearch(pool, question, 20)
    rows[label] = {
      ...rows[label],
      ベクトル: rank(vector, correct),
      ハイブリッド: rank(hybrid, correct),
      [`${name}: V20`]: rank(await rerank(question, vector.slice(0, 20)), correct),
      [`${name}: H20`]: rank(await rerank(question, hybrid), correct),
      [`${name}: V50`]: rank(await rerank(question, vector), correct),
    }
    if (name === 'xsmall') {
      const withTitle = await rerank(
        question,
        vector.slice(0, 20),
        (hit) => `${titles.get(hit.doc)}\n${hit.content}`,
      )
      rows[label]['xsmall+題: V20'] = rank(withTitle, correct)
    }
  }
}
console.table(rows)
await pool.end()
