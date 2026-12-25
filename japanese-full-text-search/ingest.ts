import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import pgvector from 'pgvector'
import { loadDocuments, splitSections } from '../shared/corpus.ts'
import { embedPassages } from '../shared/embed.ts'
import { pool } from './database.ts'
import { tokenize, toTsvector } from './tokenize.ts'

// チャンクは基準と同じ「`##` の見出しごと」。この章で変えるのは検索だけ
const chunks = loadDocuments().flatMap(({ doc, body }) =>
  splitSections(body).map(({ section, content }) => ({ doc, section, content })),
)

console.log(`埋め込みを作っています（${chunks.length} 件）`)
const embeddings = await embedPassages(chunks.map((chunk) => chunk.content))

const client = await pool.connect()
try {
  await client.query('BEGIN')
  await client.query(readFileSync(join(import.meta.dirname, 'schema.sql'), 'utf8'))
  for (const [i, { doc, section, content }] of chunks.entries()) {
    await client.query(
      `INSERT INTO chunks (doc, section, content, embedding, tokens)
       VALUES ($1, $2, $3, $4, $5::tsvector)`,
      [doc, section, content, pgvector.toSql(embeddings[i]!), toTsvector(tokenize(content))],
    )
  }
  await client.query(
    'INSERT INTO chunks_pgroonga SELECT id, doc, section, content FROM chunks ORDER BY id',
  )
  await client.query('COMMIT')
} catch (error) {
  await client.query('ROLLBACK')
  throw error
} finally {
  client.release()
}

await pool.query('ANALYZE chunks')
const { rows } = await pool.query('SELECT count(*) AS count FROM chunks')
console.log(`${rows[0].count} 件を chunks に入れました`)
await pool.end()
