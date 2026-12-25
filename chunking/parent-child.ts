import type { ChildChunk } from './chunker.ts'
import { searchChunks, type Hit } from './database.ts'

// 子を多めに検索して、親に置き換える。同じ親は、最初に出た順位の1回だけ残す
export function searchParents(children: ChildChunk[]) {
  const parentOf = new Map(children.map((child) => [child.content, child.parent]))

  return async (question: string, k: number): Promise<Hit[]> => {
    const hits = await searchChunks(question, k * 10)
    const parents = new Map<string, Hit>()
    for (const hit of hits) {
      const parent = parentOf.get(hit.content)!
      if (!parents.has(parent)) parents.set(parent, { ...hit, content: parent })
    }
    return [...parents.values()].slice(0, k)
  }
}
