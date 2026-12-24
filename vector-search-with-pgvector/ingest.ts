import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import pgvector from 'pgvector'
import { loadDocuments, splitSections } from '../shared/corpus.ts'
import { embedPassages } from '../shared/embed.ts'
import { pool } from './database.ts'

// この章のチャンクは「`##` の見出しごと」
const chunks = loadDocuments().flatMap(({ doc, body }) =>
  splitSections(body).map(({ section, content }) => ({ doc, section, content })),
)

console.log(`埋め込みを作っています（${chunks.length} 件）`)
const embeddings = await embedPassages(chunks.map((chunk) => chunk.content))

// 表の作り直しと投入を1つのトランザクションにする。失敗したら前の状態のまま残る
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

// 統計情報を更新する（実行計画の行数の見積もりに使われる）
await pool.query('ANALYZE chunks')

const { rows } = await pool.query(`
  SELECT count(*) AS count,
         pg_size_pretty(pg_total_relation_size('chunks')) AS size
  FROM chunks
`)
console.log(`${rows[0].count} 件を chunks に入れました（表の大きさ: ${rows[0].size}）`)
await pool.end()
