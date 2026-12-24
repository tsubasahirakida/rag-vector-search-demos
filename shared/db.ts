import pg from 'pg'

// 接続先は、環境変数 DATABASE_URL があればそれを、なければ章ごとの既定値を使う
export function createPool(defaultUrl: string): pg.Pool {
  return new pg.Pool({ connectionString: process.env.DATABASE_URL ?? defaultUrl })
}
