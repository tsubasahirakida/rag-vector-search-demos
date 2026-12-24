import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { loadQuestions } from '../shared/corpus.ts'
import { pool } from './database.ts'
import { evaluate, KS, summarize, type Result } from './evaluate.ts'
import { searchChunks } from './search-chunks.ts'

const results = await evaluate(loadQuestions(), (question, k) => searchChunks(pool, question, k))
await pool.end()

const groups: [string, Result[]][] = [
  ['全体', results],
  ...(['paraphrase', 'keyword', 'conditional'] as const).map((type): [string, Result[]] => [
    type,
    results.filter((r) => r.type === type),
  ]),
]

console.table(
  Object.fromEntries(
    groups.map(([name, group]) => {
      const { questions, hit, mrr10 } = summarize(group)
      const hits = Object.fromEntries(KS.map((k) => [`Hit@${k}`, hit[k]!.toFixed(3)]))
      return [name, { 問: questions, ...hits, 'MRR@10': mrr10.toFixed(3) }]
    }),
  ),
)

const misses = results.filter((r) => r.rank === null || r.rank > 5)
console.log(`\n上位5件に正解がなかった質問: ${misses.length}`)
for (const { id, question, rank, top } of misses) {
  console.log(`  ${id}（正解は ${rank ? `${rank} 位` : '20 位より下'}）${question}`)
  console.log(`      1位: ${top[0]}`)
}

// 後で比べられるように、質問ごとの順位まで保存する
const dir = join(import.meta.dirname, 'results')
mkdirSync(dir, { recursive: true })
const byType = Object.fromEntries(groups.map(([name, group]) => [name, summarize(group)]))
writeFileSync(
  join(dir, 'baseline.json'),
  JSON.stringify(
    {
      model: 'Xenova/multilingual-e5-small',
      chunking: '## の見出しごと',
      summary: byType,
      results,
    },
    null,
    2,
  ) + '\n',
)
console.log('\nresults/baseline.json に保存しました')
