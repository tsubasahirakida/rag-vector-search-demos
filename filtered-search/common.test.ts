import { describe, expect, it } from 'vitest'
import { summarize } from './common.ts'

describe('summarize', () => {
  it('返った件数と再現率の平均を出す', () => {
    expect(
      summarize(
        [
          [1, 2],
          [3, 4],
        ],
        [[1], [3, 4]],
      ),
    ).toEqual({ count: 1.5, recall: 0.75 })
  })
})
