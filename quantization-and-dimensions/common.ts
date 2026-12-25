// 第12章のデモ（ann-index）で作ったベクトルを読む。先に ann-index の fetch と embed を実行する
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import pgvector from 'pgvector'
import { createPool } from '../shared/db.ts'

export const pool = createPool('postgres://postgres:postgres@127.0.0.1:54314/postgres')

export const DIM = 384
const data = (file: string) => join(import.meta.dirname, '..', 'ann-index', 'data', file)

export function loadVectors(file: 'base.f32' | 'queries.f32'): Float32Array[] {
  const buffer = readFileSync(data(file))
  const all = new Float32Array(buffer.buffer, buffer.byteOffset, buffer.byteLength / 4)
  return Array.from({ length: all.length / DIM }, (_, i) => all.subarray(i * DIM, (i + 1) * DIM))
}

export const toParam = (vector: ArrayLike<number>): string => pgvector.toSql(Array.from(vector))!

export function recall(truth: number[][], found: number[][]): number {
  const total = truth.reduce((sum, ids, i) => {
    const got = new Set(found[i])
    return sum + ids.filter((id) => got.has(id)).length / ids.length
  }, 0)
  return total / truth.length
}

// 正規化してから内積を取り、上位 k 件の番号を返す（総当たり）
export function topK(query: ArrayLike<number>, base: ArrayLike<number>[], k: number): number[] {
  const scores = base.map((vector, id) => {
    let dot = 0
    for (let i = 0; i < query.length; i++) dot += query[i]! * vector[i]!
    return { id, score: dot }
  })
  return scores
    .sort((a, b) => b.score - a.score)
    .slice(0, k)
    .map((s) => s.id)
}

// 先頭の dim 次元だけを残して、長さを 1 にそろえ直す
export function truncate(vector: ArrayLike<number>, dim: number): number[] {
  const head = Array.from({ length: dim }, (_, i) => vector[i]!)
  const norm = Math.sqrt(head.reduce((sum, x) => sum + x * x, 0))
  return head.map((x) => x / norm)
}
