import { pool } from './database.ts'
import { createTextSearches, hybridSearch, vectorSearch } from './search.ts'

const texts = await createTextSearches(pool)
const question = 'KX-200 の黒トナーの型番'
console.log(`質問: ${question}`)
for (const [name, search] of [
  ['ベクトルのみ', (q: string, k: number) => vectorSearch(pool, q, k)],
  ['全文のみ（tsvector）', texts.tsvector!],
  ['ハイブリッド', (q: string, k: number) => hybridSearch(pool, q, k)],
] as const) {
  const hits = await search(question, 20)
  const index = hits.findIndex((hit) => hit.doc === 'kx-200.md' && hit.section === '消耗品')
  console.log(
    `  [${name}] kx-200.md の「消耗品」は ${index === -1 ? '20件になし' : `${index + 1} 位`}`,
  )
  for (const [i, hit] of hits.slice(0, 5).entries()) {
    console.log(`    ${i + 1}. ${hit.score.toFixed(4)} ${hit.doc} > ${hit.section}`)
  }
}

// 言い換えの質問で、ベクトル検索の1位が下がる例
const paraphrase = '心当たりのないスマホの確認通知が来た。何をすべき？'
console.log(`\n質問: ${paraphrase}`)
const semantic = (await vectorSearch(pool, paraphrase, 20)).map((hit) => hit.id)
const matched = (await texts.tsvector!(paraphrase, 20)).map((hit) => hit.id)
const hybrid = await hybridSearch(pool, paraphrase, 20)
const rankIn = (ids: string[], id: string) => ids.indexOf(id) + 1 || '-'
console.table(
  hybrid.slice(0, 6).map((hit) => ({
    節: `${hit.doc} > ${hit.section}`,
    ベクトル: rankIn(semantic, hit.id),
    全文: rankIn(matched, hit.id),
    点: hit.score.toFixed(5),
  })),
)
await pool.end()
