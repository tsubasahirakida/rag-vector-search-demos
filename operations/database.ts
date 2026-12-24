import { createPool } from '../shared/db.ts'

export const pool = createPool('postgres://postgres:postgres@127.0.0.1:54318/postgres')
