import { describe, expect, it } from 'vitest'
import { buildPrompt } from './prompt.ts'

describe('buildPrompt', () => {
  const { user } = buildPrompt('質問です', [
    { doc: 'a.md', section: '節A', content: '本文A' },
    { doc: 'b.md', section: '節B', content: '本文B' },
  ])

  it('資料に番号と出どころを付ける', () => {
    expect(user).toContain('<document index="1">\n<source>a.md > 節A</source>')
    expect(user).toContain('<document index="2">\n<source>b.md > 節B</source>')
  })

  it('資料を先に、質問を最後に置く', () => {
    expect(user.indexOf('本文B')).toBeLessThan(user.indexOf('<question>'))
    expect(user.endsWith('<question>質問です</question>')).toBe(true)
  })
})
