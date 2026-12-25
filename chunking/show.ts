// 1つの質問の正解が、切り方ごとにどんなチャンクに入っているかを表示する
// 使い方: npm run show -- p12
import { loadDocuments, loadQuestions } from '../shared/corpus.ts'
import { isRelevant } from '../shared/metrics.ts'
import { STRATEGIES } from './strategies.ts'

const id = process.argv[2] ?? 'p12'
const question = loadQuestions().find((q) => q.id === id)
if (!question?.doc) throw new Error(`正解のある質問の id を指定してください: ${id}`)

const document = loadDocuments().find((d) => d.doc === question.doc)!
console.log(`${id}: ${question.question}`)
console.log(`正解の文字列: ${question.evidence}`)

for (const { name, chunk } of STRATEGIES) {
  const relevant = chunk(document).filter((c) => isRelevant(c, question))
  console.log(`\n===== ${name} =====`)
  console.log(relevant[0]?.content ?? '（どのチャンクにも、正解の文字列が全部は入っていない）')
}
