// relevance は、検索結果を上位から順に並べて「正解かどうか」を入れた配列

export function isRelevant(
  chunk: { doc: string; content: string },
  question: { doc?: string; evidence?: string },
): boolean {
  if (!question.doc || !question.evidence) return false
  return chunk.doc === question.doc && chunk.content.includes(question.evidence)
}

export function hitAtK(relevance: boolean[], k: number): number {
  return relevance.slice(0, k).includes(true) ? 1 : 0
}

// 最初の正解の順位の逆数。上位 k 件になければ 0。平均すると MRR@k になる
export function reciprocalRank(relevance: boolean[], k: number): number {
  const index = relevance.slice(0, k).indexOf(true)
  return index === -1 ? 0 : 1 / (index + 1)
}

export function recallAtK(retrieved: string[], relevant: Set<string>, k: number): number {
  if (relevant.size === 0) return 0
  const found = new Set(retrieved.slice(0, k).filter((id) => relevant.has(id)))
  return found.size / relevant.size
}

export function mean(values: number[]): number {
  if (values.length === 0) return 0
  return values.reduce((sum, value) => sum + value, 0) / values.length
}
