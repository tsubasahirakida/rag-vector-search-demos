// Contextual Retrieval: チャンクごとに、文書の中での位置づけを LLM に書かせて、先頭に付ける。
// API キーが要り、料金がかかる
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import Anthropic from '@anthropic-ai/sdk'
import { loadDocuments, splitSections } from '../shared/corpus.ts'
import { textOf } from './response.ts'

// 指示の文は、Anthropic の記事の例を日本語にしたもの
function request(document: string, chunk: string): Anthropic.MessageCreateParamsNonStreaming {
  return {
    model: 'claude-sonnet-5-6',
    max_tokens: 2048, // 思考に使うトークンもこの中に数えられる
    output_config: { effort: 'low' },
    messages: [
      {
        role: 'user',
        content: [
          // 同じ文書のチャンクでは、ここまでが共通なのでキャッシュする
          {
            type: 'text',
            text: `<document>\n${document}\n</document>`,
            cache_control: { type: 'ephemeral' },
          },
          {
            type: 'text',
            text: `次は、上の文書から切り出したチャンクです。
<chunk>
${chunk}
</chunk>
このチャンクを検索で見つけやすくするために、文書全体の中でのこのチャンクの位置づけを、短く簡潔に書いてください。位置づけの文だけを答え、ほかには何も書かないでください。`,
          },
        ],
      },
    ],
  }
}

if (!process.env.ANTHROPIC_API_KEY) {
  console.log('ANTHROPIC_API_KEY がないので、API は呼びません。1件目のリクエストは次のとおりです。')
  const [first] = loadDocuments()
  const [section] = splitSections(first!.body)
  const sample = request(`# ${first!.title}\n（本文は省略）`, section!.content)
  console.log(JSON.stringify(sample, null, 2))
} else {
  const client = new Anthropic()
  const results = []
  let cacheRead = 0
  // 1件ずつ順に呼ぶ。並べて送ると、キャッシュが書かれる前に次が届いて当たらない
  for (const { doc, title, body } of loadDocuments()) {
    for (const { section, content } of splitSections(body)) {
      const response = await client.messages.create(request(`# ${title}\n\n${body}`, content))
      cacheRead += response.usage.cache_read_input_tokens ?? 0
      const context = textOf(response)
      // 検索用には「文脈 + 本文」を埋め込み、生成モデルに渡すのは元の本文にする
      results.push({ doc, section, content, context, textToEmbed: `${context}\n\n${content}` })
    }
  }
  const dir = join(import.meta.dirname, 'results')
  mkdirSync(dir, { recursive: true })
  writeFileSync(join(dir, 'contextualized.json'), JSON.stringify(results, null, 2))
  console.log(`${results.length} 件。キャッシュから読んだトークン: ${cacheRead}`)
}
