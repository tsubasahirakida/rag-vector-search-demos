import { pool } from './database.ts'
import { tokenize } from './tokenize.ts'

const text = '契約社員の有給休暇は何日ですか'
console.log(`文: ${text}\n`)

const { rows } = await pool.query<{ bigm: string[]; mecab: string[] }>(
  `SELECT show_bigm($1) AS bigm,
          ARRAY(SELECT (token::jsonb) ->> 'value'
                FROM unnest(pgroonga_tokenize($1, 'tokenizer', 'TokenMecab')) AS token) AS mecab`,
  [text],
)
console.log('pg_bigm（2文字ずつ）:', rows[0]!.bigm.join(' | '))
console.log('PGroonga の TokenMecab:', rows[0]!.mecab.join(' | '))
console.log('Intl.Segmenter + ひらがなを捨てる:', tokenize(text).join(' | '))
await pool.end()
