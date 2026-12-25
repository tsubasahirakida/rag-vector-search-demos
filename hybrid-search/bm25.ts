// BM25 の式を、そのまま TypeScript で書いたもの。件数が少ないので、毎回全件を計算する
const K1 = 1.2 // 同じ語が何回も出るときの、点の伸び方を抑える
const B = 0.75 // 長い文章ほど点を割り引く度合い

export function createBm25(documents: string[][]) {
  const counts = documents.map((tokens) => {
    const count = new Map<string, number>()
    for (const token of tokens) count.set(token, (count.get(token) ?? 0) + 1)
    return count
  })
  const averageLength = documents.reduce((sum, d) => sum + d.length, 0) / documents.length

  // 珍しい語ほど大きい（少ない文章にしか出ない語ほど、手がかりになる）
  function idf(term: string): number {
    const n = counts.filter((count) => count.has(term)).length
    return Math.log(1 + (documents.length - n + 0.5) / (n + 0.5))
  }

  function score(queryTokens: string[]): number[] {
    const terms = [...new Set(queryTokens)].map((term) => ({ term, weight: idf(term) }))
    return counts.map((count, i) => {
      const lengthRatio = documents[i]!.length / averageLength
      return terms.reduce((sum, { term, weight }) => {
        const tf = count.get(term) ?? 0
        return sum + (weight * tf * (K1 + 1)) / (tf + K1 * (1 - B + B * lengthRatio))
      }, 0)
    })
  }

  return { idf, score }
}
