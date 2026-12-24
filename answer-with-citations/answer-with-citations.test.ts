import type Anthropic from '@anthropic-ai/sdk'
import { describe, expect, it } from 'vitest'
import { citesEvidence, isNotFound } from './checks.ts'
import { renderAnswer } from './citations.ts'
import { splitBlocks, toSearchResult } from './request.ts'

describe('splitBlocks', () => {
  it('段落に分け、見出しの行を外す', () => {
    expect(splitBlocks('## 見出し\n\n一段落目\n\n| a |\n| - |\n\n二段落目')).toEqual([
      '一段落目',
      '| a |\n| - |',
      '二段落目',
    ])
  })

  it('見出しの直後に空行がなくても、最初の段落は残る', () => {
    expect(splitBlocks('## 見出し\n一段落目\n\n二段落目')).toEqual(['一段落目', '二段落目'])
  })
})

describe('toSearchResult', () => {
  it('出どころと出典の設定を付ける', () => {
    const block = toSearchResult({ doc: 'a.md', section: '節', content: '## 節\n\n本文' })
    expect(block.source).toBe('handbook/a.md#節')
    expect(block.citations).toEqual({ enabled: true })
  })
})

// 応答の形を手で作って、変換だけを確かめる。モデルの出力ではない
const citation = (index: number, citedText: string): Anthropic.CitationsSearchResultLocation => ({
  type: 'search_result_location',
  source: 'handbook/a.md#節',
  title: 'a.md > 節',
  cited_text: citedText,
  search_result_index: index,
  start_block_index: 0,
  end_block_index: 1,
})

describe('renderAnswer', () => {
  it('同じ範囲の引用は同じ番号にする', () => {
    const { text, plainText, footnotes } = renderAnswer([
      { type: 'text', text: 'あ', citations: [citation(0, '根拠の文')] },
      { type: 'text', text: 'い', citations: [citation(0, '根拠の文')] },
      { type: 'text', text: 'う', citations: null },
    ])
    expect(text).toBe('あ[1]い[1]う')
    expect(plainText).toBe('あいう')
    expect(footnotes).toHaveLength(1)
    expect(citesEvidence(footnotes, { doc: 'a.md', evidence: '根拠' })).toBe(true)
    expect(citesEvidence(footnotes, { doc: 'b.md', evidence: '根拠' })).toBe(false)
  })
})

describe('isNotFound', () => {
  it('決まった言い方で始まるかを見る', () => {
    expect(isNotFound('\n資料には見つかりませんでした。')).toBe(true)
    expect(isNotFound('10日です')).toBe(false)
  })
})
