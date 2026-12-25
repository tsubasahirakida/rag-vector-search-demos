import { loadDocuments, splitSections } from '../shared/corpus.ts'
import type { Chunk } from './database.ts'

// 比較の基準：`##` の見出しごと（第3章と同じ）
export function sectionChunks(): Chunk[] {
  return loadDocuments().flatMap(({ doc, body }) =>
    splitSections(body).map(({ section, content }) => ({ doc, section, content })),
  )
}

// 参考：文書の題を足した版（第6章の切り方から、長い節の分割を除いたもの）
export function titledChunks(): Chunk[] {
  return loadDocuments().flatMap(({ doc, title, body }) =>
    splitSections(body).map(({ section, content }) => ({
      doc,
      section,
      content: `# ${title}\n${content}`,
    })),
  )
}
