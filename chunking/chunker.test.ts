import { describe, expect, it } from 'vitest'
import { parseDocument } from '../shared/corpus.ts'
import { childChunks, fixedChunks, headingChunks, splitSentences } from './chunker.ts'

const document = parseDocument(
  'sample.md',
  `---
title: 題
visibility: all
updated: 2026-01-01
---

# 題

## 節A

一つ目の文。二つ目の文。

## 節B

| 列 | 値 |
| --- | --- |
| a | 1 |
`,
)

describe('splitSentences', () => {
  it('文の切れ目で分ける', () => {
    expect(splitSentences('一つ目の文。二つ目の文。', 8)).toEqual(['一つ目の文。', '二つ目の文。'])
  })

  it('表の行の間では分けない', () => {
    const table = '| 列 |\n| --- |\n| a |'
    expect(splitSentences(table, 5)).toEqual([table])
  })
})

describe('fixedChunks', () => {
  it('重なりの分だけ、前のチャンクの末尾が次の先頭になる', () => {
    const [first, second] = fixedChunks(document, 20, 5)
    expect(second!.content.startsWith(first!.content.slice(-5))).toBe(true)
  })
})

describe('headingChunks', () => {
  it('分けた全部のチャンクに、題と見出しを付ける', () => {
    const chunks = headingChunks(document, 8)
    expect(chunks[1]!.content).toBe('# 題\n## 節A\n\n二つ目の文。')
  })
})

describe('childChunks', () => {
  it('親は節の全体になる', () => {
    const [child] = childChunks(document, 8)
    expect(child!.parent).toBe('# 題\n## 節A\n\n一つ目の文。二つ目の文。')
  })
})
