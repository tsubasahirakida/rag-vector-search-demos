// LLM で質問を変える3つの方法（書き直し、複数の言い方、HyDE）。API キーが要り、料金がかかる
import Anthropic from '@anthropic-ai/sdk'
import { textOf } from './response.ts'

async function ask(client: Anthropic, system: string, user: string): Promise<string> {
  const response = await client.messages.create({
    model: 'claude-sonnet-5-6',
    max_tokens: 2048,
    output_config: { effort: 'low' },
    system,
    messages: [{ role: 'user', content: user }],
  })
  return textOf(response)
}

// 会話の続きの質問を、それだけで意味が通じる1つの質問にする
export function rewriteFollowUp(client: Anthropic, history: string[], question: string) {
  return ask(
    client,
    'あなたは社内文書の検索の前処理をします。これまでの質問を踏まえて、最後の質問を、それだけで意味が通じる1つの質問に書き直してください。質問には答えず、書き直した質問だけを返してください。',
    `これまでの質問:\n${history.join('\n')}\n\n最後の質問:\n${question}`,
  )
}

// 言い方を変えた検索文を作る。結果は RRF で混ぜる
export async function expandQuery(client: Anthropic, question: string): Promise<string[]> {
  const text = await ask(
    client,
    '次の質問と同じことを、社内規程の言い回しで3通りに言い換えてください。1行に1つ、番号や説明は付けないでください。',
    question,
  )
  return [question, ...text.split('\n').filter((line) => line.trim() !== '')]
}

// HyDE: 仮の回答を書かせる。これは検索にだけ使い、利用者には見せない
export function hypotheticalAnswer(client: Anthropic, question: string) {
  return ask(
    client,
    '次の質問に対する、社内規程の一節のような文章を2文で書いてください。事実が分からない部分は、もっともらしい内容で埋めてかまいません。',
    question,
  )
}

if (import.meta.main) {
  if (!process.env.ANTHROPIC_API_KEY) {
    console.log('ANTHROPIC_API_KEY がないので、API は呼びません。')
  } else {
    const client = new Anthropic()
    const question = process.argv[2] ?? '喫茶店でノートパソコンを開いて仕事をしてもいい？'
    console.log(await rewriteFollowUp(client, ['夏季休暇は何日もらえる？'], '契約社員の場合は？'))
    console.log(await expandQuery(client, question))
    console.log(await hypotheticalAnswer(client, question))
  }
}
