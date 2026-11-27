import pg from 'pg'
import { env } from '../config/env'
import { logger } from './logger'

export const dbPool = new pg.Pool({
  connectionString: env.DATABASE_URL,
  max: 10,
  connectionTimeoutMillis: 5_000,
  application_name: 'moving-api',
})

dbPool.on('error', (err) => logger.error({ err }, 'DB pool error'))
