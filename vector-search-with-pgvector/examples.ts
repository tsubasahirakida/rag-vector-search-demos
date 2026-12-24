import { pool } from './database.ts'
import { formatHits, searchChunks } from './search-chunks.ts'

async function show(question: string, doc?: string): Promise<void> {
  console.log(`\n質問: ${question}${doc ? `（doc = '${doc}' で絞り込み）` : ''}`)
  console.log(formatHits(await searchChunks(pool, question, 5, doc)))
}

console.log('--- 1. 言い換え: 文書にない言い方で聞く')
await show('赤ちゃんの世話で仕事を離れている間、お給料は出る？')

console.log('\n--- 2. 型番: 末尾の S だけが違う')
await show('KX-200S の黒トナーの型番')
await show('KX-200 の黒トナーの型番')
await show('KX-200 のドラムユニットの交換の目安')

console.log('\n--- 3. WHERE を足して、文書を絞る')
await show('KX-200 の黒トナーの型番', 'kx-200.md')

await pool.end()
