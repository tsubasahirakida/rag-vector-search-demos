// Contextual Retrieval の取り込みの費用を見積もる（計算値）

// Claude Sonnet 5.6 の料金（100万トークンあたりのドル。2026年12月25日）
export const PRICE = { input: 2, cacheWrite: 2.5, cacheRead: 0.1, output: 10 }

// これより短い先頭部分は、キャッシュされない（Sonnet 5.6）
export const MIN_CACHEABLE_TOKENS = 512

export type DocumentSize = { documentTokens: number; chunkTokens: number[] }

// 文書ごとに、1件目で文書をキャッシュに書き、2件目からは読む
export function estimate(
  documents: DocumentSize[],
  outputTokensPerChunk: number,
  useCache: boolean,
): number {
  let dollars = 0
  for (const { documentTokens, chunkTokens } of documents) {
    const cached = useCache && documentTokens >= MIN_CACHEABLE_TOKENS
    for (const [i, tokens] of chunkTokens.entries()) {
      const documentPrice = !cached ? PRICE.input : i === 0 ? PRICE.cacheWrite : PRICE.cacheRead
      dollars +=
        (documentTokens * documentPrice +
          tokens * PRICE.input +
          outputTokensPerChunk * PRICE.output) /
        1_000_000
    }
  }
  return dollars
}
