// PostgreSQL の標準の全文検索と pg_trgm が、日本語で外れる所を確かめる
import pg from 'pg'
import { pool } from './database.ts'

const sentence = '契約社員の有給休暇は何日ですか。VPNの接続でE-4012が出ます'
const { rows: lexemes } = await pool.query<{ v: string; hit: boolean }>(
  `SELECT to_tsvector('simple', $1)::text AS v,
          to_tsvector('simple', $1) @@ plainto_tsquery('simple', '有給休暇') AS hit`,
  [sentence],
)
console.log("to_tsvector('simple'):", lexemes[0]!.v)
console.log('「有給休暇」で当たるか:', lexemes[0]!.hit)

// ロケールの違うデータベースを作って、同じ関数を比べる
await pool.query('DROP DATABASE IF EXISTS c_locale WITH (FORCE)')
await pool.query("CREATE DATABASE c_locale TEMPLATE template0 LOCALE 'C'")
const cLocale = new pg.Pool({
  connectionString: 'postgresql://postgres:postgres@127.0.0.1:54308/c_locale',
})
await cLocale.query('CREATE EXTENSION pg_trgm; CREATE EXTENSION pg_bigm')

for (const [name, db] of [
  ['en_US.utf8', pool],
  ['C', cLocale],
] as const) {
  const { rows } = await db.query<{ trgm: number; bigm: number }>(
    `SELECT cardinality(show_trgm('有給休暇')) AS trgm, cardinality(show_bigm('有給休暇')) AS bigm`,
  )
  console.log(`ロケール ${name}: trigram ${rows[0]!.trgm} 個、bigram ${rows[0]!.bigm} 個`)
}
await cLocale.end()
await pool.query('DROP DATABASE c_locale')

// 2文字の語で、インデックスが使われるかを 10万行で確かめる
const client = await pool.connect()
await client.query(`
  CREATE TEMP TABLE trgm_rows AS
  SELECT CASE WHEN g % 1000 = 0 THEN '年次有給休暇の付与日数'
              ELSE md5(g::text) || '交通費の精算は月末までに行う' END AS body
  FROM generate_series(1, 100000) AS g;
  CREATE TEMP TABLE bigm_rows AS SELECT * FROM trgm_rows;
  CREATE INDEX ON trgm_rows USING gin (body gin_trgm_ops);
  CREATE INDEX ON bigm_rows USING gin (body gin_bigm_ops);
  ANALYZE trgm_rows;
  ANALYZE bigm_rows;
`)
for (const table of ['trgm_rows', 'bigm_rows']) {
  for (const word of ['有給休暇', '有給']) {
    const { rows } = await client.query<{ 'QUERY PLAN': string }>(
      `EXPLAIN (COSTS OFF) SELECT * FROM ${table} WHERE body LIKE '%${word}%'`,
    )
    console.log(`\n${table} を「${word}」で検索:`)
    for (const row of rows) console.log(`  ${row['QUERY PLAN']}`)
  }
}

// PGroonga のインデックスがある列では、LIKE の結果が変わることがある
await client.query('CREATE TEMP TABLE like_rows AS SELECT content FROM chunks')
const count = async () => {
  const { rows } = await client.query<{ n: number }>(
    "SELECT count(*)::int AS n FROM like_rows WHERE content LIKE '%FS-28%'",
  )
  return rows[0]!.n
}
console.log("\ncontent LIKE '%FS-28%' の件数")
console.log(`  インデックスなし: ${await count()} 件`)
// 289件だと順次走査が選ばれることがあるので、インデックスを使わせる
await client.query('SET enable_seqscan = off')
for (const tokenizer of ['TokenMecab', 'TokenBigram']) {
  await client.query(
    `CREATE INDEX like_rows_idx ON like_rows USING pgroonga (content) WITH (tokenizer = '${tokenizer}')`,
  )
  console.log(`  PGroonga のインデックス（${tokenizer}）: ${await count()} 件`)
  await client.query('DROP INDEX like_rows_idx')
}
await client.query('RESET enable_seqscan')
client.release()
await pool.end()
