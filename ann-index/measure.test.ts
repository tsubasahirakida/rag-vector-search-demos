import { describe, expect, it } from 'vitest'
import { recall } from './measure.ts'

describe('recall', () => {
  it('厳密な結果のうち取れた割合を平均する', () => {
    expect(
      recall(
        [
          [1, 2, 3, 4],
          [5, 6],
        ],
        [
          [4, 3, 9, 8],
          [5, 6],
        ],
      ),
    ).toBe(0.75)
  })
})
