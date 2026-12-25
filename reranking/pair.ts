// リランカーが出す点を、短い例で見る
import { BGE_M3, JA_XSMALL, loadReranker } from './rerank.ts'

const question = '有給休暇は何日もらえる？'
const passages = [
  '入社日に10日の年次有給休暇を付与する。',
  '有給休暇の申請は、勤怠システムから行う。',
  '交通費は月末までに精算する。',
].map((content) => ({ content }))

for (const model of [JA_XSMALL, BGE_M3]) {
  const rerank = await loadReranker(model)
  console.log(model.name)
  console.table(
    (await rerank(question, passages)).map(({ content, rerankScore }) => ({
      文章: content,
      点: rerankScore.toFixed(3),
    })),
  )
}
