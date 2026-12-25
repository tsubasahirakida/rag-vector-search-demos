// 第12章のデモ（ann-index）で作ったベクトルを読む。先に ann-index の fetch と embed を実行する
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { PoolClient } from 'pg'
import pgvector from 'pgvector'
import { createPool } from '../shared/db.ts'

export const pool = createPool('postgres://postgres:postgres@127.0.0.1:54313/postgres')

const DIM = 384
const data = (file: string) => join(import.meta.dirname, '..', 'ann-index', 'data', file)

export function loadVectors(file: 'base.f32' | 'queries.f32'): Float32Array[] {
  const buffer = readFileSync(data(file))
  const all = new Float32Array(buffer.buffer, buffer.byteOffset, buffer.byteLength / 4)
  return Array.from({ length: all.length / DIM }, (_, i) => all.subarray(i * DIM, (i + 1) * DIM))
}

export const toParam = (vector: Float32Array): string => pgvector.toSql(Array.from(vector))!

// テナントの割合。1: 50%、2: 10%、3: 1%、残りの 39% は 4 以降に 1% ずつ
export const MEASURED = [
  { tenant: 1, label: '50%' },
  { tenant: 2, label: '10%' },
  { tenant: 3, label: '1%' },
] as const

export const searchSql = (table = 'chunks') =>
  `SELECT id FROM ${table} WHERE tenant_id = $2 ORDER BY embedding <=> $1 LIMIT 10`

export async function searchAll(
  client: PoolClient,
  sql: string,
  queries: Float32Array[],
  tenant: number,
): Promise<number[][]> {
  const results: number[][] = []
  for (const query of queries) {
    const { rows } = await client.query<{ id: number }>(sql, [toParam(query), tenant])
    results.push(rows.map((row) => row.id))
  }
  return results
}

// EXPLAIN ANALYZE の Execution Time を全部の質問で平均する。3回繰り返して中央の値を返す
export async function measureMs(
  client: PoolClient,
  sql: string,
  queries: Float32Array[],
  tenant: number,
): Promise<number> {
  await searchAll(client, sql, queries, tenant) // ウォームアップ
  const means: number[] = []
  for (let run = 0; run < 3; run++) {
    let total = 0
    for (const query of queries) {
      const { rows } = await client.query(`EXPLAIN (ANALYZE, TIMING OFF, FORMAT JSON) ${sql}`, [
        toParam(query),
        tenant,
      ])
      total += rows[0]['QUERY PLAN'][0]['Execution Time'] as number
    }
    means.push(total / queries.length)
  }
  return means.sort((a, b) => a - b)[1]!
}

// 返った件数の平均と、総当たり（truth）に対する再現率の平均
export function summarize(truth: number[][], found: number[][]) {
  const count = found.reduce((sum, ids) => sum + ids.length, 0) / found.length
  const recall =
    truth.reduce((sum, ids, i) => {
      const got = new Set(found[i])
      return sum + ids.filter((id) => got.has(id)).length / ids.length
    }, 0) / truth.length
  return { count: Number(count.toFixed(1)), recall: Number(recall.toFixed(3)) }
}

// 実行計画を、長いベクトルを省略した文字列にする
export async function explain(
  client: PoolClient,
  sql: string,
  query: Float32Array,
  tenant: number,
): Promise<string> {
  const { rows } = await client.query(`EXPLAIN (COSTS OFF) ${sql}`, [toParam(query), tenant])
  return rows.map((row) => String(row['QUERY PLAN']).replace(/'\[[^\]]*\]'/g, "'[...]'")).join('\n')
}
