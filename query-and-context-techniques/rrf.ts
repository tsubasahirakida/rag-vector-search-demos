// 複数の順位表を、Reciprocal Rank Fusion で1つにまとめる
export function fuse<T>(lists: T[][], key: (item: T) => string, k = 60): T[] {
  const scores = new Map<string, { item: T; score: number }>()
  for (const list of lists) {
    for (const [index, item] of list.entries()) {
      const entry = scores.get(key(item)) ?? { item, score: 0 }
      entry.score += 1 / (k + index + 1)
      scores.set(key(item), entry)
    }
  }
  return [...scores.values()].sort((a, b) => b.score - a.score).map((entry) => entry.item)
}
