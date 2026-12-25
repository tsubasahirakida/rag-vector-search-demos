// 段落を multilingual-e5-small で埋め込み、Float32 のバイナリに書く
// data/base.f32    : DB に入れる段落（passage: を付ける）
// data/queries.f32 : 質問に使う段落（query: を付ける。DB には入れない）
// 速くするために、長さの近い段落をまとめてモデルに渡す。q8 のモデルは
// まとめて渡すと値がわずかに変わるが、ここで測るのはインデックスの性質なので問題にしない
import {
  appendFileSync,
  existsSync,
  readFileSync,
  statSync,
  truncateSync,
  writeFileSync,
} from 'node:fs'
import { join } from 'node:path'
import { E5_SMALL, loadExtractor } from '../shared/embed.ts'

const dir = join(import.meta.dirname, 'data')
const DIM = E5_SMALL.dimensions
const BATCH = 32
const QUERIES = Number(process.env.QUERIES ?? 200)

const texts = readFileSync(join(dir, 'passages.jsonl'), 'utf8')
  .trim()
  .split('\n')
  .map((line) => (JSON.parse(line) as { text: string }).text)

const extractor = await loadExtractor()

async function embedAll(inputs: string[], path: string): Promise<void> {
  // CHUNK 件ごとに追記するので、途中で止めても続きから再開できる
  const CHUNK = 2000
  if (!existsSync(path)) writeFileSync(path, '')
  // 件数を減らして実行し直したときは、余りを切り捨てる
  if (statSync(path).size > inputs.length * DIM * 4) truncateSync(path, inputs.length * DIM * 4)
  let done = statSync(path).size / (DIM * 4)
  const started = Date.now()
  const first = done
  while (done < inputs.length) {
    const part = inputs.slice(done, done + CHUNK)
    const order = part.map((_, i) => i).sort((a, b) => part[a]!.length - part[b]!.length)
    const out = new Float32Array(part.length * DIM)
    for (let i = 0; i < order.length; i += BATCH) {
      const ids = order.slice(i, i + BATCH)
      const result = await extractor(
        ids.map((id) => part[id]!),
        { pooling: 'mean', normalize: true },
      )
      const data = result.data as Float32Array
      ids.forEach((id, j) => out.set(data.subarray(j * DIM, (j + 1) * DIM), id * DIM))
    }
    appendFileSync(path, Buffer.from(out.buffer))
    done += part.length
    const rate = (done - first) / ((Date.now() - started) / 1000)
    console.log(`${done} / ${inputs.length} 件（${rate.toFixed(0)} 件/秒）`)
  }
}

// 末尾の QUERIES 件を質問にする
const base = texts.slice(0, texts.length - QUERIES).map((t) => E5_SMALL.passagePrefix + t)
const queries = texts.slice(texts.length - QUERIES).map((t) => E5_SMALL.queryPrefix + t)

await embedAll(queries, join(dir, 'queries.f32'))
await embedAll(base, join(dir, 'base.f32'))
