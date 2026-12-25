// BM25 の点を、3つの短い文章で計算する
import { createBm25 } from './bm25.ts'

const documents = [
  ['有給', '休暇', '付与'],
  ['有給', '休暇', '申請', '休暇', '取得'],
  ['交通費', '精算', '申請'],
]
const bm25 = createBm25(documents)

console.table(
  Object.fromEntries(['有給', '申請', '交通費'].map((term) => [term, bm25.idf(term).toFixed(3)])),
)
for (const query of [['休暇'], ['有給', '申請']]) {
  console.log(`検索語: ${query.join(' ')}`)
  console.table(
    bm25.score(query).map((score, i) => ({ 文章: documents[i]!.join(' '), 点: score.toFixed(3) })),
  )
}
