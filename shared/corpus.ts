import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const root = join(import.meta.dirname, '..')

export type Visibility = 'all' | 'managers' | 'hr'

export type Document = {
  doc: string // ファイル名
  title: string
  visibility: Visibility
  updated: string
  body: string // frontmatter を除いた本文
}

export type Section = {
  section: string // `##` の見出し
  content: string // `##` の行から次の `##` の直前まで（`###` を含む）
}

export type Question = {
  id: string
  type: 'paraphrase' | 'keyword' | 'conditional' | 'unanswerable'
  question: string
  doc?: string
  section?: string
  evidence?: string
}

export function loadDocuments(): Document[] {
  const dir = join(root, 'corpus')
  return readdirSync(dir)
    .filter((file) => file.endsWith('.md'))
    .sort()
    .map((file) => parseDocument(file, readFileSync(join(dir, file), 'utf8')))
}

export function parseDocument(doc: string, source: string): Document {
  const match = source.match(/^---\n([\s\S]*?)\n---\n/)
  if (!match) throw new Error(`frontmatter がありません: ${doc}`)
  const meta = Object.fromEntries(
    match[1]!.split('\n').map((line) => {
      const [key, ...rest] = line.split(':')
      return [key!.trim(), rest.join(':').trim()]
    }),
  )
  const { title, visibility, updated } = meta
  if (!title || !updated) throw new Error(`title か updated がありません: ${doc}`)
  if (visibility !== 'all' && visibility !== 'managers' && visibility !== 'hr') {
    throw new Error(`visibility が不正です: ${doc}`)
  }
  return { doc, title, visibility, updated, body: source.slice(match[0].length).trim() }
}

// `##` の見出しごとに分ける。corpus の文書は、本文がすべてどれかの `##` の下にある
export function splitSections(body: string): Section[] {
  return body
    .split(/^(?=## )/m)
    .filter((part) => part.startsWith('## '))
    .map((part) => ({
      section: part.slice(3, part.indexOf('\n')).trim(),
      content: part.trim(),
    }))
}

export function loadQuestions(): Question[] {
  return JSON.parse(readFileSync(join(root, 'eval', 'questions.json'), 'utf8')) as Question[]
}
