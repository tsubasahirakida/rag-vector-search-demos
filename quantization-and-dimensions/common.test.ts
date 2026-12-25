import { describe, expect, it } from 'vitest'
import { topK, truncate } from './common.ts'

describe('truncate', () => {
  it('先頭の次元だけを残して、長さを 1 にする', () => {
    expect(truncate([3, 4, 100], 2)).toEqual([0.6, 0.8])
  })
})

describe('topK', () => {
  it('内積の大きい順に番号を返す', () => {
    expect(
      topK(
        [1, 0],
        [
          [0, 1],
          [1, 0],
          [0.6, 0.8],
        ],
        2,
      ),
    ).toEqual([1, 2])
  })
})
