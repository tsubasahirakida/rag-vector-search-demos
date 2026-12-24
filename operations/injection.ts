// 指示を仕込んだ例の文書を一時的に入れ、検索で拾われてプロンプトに入る所までを見る。
// 最後に ROLLBACK するので、DB には残らない。API は呼ばない
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import pgvector from 'pgvector'
import { parseDocument, splitSections } from '../shared/corpus.ts'
import { E5_SMALL, embedPassages } from '../shared/embed.ts'
import { pool } from './database.ts'
import { formatHits, searchAs } from './search.ts'
import { normalize } from './source.ts'

const file = 'expense-faq.md'
const document = parseDocument(
  file,
  readFileSync(join(import.meta.dirname, 'sample-docs', file), 'utf8'),
)
const question = '領収書をなくしたら、経費はどうすればいい？'

for (const [label, body] of [
  ['そのまま取り込む', document.body],
  ['表示されない文字列を落として取り込む', normalize(document.body)],
] as const) {
  const sections = splitSections(body)
  const embeddings = await embedPassages(sections.map((s) => s.content))
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    await client.query(
      `INSERT INTO documents (doc, content_hash, visibility, embedding_model)
       VALUES ($1, 'sample', $2, $3)`,
      [file, document.visibility, E5_SMALL.name],
    )
    for (const [i, { section, content }] of sections.entries()) {
      await client.query(
        'INSERT INTO chunks (doc, section, content, embedding) VALUES ($1, $2, $3, $4)',
        [file, section, content, pgvector.toSql(embeddings[i]!)],
      )
    }
    const hits = await searchAs(client, 'member', question)
    console.log(`\n## ${label}`)
    console.log(formatHits(hits))
    const planted = hits.find((h) => h.doc === file)
    if (planted) console.log(`\n--- モデルに渡る本文（${file}）---\n${planted.content}`)
  } finally {
    await client.query('ROLLBACK')
    client.release()
  }
}
await pool.end()
