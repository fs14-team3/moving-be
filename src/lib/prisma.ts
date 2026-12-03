import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaClient } from '../generated/prisma/client'
import { dbPool } from './db-pool'

const adapter = new PrismaPg(dbPool, { disposeExternalPool: true })

export const prisma = new PrismaClient({ adapter })
