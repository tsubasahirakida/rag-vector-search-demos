import { hitAtK, mean, reciprocalRank, recallAtK } from '../shared/metrics.ts'
import { ndcgAtK, precisionAtK } from './graded-metrics.ts'

// 質問3つの、上位5件の検索結果。文字はチャンクの名前
const examples = [
  { name: '質問1', retrieved: ['a', 'b', 'c', 'd', 'e'], relevant: new Set(['a']) },
  { name: '質問2', retrieved: ['f', 'g', 'h', 'i', 'j'], relevant: new Set(['g', 'z']) },
  { name: '質問3', retrieved: ['k', 'l', 'm', 'n', 'o'], relevant: new Set(['y']) },
]

const rows = examples.map(({ name, retrieved, relevant }) => {
  const relevance = retrieved.map((id) => relevant.has(id))
  return {
    name,
    'Hit@5': hitAtK(relevance, 5),
    'recall@5': recallAtK(retrieved, relevant, 5),
    'precision@5': precisionAtK(relevance, 5),
    RR: reciprocalRank(relevance, 5),
    'nDCG@5': ndcgAtK(relevance, relevant.size, 5),
  }
})

const columns = ['Hit@5', 'recall@5', 'precision@5', 'RR', 'nDCG@5'] as const
const average = Object.fromEntries(columns.map((c) => [c, mean(rows.map((r) => r[c]))]))

const table = [...rows, { name: '平均', ...average }]
console.table(
  table.map((row) =>
    Object.fromEntries(
      Object.entries(row).map(([key, value]) => [
        key,
        typeof value === 'number' ? Number(value.toFixed(3)) : value,
      ]),
    ),
  ),
)
