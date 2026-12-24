// LLM を使わずに、回答を調べる関数
import { NOT_FOUND } from './request.ts'
import type { Footnote } from './citations.ts'

export function isNotFound(text: string): boolean {
  return text.trimStart().startsWith(NOT_FOUND)
}

// 正解の根拠の文字列を含む箇所が、出典に入っているか
export function citesEvidence(
  footnotes: Footnote[],
  question: { doc?: string; evidence?: string },
): boolean {
  const { doc, evidence } = question
  if (!doc || !evidence) return false
  return footnotes.some(
    (note) => note.source.startsWith(`handbook/${doc}#`) && note.citedText.includes(evidence),
  )
}
