// ONNX 版が元のモデルと同じ値を出すかを、元のモデルカードの例で確かめる
import { loadExtractor } from '../shared/embed.ts'
import { RURI_30M } from './models.ts'

const sentences = [
  '川べりでサーフボードを持った人たちがいます',
  'サーファーたちが川べりに立っています',
  'トピック: 瑠璃色のサーファー',
  '検索クエリ: 瑠璃色はどんな色？',
  '検索文書: 瑠璃色（るりいろ）は、紫みを帯びた濃い青。名は、半貴石の瑠璃（ラピスラズリ、英: lapis lazuli）による。JIS慣用色名では「こい紫みの青」（略号 dp-pB）と定義している[1][2]。',
]

// cl-nagoya/ruri-v3-30m のモデルカードに載っている類似度
const expected = [
  [1.0, 0.954, 0.8512, 0.7322, 0.7274],
  [0.954, 1.0, 0.8531, 0.7437, 0.7305],
  [0.8512, 0.8531, 1.0, 0.891, 0.8649],
  [0.7322, 0.7437, 0.891, 1.0, 0.9479],
  [0.7274, 0.7305, 0.8649, 0.9479, 1.0],
]

const extractor = await loadExtractor(RURI_30M)
const vectors: Float32Array[] = []
for (const sentence of sentences) {
  const output = await extractor(sentence, { pooling: 'mean', normalize: true })
  vectors.push(output.data as Float32Array)
}

const similarities = vectors.map((a) =>
  vectors.map((b) => a.reduce((sum, x, i) => sum + x * b[i]!, 0)),
)
const diffs = similarities.flatMap((row, i) => row.map((v, j) => Math.abs(v - expected[i]![j]!)))
console.table(similarities.map((row) => row.map((v) => v.toFixed(4))))
console.log(`モデルカードの値との差の最大: ${Math.max(...diffs).toFixed(4)}`)
