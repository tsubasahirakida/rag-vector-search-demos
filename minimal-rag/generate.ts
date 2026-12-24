import Anthropic from '@anthropic-ai/sdk'
import type { Prompt } from './prompt.ts'

export async function generateAnswer({ system, user }: Prompt): Promise<string> {
  const client = new Anthropic() // 環境変数 ANTHROPIC_API_KEY を読む
  const response = await client.messages.create({
    model: 'claude-sonnet-5-6',
    max_tokens: 16000, // 思考に使うトークンもこの中に数えられる
    system,
    messages: [{ role: 'user', content: user }],
  })

  if (response.stop_reason === 'refusal') {
    throw new Error('モデルが回答を拒否しました')
  }
  // content には思考のブロックが入ることがあるので、text のブロックだけを取り出す
  const text = response.content
    .flatMap((block) => (block.type === 'text' ? [block.text] : []))
    .join('')
  return response.stop_reason === 'max_tokens' ? `${text}\n（途中で打ち切られました）` : text
}
