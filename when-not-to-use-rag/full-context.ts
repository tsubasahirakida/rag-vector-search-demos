// 検索せずに、文書を全部 system に入れてキャッシュする。
// ANTHROPIC_API_KEY がなければ、送る内容の大きさを表示して終わる
import Anthropic from '@anthropic-ai/sdk'
import { loadDocuments } from '../shared/corpus.ts'

// 利用者が見てよい文書だけを入れる。順番を固定しないと、キャッシュに当たらない
const handbook = loadDocuments()
  .filter((d) => d.visibility === 'all')
  .map((d) => `<document source="${d.doc}">\n${d.body}\n</document>`)
  .join('\n')

const system: Anthropic.TextBlockParam[] = [
  { type: 'text', text: '次の資料だけを根拠に答える。資料になければ「分かりません」と答える。' },
  // この行までがキャッシュされる。質問は、この後ろ（messages）に置く
  { type: 'text', text: handbook, cache_control: { type: 'ephemeral' } },
]

const question = process.argv[2] ?? '契約社員の有給休暇は何日？'

if (!process.env.ANTHROPIC_API_KEY) {
  console.log('ANTHROPIC_API_KEY がないので、API は呼びません')
  console.log(`system に入る資料: ${[...handbook].length} 字`)
  process.exit(0)
}

const client = new Anthropic()
const response = await client.messages.create({
  model: 'claude-sonnet-5-6',
  max_tokens: 16000,
  system,
  messages: [{ role: 'user', content: question }],
})
if (response.stop_reason === 'refusal') {
  throw new Error('モデルが回答を拒否しました')
}
for (const block of response.content) if (block.type === 'text') console.log(block.text)
if (response.stop_reason === 'max_tokens') console.log('（途中で打ち切られました）')
// cache_creation_input_tokens は書き込み、cache_read_input_tokens は読み取り
console.log(response.usage)
