// この章で採用する切り方（見出しごと + 長い節は分割 + 文書の題と見出し）で取り込み、型番の例を検索する
import { loadDocuments } from '../shared/corpus.ts'
import { headingChunks } from './chunker.ts'
import { pool, replaceChunks, searchChunks } from './database.ts'

const chunks = loadDocuments().flatMap((document) => headingChunks(document))
await replaceChunks(chunks)
console.log(`${chunks.length} 件を chunks に入れました`)

const question = 'KX-200 の黒トナーの型番'
console.log(`\n質問: ${question}`)
for (const [i, hit] of (await searchChunks(question, 5)).entries()) {
  console.log(`  ${i + 1}. ${hit.similarity.toFixed(3)} ${hit.doc} > ${hit.section}`)
}
await pool.end()
