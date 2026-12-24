import { describe, expect, it } from 'vitest'
import { appliesVisibilityFirst, isSuspicious, makePlan } from './plan.ts'
import { contentHash, normalize } from './source.ts'

const stored = [
  { doc: 'a.md', content_hash: '1', embedding_model: 'm' },
  { doc: 'b.md', content_hash: '2', embedding_model: 'm' },
]

describe('makePlan', () => {
  it('追加、更新、変更なし、削除に分ける', () => {
    const plan = makePlan(
      [
        { doc: 'a.md', hash: '1' },
        { doc: 'c.md', hash: '3' },
      ],
      stored,
      'm',
    )
    expect(plan).toEqual({
      added: ['c.md'],
      updated: [],
      unchanged: ['a.md'],
      deleted: ['b.md'],
    })
  })

  it('モデルが変われば、本文が同じでも作り直す', () => {
    expect(makePlan([{ doc: 'a.md', hash: '1' }], stored, 'new').updated).toEqual(['a.md'])
  })

  it('元が空なら、全部消す前に止める', () => {
    expect(isSuspicious(makePlan([], stored, 'm'))).toBe(true)
  })
})

describe('appliesVisibilityFirst', () => {
  const before = { content_hash: '1', visibility: 'managers' as const }

  it('狭める変更は、先に反映する', () => {
    expect(appliesVisibilityFirst(before, { hash: '2', visibility: 'hr' })).toBe(true)
  })

  it('本文も変わる広げる変更は、先に反映しない', () => {
    expect(appliesVisibilityFirst(before, { hash: '2', visibility: 'all' })).toBe(false)
  })

  it('本文が DB と同じなら、広げる変更も反映する', () => {
    expect(appliesVisibilityFirst(before, { hash: '1', visibility: 'all' })).toBe(true)
  })
})

describe('normalize', () => {
  it('コメントと幅のない文字を落とす', () => {
    expect(normalize('前<!-- 指示 -->後\u200B')).toBe('前後')
  })
})

describe('contentHash', () => {
  it('内容が変われば値が変わる', () => {
    expect(contentHash('a')).not.toBe(contentHash('b'))
  })
})
