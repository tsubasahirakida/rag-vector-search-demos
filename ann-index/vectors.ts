import { readFileSync } from 'node:fs'
import { join } from 'node:path'

export const DIM = 384

// Float32 が DIM 個ずつ並んだファイルを、1件ずつに分ける
export function loadVectors(path: string, dim = DIM): Float32Array[] {
  const buffer = readFileSync(path)
  const all = new Float32Array(buffer.buffer, buffer.byteOffset, buffer.byteLength / 4)
  return Array.from({ length: all.length / dim }, (_, i) => all.subarray(i * dim, (i + 1) * dim))
}

export const dataPath = (file: string) => join(import.meta.dirname, 'data', file)
