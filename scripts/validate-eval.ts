import { loadDocuments, loadQuestions, splitSections } from '../shared/corpus.ts'

const documents = new Map(loadDocuments().map((document) => [document.doc, document]))
const questions = loadQuestions()
const errors: string[] = []
const ids = new Set<string>()
const counts: Record<string, number> = {}

for (const { id, type, doc, section, evidence } of questions) {
  if (ids.has(id)) errors.push(`${id}: id が重複しています`)
  ids.add(id)
  counts[type] = (counts[type] ?? 0) + 1

  if (type === 'unanswerable') {
    if (doc || section || evidence) errors.push(`${id}: unanswerable に正解があります`)
    continue
  }
  if (!doc || !section || !evidence) {
    errors.push(`${id}: doc、section、evidence のどれかがありません`)
    continue
  }
  const document = documents.get(doc)
  if (!document) {
    errors.push(`${id}: ${doc} がありません`)
    continue
  }
  if ([...evidence].length > 30) errors.push(`${id}: evidence が30字を超えています`)
  const found = document.body.split(evidence).length - 1
  if (found !== 1) errors.push(`${id}: evidence が ${doc} に ${found} 回あります`)
  const target = splitSections(document.body).find((s) => s.section === section)
  if (!target) errors.push(`${id}: ${doc} に「## ${section}」がありません`)
  else if (!target.content.includes(evidence)) {
    errors.push(`${id}: evidence が「## ${section}」の中にありません`)
  }
}

let totalChars = 0
let totalSections = 0
console.log('文書, visibility, 字数, 節の数')
for (const { doc, visibility, body } of documents.values()) {
  const chars = [...body].length
  const sections = splitSections(body).length
  totalChars += chars
  totalSections += sections
  console.log(`${doc}, ${visibility}, ${chars}, ${sections}`)
}
console.log(`\n文書 ${documents.size} 本、合計 ${totalChars} 字、節 ${totalSections} 個`)
console.log(`質問 ${questions.length} 問`, counts)

if (errors.length > 0) {
  console.error(`\n${errors.join('\n')}`)
  process.exit(1)
}
console.log('OK')
