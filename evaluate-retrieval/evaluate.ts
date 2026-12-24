import type { Question } from '../shared/corpus.ts'
import { hitAtK, isRelevant, mean, reciprocalRank } from '../shared/metrics.ts'

export const KS = [1, 3, 5, 10, 20] as const

export type Chunk = { doc: string; section: string; content: string; similarity: number }

export type Result = {
  id: string
  type: Question['type']
  question: string
  rank: number | null // 最初の正解の順位。上位 20 件になければ null
  top: string[] // 上位5件の出どころ
}

// 検索の関数を受け取って、質問ごとの結果を作る。検索の中身を替えても、ここは変えない
export async function evaluate(
  questions: Question[],
  search: (question: string, k: number) => Promise<Chunk[]>,
): Promise<Result[]> {
  const results: Result[] = []
  // 文書に答えがない質問は、検索の当たり外れを決められないので除く
  for (const q of questions.filter((q) => q.type !== 'unanswerable')) {
    const hits = await search(q.question, Math.max(...KS))
    const index = hits.findIndex((hit) => isRelevant(hit, q))
    results.push({
      id: q.id,
      type: q.type,
      question: q.question,
      rank: index === -1 ? null : index + 1,
      top: hits.slice(0, 5).map((h) => `${h.doc} > ${h.section}`),
    })
  }
  return results
}

export function summarize(results: Result[]) {
  // shared の関数に渡せるように、順位を「正解かどうか」の配列に戻す
  const relevance = results.map(({ rank }) =>
    Array.from({ length: Math.max(...KS) }, (_, i) => i + 1 === rank),
  )
  return {
    questions: results.length,
    hit: Object.fromEntries(KS.map((k) => [k, mean(relevance.map((r) => hitAtK(r, k)))])),
    mrr10: mean(relevance.map((r) => reciprocalRank(r, 10))),
  }
}
