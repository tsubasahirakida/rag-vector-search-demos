// 文書の大きさを数える。late chunking が使えるかと、Contextual Retrieval の費用の材料
import { loadDocuments, splitSections } from '../shared/corpus.ts'
import { countTokens } from '../shared/embed.ts'
import { estimate, MIN_CACHEABLE_TOKENS, type DocumentSize } from './cost.ts'

const sizes: DocumentSize[] = []
for (const { body } of loadDocuments()) {
  const chunkTokens = []
  for (const { content } of splitSections(body)) chunkTokens.push(await countTokens(content))
  sizes.push({ documentTokens: await countTokens(body), chunkTokens })
}

const tokens = sizes.map((s) => s.documentTokens).sort((a, b) => a - b)
console.log(`文書 ${sizes.length} 本（multilingual-e5-small のトークナイザーで数えた値）`)
console.log(
  `  最小 ${tokens[0]}、中央 ${tokens[Math.floor(tokens.length / 2)]}、最大 ${tokens.at(-1)}`,
)
console.log(`  512 トークンを超える文書: ${tokens.filter((t) => t > 512).length} 本`)
console.log(
  `  キャッシュの下限（${MIN_CACHEABLE_TOKENS}）に満たない文書: ${tokens.filter((t) => t < MIN_CACHEABLE_TOKENS).length} 本`,
)

const chunks = sizes.reduce((sum, s) => sum + s.chunkTokens.length, 0)
console.log(
  `\nContextual Retrieval の取り込みの費用（計算値。${chunks} チャンク、出力は1件100トークンと置く）`,
)
console.log(`  キャッシュなし: $${estimate(sizes, 100, false).toFixed(2)}`)
console.log(`  キャッシュあり: $${estimate(sizes, 100, true).toFixed(2)}`)
