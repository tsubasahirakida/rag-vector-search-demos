import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { loadDocuments, loadQuestions } from '../shared/corpus.ts'
import { countTokens, E5_SMALL } from '../shared/embed.ts'
import { isRelevant, mean } from '../shared/metrics.ts'
import type { Chunk } from './chunker.ts'
import { pool, replaceChunks, searchChunks, type Hit } from './database.ts'
import { evaluate, summarize, type Result } from './evaluate.ts'
import { searchParents } from './parent-child.ts'
import { PARENT_CHILD, STRATEGIES } from './strategies.ts'

const BUDGET = 2000 // 「同じ文字数だけ渡す」で比べるときの上限

const documents = loadDocuments()
const questions = loadQuestions()
const answerable = questions.filter((q) => q.type !== 'unanswerable')

type Search = (question: string, k: number) => Promise<Hit[]>

type Run = {
  name: string
  chunks: number
  averageChars: number
  over512: number
  lost: string[] // どのチャンクも根拠の文字列を含まない質問
  top5Chars: number
  budgetHit: number
  results: Result[]
  examples: Record<string, number | null>
}

// 評価セットの外の質問（第3章の型番の例）
const EXAMPLE = {
  question: 'KX-200 の黒トナーの型番',
  doc: 'kx-200.md',
  evidence: 'TN-20K',
}

// chunks は検索の対象、passed は LLM に渡す単位（親子チャンクのときだけ違う）
async function run(name: string, chunks: Chunk[], search: Search, passed = chunks): Promise<Run> {
  const results = await evaluate(questions, search)

  const top5Chars: number[] = []
  const budgetHits: number[] = []
  for (const q of answerable) {
    const hits = await search(q.question, 20)
    top5Chars.push(hits.slice(0, 5).reduce((sum, hit) => sum + hit.content.length, 0))

    // 上位から順に、合計が BUDGET 字を超えない分だけ渡したとき、正解が入るか
    let total = 0
    let found = 0
    for (const hit of hits) {
      total += hit.content.length
      if (total > BUDGET) break
      if (isRelevant(hit, q)) found = 1
    }
    budgetHits.push(found)
  }

  let over512 = 0
  for (const { content } of chunks) {
    if ((await countTokens(E5_SMALL.passagePrefix + content)) > 512) over512++
  }

  const example = (await search(EXAMPLE.question, 20)).findIndex((hit) => isRelevant(hit, EXAMPLE))

  return {
    name,
    chunks: chunks.length,
    averageChars: mean(chunks.map((chunk) => chunk.content.length)),
    over512,
    lost: answerable.filter((q) => !passed.some((c) => isRelevant(c, q))).map((q) => q.id),
    top5Chars: mean(top5Chars),
    budgetHit: mean(budgetHits),
    results,
    examples: { 'KX-200トナー': example === -1 ? null : example + 1 },
  }
}

const runs: Run[] = []
for (const { name, chunk } of STRATEGIES) {
  console.log(`測っています: ${name}`)
  const chunks = documents.flatMap(chunk)
  await replaceChunks(chunks)
  runs.push(await run(name, chunks, searchChunks))
}

console.log(`測っています: ${PARENT_CHILD.name}`)
const children = documents.flatMap((d) => PARENT_CHILD.chunk(d))
await replaceChunks(children)
const parents = children.map((child) => ({ ...child, content: child.parent }))
runs.push(await run(PARENT_CHILD.name, children, searchParents(children), parents))

await pool.end()

console.log('\nチャンクの数と長さ')
console.table(
  Object.fromEntries(
    runs.map((r) => [
      r.name,
      {
        数: r.chunks,
        平均の字数: Math.round(r.averageChars),
        '512トークン超': r.over512,
        根拠が切れた問: r.lost.length,
      },
    ]),
  ),
)

console.log('\n検索の成績（45問）')
console.table(
  Object.fromEntries(
    runs.map((r) => {
      const { hit, mrr10 } = summarize(r.results)
      return [
        r.name,
        {
          'Hit@1': hit[1]!.toFixed(3),
          'Hit@3': hit[3]!.toFixed(3),
          'Hit@5': hit[5]!.toFixed(3),
          'Hit@10': hit[10]!.toFixed(3),
          'MRR@10': mrr10.toFixed(3),
          上位5件の字数: Math.round(r.top5Chars),
          [`${BUDGET}字までのHit`]: r.budgetHit.toFixed(3),
        },
      ]
    }),
  ),
)

for (const type of ['paraphrase', 'keyword', 'conditional'] as const) {
  console.log(`\ntype: ${type}`)
  console.table(
    Object.fromEntries(
      runs.map((r) => {
        const { hit, mrr10 } = summarize(r.results.filter((x) => x.type === type))
        return [
          r.name,
          {
            'Hit@1': hit[1]!.toFixed(3),
            'Hit@5': hit[5]!.toFixed(3),
            'MRR@10': mrr10.toFixed(3),
          },
        ]
      }),
    ),
  )
}

const WATCH = ['p01', 'p02', 'p09', 'p12', 'p18', 'k09']
console.log('\n第5章で外れた質問の順位（- は上位20件にない）')
console.table(
  Object.fromEntries(
    runs.map((r) => [
      r.name,
      {
        ...Object.fromEntries(
          WATCH.map((id) => [id, r.results.find((x) => x.id === id)!.rank ?? '-']),
        ),
        'KX-200トナー': r.examples['KX-200トナー'] ?? '-',
      },
    ]),
  ),
)

const baseline = runs.find((r) => r.name === 'c. 見出しごと')!
const inTop = (result: Result, k: number) => result.rank !== null && result.rank <= k
console.log('\n「c. 見出しごと」と比べて入れ替わった質問')
for (const r of runs.filter((x) => x !== baseline)) {
  const changes = [1, 5].map((k) => {
    const gained = r.results.filter((x, i) => inTop(x, k) && !inTop(baseline.results[i]!, k))
    const dropped = r.results.filter((x, i) => !inTop(x, k) && inTop(baseline.results[i]!, k))
    return `Hit@${k} +[${gained.map((x) => x.id)}] -[${dropped.map((x) => x.id)}]`
  })
  console.log(`  ${r.name}: ${changes.join('  ')}`)
}

const dir = join(import.meta.dirname, 'results')
mkdirSync(dir, { recursive: true })
writeFileSync(
  join(dir, 'compare.json'),
  JSON.stringify(
    runs.map((r) => ({ ...r, summary: summarize(r.results) })),
    null,
    2,
  ) + '\n',
)
console.log('\nresults/compare.json に保存しました')
