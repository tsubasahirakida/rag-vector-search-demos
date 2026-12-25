// バイナリ量子化は各次元の符号だけを残す。このモデルの値の符号がどれだけ偏っているかと、
// 平均を引いてから符号を取ると再現率がどう変わるかを、総当たりで調べる
import { DIM, loadVectors, recall, topK, truncate } from './common.ts'
import { save } from './results.ts'

const base = loadVectors('base.f32')
const queries = loadVectors('queries.f32')

const mean = Array.from({ length: DIM }, () => 0)
const positive = Array.from({ length: DIM }, () => 0)
for (const v of base) {
  for (let d = 0; d < DIM; d++) {
    mean[d]! += v[d]! / base.length
    if (v[d]! > 0) positive[d]! += 1 / base.length
  }
}
const biased = positive.filter((p) => p > 0.95 || p < 0.05).length
console.log(`95% 以上のベクトルで符号が同じ次元: ${biased} / ${DIM}`)

const truth = queries.map((q) => topK(truncate(q, DIM), base, 10))

// 符号を ±1 にすると、内積が大きい順 = ハミング距離が小さい順になる
function run(label: string, center: number[], candidates: number) {
  const bits = (v: ArrayLike<number>) => Array.from(center, (m, d) => (v[d]! > m ? 1 : -1))
  const baseBits = base.map(bits)
  const found = queries.map((q) => {
    const ids = topK(bits(q), baseBits, candidates)
    const reranked = topK(
      truncate(q, DIM),
      ids.map((id) => base[id]!),
      10,
    )
    return reranked.map((i) => ids[i]!)
  })
  return {
    符号の基準: label,
    候補: candidates,
    '再現率@10': Number(recall(truth, found).toFixed(3)),
  }
}

const zero = Array.from({ length: DIM }, () => 0)
const rows = [
  run('0（binary_quantize と同じ）', zero, 200),
  run('次元ごとの平均', mean, 10),
  run('次元ごとの平均', mean, 40),
  run('次元ごとの平均', mean, 200),
]
console.table(rows)
save('signs', { biasedDimensions: biased, dimensions: DIM, rows })
