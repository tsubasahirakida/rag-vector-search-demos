import pgvector from 'pgvector'
import { pool } from './database.ts'

export type Row = { id: string; doc: string; section: string; content: string }

// 全部のチャンクを近い順に返す。正解が何位かを知るために、LIMIT を付けない
export async function rankAll(embedding: number[]): Promise<Row[]> {
  const { rows } = await pool.query<Row>(
    'SELECT id, doc, section, content FROM chunks ORDER BY embedding <=> $1',
    [pgvector.toSql(embedding)],
  )
  return rows
}

// 正解の順位（1 始まり）。見つからなければ null
export function rankOf(rows: Row[], isAnswer: (row: Row) => boolean): number | null {
  const index = rows.findIndex(isAnswer)
  return index === -1 ? null : index + 1
}
