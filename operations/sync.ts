import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type pg from 'pg'
import pgvector from 'pgvector'
import { splitSections, type Visibility } from '../shared/corpus.ts'
import { E5_SMALL, embedPassages } from '../shared/embed.ts'
import { appliesVisibilityFirst, isSuspicious, makePlan, type Plan, type Stored } from './plan.ts'
import { loadSource, type SourceDocument } from './source.ts'

export type SyncResult = Plan & { embeddedChunks: number; failed: string[] }

// 1つの文書の入れ替え。全部成功するか、前の状態のまま残るかのどちらか
async function replaceDocument(pool: pg.Pool, document: SourceDocument): Promise<number> {
  const sections = splitSections(document.body)
  // 埋め込みは時間がかかるので、トランザクションの外で作る
  const embeddings = await embedPassages(sections.map((s) => s.content))

  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    await client.query(
      `INSERT INTO documents (doc, content_hash, visibility, embedding_model)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (doc) DO UPDATE SET
         content_hash = EXCLUDED.content_hash,
         visibility = EXCLUDED.visibility,
         embedding_model = EXCLUDED.embedding_model,
         updated_at = now()`,
      [document.doc, document.hash, document.visibility, E5_SMALL.name],
    )
    await client.query('DELETE FROM chunks WHERE doc = $1', [document.doc])
    for (const [i, { section, content }] of sections.entries()) {
      await client.query(
        'INSERT INTO chunks (doc, section, content, embedding) VALUES ($1, $2, $3, $4)',
        [document.doc, section, content, pgvector.toSql(embeddings[i]!)],
      )
    }
    await client.query('COMMIT')
  } catch (error) {
    await client.query('ROLLBACK')
    throw error
  } finally {
    client.release()
  }
  return sections.length
}

export async function sync(pool: pg.Pool, dir: string, force = false): Promise<SyncResult> {
  await pool.query(readFileSync(join(import.meta.dirname, 'schema.sql'), 'utf8'))

  const source = loadSource(dir)
  const { rows } = await pool.query<Stored & { visibility: Visibility }>(
    'SELECT doc, content_hash, visibility, embedding_model FROM documents',
  )
  const plan = makePlan(source, rows, E5_SMALL.name)
  if (!force && isSuspicious(plan)) {
    throw new Error(`${plan.deleted.length} 件を消すことになるので止めました`)
  }

  // 閲覧範囲を狭める変更は、時間がかかって失敗もしうる埋め込みを待たずに、先に反映する。
  // 広げる変更は、replaceDocument が新しい本文と同じトランザクションで反映する
  const stored = new Map(rows.map((row) => [row.doc, row]))
  for (const document of source) {
    const row = stored.get(document.doc)
    if (row && appliesVisibilityFirst(row, document)) {
      await pool.query('UPDATE documents SET visibility = $2 WHERE doc = $1', [
        document.doc,
        document.visibility,
      ])
    }
  }

  const result: SyncResult = { ...plan, embeddedChunks: 0, failed: [] }
  const targets = new Set([...plan.added, ...plan.updated])
  for (const document of source.filter((d) => targets.has(d.doc))) {
    try {
      result.embeddedChunks += await replaceDocument(pool, document)
    } catch (error) {
      // 1件の失敗で止めず、次の実行でやり直せるように記録する
      console.error(`取り込みに失敗: ${document.doc}`, error)
      result.failed.push(document.doc)
    }
  }
  if (plan.deleted.length > 0) {
    // chunks は ON DELETE CASCADE で一緒に消える
    await pool.query('DELETE FROM documents WHERE doc = ANY($1)', [plan.deleted])
  }
  return result
}
