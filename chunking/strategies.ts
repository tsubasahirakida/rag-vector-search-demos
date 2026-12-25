import type { Document } from '../shared/corpus.ts'
import { childChunks, fixedChunks, headingChunks, sectionChunks, type Chunk } from './chunker.ts'

export type Strategy = {
  name: string
  chunk: (document: Document) => Chunk[]
}

export const STRATEGIES: Strategy[] = [
  { name: 'a. 固定200字', chunk: (d) => fixedChunks(d, 200, 0) },
  { name: 'a. 固定400字', chunk: (d) => fixedChunks(d, 400, 0) },
  { name: 'a. 固定800字', chunk: (d) => fixedChunks(d, 800, 0) },
  { name: 'b. 固定400字+重なり100', chunk: (d) => fixedChunks(d, 400, 100) },
  { name: 'c. 見出しごと', chunk: sectionChunks },
  { name: "c'. 見出し+題を付ける", chunk: (d) => headingChunks(d, Infinity) },
  { name: 'd. 長い節は分割+題', chunk: (d) => headingChunks(d, 400) },
]

// 親子チャンクは、検索した子を親に置き換えるので、別に扱う
export const PARENT_CHILD = { name: 'e. 親子（子100字）', chunk: childChunks }
