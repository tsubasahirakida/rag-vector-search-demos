import { describe, expect, it } from 'vitest'
import { cosine, dot, l2Distance, norm, normalize } from './vector-math.ts'

describe('vector-math', () => {
  it('内積、長さ、コサイン類似度、L2 距離', () => {
    expect(dot([3, 4], [4, 3])).toBe(24)
    expect(norm([3, 4])).toBe(5)
    expect(cosine([3, 4], [4, 3])).toBeCloseTo(0.96)
    expect(l2Distance([3, 4], [6, 8])).toBe(5)
  })

  it('長さを 1 にそろえると、L2 距離の2乗は 2 - 2 × コサイン類似度', () => {
    const a = normalize([3, 4])
    const b = normalize([4, 3])
    expect(norm(a)).toBeCloseTo(1)
    expect(l2Distance(a, b) ** 2).toBeCloseTo(2 - 2 * dot(a, b))
  })
})
