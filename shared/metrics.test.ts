import { describe, expect, it } from 'vitest'
import { hitAtK, isRelevant, mean, recallAtK, reciprocalRank } from './metrics.ts'

describe('metrics', () => {
  it('hitAtK は上位 k 件に正解があれば 1', () => {
    expect(hitAtK([false, false, true], 3)).toBe(1)
    expect(hitAtK([false, false, true], 2)).toBe(0)
  })

  it('reciprocalRank は最初の正解の順位の逆数', () => {
    expect(reciprocalRank([false, true, true], 10)).toBe(0.5)
    expect(reciprocalRank([false, false, true], 2)).toBe(0)
  })

  it('recallAtK は正解のうち取れた割合', () => {
    expect(recallAtK(['a', 'x', 'b'], new Set(['a', 'b', 'c']), 3)).toBeCloseTo(2 / 3)
    expect(recallAtK(['a', 'a'], new Set(['a', 'b']), 2)).toBe(0.5)
    expect(recallAtK(['a'], new Set(), 1)).toBe(0)
  })

  it('mean は平均。空なら 0', () => {
    expect(mean([1, 0, 0.5])).toBe(0.5)
    expect(mean([])).toBe(0)
  })

  it('isRelevant は同じ文書で根拠の文字列を含むときだけ正解', () => {
    const question = { doc: 'a.md', evidence: '10日' }
    expect(isRelevant({ doc: 'a.md', content: '付与は10日です' }, question)).toBe(true)
    expect(isRelevant({ doc: 'b.md', content: '付与は10日です' }, question)).toBe(false)
    expect(isRelevant({ doc: 'a.md', content: '付与は5日です' }, question)).toBe(false)
    expect(isRelevant({ doc: 'a.md', content: '10日' }, {})).toBe(false)
  })
})
