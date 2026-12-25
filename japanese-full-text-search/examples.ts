import { pool } from './database.ts'
import { createSearches } from './full-text.ts'
import { tokenize } from './tokenize.ts'

const searches = await createSearches(pool)
const questions = [
  'VPN-809',
  'KX-200 の黒トナーの型番',
  '赤ちゃんの世話で仕事を離れている間、お給料は出る？',
]
const names = ['pg_bigm（一致した語の数）', 'BM25（DB の外で計算）', '標準の tsvector（ts_rank）']

for (const question of questions) {
  console.log(`質問: ${question}`)
  console.log(`  語: ${tokenize(question).join(' | ')}`)
  for (const name of names) {
    console.log(`  [${name}]`)
    const hits = await searches[name]!(question, 3)
    for (const [i, hit] of hits.entries()) {
      console.log(`    ${i + 1}. ${hit.score.toFixed(3)} ${hit.doc} > ${hit.section}`)
    }
  }
  console.log('')
}
// 第3章の型番の例。正しい節は kx-200.md の「消耗品」
console.log('「KX-200 の黒トナーの型番」で、kx-200.md の「消耗品」が入った順位')
for (const [name, search] of Object.entries(searches)) {
  const hits = await search('KX-200 の黒トナーの型番', 20)
  const index = hits.findIndex((hit) => hit.doc === 'kx-200.md' && hit.section === '消耗品')
  console.log(`  ${name}: ${index === -1 ? '20件になし' : `${index + 1} 位`}`)
}
await pool.end()
