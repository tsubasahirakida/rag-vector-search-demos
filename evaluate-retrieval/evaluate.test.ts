import { describe, expect, it } from 'vitest'
import { evaluate, summarize } from './evaluate.ts'
import { ndcgAtK, precisionAtK } from './graded-metrics.ts'

const chunk = (doc: string, content: string) => ({ doc, section: 's', content, similarity: 0 })

describe('evaluate', () => {
  it('根拠の文字列を含むチャンクの順位を返し、答えがない質問は除く', async () => {
    const results = await evaluate(
      [
        { id: '1', type: 'keyword', question: 'q', doc: 'a.md', evidence: '根拠' },
        { id: '2', type: 'unanswerable', question: 'q' },
      ],
      async () => [chunk('b.md', '根拠'), chunk('a.md', 'これが根拠です')],
    )
    expect(results.map((r) => r.rank)).toEqual([2])
    expect(summarize(results).hit[1]).toBe(0)
    expect(summarize(results).hit[3]).toBe(1)
    expect(summarize(results).mrr10).toBe(0.5)
  })
})

describe('graded-metrics', () => {
  it('precision@k と nDCG@k', () => {
    expect(precisionAtK([false, true], 5)).toBe(0.2)
    expect(ndcgAtK([true], 1, 5)).toBe(1)
    expect(ndcgAtK([false, true], 2, 5)).toBeCloseTo(0.387, 3)
  })
})
