// DB を使わない小さな検索。`##` の節を全部埋め込んで、内積の大きい順に返す
import { loadDocuments, splitSections, type Visibility } from '../shared/corpus.ts'
import { embedPassages, embedQuery } from '../shared/embed.ts'

export type Chunk = {
  doc: string
  section: string
  visibility: Visibility
  content: string
}

export function loadChunks(): Chunk[] {
  return loadDocuments().flatMap(({ doc, visibility, body }) =>
    splitSections(body).map(({ section, content }) => ({ doc, section, visibility, content })),
  )
}

export async function buildSearch(chunks: Chunk[]) {
  const vectors = await embedPassages(chunks.map((chunk) => chunk.content))

  // allowed はアプリが決める。モデルに選ばせない
  return async (query: string, allowed: Visibility[], k = 5): Promise<Chunk[]> => {
    const q = await embedQuery(query)
    return chunks
      .map((chunk, i) => ({
        chunk,
        score: vectors[i]!.reduce((sum, x, j) => sum + x * q[j]!, 0),
      }))
      .filter(({ chunk }) => allowed.includes(chunk.visibility))
      .sort((a, b) => b.score - a.score)
      .slice(0, k)
      .map(({ chunk }) => chunk)
  }
}
