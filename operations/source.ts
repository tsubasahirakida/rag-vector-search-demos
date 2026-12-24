import { createHash } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { parseDocument, type Document } from '../shared/corpus.ts'

// 取り込みの対象のフォルダ。デモで書き換えるので、corpus の写しを使う
export const WORK_DIR = join(import.meta.dirname, '..', '.cache', 'operations-work')

// 切り方や前処理を変えたら、この値を変える。全部の文書が作り直しになる
export const INDEX_VERSION = 'sections-v1'

export type SourceDocument = Document & { hash: string }

// 画面に表示されない文字列を落とす。指示の混入を防ぎきるものではない
export function normalize(text: string): string {
  return text
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u2064\uFEFF\u{E0000}-\u{E007F}]/gu, '')
}

export function contentHash(source: string): string {
  return createHash('sha256').update(`${INDEX_VERSION}\n${source}`).digest('hex')
}

export function loadSource(dir: string): SourceDocument[] {
  return readdirSync(dir)
    .filter((file) => file.endsWith('.md'))
    .sort()
    .map((file) => {
      // ハッシュは frontmatter も含めて取る。閲覧範囲だけの変更も拾うため
      const source = readFileSync(join(dir, file), 'utf8')
      const document = parseDocument(file, source)
      return { ...document, body: normalize(document.body), hash: contentHash(source) }
    })
}
