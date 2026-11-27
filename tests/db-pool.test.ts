import { afterAll, describe, expect, it } from 'vitest'
import { prisma } from '../src/lib/prisma'

afterAll(async () => {
  await prisma.$disconnect()
})

describe('DB 커넥션 풀', () => {
  it('Prisma 쿼리는 공용 풀의 커넥션으로 실행된다', async () => {
    const [row] = await prisma.$queryRaw<{ application_name: string }[]>`
      SELECT current_setting('application_name') AS application_name
    `

    expect(row.application_name).toBe('moving-api')
  })
})
