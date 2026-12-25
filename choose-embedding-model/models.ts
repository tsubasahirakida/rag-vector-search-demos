import { AutoConfig, AutoModel, AutoTokenizer } from '@huggingface/transformers'
import { E5_SMALL, embedPassages, embedQuery, type EmbeddingModel } from '../shared/embed.ts'

export type Embedder = {
  key: string
  table: string // 次元が違うベクトルは同じ列に入らないので、モデルごとに表を分ける
  name: string
  dtype: string
  dimensions: number
  query: (text: string) => Promise<number[]>
  passages: (texts: string[]) => Promise<number[][]>
}

// トークンごとの出力を平均して使うモデルは、shared/embed.ts にモデルの指定を渡すだけで動く
function meanPooled(key: string, table: string, model: EmbeddingModel): Embedder {
  return {
    key,
    table,
    name: model.name,
    dtype: model.dtype,
    dimensions: model.dimensions,
    query: (text) => embedQuery(text, model),
    passages: (texts) => embedPassages(texts, model),
  }
}

export const RURI_30M: EmbeddingModel = {
  name: 'sirasagi62/ruri-v3-30m-ONNX', // cl-nagoya/ruri-v3-30m を個人が ONNX に変換したもの
  dtype: 'fp32',
  dimensions: 256,
  queryPrefix: '検索クエリ: ',
  passagePrefix: '検索文書: ',
}

const GEMMA_ID = 'onnx-community/embeddinggemma-2-ONNX'

async function loadGemma() {
  // 画像と音声のエンコーダーを読み込まず、テキストの部分だけを使う
  const config = await AutoConfig.from_pretrained(GEMMA_ID)
  Object.assign(config, { vision_config: null, audio_config: null })
  const model = await AutoModel.from_pretrained(GEMMA_ID, { config, dtype: 'q8' })
  const tokenizer = await AutoTokenizer.from_pretrained(GEMMA_ID)
  return { model, tokenizer }
}

let gemma: ReturnType<typeof loadGemma> | undefined

// このモデルは、全体を1本にまとめた sentence_embedding を出力する。1件ずつ埋め込む
async function embedGemma(text: string): Promise<number[]> {
  const { model, tokenizer } = await (gemma ??= loadGemma())
  const { sentence_embedding } = await model(await tokenizer(text, { truncation: true }))
  return Array.from(sentence_embedding.data as Float32Array)
}

export const EMBEDDERS: Embedder[] = [
  meanPooled('e5-small', 'chunks_e5_small', E5_SMALL),
  meanPooled('ruri-v3-30m', 'chunks_ruri_v3_30m', RURI_30M),
  {
    key: 'embeddinggemma-2',
    table: 'chunks_embeddinggemma_2',
    name: GEMMA_ID,
    dtype: 'q8',
    dimensions: 768,
    query: (text) => embedGemma(`task: search result | query: ${text}`),
    passages: async (texts) => {
      const vectors: number[][] = []
      for (const text of texts) vectors.push(await embedGemma(`title: none | text: ${text}`))
      return vectors
    },
  },
]
