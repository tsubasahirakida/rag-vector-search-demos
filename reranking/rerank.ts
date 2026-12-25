// クロスエンコーダーのリランカーを Transformers.js で動かす
import { join } from 'node:path'
import { AutoModelForSequenceClassification, AutoTokenizer, env } from '@huggingface/transformers'

env.cacheDir = join(import.meta.dirname, '..', '.cache', 'models')

export type RerankerModel = { name: string; dtype: 'fp32' | 'q8' }

// 著者の hotchpotch 氏が ONNX を配布している日本語の小型リランカー（MIT）
export const JA_XSMALL: RerankerModel = {
  name: 'hotchpotch/japanese-reranker-xsmall-v2',
  dtype: 'fp32',
}

// BAAI/bge-reranker-v2-m3（多言語、Apache-2.0）の、onnx-community による ONNX 変換
export const BGE_M3: RerankerModel = {
  name: 'onnx-community/bge-reranker-v2-m3-ONNX',
  dtype: 'q8',
}

export async function loadReranker({ name, dtype }: RerankerModel) {
  const tokenizer = await AutoTokenizer.from_pretrained(name)
  const model = await AutoModelForSequenceClassification.from_pretrained(name, { dtype })

  // 質問と文章の組を1つずつモデルに通して、点（大きいほど関連が強い）を返す
  async function score(question: string, passage: string): Promise<number> {
    const inputs = tokenizer(question, { text_pair: passage, truncation: true, max_length: 512 })
    const { logits } = await model(inputs)
    return (logits.data as Float32Array)[0]!
  }

  return async function rerank<T extends { content: string }>(
    question: string,
    hits: T[],
    toPassage: (hit: T) => string = (hit) => hit.content,
  ): Promise<(T & { rerankScore: number })[]> {
    const scored = []
    for (const hit of hits) {
      scored.push({ ...hit, rerankScore: await score(question, toPassage(hit)) })
    }
    return scored.sort((a, b) => b.rerankScore - a.rerankScore)
  }
}

export type Reranker = Awaited<ReturnType<typeof loadReranker>>
