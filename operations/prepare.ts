// corpus の写しを作り直す。corpus は書き換えない
import { cpSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { WORK_DIR } from './source.ts'

rmSync(WORK_DIR, { recursive: true, force: true })
cpSync(join(import.meta.dirname, '..', 'corpus'), WORK_DIR, { recursive: true })
console.log('corpus の写しを作りました')
