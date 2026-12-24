import { describe, expect, it } from 'vitest'
import { breakEvenHitRate, cachedCost, PRICE, toolLoopInputTokens, usd } from './pricing.ts'

describe('費用の計算', () => {
  it('100万トークンは単価と同じ金額になる', () => {
    expect(usd(1_000_000, PRICE.input)).toBe(2)
  })

  it('損益分岐のヒット率では、キャッシュなしと同じ金額になる', () => {
    const rate = breakEvenHitRate(PRICE.cacheWrite5m)
    expect(cachedCost(50_000, 0, rate, PRICE.cacheWrite5m)).toBeCloseTo(usd(50_000, PRICE.input))
  })

  it('検索2回なら、呼び出し3回ぶんを足す', () => {
    // 100 + (100 + 10) + (100 + 20)
    expect(toolLoopInputTokens(100, 10, 2)).toBe(330)
  })
})
