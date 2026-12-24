// 同じ質問を、役割を変えて検索する
import { pool } from './database.ts'
import { formatHits, searchAs, type Role } from './search.ts'

const questions = process.argv[2]
  ? [process.argv[2]]
  : ['残業が多い部下がいるとき、上司は何をする？', '賞与はどうやって計算される？']
const roles: Role[] = ['member', 'manager', 'hr']

for (const question of questions) {
  console.log(`\n質問: ${question}`)
  for (const role of roles) {
    console.log(` ${role}`)
    console.log(formatHits(await searchAs(pool, role, question, 3)))
  }
}
await pool.end()
