import type { PoolClient } from 'pg'
import { searchSql, type Table } from './database.ts'
import { searchAll } from './measure.ts'
import { toParam } from './database.ts'

// 総当たりの上位10件（正解）
export async function exactTopIds(
  client: PoolClient,
  table: Table,
  queries: Float32Array[],
): Promise<number[][]> {
  await client.query('SET enable_indexscan = off')
  const truth = await searchAll(client, searchSql(table), queries)
  await client.query('RESET enable_indexscan')
  return truth
}

export async function dropIndexes(client: PoolClient, table: Table): Promise<void> {
  await client.query(`DROP INDEX IF EXISTS ${table}_hnsw, ${table}_ivfflat`)
}

// インデックスを作り、かかった秒数と大きさを返す
export async function buildIndex(client: PoolClient, name: string, ddl: string) {
  const started = performance.now()
  await client.query(ddl)
  const seconds = (performance.now() - started) / 1000
  const { rows } = await client.query(`SELECT pg_size_pretty(pg_relation_size($1)) AS size`, [name])
  return { seconds: Number(seconds.toFixed(1)), size: rows[0].size as string }
}

// 実行計画の一番下の段が、指定のインデックスを使っているかを確かめる
export async function usesIndex(
  client: PoolClient,
  table: Table,
  index: string,
  query: Float32Array,
): Promise<boolean> {
  const { rows } = await client.query(`EXPLAIN ${searchSql(table)}`, [toParam(query)])
  return rows.some((row) => String(row['QUERY PLAN']).includes(index))
}
