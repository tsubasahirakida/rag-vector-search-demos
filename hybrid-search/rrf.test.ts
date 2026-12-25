import { describe, expect, it } from 'vitest'
import { rrf } from './rrf.ts'

describe('rrf', () => {
  it('両方の順位表にある文書は、片方の1位より上になる', () => {
    const result = rrf([{ ids: ['a', 'b'] }, { ids: ['c', 'b'] }])
    expect(result[0]!.id).toBe('b')
    expect(result[0]!.score).toBeCloseTo(2 / 62)
  })

  it('同じ点のときは、先に渡した順位表の文書が上になる', () => {
    expect(rrf([{ ids: ['a'] }, { ids: ['b'] }]).map((r) => r.id)).toEqual(['a', 'b'])
  })

  it('重みをかけると、その順位表の点が大きくなる', () => {
    const result = rrf([{ ids: ['a'] }, { ids: ['b'], weight: 2 }])
    expect(result[0]!.id).toBe('b')
  })
})
