// 再現率と検索の良さ（Hit@5）は別の物差し。題材の節を、Wikipedia の段落3万件に混ぜて確かめる
import { loadDocuments, loadQuestions, splitSections } from '../shared/corpus.ts'
import { embedPassages, embedQuery } from '../shared/embed.ts'
import { hitAtK, isRelevant, mean } from '../shared/metrics.ts'
import { pool, toParam } from './database.ts'
import { recall } from './measure.ts'
import { save } from './results.ts'

const sections = loadDocuments().flatMap(({ doc, body }) =>
  splitSections(body).map(({ section, content }) => ({ doc, section, content })),
)
const embeddings = await embedPassages(sections.map((s) => s.content))

const client = await pool.connect()
await client.query('DROP TABLE IF EXISTS mixed')
await client.query('CREATE TABLE mixed (LIKE chunks INCLUDING DEFAULTS)')
await client.query('INSERT INTO mixed SELECT * FROM chunks')
for (const [i, s] of sections.entries()) {
  await client.query(
    'INSERT INTO mixed (id, doc, section, content, embedding) VALUES ($1, $2, $3, $4, $5)',
    [1_000_000 + i, s.doc, s.section, s.content, toParam(Float32Array.from(embeddings[i]!))],
  )
}
await client.query("SET maintenance_work_mem = '512MB'")
await client.query('CREATE INDEX mixed_hnsw ON mixed USING hnsw (embedding vector_cosine_ops)')
await client.query('ANALYZE mixed')

const questions = loadQuestions().filter((q) => q.type !== 'unanswerable')
const vectors: Float32Array[] = []
for (const q of questions) {
  vectors.push(Float32Array.from(await embedQuery(q.question)))
}

async function search(exact: boolean, ef: number) {
  await client.query(`SET enable_indexscan = ${exact ? 'off' : 'on'}`)
  await client.query(`SET hnsw.ef_search = ${ef}`)
  const found: { id: number; doc: string; content: string }[][] = []
  for (const vector of vectors) {
    const { rows } = await client.query<{ id: number; doc: string; content: string }>(
      'SELECT id, doc, content FROM mixed ORDER BY embedding <=> $1 LIMIT 5',
      [toParam(vector)],
    )
    found.push(rows)
  }
  return found
}

const truth = await search(true, 40)
const rows = []
for (const [label, exact, ef] of [
  ['総当たり', true, 40],
  ['HNSW ef_search=10', false, 10],
  ['HNSW ef_search=40', false, 40],
] as const) {
  const found = await search(exact, ef)
  const hits = found.map((chunks, i) =>
    hitAtK(
      chunks.map((chunk) => isRelevant(chunk, questions[i]!)),
      5,
    ),
  )
  rows.push({
    検索: label,
    '再現率@5': Number(
      recall(
        truth.map((t) => t.map((c) => c.id)),
        found.map((f) => f.map((c) => c.id)),
      ).toFixed(3),
    ),
    'Hit@5': Number(mean(hits).toFixed(3)),
    正解の数: `${hits.filter((h) => h === 1).length} / ${questions.length}`,
  })
}
console.table(rows)
save('hit', { rows })
client.release()
await pool.end()
