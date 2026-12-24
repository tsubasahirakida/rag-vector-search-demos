// 基準と同じ「`##` の節ごと」で取り込む
import pgvector from 'pgvector'
import { loadDocuments, splitSections } from '../shared/corpus.ts'
import { embedPassages } from '../shared/embed.ts'
import { pool } from './database.ts'

const chunks = loadDocuments().flatMap(({ doc, body }) =>
  splitSections(body).map(({ section, content }) => ({ doc, section, content })),
)
const embeddings = await embedPassages(chunks.map((chunk) => chunk.content))

await pool.query('CREATE EXTENSION IF NOT EXISTS vector')
await pool.query('DROP TABLE IF EXISTS chunks')
await pool.query(`
  CREATE TABLE chunks (
    id        bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    doc       text NOT NULL,
    section   text NOT NULL,
    content   text NOT NULL,
    embedding vector(384) NOT NULL
  )
`)
for (const [i, { doc, section, content }] of chunks.entries()) {
  await pool.query(
    'INSERT INTO chunks (doc, section, content, embedding) VALUES ($1, $2, $3, $4)',
    [doc, section, content, pgvector.toSql(embeddings[i]!)],
  )
}
console.log(`${chunks.length} 件を chunks に入れました`)
await pool.end()
