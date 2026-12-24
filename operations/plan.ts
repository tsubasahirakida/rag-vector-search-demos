// 元の文書と DB の状態を比べて、やることを決める（DB にも埋め込みにも触らない）
import type { Visibility } from '../shared/corpus.ts'

export type Stored = { doc: string; content_hash: string; embedding_model: string }

// 大きいほど、読める人が少ない
const STRICTNESS: Record<Visibility, number> = { all: 0, managers: 1, hr: 2 }

// 閲覧範囲を、本文の入れ替えより先に反映してよいか
export function appliesVisibilityFirst(
  before: { content_hash: string; visibility: Visibility },
  after: { hash: string; visibility: Visibility },
): boolean {
  // 本文が DB と同じなら、狭めても広げても、そのまま反映できる
  if (before.content_hash === after.hash) return before.visibility !== after.visibility
  // 本文も変わるなら、狭める変更だけ。広げると、古い本文が広い範囲に出る
  return STRICTNESS[after.visibility] > STRICTNESS[before.visibility]
}

export type Plan = {
  added: string[]
  updated: string[]
  unchanged: string[]
  deleted: string[]
}

export function makePlan(
  source: { doc: string; hash: string }[],
  stored: Stored[],
  model: string,
): Plan {
  const before = new Map(stored.map((row) => [row.doc, row]))
  const plan: Plan = { added: [], updated: [], unchanged: [], deleted: [] }

  for (const { doc, hash } of source) {
    const row = before.get(doc)
    if (!row) plan.added.push(doc)
    else if (row.content_hash !== hash || row.embedding_model !== model) plan.updated.push(doc)
    else plan.unchanged.push(doc)
    before.delete(doc)
  }
  plan.deleted = [...before.keys()]
  return plan
}

// 元のフォルダの指定を間違えると全部消えるので、削除が多すぎるときは止める
export function isSuspicious(plan: Plan): boolean {
  const stored = plan.updated.length + plan.unchanged.length + plan.deleted.length
  return stored > 0 && plan.deleted.length > stored / 2
}
