import { createPool } from '../shared/db.ts'

export const pool = createPool('postgresql://postgres:postgres@127.0.0.1:54310/postgres')
