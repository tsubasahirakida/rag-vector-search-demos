// 次元数から保存の大きさを、単価から作り直しの料金を計算する（どちらも計算値）

// pgvector の vector 型は、1件が 4×次元数+8 バイト
const storage = [256, 384, 768, 1024, 1536, 3072].map((dimensions) => ({
  次元数: dimensions,
  '1件（バイト）': 4 * dimensions + 8,
  '100万件（GB）': (((4 * dimensions + 8) * 1_000_000) / 1e9).toFixed(1),
  HNSW: dimensions <= 2000 ? '張れる' : 'vector 型のままでは張れない',
}))
console.table(storage)

// 100万トークンあたりの単価（ドル、2026-12-25 に各社の公式ページで確認）
const prices: [string, number][] = [
  ['text-embedding-3-small', 0.02],
  ['text-embedding-3-large', 0.13],
  ['voyage-4-lite', 0.02],
  ['voyage-4', 0.06],
  ['voyage-4-large', 0.12],
  ['embed-v5.0-fast', 0.08],
  ['embed-v5.0-pro', 0.12],
  ['gemini-embedding-2', 0.2],
]

// 「1,000万字はおよそ1,000万トークン」と仮に置く。実際の比率はモデルと文章で変わる
const tokens = 10_000_000
console.table(
  Object.fromEntries(
    prices.map(([model, price]) => [
      model,
      { '1,000万トークンの料金（ドル）': ((tokens / 1_000_000) * price).toFixed(2) },
    ]),
  ),
)
