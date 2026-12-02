import { AppError } from '../errors/app-error'
import { prisma } from '../lib/prisma'
import {
  moveRequestDetailsSelect,
  toRequestForMover,
} from './move-request.service'
import { createNotification } from './notification-creation.service'

function assertMover(viewer: Express.User | undefined): string {
  if (!viewer) {
    throw new AppError('UNAUTHORIZED')
  }

  if (viewer.role !== 'MOVER') {
    throw new AppError('FORBIDDEN')
  }

  return viewer.id
}

function getToday(): Date {
  const today = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Seoul',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date())

  return new Date(`${today}T00:00:00.000Z`)
}

export async function rejectMoveRequest(
  viewer: Express.User | undefined,
  requestId: string,
  reason: string | null = null,
) {
  const moverId = assertMover(viewer)

  const mover = await prisma.moverProfile.findUnique({
    where: { userId: moverId },
    select: { userId: true, nickname: true },
  })

  if (!mover) {
    throw new AppError('PROFILE_REQUIRED')
  }

  return prisma.$transaction(async (tx) => {
    // 견적 제출과 반려 요청의 동시 실행을 직렬화
    const locked = await tx.$queryRaw<Array<{ id: string }>>`
      SELECT id
      FROM move_requests
      WHERE id = ${requestId}::uuid
      FOR UPDATE
    `

    if (locked.length === 0) {
      throw new AppError('NOT_FOUND')
    }

    const moveRequest = await tx.moveRequest.findUniqueOrThrow({
      where: { id: requestId },
      include: { items: moveRequestDetailsSelect.items },
    })

    // 기존에 받은 요청 목록에 나타날 수 있는 요청만 반려
    if (moveRequest.status !== 'PENDING' || moveRequest.moveDate < getToday()) {
      throw new AppError('REQUEST_NOT_PENDING')
    }

    // 이미 견적을 제출했다면 반려 불가
    const existingQuote = await tx.quote.findFirst({
      where: {
        moveRequestId: requestId,
        moverId,
      },
      select: { id: true },
    })

    if (existingQuote) {
      throw new AppError('MOVER_ALREADY_RESPONDED')
    }

    // 새로 반려할 알림만 보내기 위해 기존 기록 조회
    const existingRejection = await tx.requestRejection.findUnique({
      where: {
        moveRequestId_moverId: {
          moveRequestId: requestId,
          moverId,
        },
      },
      select: { moverId: true },
    })

    // 중복 반려 시 기존 기록 유지
    const rejection = await tx.requestRejection.upsert({
      where: {
        moveRequestId_moverId: {
          moveRequestId: requestId,
          moverId,
        },
      },
      update: {},
      create: {
        moveRequestId: requestId,
        moverId,
        reason,
      },
    })

    const customer = await tx.user.findUnique({
      where: { id: moveRequest.customerId },
      select: { name: true },
    })

    const designation = await tx.designatedRequest.findUnique({
      where: {
        moveRequestId_moverId: {
          moveRequestId: requestId,
          moverId,
        },
      },
      select: { moverId: true },
    })

    if (!existingRejection && designation) {
      await createNotification(
        {
          type: 'DESIGNATED_REQUEST_REJECTED',
          userId: moveRequest.customerId,
          moveRequestId: requestId,
          payload: {
            moverNickname: mover.nickname?.trim() || '기사님',
            moveType: moveRequest.moveType,
          },
        },
        tx,
      )
    }

    return {
      moveRequest: toRequestForMover(
        moveRequest,
        customer?.name ?? null,
        designation !== null,
      ),
      rejectedAt: rejection.createdAt,
      reason: rejection.reason,
    }
  })
}
