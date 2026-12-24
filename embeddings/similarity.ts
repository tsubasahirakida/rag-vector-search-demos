import { E5_SMALL, embedQuery, loadExtractor } from '../shared/embed.ts'
import { dot, norm } from './vector-math.ts'

const sentences = [
  '有給休暇の申請方法を教えてください',
  '休みを取るにはどうすればいいですか',
  'パスワードを忘れてログインできません',
  'サインインできないときの再設定の手順',
  '今の仕事は辛くて、毎日しんどいです',
  'このカレーは辛くて、汗が止まりません',
  '富士山は日本で一番高い山です',
  'How do I apply for paid leave?',
]

// 文どうしを対等に比べるので、すべてに query: を付ける（embedQuery）
const vectors: number[][] = []
for (const sentence of sentences) {
  vectors.push(await embedQuery(sentence))
}

const first = vectors[0]!
console.log('次元数:', first.length, ' 長さ:', norm(first).toFixed(4))
console.log(
  '先頭の8個:',
  first
    .slice(0, 8)
    .map((x) => x.toFixed(4))
    .join(', '),
)
console.log()

sentences.forEach((sentence, i) => console.log(`${i + 1}. ${sentence}`))
console.log()

console.log('     ' + sentences.map((_, i) => String(i + 1).padStart(5)).join(''))
vectors.forEach((a, i) => {
  const row = vectors.map((b) => dot(a, b).toFixed(2).padStart(5)).join('')
  console.log(`${String(i + 1).padStart(5)}${row}`)
})

// 自分自身を除いた組を、類似度の高い順に並べる
const pairs = vectors
  .flatMap((a, i) =>
    vectors.slice(i + 1).map((b, j) => ({ pair: `${i + 1}-${i + j + 2}`, score: dot(a, b) })),
  )
  .sort((x, y) => y.score - x.score)

console.log()
console.log(
  '高い5組:',
  pairs
    .slice(0, 5)
    .map((p) => `${p.pair} (${p.score.toFixed(3)})`)
    .join(', '),
)
console.log(
  '低い5組:',
  pairs
    .slice(-5)
    .map((p) => `${p.pair} (${p.score.toFixed(3)})`)
    .join(', '),
)

// q8 のモデルは、8文をまとめて渡すと、1件ずつのときと値がわずかに変わる
const extractor = await loadExtractor()
const batch = await extractor(
  sentences.map((s) => E5_SMALL.queryPrefix + s),
  { pooling: 'mean', normalize: true },
)
const data = batch.data as Float32Array
const diffs = vectors.flatMap((v, i) => v.map((x, j) => Math.abs(x - data[i * v.length + j]!)))
console.log()
console.log('まとめて埋め込んだときの、要素の差の最大:', Math.max(...diffs).toFixed(4))
