// 次元を短くする対応がないモデル（e5-small）の先頭だけを使うと、どのくらい落ちるか
// データベースは使わず、総当たりで比べる
import { loadDocuments, loadQuestions, splitSections } from '../shared/corpus.ts'
import { embedPassages, embedQuery } from '../shared/embed.ts'
import { hitAtK, isRelevant, mean } from '../shared/metrics.ts'
import { DIM, loadVectors, recall, topK, truncate } from './common.ts'
import { save } from './results.ts'

const base = loadVectors('base.f32')
const queries = loadVectors('queries.f32')

const sections = loadDocuments().flatMap(({ doc, body }) =>
  splitSections(body).map(({ content }) => ({ doc, content })),
)
const sectionVectors = await embedPassages(sections.map((s) => s.content))
const questions = loadQuestions().filter((q) => q.type !== 'unanswerable')
const questionVectors: number[][] = []
for (const q of questions) questionVectors.push(await embedQuery(q.question))

const fullBase = base.map((v) => truncate(v, DIM))
const truth = queries.map((q) => topK(truncate(q, DIM), fullBase, 10))

const rows: Record<string, unknown>[] = []
for (const dim of [384, 192, 96, 48]) {
  const cut = base.map((v) => truncate(v, dim))
  const found = queries.map((q) => topK(truncate(q, dim), cut, 10))

  const cutSections = sectionVectors.map((v) => truncate(v, dim))
  const hits = questionVectors.map((q, i) => {
    const top = topK(truncate(q, dim), cutSections, 5)
    return hitAtK(
      top.map((id) => isRelevant(sections[id]!, questions[i]!)),
      5,
    )
  })
  rows.push({
    次元: dim,
    '再現率@10（384次元との一致）': Number(recall(truth, found).toFixed(3)),
    '題材の Hit@5': `${hits.filter((h) => h === 1).length} / ${questions.length}（${mean(hits).toFixed(3)}）`,
  })
}
console.table(rows)
save('dims', { rows })
