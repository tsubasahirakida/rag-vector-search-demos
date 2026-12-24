// shared/metrics.ts にない2つの指標。relevance は、上位から順の「正解かどうか」

export function precisionAtK(relevance: boolean[], k: number): number {
  return relevance.slice(0, k).filter(Boolean).length / k
}

// totalRelevant は、正解のチャンクの総数（上位 k 件に入らなかったものも数える）
export function ndcgAtK(relevance: boolean[], totalRelevant: number, k: number): number {
  // 順位 i（0 始まり）の正解の点は 1 / log2(i + 2)
  const gain = (i: number) => 1 / Math.log2(i + 2)
  const dcg = relevance.slice(0, k).reduce((sum, hit, i) => sum + (hit ? gain(i) : 0), 0)
  let ideal = 0
  for (let i = 0; i < Math.min(totalRelevant, k); i++) ideal += gain(i)
  return ideal === 0 ? 0 : dcg / ideal
}
