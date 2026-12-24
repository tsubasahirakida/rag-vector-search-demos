import { loadQuestions } from '../shared/corpus.ts'
import { isRelevant } from '../shared/metrics.ts'
import { pool } from './database.ts'
import { searchChunks } from './search-chunks.ts'

// 上位5件に正解がなかった質問について、全チャンクを並べたときの正解の順位を調べる
const { rows } = await pool.query<{ count: number }>('SELECT count(*)::int AS count FROM chunks')
const total = rows[0]!.count

console.log(`全 ${total} 件の中での正解の順位（上位5件に入らなかった質問）`)
for (const q of loadQuestions().filter((q) => q.type !== 'unanswerable')) {
  const hits = await searchChunks(pool, q.question, total)
  const rank = hits.findIndex((hit) => isRelevant(hit, q)) + 1
  // rank が 0 なら、正解を含むチャンクがない
  if (rank === 0 || rank > 5) console.log(`  ${q.id}: ${rank === 0 ? 'なし' : `${rank} 位`}`)
}
await pool.end()
