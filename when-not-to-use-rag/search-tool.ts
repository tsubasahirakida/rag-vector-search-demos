// 検索をツールにして、モデルに呼ばせる。
// ANTHROPIC_API_KEY がなければ、ツールの定義と、検索の結果の形を表示して終わる
import Anthropic from '@anthropic-ai/sdk'
import { buildSearch, loadChunks } from './search.ts'

const searchTool: Anthropic.Tool = {
  name: 'search_handbook',
  description:
    'サンプル商事の社内ハンドブック（就業規則、経費、情報システム、製品マニュアル）を意味の近さで検索し、' +
    '関係する節を最大5件返す。社内の制度や製品について答える前に使う。' +
    '1回で足りなければ、言い換えた検索語でもう一度呼ぶ。',
  input_schema: {
    type: 'object',
    properties: {
      query: { type: 'string', description: '探したい内容を表す日本語の短い文' },
    },
    required: ['query'],
  },
}

const search = await buildSearch(loadChunks())

// 見せてよい範囲は、ログインしている利用者からアプリが決める。ツールの引数にしない
async function runSearch(query: string): Promise<Anthropic.SearchResultBlockParam[]> {
  const chunks = await search(query, ['all'])
  return chunks.map((chunk) => ({
    type: 'search_result',
    source: chunk.doc,
    title: `${chunk.doc} > ${chunk.section}`,
    content: [{ type: 'text', text: chunk.content }],
    citations: { enabled: true },
  }))
}

const question = process.argv[2] ?? '契約社員の有給休暇は何日？'

if (!process.env.ANTHROPIC_API_KEY) {
  console.log('ANTHROPIC_API_KEY がないので、API は呼びません\n')
  console.log(JSON.stringify(searchTool, null, 2))
  console.log(`\n検索語を「${question}」にした場合に返る節`)
  for (const result of await runSearch(question)) console.log(`- ${result.title}`)
  process.exit(0)
}

const client = new Anthropic()
const messages: Anthropic.MessageParam[] = [{ role: 'user', content: question }]
const MAX_TURNS = 5 // 同じ検索を繰り返して止まらないことを防ぐ
let finished = false

for (let turn = 0; turn < MAX_TURNS; turn++) {
  const response = await client.messages.create({
    model: 'claude-sonnet-5-6',
    max_tokens: 16000,
    system:
      '社内の質問に、検索した資料を根拠にして答える。資料になければ「分かりません」と答える。',
    tools: [searchTool],
    messages,
  })
  // 応答の content は、変えずにそのまま会話に足す
  messages.push({ role: 'assistant', content: response.content })

  if (response.stop_reason !== 'tool_use') {
    for (const block of response.content) if (block.type === 'text') console.log(block.text)
    console.log(`\nstop_reason: ${response.stop_reason}`)
    finished = true
    break
  }

  // tool_use の1つにつき、tool_result を1つ返す
  const results: Anthropic.ToolResultBlockParam[] = []
  for (const block of response.content) {
    if (block.type !== 'tool_use') continue
    const { query } = block.input as { query?: unknown }
    if (typeof query !== 'string') {
      results.push({
        type: 'tool_result',
        tool_use_id: block.id,
        content: 'query は文字列で指定してください',
        is_error: true,
      })
      continue
    }
    console.log(`検索: ${query}`)
    results.push({ type: 'tool_result', tool_use_id: block.id, content: await runSearch(query) })
  }
  messages.push({ role: 'user', content: results })
}

// 上限まで検索を続けた場合も、利用者には何か返す
if (!finished) console.log(`${MAX_TURNS}回呼び出しても回答にならず、見つかりませんでした`)
