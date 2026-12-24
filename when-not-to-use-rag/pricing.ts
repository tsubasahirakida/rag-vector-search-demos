// Claude Sonnet 5.6 の料金（USD / 100万トークン）。2026-12-25 に公式の料金ページで確認した値
// https://platform.claude.com/docs/en/about-claude/pricing
export const PRICE = {
  input: 2,
  cacheWrite5m: 2.5,
  cacheWrite1h: 4,
  cacheRead: 0.1,
  output: 10,
}

// ツールを渡すと、API が呼び出しのたびに足すシステムプロンプトの量（Sonnet 5.6、tool_choice が auto）
export const TOOL_USE_SYSTEM_TOKENS = 285

export function usd(tokens: number, pricePerMillion: number): number {
  return (tokens * pricePerMillion) / 1_000_000
}

// 固定部分（資料）をキャッシュするときの、1質問あたりの入力の費用。
// hitRate はキャッシュから読めた質問の割合。外れた質問は書き込みになる
export function cachedCost(
  fixedTokens: number,
  variableTokens: number,
  hitRate: number,
  writePrice: number,
): number {
  const fixed =
    hitRate * usd(fixedTokens, PRICE.cacheRead) + (1 - hitRate) * usd(fixedTokens, writePrice)
  return fixed + usd(variableTokens, PRICE.input)
}

// キャッシュしないときと費用が同じになるヒット率。これを超えればキャッシュが得
export function breakEvenHitRate(writePrice: number): number {
  return (writePrice - PRICE.input) / (writePrice - PRICE.cacheRead)
}

// 検索をツールにしたときの入力トークンの合計。
// 毎回の呼び出しで、それまでの検索結果をすべて送り直す
export function toolLoopInputTokens(
  baseTokens: number,
  resultTokens: number,
  searches: number,
): number {
  let total = 0
  for (let call = 0; call <= searches; call++) total += baseTokens + call * resultTokens
  return total
}
