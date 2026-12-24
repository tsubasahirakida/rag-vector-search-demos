import { join } from 'node:path'
import { env, pipeline, type FeatureExtractionPipeline } from '@huggingface/transformers'

// モデルのファイルは、リポジトリ直下の .cache/models に保存する（初回だけダウンロードする）
env.cacheDir = join(import.meta.dirname, '..', '.cache', 'models')

export type EmbeddingModel = {
  name: string
  dtype: 'q8' | 'fp32'
  dimensions: number
  queryPrefix: string
  passagePrefix: string
}

export const E5_SMALL: EmbeddingModel = {
  name: 'Xenova/multilingual-e5-small',
  dtype: 'q8',
  dimensions: 384,
  queryPrefix: 'query: ',
  passagePrefix: 'passage: ',
}

const extractors = new Map<string, Promise<FeatureExtractionPipeline>>()

export function loadExtractor(
  model: EmbeddingModel = E5_SMALL,
): Promise<FeatureExtractionPipeline> {
  const key = `${model.name}:${model.dtype}`
  let extractor = extractors.get(key)
  if (!extractor) {
    extractor = pipeline('feature-extraction', model.name, { dtype: model.dtype })
    extractors.set(key, extractor)
  }
  return extractor
}

// 1件ずつ埋め込む。q8 のモデルは、まとめて渡すと組み合わせによって値がわずかに変わるため
async function embed(text: string, model: EmbeddingModel): Promise<number[]> {
  const extractor = await loadExtractor(model)
  const output = await extractor(text, { pooling: 'mean', normalize: true })
  return Array.from(output.data as Float32Array)
}

export function embedQuery(text: string, model: EmbeddingModel = E5_SMALL): Promise<number[]> {
  return embed(model.queryPrefix + text, model)
}

export async function embedPassages(
  texts: string[],
  model: EmbeddingModel = E5_SMALL,
): Promise<number[][]> {
  const vectors: number[][] = []
  for (const text of texts) {
    vectors.push(await embed(model.passagePrefix + text, model))
  }
  return vectors
}

// 渡した文字列がそのまま何トークンになるか（特殊トークン込み。接頭辞は足さない）
export async function countTokens(text: string, model: EmbeddingModel = E5_SMALL): Promise<number> {
  const extractor = await loadExtractor(model)
  return extractor.tokenizer.encode(text).length
}
