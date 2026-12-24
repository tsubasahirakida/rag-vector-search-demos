// 50問の回答を作り、まとめて調べる。API キーが要り、料金がかかる
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import Anthropic from '@anthropic-ai/sdk'
import { loadQuestions, type Question } from '../shared/corpus.ts'
import { mean } from '../shared/metrics.ts'
import { citesEvidence, isNotFound } from './checks.ts'
import { pool } from './database.ts'
import { generateAnswer } from './generate.ts'
import { faithfulness, judgeClaims, type Claim } from './judge.ts'
import { searchChunks } from './search-chunks.ts'

const questions = loadQuestions()

type Result = {
  id: string
  type: Question['type']
  question: string
  error?: string // 失敗した問いは、ここに理由が入る
  answer?: string
  notFound?: boolean
  citesEvidence?: boolean
  faithfulness?: number | null
  claims?: Claim[]
}

async function evaluateOne(client: Anthropic, q: Question): Promise<Result> {
  const hits = await searchChunks(pool, q.question)
  const { plainText, footnotes, truncated } = await generateAnswer(client, q.question, hits)
  // 途中で切れた回答は測らない。呼び出し側が失敗として記録する
  if (truncated) throw new Error('回答が max_tokens で打ち切られました')
  const sources = hits.map((hit) => `${hit.doc}\n${hit.content}`)
  const notFound = isNotFound(plainText)
  // 判定には、脚注の番号を付ける前の本文を渡す
  const claims = notFound ? [] : await judgeClaims(client, plainText, sources)
  return {
    id: q.id,
    type: q.type,
    question: q.question,
    answer: plainText,
    notFound,
    citesEvidence: citesEvidence(footnotes, q),
    faithfulness: faithfulness(claims, sources),
    claims,
  }
}

if (!process.env.ANTHROPIC_API_KEY) {
  console.log('ANTHROPIC_API_KEY がないので、実行しません。')
  console.log(
    `実行すると、${questions.length} 問で、回答の生成と判定の呼び出しが最大 ${questions.length * 2} 回になります。`,
  )
  await pool.end()
} else {
  const client = new Anthropic()
  const dir = join(import.meta.dirname, 'results')
  mkdirSync(dir, { recursive: true })
  const results: Result[] = []
  for (const q of questions) {
    try {
      results.push(await evaluateOne(client, q))
    } catch (error) {
      // 1問の失敗で止めない
      results.push({ id: q.id, type: q.type, question: q.question, error: String(error) })
    }
    // 途中で止まっても結果が残るように、1問ごとに書き出す。人が読んで確かめるためのもの
    writeFileSync(join(dir, 'answers.json'), JSON.stringify(results, null, 2))
  }
  await pool.end()

  // 失敗した問いは、以下の数と平均に入れない
  const done = results.filter((r) => r.error === undefined)
  const answerable = done.filter((r) => r.type !== 'unanswerable')
  const unanswerable = done.filter((r) => r.type === 'unanswerable')
  const scores = done.flatMap((r) => (typeof r.faithfulness === 'number' ? [r.faithfulness] : []))
  console.table({
    失敗した数: `${results.length - done.length} / ${results.length}`,
    '答えがない質問で「見つからない」と言えた': `${unanswerable.filter((r) => r.notFound).length} / ${unanswerable.length}`,
    '答えがある質問で「見つからない」と言った': `${answerable.filter((r) => r.notFound).length} / ${answerable.length}`,
    正解の根拠を出典に挙げた: `${answerable.filter((r) => r.citesEvidence).length} / ${answerable.length}`,
    'faithfulness の平均': scores.length ? mean(scores).toFixed(3) : '-',
  })
}
