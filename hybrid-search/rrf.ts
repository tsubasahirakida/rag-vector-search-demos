// RRF（Reciprocal Rank Fusion）。順位表を受け取り、1 / (k + 順位) の合計で並べ直す
export type Ranking = { ids: string[]; weight?: number }

export function rrf(rankings: Ranking[], k = 60): { id: string; score: number }[] {
  const scores = new Map<string, number>()
  for (const { ids, weight = 1 } of rankings) {
    for (const [index, id] of ids.entries()) {
      scores.set(id, (scores.get(id) ?? 0) + weight / (k + index + 1))
    }
  }
  // 同じ点のときは、先に渡した順位表に入っていたものが上になる（sort は順番を保つ）
  return [...scores].map(([id, score]) => ({ id, score })).sort((a, b) => b.score - a.score)
}
