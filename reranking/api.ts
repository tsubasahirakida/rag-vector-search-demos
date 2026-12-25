// API のリランカー。この本の環境にはキーがないので、実行していない（型の検査だけ）
export type Ranked = { index: number; score: number }

async function post<T>(url: string, apiKey: string, body: object): Promise<T> {
  const response = await fetch(url, {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!response.ok) throw new Error(`${url}: ${response.status} ${await response.text()}`)
  return (await response.json()) as T
}

// index は documents の中の位置。点の高い順に返る
export async function rerankWithVoyage(query: string, documents: string[]): Promise<Ranked[]> {
  const { data } = await post<{ data: { index: number; relevance_score: number }[] }>(
    'https://api.voyageai.com/v1/rerank',
    process.env.VOYAGE_API_KEY!,
    { model: 'rerank-3', query, documents, top_k: 5 },
  )
  return data.map(({ index, relevance_score }) => ({ index, score: relevance_score }))
}

export async function rerankWithCohere(query: string, documents: string[]): Promise<Ranked[]> {
  const { results } = await post<{ results: { index: number; relevance_score: number }[] }>(
    'https://api.cohere.com/v2/rerank',
    process.env.CO_API_KEY!,
    { model: 'rerank-v5.0-pro', query, documents, top_n: 5 },
  )
  return results.map(({ index, relevance_score }) => ({ index, score: relevance_score }))
}
