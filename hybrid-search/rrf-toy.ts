// 5件の順位表2つを RRF で混ぜる
import { rrf } from './rrf.ts'

const vector = ['A', 'B', 'C', 'D', 'E']
const fullText = ['D', 'F', 'A', 'G', 'B']

for (const k of [60, 1]) {
  console.log(`k = ${k}`)
  console.table(
    rrf([{ ids: vector }, { ids: fullText }], k).map(({ id, score }) => ({
      文書: id,
      ベクトル: vector.indexOf(id) + 1 || '-',
      全文: fullText.indexOf(id) + 1 || '-',
      点: score.toFixed(5),
    })),
  )
}
