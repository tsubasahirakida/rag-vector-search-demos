import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { loadQuestions } from '../shared/corpus.ts'
import { pool } from './database.ts'
import { evaluate, KS, summarize, TYPES, type Result } from './evaluate.ts'
import { combine, createTextSearches, hybridSearch, vectorSearch, type Search } from './search.ts'

const questions = loadQuestions()
const vector: Search = (question, k) => vectorSearch(pool, question, k)
const texts = await createTextSearches(pool)

const targets: Record<string, Search> = {
  ベクトルのみ: vector,
  '全文のみ（tsvector）': texts.tsvector!,
  // 章の本体。SQL 1本の版
  'ハイブリッド（tsvector）': (question, k) => hybridSearch(pool, question, k),
  'ハイブリッド（pg_trgm）': combine(vector, texts.pg_trgm!),
  'ハイブリッド（語の一致数）': combine(vector, texts['語の一致数']!),
  'ハイブリッド（BM25）': combine(vector, texts.BM25!),
  'ハイブリッド（tsvector、ベクトル2倍）': (question, k) =>
    hybridSearch(pool, question, k, { vectorWeight: 2 }),
  'ハイブリッド（tsvector、全文2倍）': (question, k) =>
    hybridSearch(pool, question, k, { textWeight: 2 }),
  // 結果を見てから考えた案。型番やコードがある質問だけ、全文検索を混ぜる
  型番がある質問だけハイブリッド: (question, k) =>
    /[a-z]+-\d/i.test(question) ? hybridSearch(pool, question, k) : vector(question, k),
}

const all: Record<string, Result[]> = {}
for (const [name, search] of Object.entries(targets)) {
  all[name] = await evaluate(questions, search)
}

// SQL 1本の版と、TypeScript の rrf で混ぜる版が、同じ順になるかを確かめる
const inTypeScript = combine(vector, texts.tsvector!)
const answerable = questions.filter((q) => q.type !== 'unanswerable')
let same = 0
for (const { question } of answerable) {
  const fromSql = (await hybridSearch(pool, question, 20)).map((hit) => hit.id)
  const fromTs = (await inTypeScript(question, 20)).map((hit) => hit.id)
  if (fromSql.join() === fromTs.join()) same++
}
console.log(`SQL と rrf の上位20件が同じ順の質問: ${same} / ${answerable.length}`)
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

// ベクトルのみと比べて、上位5件に入る／外れるが入れ替わった質問
const inTop5 = (r: Result) => r.rank !== null && r.rank <= 5
console.log('\nベクトルのみとの違い（Hit@5 と Hit@1）')
for (const [name, results] of Object.entries(all)) {
  if (name === 'ベクトルのみ') continue
  const pairs = results.map((r, i) => ({ before: all['ベクトルのみ']![i]!, after: r }))
  const ids = (list: typeof pairs) => list.map((p) => p.after.id).join(', ') || 'なし'
  console.log(name)
  console.log(`  5位内に入った: ${ids(pairs.filter((p) => !inTop5(p.before) && inTop5(p.after)))}`)
  console.log(`  5位内から出た: ${ids(pairs.filter((p) => inTop5(p.before) && !inTop5(p.after)))}`)
  console.log(
    `  1位になった: ${ids(pairs.filter((p) => p.before.rank !== 1 && p.after.rank === 1))}`,
  )
  console.log(
    `  1位でなくなった: ${ids(pairs.filter((p) => p.before.rank === 1 && p.after.rank !== 1))}`,
  )
}

const dir = join(import.meta.dirname, 'results')
mkdirSync(dir, { recursive: true })
writeFileSync(join(dir, 'hybrid.json'), JSON.stringify(all, null, 2) + '\n')
console.log('\nresults/hybrid.json に保存しました')
