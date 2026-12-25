import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { loadQuestions } from '../shared/corpus.ts'
import { sectionChunks, titledChunks } from './chunks.ts'
import { pool, replaceChunks, searchChunks, type Chunk } from './database.ts'
import { evaluate, summarize, type Result } from './evaluate.ts'
import { EMBEDDERS, type Embedder } from './models.ts'

const questions = loadQuestions()
const EXAMPLE = { question: 'KX-200 の黒トナーの型番', doc: 'kx-200.md', evidence: 'TN-20K' }

type Run = {
  model: string
  results: Result[]
  example: number | null
  columnBytes: number
  tableSize: string
  top1: { min: number; max: number }
  unanswerableTop1: { min: number; max: number }
}

async function run(embedder: Embedder, chunks: Chunk[]): Promise<Run> {
  await replaceChunks(embedder, chunks, await embedder.passages(chunks.map((c) => c.content)))

  const top1 = { answerable: [] as number[], unanswerable: [] as number[] }
  for (const q of questions) {
    const [first] = await searchChunks(embedder, q.question, 1)
    top1[q.type === 'unanswerable' ? 'unanswerable' : 'answerable'].push(first!.similarity)
  }
  const range = (v: number[]) => ({ min: Math.min(...v), max: Math.max(...v) })

  const hits = await searchChunks(embedder, EXAMPLE.question, 20)
  const example = hits.findIndex(
    (h) => h.doc === EXAMPLE.doc && h.content.includes(EXAMPLE.evidence),
  )

  const { rows } = await pool.query(`
    SELECT max(pg_column_size(embedding)) AS bytes,
           pg_size_pretty(pg_total_relation_size('${embedder.table}')) AS size
    FROM ${embedder.table}`)

  return {
    model: embedder.key,
    results: await evaluate(questions, (question, k) => searchChunks(embedder, question, k)),
    example: example === -1 ? null : example + 1,
    columnBytes: rows[0].bytes,
    tableSize: rows[0].size,
    top1: range(top1.answerable),
    unanswerableTop1: range(top1.unanswerable),
  }
}

function printScores(title: string, runs: Run[]) {
  console.log(`\n${title}`)
  console.table(
    Object.fromEntries(
      runs.map((r) => {
        const { hit, mrr10 } = summarize(r.results)
        return [
          r.model,
          {
            'Hit@1': hit[1]!.toFixed(3),
            'Hit@3': hit[3]!.toFixed(3),
            'Hit@5': hit[5]!.toFixed(3),
            'Hit@10': hit[10]!.toFixed(3),
            'MRR@10': mrr10.toFixed(3),
            'KX-200トナー': r.example ?? '-',
          },
        ]
      }),
    ),
  )
  for (const type of ['paraphrase', 'keyword', 'conditional'] as const) {
    console.log(`type: ${type}（Hit@1 / Hit@5 / MRR@10）`)
    for (const r of runs) {
      const { hit, mrr10 } = summarize(r.results.filter((x) => x.type === type))
      console.log(
        `  ${r.model.padEnd(18)} ${hit[1]!.toFixed(3)} / ${hit[5]!.toFixed(3)} / ${mrr10.toFixed(3)}`,
      )
    }
  }
  console.log('上位5件に正解がなかった質問（かっこは順位。- は上位20件にない）')
  for (const r of runs) {
    const misses = r.results.filter((x) => x.rank === null || x.rank > 5)
    console.log(
      `  ${r.model.padEnd(18)} ${misses.map((x) => `${x.id}(${x.rank ?? '-'})`).join(' ')}`,
    )
  }
}

const all: Record<string, Run[]> = {}
for (const [label, chunks] of [
  ['見出しごと', sectionChunks()],
  ['見出しごと + 文書の題', titledChunks()],
] as const) {
  all[label] = []
  for (const embedder of EMBEDDERS) {
    console.log(`測っています: ${label} / ${embedder.key}`)
    all[label]!.push(await run(embedder, [...chunks]))
  }
}
await pool.end()

for (const [label, runs] of Object.entries(all)) printScores(`チャンク: ${label}`, runs)

console.log('\n保存の大きさと、1位の類似度（見出しごと）')
console.table(
  Object.fromEntries(
    all['見出しごと']!.map((r) => [
      r.model,
      {
        '1件のバイト数': r.columnBytes,
        表の大きさ: r.tableSize,
        '1位の類似度（答えあり）': `${r.top1.min.toFixed(3)}〜${r.top1.max.toFixed(3)}`,
        '1位の類似度（答えなし）': `${r.unanswerableTop1.min.toFixed(3)}〜${r.unanswerableTop1.max.toFixed(3)}`,
      },
    ]),
  ),
)

const dir = join(import.meta.dirname, 'results')
mkdirSync(dir, { recursive: true })
writeFileSync(join(dir, 'compare.json'), JSON.stringify(all, null, 2) + '\n')
console.log('\nresults/compare.json に保存しました')
