import { splitSections, type Document } from '../shared/corpus.ts'

export type Chunk = { doc: string; section: string; content: string }

// 「。」か改行の直後で区切る。次が表の行（|）や空行なら区切らず、表と段落をつなげておく
const SENTENCE_BOUNDARY = /(?<=[。\n])(?![|\n])/

// 文や段落を、maxChars を超えないところまで順に詰める。1文が長いときは、その文だけで1つにする
export function splitSentences(text: string, maxChars: number): string[] {
  const pieces: string[] = []
  let current = ''
  for (const unit of text.split(SENTENCE_BOUNDARY)) {
    if (current && current.length + unit.length > maxChars) {
      pieces.push(current.trim())
      current = ''
    }
    current += unit
  }
  if (current.trim()) pieces.push(current.trim())
  return pieces
}

// 文字数だけで機械的に切る。見出しは区別しない。section は、チャンクの先頭がある節の見出し
export function fixedChunks({ doc, body }: Document, size: number, overlap: number): Chunk[] {
  const headings = [...body.matchAll(/^## (.+)$/gm)]
  const chunks: Chunk[] = []
  for (let start = 0; start < body.length; start += size - overlap) {
    const heading = headings.findLast((h) => h.index <= start)
    chunks.push({
      doc,
      section: heading?.[1] ?? '',
      content: body.slice(start, start + size),
    })
    if (start + size >= body.length) break
  }
  return chunks
}

// `##` の見出しごと（第3章と同じ）
export function sectionChunks({ doc, body }: Document): Chunk[] {
  return splitSections(body).map(({ section, content }) => ({ doc, section, content }))
}

// 見出しごとに切り、長い節は文の切れ目で分けて、先頭に文書の題と見出しを付ける
export function headingChunks({ doc, title, body }: Document, maxChars = 400): Chunk[] {
  return splitSections(body).flatMap(({ section, content }) => {
    const text = content.slice(content.indexOf('\n') + 1).trim() // 見出しの行を除いた本文
    return splitSentences(text, maxChars).map((piece) => ({
      doc,
      section,
      content: `# ${title}\n## ${section}\n\n${piece}`,
    }))
  })
}

// 親子チャンク。content（子）で検索して、parent（節全体）を渡す
export type ChildChunk = Chunk & { parent: string }

export function childChunks(document: Document, childChars = 100): ChildChunk[] {
  return splitSections(document.body).flatMap(({ section, content }) => {
    const header = `# ${document.title}\n## ${section}\n\n`
    const text = content.slice(content.indexOf('\n') + 1).trim()
    return splitSentences(text, childChars).map((piece) => ({
      doc: document.doc,
      section,
      content: header + piece,
      parent: header + text,
    }))
  })
}
