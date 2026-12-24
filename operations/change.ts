// 文書の更新を起こす。1本を直し、1本を消し、1本を足す
import { readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { WORK_DIR } from './source.ts'

const path = join(WORK_DIR, 'remote-work.md')
const before = readFileSync(path, 'utf8')
writeFileSync(path, before.replace('1日につき250円', '1日につき300円'))

rmSync(join(WORK_DIR, 'remote-work-2024.md'))

writeFileSync(
  join(WORK_DIR, 'commute-bicycle.md'),
  `---
title: 自転車通勤の届け出
visibility: all
updated: 2026-12-25
---

# 自転車通勤の届け出

## 届け出の方法

自転車で通勤する社員は、利用を始める前に総務部へ届け出る。自転車の損害賠償保険への加入が条件である。
`,
)
console.log('remote-work.md を直し、remote-work-2024.md を消し、commute-bicycle.md を足しました')
