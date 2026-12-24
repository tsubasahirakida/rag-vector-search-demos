import type Anthropic from '@anthropic-ai/sdk'

export type Footnote = { source: string; title: string; citedText: string }

// text は脚注の番号を付けた本文、plainText は付ける前の本文
export type RenderedAnswer = { text: string; plainText: string; footnotes: Footnote[] }

// 応答の content から、脚注の番号を付けた本文と、脚注の一覧を作る
export function renderAnswer(content: Anthropic.ContentBlock[]): RenderedAnswer {
  const footnotes: Footnote[] = []
  const numbers = new Map<string, number>() // 同じ範囲の引用は同じ番号にする
  let text = '' // 脚注の番号を付けた本文
  let plainText = '' // 付ける前の本文。判定に使う

  for (const block of content) {
    if (block.type !== 'text') continue // 思考のブロックは出さない
    text += block.text
    plainText += block.text

    for (const citation of block.citations ?? []) {
      if (citation.type !== 'search_result_location') continue
      const key = [
        citation.search_result_index,
        citation.start_block_index,
        citation.end_block_index,
      ].join(':')
      let number = numbers.get(key)
      if (number === undefined) {
        number = footnotes.push({
          source: citation.source,
          title: citation.title ?? citation.source,
          citedText: citation.cited_text,
        })
        numbers.set(key, number)
      }
      text += `[${number}]`
    }
  }

  return { text, plainText, footnotes }
}
