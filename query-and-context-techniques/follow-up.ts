// 会話の続きの質問を、そのまま検索した場合と、1つの質問に直した場合を比べる
import { embedQuery } from '../shared/embed.ts'
import { pool } from './database.ts'
import { rankAll, rankOf } from './ranking.ts'

const cases = [
  {
    previous: '夏季休暇は何日もらえる？',
    followUp: '契約社員の場合は？',
    standalone: '契約社員の夏季休暇は何日？',
    doc: 'annual-leave-contract.md',
    section: '特別休暇の違い',
  },
  {
    previous: '国内出張の宿泊費の上限はいくら？',
    followUp: '海外だといくら？',
    standalone: '海外出張の宿泊費の上限はいくら？',
    doc: 'travel-overseas.md',
    section: '宿泊費の上限',
  },
  {
    previous: '年次有給休暇は翌年に繰り越せる？',
    followUp: 'それはいつ消える？',
    standalone: '繰り越した年次有給休暇はいつ消える？',
    doc: 'annual-leave.md',
    section: '繰り越しと時効',
  },
]

const table = []
for (const c of cases) {
  const rank = async (query: string) =>
    rankOf(
      await rankAll(await embedQuery(query)),
      (row) => row.doc === c.doc && row.section === c.section,
    )
  table.push({
    前の質問: c.previous,
    続きの質問: c.followUp,
    そのまま: await rank(c.followUp),
    つなげただけ: await rank(`${c.previous} ${c.followUp}`),
    書き直し: await rank(c.standalone),
  })
}
console.table(table)
await pool.end()
