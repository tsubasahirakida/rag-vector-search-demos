import { loadDocuments, splitSections } from '../shared/corpus.ts'
import { countTokens, embedPassages } from '../shared/embed.ts'
import { dot } from './vector-math.ts'

const documents = loadDocuments()
const sections = documents.flatMap((d) => splitSections(d.body))

// 1. 文字数とトークン数の関係（本文全体）
let chars = 0
let tokens = 0
let over = 0
for (const { content } of sections) {
  const count = await countTokens(content)
  chars += [...content].length
  tokens += count
  if ((await countTokens(`passage: ${content}`)) > 512) over++
}
console.log(`節 ${sections.length} 個: ${chars} 字 / ${tokens} トークン`)
console.log(`1トークンあたり ${(chars / tokens).toFixed(2)} 字`)
console.log(`512トークンを超える節: ${over} 個`)

for (const text of ['有給休暇', 'KX-200S', 'paid leave']) {
  console.log(`「${text}」: ${await countTokens(text)} トークン`)
}

// 2. 長い節の後半を書き換えても、埋め込みは変わるか
const long = sections.find((s) => s.section === '訪問修理の流れ')!.content
const tail = '\nなお、この手順はすべて廃止し、訪問修理は行いません。'
const head = [...long].slice(0, 200).join('')

console.log(`\n長い節: ${[...long].length} 字 / ${await countTokens(`passage: ${long}`)} トークン`)

// 512トークンに収まるのは先頭の何字までか
let fits = 0
while ((await countTokens(`passage: ${[...long].slice(0, fits + 1).join('')}`)) <= 512) fits++
console.log(`512トークンに収まるのは先頭の約 ${fits} 字`)

const [a, b] = await embedPassages([long, long + tail])
console.log('末尾に1文を足す前後の類似度:', dot(a!, b!).toFixed(6))
console.log(
  '値がすべて同じ:',
  a!.every((x, i) => x === b![i]),
)

console.log(
  `\n短い文章: ${[...head].length} 字 / ${await countTokens(`passage: ${head}`)} トークン`,
)
const [c, d] = await embedPassages([head, head + tail])
console.log('末尾に1文を足す前後の類似度:', dot(c!, d!).toFixed(6))
console.log(
  '値がすべて同じ:',
  c!.every((x, i) => x === d![i]),
)
