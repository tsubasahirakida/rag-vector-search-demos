import { describe, expect, it } from 'vitest'
import { fuse } from './rrf.ts'

describe('fuse', () => {
  it('両方の上位にあるものが先になる', () => {
    expect(
      fuse(
        [
          ['a', 'b', 'c'],
          ['b', 'd', 'a'],
        ],
        (x) => x,
      ),
    ).toEqual(['b', 'a', 'd', 'c'])
  })
})
