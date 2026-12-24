import { cosine, dot, l2Distance, normalize } from './vector-math.ts'

const query = [3, 4]
const others: [string, number[]][] = [
  ['A', [6, 8]],
  ['B', [4, 3]],
  ['C', [4, -3]],
]

function show(title: string, q: number[], rows: [string, number[]][]) {
  console.log(title)
  console.table(
    Object.fromEntries(
      rows.map(([name, v]) => [
        name,
        {
          内積: Number(dot(q, v).toFixed(3)),
          コサイン類似度: Number(cosine(q, v).toFixed(3)),
          L2距離: Number(l2Distance(q, v).toFixed(3)),
        },
      ]),
    ),
  )
}

show('そのまま', query, others)
show(
  '長さを 1 にそろえた後',
  normalize(query),
  others.map(([name, v]) => [name, normalize(v)]),
)
