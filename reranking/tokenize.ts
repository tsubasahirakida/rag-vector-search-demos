// アプリ側で、日本語の文を語に分ける。Node.js に入っている Intl.Segmenter（ICU の辞書）を使う
const segmenter = new Intl.Segmenter('ja', { granularity: 'word' })

export function tokenize(text: string): string[] {
  const tokens: string[] = []
  // 全角の英数字をそろえて小文字にする
  const normalized = text.normalize('NFKC').toLowerCase()
  // 型番やエラーコード（kx-200、e-4012）は、ハイフンで切らずに1語にする
  for (const [i, part] of normalized.split(/([a-z0-9]+(?:-[a-z0-9]+)*)/).entries()) {
    if (i % 2 === 1) {
      tokens.push(part)
      continue
    }
    for (const { segment, isWordLike } of segmenter.segment(part)) {
      // ひらがなだけの語（助詞や語尾）は捨てる
      if (isWordLike && !/^[ぁ-ゖー]+$/.test(segment)) tokens.push(segment)
    }
  }
  return tokens
}

// 語の位置（1始まり）を残した tsvector の文字列を作る。例：'有給':1 '休暇':2,4
// ts_rank は、この位置の数を出現回数として使う
export function toTsvector(tokens: string[]): string {
  const positions = new Map<string, number[]>()
  for (const [i, token] of tokens.entries()) {
    positions.set(token, [...(positions.get(token) ?? []), i + 1])
  }
  return [...positions]
    .map(([token, at]) => {
      const escaped = token.replaceAll('\\', '\\\\').replaceAll("'", "''")
      return `'${escaped}':${at.join(',')}`
    })
    .join(' ')
}
