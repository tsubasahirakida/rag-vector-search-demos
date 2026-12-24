import { loadDocuments, loadQuestions, splitSections } from '../shared/corpus.ts'
import { E5_SMALL, embedPassages, embedQuery, type EmbeddingModel } from '../shared/embed.ts'
import { isRelevant } from '../shared/metrics.ts'
import { dot } from './vector-math.ts'

const NO_PREFIX: EmbeddingModel = { ...E5_SMALL, queryPrefix: '', passagePrefix: '' }

const sections = loadDocuments().flatMap(({ doc, body }) =>
  splitSections(body).map(({ section, content }) => ({
    doc,
    name: `${doc} > ${section}`,
    content,
  })),
)
const questions = loadQuestions().filter((q) => q.type !== 'unanswerable')

async function search(model: EmbeddingModel) {
  const passages = await embedPassages(
    sections.map((s) => s.content),
    model,
  )
  const results = []
  for (const { id, question } of questions) {
    const query = await embedQuery(question, model)
    const ranked = sections
      .map((s, i) => ({ ...s, score: dot(query, passages[i]!) }))
      .sort((a, b) => b.score - a.score)
    results.push({ id, question, top: ranked.slice(0, 5) })
  }
  return results
}

// 正解の根拠を含む節が、上位5件に入った質問の数
function countHits(results: Awaited<ReturnType<typeof search>>): number {
  return results.filter((result, i) =>
    result.top.some((r) => isRelevant({ doc: r.doc, content: r.content }, questions[i]!)),
  ).length
}

const withPrefix = await search(E5_SMALL)
const withoutPrefix = await search(NO_PREFIX)

let top1Changed = 0
let top5Changed = 0
withPrefix.forEach((a, i) => {
  const b = withoutPrefix[i]!
  if (a.top[0]!.name !== b.top[0]!.name) top1Changed++
  const names = new Set(b.top.map((r) => r.name))
  if (a.top.some((r) => !names.has(r.name))) top5Changed++
})
console.log(`節 ${sections.length} 個、質問 ${questions.length} 問`)
console.log(`1位が変わった質問: ${top1Changed}`)
console.log(`上位5件の顔ぶれが変わった質問: ${top5Changed}`)
console.log(
  `正解が上位5件に入った質問: あり ${countHits(withPrefix)} / なし ${countHits(withoutPrefix)}`,
)

const example = withPrefix.findIndex((a, i) => a.top[0]!.name !== withoutPrefix[i]!.top[0]!.name)
if (example !== -1) {
  console.log(`\n例: ${withPrefix[example]!.question}`)
  for (const [label, result] of [
    ['接頭辞あり', withPrefix[example]!],
    ['接頭辞なし', withoutPrefix[example]!],
  ] as const) {
    console.log(label)
    result.top
      .slice(0, 3)
      .forEach((r, i) => console.log(`  ${i + 1}. ${r.score.toFixed(3)} ${r.name}`))
  }
}
