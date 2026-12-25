// 固定400字の切れ目の位置だけをずらして測り直す。成績がどれだけ偶然に左右されるかを見る
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { loadDocuments, loadQuestions, type Document } from '../shared/corpus.ts'
import { isRelevant } from '../shared/metrics.ts'
import { fixedChunks, type Chunk } from './chunker.ts'
import { pool, replaceChunks, searchChunks } from './database.ts'
import { evaluate, summarize } from './evaluate.ts'

const SIZE = 400
const OVERLAP = Number(process.argv[2] ?? 0) // 例: node offsets.ts 100

// 最初の1チャンクだけを offset 字にして、以降の切れ目をまとめてずらす
function shiftedChunks(document: Document, offset: number): Chunk[] {
  if (offset === 0) return fixedChunks(document, SIZE, OVERLAP)
  const { doc, body } = document
  return [
    { doc, section: '', content: body.slice(0, offset) },
    ...fixedChunks({ ...document, body: body.slice(offset) }, SIZE, OVERLAP),
  ]
}

const documents = loadDocuments()
const questions = loadQuestions()
const rows: Record<string, Record<string, string | number>> = {}

for (let offset = 0; offset < SIZE - OVERLAP; offset += 50) {
  const chunks = documents.flatMap((d) => shiftedChunks(d, offset))
  await replaceChunks(chunks)
  const results = await evaluate(questions, searchChunks)
  const { hit, mrr10 } = summarize(results)
  // 切れ目が根拠の文字列に当たり、どのチャンクも正解にならない質問
  const cut = questions.filter(
    (q) => q.type !== 'unanswerable' && !chunks.some((c) => isRelevant(c, q)),
  )
  rows[`${offset}字ずらす`] = {
    'Hit@1': hit[1]!.toFixed(3),
    'Hit@5': hit[5]!.toFixed(3),
    'MRR@10': mrr10.toFixed(3),
    根拠が切れた問: cut.length,
    p12の順位: results.find((r) => r.id === 'p12')!.rank ?? '-',
    p09の順位: results.find((r) => r.id === 'p09')!.rank ?? '-',
  }
}

await pool.end()
console.table(rows)

const dir = join(import.meta.dirname, 'results')
mkdirSync(dir, { recursive: true })
writeFileSync(join(dir, `offsets-${OVERLAP}.json`), JSON.stringify(rows, null, 2) + '\n')
console.log(`results/offsets-${OVERLAP}.json に保存しました`)
