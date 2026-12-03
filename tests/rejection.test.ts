import { randomUUID } from 'node:crypto'

import { afterAll, beforeEach, describe, expect, it } from 'vitest'

import { prisma } from '../src/lib/prisma'
import { api, createCustomer, createMover, resetDatabase } from './helpers'

describe('POST /api/move-requests/:requestId/rejections', () => {
  const customerId = randomUUID()
  const moverId = randomUUID()

  const customer: Express.User = {
    id: customerId,
    role: 'CUSTOMER',
  }

  const mover: Express.User = {
    id: moverId,
    role: 'MOVER',
  }

  async function createMoveRequest(
    status: 'PENDING' | 'CONFIRMED' | 'COMPLETED' | 'EXPIRED' = 'PENDING',
  ) {
    const moveDate = new Date()
    moveDate.setUTCDate(moveDate.getUTCDate() + 14)

    return prisma.moveRequest.create({
      data: {
        customerId,
        moveType: 'HOME',
        moveDate,
        fromAddress: '서울 출발지',
        fromRegion: '서울',
        toAddress: '서울 도착지',
        toRegion: '서울',
        status,
      },
    })
  }

  function rejectRequest(
    requestId: string,
    user?: Express.User,
    body?: { reason?: string | null },
  ) {
    const request = api(user).post(`/api/move-requests/${requestId}/rejections`)

    return body === undefined ? request : request.send(body)
  }

  beforeEach(async () => {
    await resetDatabase()
    await createCustomer(customerId, '테스트 고객')
    await createMover(moverId, {
      nickname: '테스트 기사님',
    })
  })

  afterAll(async () => {
    await prisma.$disconnect()
  })

  it('기사님이 요청을 반려하면 201과 반려 정보를 반환한다', async () => {
    const request = await createMoveRequest()

    const res = await rejectRequest(request.id, mover)

    expect(res.status).toBe(201)
    expect(res.body).toMatchObject({
      moveRequest: {
        id: request.id,
        customerName: '테스트 고객',
        moveType: 'HOME',
        status: 'PENDING',
        isDesignated: false,
      },
      rejectedAt: expect.any(String),
      reason: null,
    })

    const saved = await prisma.requestRejection.findUnique({
      where: {
        moveRequestId_moverId: {
          moveRequestId: request.id,
          moverId,
        },
      },
    })

    expect(saved).not.toBeNull()
    expect(res.body.rejectedAt).toBe(saved?.createdAt.toISOString())
  })

  it('지정받은 요청도 반려할 수 있다', async () => {
    const request = await createMoveRequest()

    await prisma.designatedRequest.create({
      data: {
        moveRequestId: request.id,
        moverId,
      },
    })

    const res = await rejectRequest(request.id, mover)

    expect(res.status).toBe(201)
    expect(res.body.moveRequest.isDesignated).toBe(true)
  })

  it('지정 요청을 반려하면 고객에게 알림을 보낸다', async () => {
    const request = await createMoveRequest()

    await prisma.designatedRequest.create({
      data: {
        moveRequestId: request.id,
        moverId,
      },
    })

    const res = await rejectRequest(request.id, mover)

    expect(res.status).toBe(201)

    const notification = await prisma.notification.findMany({
      where: {
        moveRequestId: request.id,
        type: 'DESIGNATED_REQUEST_REJECTED',
      },
    })

    expect(notification).toEqual([
      expect.objectContaining({
        userId: customerId,
        payload: expect.objectContaining({
          moverNickname: '테스트 기사님',
          moveType: 'HOME',
        }),
      }),
    ])
  })

  it('지정하지 않은 요청을 반려하면 알림을 보내지 않는다', async () => {
    const request = await createMoveRequest()

    const res = await rejectRequest(request.id, mover)

    expect(res.status).toBe(201)

    const count = await prisma.notification.count({
      where: {
        moveRequestId: request.id,
        type: 'DESIGNATED_REQUEST_REJECTED',
      },
    })

    expect(count).toBe(0)
  })

  it('지정 요청을 다시 반려해도 알림은 하나다', async () => {
    const request = await createMoveRequest()

    await prisma.designatedRequest.create({
      data: {
        moveRequestId: request.id,
        moverId,
      },
    })

    const first = await rejectRequest(request.id, mover)
    const second = await rejectRequest(request.id, mover)

    expect(first.status).toBe(201)
    expect(second.status).toBe(201)

    const count = await prisma.notification.count({
      where: {
        moveRequestId: request.id,
        type: 'DESIGNATED_REQUEST_REJECTED',
      },
    })

    expect(count).toBe(1)
  })

  it('반려한 요청은 받은 요청 목록에서 제외된다', async () => {
    // 테스트용 이사 요청 생성
    const request = await createMoveRequest()

    // 반려 전 받은 요청 목록 조회
    const before = await api(mover).get('/api/movers/me/received-requests')

    expect(before.status).toBe(200)
    expect(
      before.body.items.some((item: { id: string }) => item.id === request.id),
    ).toBe(true)

    // 반려 API 호출
    const rejected = await rejectRequest(request.id, mover)
    expect(rejected.status).toBe(201)

    const after = await api(mover).get('/api/movers/me/received-requests')

    expect(after.status).toBe(200)
    // 반려 후에는 해당 요청이 없어야 함
    expect(
      after.body.items.some((item: { id: string }) => item.id === request.id),
    ).toBe(false)
  })

  it('동일한 요청을 다시 반려해도 기록이 중복되지 않는다', async () => {
    const request = await createMoveRequest()

    const first = await rejectRequest(request.id, mover)
    const second = await rejectRequest(request.id, mover)

    expect(first.status).toBe(201)
    expect(second.status).toBe(201)
    expect(second.body.rejectedAt).toBe(first.body.rejectedAt)

    const count = await prisma.requestRejection.count({
      where: {
        moveRequestId: request.id,
        moverId,
      },
    })

    expect(count).toBe(1)
  })

  it('반려 이후 같은 요청에 견적을 보낼 수 없다', async () => {
    const request = await createMoveRequest()

    const rejected = await rejectRequest(request.id, mover)
    expect(rejected.status).toBe(201)

    const res = await api(mover)
      .post(`/api/move-requests/${request.id}/quotes`)
      .send({ price: 300000 })

    expect(res.status).toBe(409)
    expect(res.body.error.code).toBe('MOVER_ALREADY_RESPONDED')
  })

  it('이미 견적을 보낸 요청은 반려할 수 없다', async () => {
    const request = await createMoveRequest()

    await prisma.quote.create({
      data: {
        moveRequestId: request.id,
        moverId,
        price: 300000,
      },
    })

    const res = await rejectRequest(request.id, mover)

    expect(res.status).toBe(409)
    expect(res.body.error.code).toBe('MOVER_ALREADY_RESPONDED')
  })

  it('비로그인 사용자는 반려할 수 없다', async () => {
    const request = await createMoveRequest()

    const res = await rejectRequest(request.id)

    expect(res.status).toBe(401)
    expect(res.body.error.code).toBe('UNAUTHORIZED')
  })

  it('일반 유저는 반려할 수 없다', async () => {
    const request = await createMoveRequest()

    const res = await rejectRequest(request.id, customer)

    expect(res.status).toBe(403)
    expect(res.body.error.code).toBe('FORBIDDEN')
  })

  it('프로필 없는 기사님은 반려할 수 없다', async () => {
    const request = await createMoveRequest()
    const otherMoverId = randomUUID()

    await prisma.user.create({
      data: {
        id: otherMoverId,
        role: 'MOVER',
        name: '프로필 없는 기사님',
      },
    })

    const res = await rejectRequest(request.id, {
      id: otherMoverId,
      role: 'MOVER',
    })

    expect(res.status).toBe(403)
    expect(res.body.error.code).toBe('PROFILE_REQUIRED')
  })

  it('잘못된 요청 ID는 공통 ValidationError 형식으로 반환한다', async () => {
    const res = await rejectRequest('invalid-id', mover)

    expect(res.status).toBe(400)
    expect(res.body).toMatchObject({
      error: {
        code: 'VALIDATION_ERROR',
        message: expect.any(String),
        details: expect.any(Array),
      },
    })

    expect(res.body.error.details).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          field: 'requestId',
          reason: expect.any(String),
        }),
      ]),
    )
  })

  it('존재하지 않는 요청은 404를 반환한다', async () => {
    const res = await rejectRequest(randomUUID(), mover)

    expect(res.status).toBe(404)
    expect(res.body.error.code).toBe('NOT_FOUND')
  })

  it.each(['CONFIRMED', 'COMPLETED', 'EXPIRED'] as const)(
    '%s 상태의 요청은 반려할 수 없다',
    async (status) => {
      const request = await createMoveRequest(status)

      const res = await rejectRequest(request.id, mover)

      expect(res.status).toBe(409)
      expect(res.body.error.code).toBe('REQUEST_NOT_PENDING')
    },
  )

  it('반려 사유를 입력하면 저장하고 응답에 반환한다', async () => {
    const request = await createMoveRequest()
    const reason = '해당 날짜에는 이사 진행이 어렵습니다.'

    const res = await rejectRequest(request.id, mover, { reason })

    expect(res.status).toBe(201)
    expect(res.body.reason).toBe(reason)

    const saved = await prisma.requestRejection.findUniqueOrThrow({
      where: {
        moveRequestId_moverId: {
          moveRequestId: request.id,
          moverId,
        },
      },
    })

    expect(saved.reason).toBe(reason)
  })

  it.each([
    ['빈 문자열', ''],
    ['공백 문자열', '   '],
  ])('%s을 입력하면 null로 저장한다', async (_, reason) => {
    const request = await createMoveRequest()

    const res = await rejectRequest(request.id, mover, { reason })

    expect(res.status).toBe(201)
    expect(res.body.reason).toBeNull()
  })

  it('반려 사유를 생략하면 null로 저장한다', async () => {
    const request = await createMoveRequest()

    const res = await rejectRequest(request.id, mover)

    const saved = await prisma.requestRejection.findUniqueOrThrow({
      where: {
        moveRequestId_moverId: {
          moveRequestId: request.id,
          moverId,
        },
      },
    })

    expect(res.status).toBe(201)
    expect(res.body.reason).toBeNull()
    expect(saved.reason).toBeNull()
  })

  it('중복 반려 시 최초 반려 사유를 유지한다', async () => {
    const request = await createMoveRequest()

    const first = await rejectRequest(request.id, mover, {
      reason: '첫 번째 사유',
    })
    const second = await rejectRequest(request.id, mover, {
      reason: '변경하려는 사유',
    })

    expect(first.status).toBe(201)
    expect(second.status).toBe(201)
    expect(second.body.reason).toBe('첫 번째 사유')

    const saved = await prisma.requestRejection.findUniqueOrThrow({
      where: {
        moveRequestId_moverId: {
          moveRequestId: request.id,
          moverId,
        },
      },
    })

    expect(saved.reason).toBe('첫 번째 사유')
  })

  it('반려 사유가 문자열이 아니면 400을 반환한다', async () => {
    const request = await createMoveRequest()

    const res = await api(mover)
      .post(`/api/move-requests/${request.id}/rejections`)
      .send({ reason: 123 })

    expect(res.status).toBe(400)
    expect(res.body.error.code).toBe('VALIDATION_ERROR')

    const count = await prisma.requestRejection.count({
      where: {
        moveRequestId: request.id,
        moverId,
      },
    })

    expect(count).toBe(0)
  })

  it('반려 사유의 앞뒤 공백을 제거하여 저장한다', async () => {
    const request = await createMoveRequest()

    const res = await rejectRequest(request.id, mover, {
      reason: ' 일정이 어렵습니다. ',
    })

    expect(res.status).toBe(201)
    expect(res.body.reason).toBe('일정이 어렵습니다.')
  })
})
