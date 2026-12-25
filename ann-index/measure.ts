// 検索を全部の質問で実行して、平均の実行時間（ms）と、返った id を調べる
import type { PoolClient } from 'pg'
import { toParam } from './database.ts'

export const RUNS = 3

export async function searchAll(
  client: PoolClient,
  sql: string,
  queries: Float32Array[],
): Promise<number[][]> {
  const results: number[][] = []
  for (const query of queries) {
    const { rows } = await client.query<{ id: number }>(sql, [toParam(query)])
    results.push(rows.map((row) => row.id))
  }
  return results
}

// EXPLAIN ANALYZE の Execution Time を質問全体で平均する。3回繰り返して中央の値を返す
export async function measureMs(
  client: PoolClient,
  sql: string,
  queries: Float32Array[],
): Promise<number> {
  await searchAll(client, sql, queries) // ウォームアップ
  const means: number[] = []
  for (let run = 0; run < RUNS; run++) {
    let total = 0
    for (const query of queries) {
      const { rows } = await client.query(`EXPLAIN (ANALYZE, TIMING OFF, FORMAT JSON) ${sql}`, [
        toParam(query),
      ])
      total += rows[0]['QUERY PLAN'][0]['Execution Time'] as number
    }
    means.push(total / queries.length)
  }
  return means.sort((a, b) => a - b)[Math.floor(RUNS / 2)]!
}

// 総当たりの上位 k 件のうち、近似の結果に入っていた割合（再現率）。質問全体で平均する
export function recall(truth: number[][], found: number[][]): number {
  const rates = truth.map((ids, i) => {
    const set = new Set(found[i])
    return ids.filter((id) => set.has(id)).length / ids.length
  })
  return rates.reduce((a, b) => a + b, 0) / rates.length
}
