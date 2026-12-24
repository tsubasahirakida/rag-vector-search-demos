import type Anthropic from '@anthropic-ai/sdk'
import { renderAnswer, type RenderedAnswer } from './citations.ts'
import { buildRequest, type Chunk } from './request.ts'

// truncated は、max_tokens で回答が途中で切れたことを表す
export async function generateAnswer(
  client: Anthropic,
  question: string,
  chunks: Chunk[],
): Promise<RenderedAnswer & { truncated: boolean }> {
  const response = await client.messages.create(buildRequest(question, chunks))

  if (response.stop_reason === 'refusal') {
    throw new Error('モデルが回答を拒否しました')
  }
  const answer = renderAnswer(response.content)
  const truncated = response.stop_reason === 'max_tokens'
  // 画面に出す本文にだけ断りを足す。判定に渡す plainText には足さない
  if (truncated) answer.text += '\n（途中で打ち切られました）'
  return { ...answer, truncated }
}
