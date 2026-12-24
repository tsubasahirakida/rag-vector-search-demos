import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import pgvector from 'pgvector'
import { loadDocuments, splitSections } from '../shared/corpus.ts'
import { embedPassages } from '../shared/embed.ts'
import { pool } from './database.ts'

// チャンクは第3章と同じ「`##` の見出しごと」
const chunks = loadDocuments().flatMap(({ doc, body }) =>
  splitSections(body).map(({ section, content }) => ({ doc, section, content })),
)
const embeddings = await embedPassages(chunks.map((chunk) => chunk.content))

const client = await pool.connect()
try {
  await client.query('BEGIN')
  await client.query(readFileSync(join(import.meta.dirname, 'schema.sql'), 'utf8'))
  for (const [i, { doc, section, content }] of chunks.entries()) {
    await client.query(
      'INSERT INTO chunks (doc, section, content, embedding) VALUES ($1, $2, $3, $4)',
      [doc, section, content, pgvector.toSql(embeddings[i]!)],
    )
  }
  await client.query('COMMIT')
} catch (error) {
  await client.query('ROLLBACK')
  throw error
} finally {
  client.release()
}

console.log(`${chunks.length} 件を chunks に入れました`)
await pool.end()
