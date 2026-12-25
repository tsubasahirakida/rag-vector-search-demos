// 取り込み（全チャンクの埋め込み）と、質問1件の埋め込みにかかる時間を3回測って、中央の値を出す
import { mkdirSync, writeFileSync } from 'node:fs'
import { loadavg } from 'node:os'
import { join } from 'node:path'
import { loadQuestions } from '../shared/corpus.ts'
import { sectionChunks } from './chunks.ts'
import { EMBEDDERS } from './models.ts'

const texts = sectionChunks().map((chunk) => chunk.content)
const questions = loadQuestions().map((q) => q.question)

async function medianSeconds(task: () => Promise<unknown>): Promise<number> {
  const times: number[] = []
  for (let i = 0; i < 3; i++) {
    const start = performance.now()
    await task()
    times.push((performance.now() - start) / 1000)
  }
  return times.sort((a, b) => a - b)[1]!
}

const rows: Record<string, Record<string, string>> = {}
for (const embedder of EMBEDDERS) {
  await embedder.query('準備') // モデルの読み込みは時間に含めない
  const ingest = await medianSeconds(() => embedder.passages(texts))
  const query = await medianSeconds(async () => {
    for (const question of questions) await embedder.query(question)
  })
  rows[embedder.key] = {
    [`${texts.length}件の埋め込み（秒）`]: ingest.toFixed(1),
    '質問1件（ミリ秒）': ((query / questions.length) * 1000).toFixed(1),
  }
}
console.table(rows)

// 測ったときの負荷（ロードアベレージ）も残す
const dir = join(import.meta.dirname, 'results')
mkdirSync(dir, { recursive: true })
writeFileSync(join(dir, 'time.json'), JSON.stringify({ loadavg: loadavg(), rows }, null, 2) + '\n')
console.log('results/time.json に保存しました')
