import type Anthropic from '@anthropic-ai/sdk'

// content には思考のブロックも入るので、text のブロックだけを取り出す。
// 途中で止まった出力は使わない
export function textOf(response: Anthropic.Message): string {
  if (response.stop_reason !== 'end_turn') {
    throw new Error(`最後まで返りませんでした: ${response.stop_reason}`)
  }
  return response.content
    .flatMap((block) => (block.type === 'text' ? [block.text] : []))
    .join('')
    .trim()
}
