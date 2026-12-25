// 計測の結果を results/<名前>.json に保存する。本の表の数字は、このファイルの値
import { mkdirSync, writeFileSync } from 'node:fs'
import { loadavg } from 'node:os'
import { join } from 'node:path'

export function save(name: string, data: Record<string, unknown>): void {
  const dir = join(import.meta.dirname, 'results')
  mkdirSync(dir, { recursive: true })
  const body = { measuredAt: new Date().toISOString(), loadAverage: loadavg(), ...data }
  writeFileSync(join(dir, `${name}.json`), JSON.stringify(body, null, 2) + '\n')
}
