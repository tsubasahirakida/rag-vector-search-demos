// 「全部入れる」「キャッシュする」「上位5件だけ入れる」「検索をツールにする」の費用を計算する。
// API は呼ばない。トークン数は e5 のトークナイザーの値で、Claude のトークン数とは違う
import { loadDocuments, loadQuestions } from '../shared/corpus.ts'
import { countTokens } from '../shared/embed.ts'
import { mean } from '../shared/metrics.ts'
import {
  breakEvenHitRate,
  cachedCost,
  PRICE,
  TOOL_USE_SYSTEM_TOKENS,
  toolLoopInputTokens,
  usd,
} from './pricing.ts'
import { buildSearch, loadChunks, type Chunk } from './search.ts'

const INSTRUCTION =
  '次の資料だけを根拠にして、質問に日本語で答えてください。資料にないことは「分かりません」と答えてください。'

const wrap = (source: string, text: string) => `<document source="${source}">\n${text}\n</document>`
const formatChunk = (chunk: Chunk) => wrap(`${chunk.doc} > ${chunk.section}`, chunk.content)

const documents = loadDocuments()
const allText = documents.map((d) => wrap(d.doc, d.body)).join('\n')
const publicText = documents
  .filter((d) => d.visibility === 'all')
  .map((d) => wrap(d.doc, d.body))
  .join('\n')

const allTokens = await countTokens(allText)
const publicTokens = await countTokens(publicText)
const instructionTokens = await countTokens(INSTRUCTION)

// 検索の評価に使う45問で、上位5件を実際に取り出して数える
const search = await buildSearch(loadChunks())
const questions = loadQuestions().filter((q) => q.type !== 'unanswerable')
const topTokensList: number[] = []
const questionTokensList: number[] = []
const topCharsList: number[] = []
for (const { question } of questions) {
  const top = await search(question, ['all', 'managers', 'hr'])
  const topText = top.map(formatChunk).join('\n')
  topTokensList.push(await countTokens(topText))
  topCharsList.push([...topText].length)
  questionTokensList.push(await countTokens(question))
}
const topTokens = Math.round(mean(topTokensList))
const questionTokens = Math.round(mean(questionTokensList))
const variableTokens = instructionTokens + questionTokens

// 「1トークン = 1字」と置く場合の値
const allChars = [...allText].length
const topChars = Math.round(mean(topCharsList))
const variableChars = Math.round(
  [...INSTRUCTION].length + mean(questions.map((q) => [...q.question].length)),
)

console.log('## 題材の大きさ（e5 のトークナイザー）')
console.log(`文書 ${documents.length} 本、${[...allText].length} 字（区切りのタグを含む）`)
console.log(`全部の文書: ${allTokens} トークン`)
console.log(`visibility が all の文書だけ: ${publicTokens} トークン`)
console.log(`上位5件（45問の平均）: ${topTokens} トークン`)
console.log(`指示と質問: ${variableTokens} トークン`)

const format = (value: number) => `$${value.toFixed(5)}`

function table(fixed: number, top: number, variable: number) {
  const rows = [
    ['全部入れる（キャッシュなし）', usd(fixed + variable, PRICE.input)],
    ['全部入れる（5分のキャッシュに当たった）', cachedCost(fixed, variable, 1, PRICE.cacheWrite5m)],
    ['全部入れる（キャッシュに書き込んだ）', cachedCost(fixed, variable, 0, PRICE.cacheWrite5m)],
    ['上位5件だけ入れる', usd(top + variable, PRICE.input)],
  ] as const
  for (const [name, cost] of rows) {
    console.log(`${name}\t1問 ${format(cost)}\t1万問 $${(cost * 10_000).toFixed(2)}`)
  }
}

console.log('\n## 入力の費用（計算値。Claude Sonnet 5.6、出力は含まない）')
table(allTokens, topTokens, variableTokens)

console.log('\n## 1トークン = 1字と仮に置いた場合')
table(allChars, topChars, variableChars)

console.log('\n## キャッシュが得になるヒット率')
console.log(`5分のキャッシュ: ${(breakEvenHitRate(PRICE.cacheWrite5m) * 100).toFixed(0)}% を超える`)
console.log(
  `1時間のキャッシュ: ${(breakEvenHitRate(PRICE.cacheWrite1h) * 100).toFixed(0)}% を超える`,
)

console.log('\n## 知識が増えたら（1問の入力の費用。上位5件の量は変わらないと置く）')
for (const tokens of [allTokens, 200_000, 900_000]) {
  const all = usd(tokens + variableTokens, PRICE.input)
  const hit = cachedCost(tokens, variableTokens, 1, PRICE.cacheWrite5m)
  console.log(
    `${tokens} トークン\tキャッシュなし ${format(all)}\tキャッシュに当たった ${format(hit)}`,
  )
}

console.log(
  '\n## 検索をツールにした場合（キャッシュなし。ツールの定義と、モデルの出力の分は足していない）',
)
for (const searches of [1, 3]) {
  const base = variableTokens + TOOL_USE_SYSTEM_TOKENS
  const tokens = toolLoopInputTokens(base, topTokens, searches)
  console.log(
    `検索 ${searches} 回（API の呼び出し ${searches + 1} 回）: ${tokens} トークン、${format(usd(tokens, PRICE.input))}`,
  )
}

console.log(`\n参考: 出力が500トークンなら、出力の費用は ${format(usd(500, PRICE.output))}`)
