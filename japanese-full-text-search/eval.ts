import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { loadQuestions } from '../shared/corpus.ts'
import { pool } from './database.ts'
import { evaluate, KS, summarize, TYPES, type Result } from './evaluate.ts'
import { createSearches } from './full-text.ts'

const questions = loadQuestions()
const all: Record<string, Result[]> = {}
for (const [name, search] of Object.entries(await createSearches(pool))) {
  all[name] = await evaluate(questions, search)
}
await pool.end()

console.log('全体（45問）')
console.table(
  Object.fromEntries(
    Object.entries(all).map(([name, results]) => {
      const { hit, mrr10 } = summarize(results)
      const hits = Object.fromEntries(KS.map((k) => [`Hit@${k}`, hit[k]!.toFixed(3)]))
      return [name, { ...hits, 'MRR@10': mrr10.toFixed(3) }]
    }),
  ),
)

console.log('\n種類ごと（Hit@1 / Hit@5 / MRR@10）')
console.table(
  Object.fromEntries(
    Object.entries(all).map(([name, results]) => [
      name,
      Object.fromEntries(
        TYPES.map((type) => {
          const { hit, mrr10 } = summarize(results.filter((r) => r.type === type))
          return [type, [hit[1]!, hit[5]!, mrr10].map((v) => v.toFixed(3)).join(' / ')]
        }),
      ),
    ]),
  ),
)

const dir = join(import.meta.dirname, 'results')
mkdirSync(dir, { recursive: true })
writeFileSync(join(dir, 'full-text.json'), JSON.stringify(all, null, 2) + '\n')
console.log('\nresults/full-text.json に保存しました')
