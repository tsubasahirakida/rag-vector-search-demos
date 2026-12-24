// 埋め込みモデルを替える練習。古い埋め込みを残したまま新しい埋め込みを作り、両方を測る
import pgvector from 'pgvector'
import { loadQuestions } from '../shared/corpus.ts'
import { E5_SMALL, embedPassages, embedQuery, type EmbeddingModel } from '../shared/embed.ts'
import { hitAtK, isRelevant, mean, reciprocalRank } from '../shared/metrics.ts'
import { pool } from './database.ts'

const E5_BASE: EmbeddingModel = {
  name: 'Xenova/multilingual-e5-base',
  dtype: 'q8',
  dimensions: 768,
  queryPrefix: 'query: ',
  passagePrefix: 'passage: ',
}

// 1. 新しいモデルの置き場を作る。古い列には触らない
await pool.query(`
  CREATE TABLE IF NOT EXISTS next_embeddings (
    chunk_id  bigint PRIMARY KEY REFERENCES chunks (id) ON DELETE CASCADE,
    embedding vector(768) NOT NULL
  )
`)

// 2. まだ作っていないチャンクだけを埋める。途中で止まっても、もう一度流せば続きから進む
const missing = await pool.query<{ id: string; content: string }>(`
  SELECT c.id, c.content FROM chunks c
  WHERE NOT EXISTS (SELECT 1 FROM next_embeddings n WHERE n.chunk_id = c.id)
  ORDER BY c.id
`)
const started = performance.now()
for (const { id, content } of missing.rows) {
  const [embedding] = await embedPassages([content], E5_BASE)
  await pool.query('INSERT INTO next_embeddings (chunk_id, embedding) VALUES ($1, $2)', [
    id,
    pgvector.toSql(embedding!),
  ])
}
console.log(
  `${missing.rows.length} 件の埋め込みを作りました（${((performance.now() - started) / 1000).toFixed(1)} 秒、モデルの読み込みを含む）`,
)

// 3. 同じ質問で両方を測る
const SQL = {
  current: `SELECT doc, content FROM chunks ORDER BY embedding <=> $1 LIMIT 10`,
  next: `SELECT c.doc, c.content FROM next_embeddings n
         JOIN chunks c ON c.id = n.chunk_id
         ORDER BY n.embedding <=> $1 LIMIT 10`,
}

async function measure(model: EmbeddingModel, sql: string) {
  const relevance: boolean[][] = []
  for (const q of loadQuestions().filter((q) => q.type !== 'unanswerable')) {
    const embedding = pgvector.toSql(await embedQuery(q.question, model))
    const { rows } = await pool.query<{ doc: string; content: string }>(sql, [embedding])
    relevance.push(rows.map((row) => isRelevant(row, q)))
  }
  return {
    モデル: model.name,
    次元: model.dimensions,
    'Hit@1': mean(relevance.map((r) => hitAtK(r, 1))).toFixed(3),
    'Hit@5': mean(relevance.map((r) => hitAtK(r, 5))).toFixed(3),
    'MRR@10': mean(relevance.map((r) => reciprocalRank(r, 10))).toFixed(3),
  }
}

console.table([await measure(E5_SMALL, SQL.current), await measure(E5_BASE, SQL.next)])
await pool.end()
