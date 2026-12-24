import Anthropic from '@anthropic-ai/sdk'
import { isNotFound } from './checks.ts'
import { pool } from './database.ts'
import { generateAnswer } from './generate.ts'
import { searchChunks } from './search-chunks.ts'

const question = process.argv[2] ?? '契約社員の有給休暇は何日？'
const hits = await searchChunks(pool, question)
await pool.end()

if (!process.env.ANTHROPIC_API_KEY) {
  console.log('ANTHROPIC_API_KEY がないので、API は呼びません。')
  console.log('送る予定のリクエストは npm run request で表示できます。')
} else {
  const { text, footnotes } = await generateAnswer(new Anthropic(), question, hits)
  console.log(text)
  console.log()
  for (const [i, note] of footnotes.entries()) {
    console.log(`[${i + 1}] ${note.title}\n${note.citedText}\n`)
  }
  if (isNotFound(text)) {
    console.log('検索で近かった節（答えが書かれているとは限りません）')
    for (const hit of hits) console.log(`- ${hit.doc} > ${hit.section}`)
  }
}
