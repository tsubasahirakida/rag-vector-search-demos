// 日本語版 Wikipedia の段落を取得して data/passages.jsonl に書く
// データ: https://huggingface.co/datasets/wikimedia/wikipedia (20231101.ja)
// ライセンス: データセットのページの表記は CC BY-SA 3.0 と GFDL。Wikipedia は2023年6月に
// CC BY-SA 4.0 へ移行したので、その後の編集は 4.0。本文を転載・再配布するときは、元の記事への
// リンクとライセンスを示す。本文はリポジトリに入れない（data/ は .gitignore）
import { createWriteStream, existsSync } from 'node:fs'
import { mkdir, rename, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { pipeline } from 'node:stream/promises'
import { Readable } from 'node:stream'
import { asyncBufferFromFile, parquetReadObjects } from 'hyparquet'

// 約 176 MB の分割ファイル1つ（全15分割の最後）
const SHARD = '20231101.ja/train-00014-of-00015.parquet'
const URL_BASE = 'https://huggingface.co/datasets/wikimedia/wikipedia/resolve/main/'

const PASSAGES = Number(process.env.PASSAGES ?? 30_000)
const QUERIES = Number(process.env.QUERIES ?? 200)
const COUNT = PASSAGES + QUERIES
const MIN_CHARS = 60
const MAX_CHARS = 200
// 1記事から取る段落の上限（長い記事に偏らないようにする）
const MAX_PER_ARTICLE = 5

const dir = join(import.meta.dirname, 'data')
await mkdir(dir, { recursive: true })

const parquet = join(dir, 'wikipedia-ja.parquet')
if (!existsSync(parquet)) {
  console.log('ダウンロードします（約 176 MB）')
  const response = await fetch(URL_BASE + SHARD)
  if (!response.ok || !response.body) throw new Error(`取得に失敗しました: ${response.status}`)
  const body = response.body as import('node:stream/web').ReadableStream
  await pipeline(Readable.fromWeb(body), createWriteStream(parquet + '.part'))
  await rename(parquet + '.part', parquet)
}

const file = await asyncBufferFromFile(parquet)
const lines: string[] = []
const seen = new Set<string>()
// 2,000 記事ずつ読む（全部を一度にメモリに載せない）
for (let rowStart = 0; seen.size < COUNT; rowStart += 2000) {
  const rows = await parquetReadObjects({
    file,
    columns: ['title', 'text'],
    rowStart,
    rowEnd: rowStart + 2000,
  })
  if (rows.length === 0) break
  for (const row of rows as { title: string; text: string }[]) {
    let taken = 0
    for (const line of row.text.split('\n')) {
      if (seen.size >= COUNT || taken >= MAX_PER_ARTICLE) break
      const text = line.trim()
      const length = [...text].length
      if (length < MIN_CHARS || length > MAX_CHARS || !text.endsWith('。')) continue
      if (seen.has(text)) continue
      seen.add(text)
      lines.push(JSON.stringify({ title: row.title, text }))
      taken++
    }
  }
  console.log(`${rowStart + rows.length} 記事を読んで ${seen.size} 段落`)
}

await writeFile(join(dir, 'passages.jsonl'), lines.join('\n') + '\n')
console.log(`data/passages.jsonl に ${lines.length} 段落を書きました`)
