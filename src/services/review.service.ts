import { GoogleGenAI } from '@google/genai'
import { AppError } from '../errors/app-error'
import type { Prisma } from '../generated/prisma/client'
import { boss } from '../lib/boss'
import { prisma } from '../lib/prisma'
import { reviewSummarySchema } from '../validators/review-summary.validator'
import type { ListMoverReviewsQuery } from '../validators/review.validator'
import { buildReviewSummaryPrompt } from './review-summary.prompt'

const RATING_SCORES = [1, 2, 3, 4, 5] as const

export async function countReviewsByRating(moverId: string) {
  const groups = await prisma.review.groupBy({
    by: ['rating'],
    where: reviewsOf(moverId),
    _count: { _all: true },
  })
  const countByRating = new Map(
    groups.map(({ rating, _count }) => [rating, _count._all]),
  )
  const counts = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 }
  for (const score of RATING_SCORES) {
    counts[score] = countByRating.get(score) ?? 0
  }
  return counts
}

export async function listMoverReviews(
  moverId: string,
  query: ListMoverReviewsQuery,
) {
  const mover = await prisma.moverProfile.findUnique({
    where: { userId: moverId },
    select: { userId: true },
  })
  if (!mover) throw new AppError('NOT_FOUND')

  const where: Prisma.ReviewWhereInput = {
    quote: { moverId },
    ...(query.keywordId
      ? {
          keywordMentions: {
            some: { keywordId: query.keywordId },
          },
        }
      : {}),
  }

  if (query.keywordId) {
    const reviewCount = await prisma.review.count({
      where: reviewsOf(moverId),
    })

    if (reviewCount < 10) {
      return {
        items: [],
        page: query.page,
        pageSize: query.pageSize,
        totalCount: 0,
        totalPages: 0,
      }
    }
  }
  const [totalCount, rows] = await Promise.all([
    prisma.review.count({ where }),
    prisma.review.findMany({
      where,
      orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
      select: {
        id: true,
        rating: true,
        content: true,
        createdAt: true,
        keywordMentions: {
          where: query.keywordId
            ? { keywordId: query.keywordId }
            : { keywordId: { in: [] } },
          select: {
            keywordId: true,
            evidence: true,
            start: true,
            end: true,
          },
        },
        quote: {
          select: {
            moveRequest: {
              select: {
                customer: { select: { user: { select: { name: true } } } },
              },
            },
          },
        },
      },
    }),
  ])

  return {
    items: rows.map(({ quote, ...review }) => ({
      ...review,
      customerName: maskName(quote.moveRequest.customer.user.name),
    })),
    page: query.page,
    pageSize: query.pageSize,
    totalCount,
    totalPages: Math.ceil(totalCount / query.pageSize),
  }
}

export async function listMoverReviewKeywords(moverId: string) {
  const mover = await prisma.moverProfile.findUnique({
    where: { userId: moverId },
    select: { userId: true },
  })

  if (!mover) throw new AppError('NOT_FOUND')

  const reviewCount = await prisma.review.count({
    where: reviewsOf(moverId),
  })

  // 리뷰가 10개 미만이면 키워드 정보를 공개하지 않음
  if (reviewCount < 10) {
    return { items: [] }
  }

  const groups = await prisma.reviewKeywordMention.groupBy({
    by: ['keywordId', 'sentiment'],
    where: {
      review: {
        quote: { moverId },
      },
    },
    _count: { _all: true },
  })

  const keywordIds = [...new Set(groups.map((group) => group.keywordId))]

  const keywords = await prisma.reviewKeyword.findMany({
    where: { id: { in: keywordIds } },
    select: {
      id: true,
      name: true,
      description: true,
      baseKey: true,
      parentBaseKey: true,
    },
  })

  const items = keywords.map((keyword) => {
    const counts = groups.filter((group) => group.keywordId === keyword.id)

    return {
      ...keyword,
      mentionCount: counts.reduce((sum, group) => sum + group._count._all, 0),
      positiveCount: counts
        .filter((group) => group.sentiment === 'POSITIVE')
        .reduce((sum, group) => sum + group._count._all, 0),
      negativeCount: counts
        .filter((group) => group.sentiment === 'NEGATIVE')
        .reduce((sum, group) => sum + group._count._all, 0),
      unclearCount: counts
        .filter((group) => group.sentiment === 'UNCLEAR')
        .reduce((sum, group) => sum + group._count._all, 0),
    }
  })

  items.sort(
    (a, b) => b.mentionCount - a.mentionCount || a.name.localeCompare(b.name),
  )

  return { items }
}

function reviewsOf(moverId: string) {
  return { quote: { moverId } } satisfies Prisma.ReviewWhereInput
}

function maskName(name: string | null) {
  const [first, ...rest] = Array.from(name?.trim() ?? '')
  return first ? first + '*'.repeat(rest.length) : null
}

export type Review = {
  rating: number
  content: string
}

async function generateReviewSummary(reviews: Review[]) {
  // api key 예외처리
  const apiKey = process.env.GEMINI_API_KEY
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY가 설정되지 않았습니다.')
  }
  // AI 리뷰 요약 생성
  const gemini = new GoogleGenAI({ apiKey })
  const response = await gemini.models.generateContent({
    model: 'gemini-3.5-flash-lite',
    contents: buildReviewSummaryPrompt(reviews),
    config: { responseMimeType: 'application/json' },
  })
  if (!response.text?.trim())
    throw new Error('Gemini 리뷰 요약 응답이 비어 있습니다.')

  // AI 응답 형식 검증
  const parsedResponse = JSON.parse(response.text)
  const validatedResponse = reviewSummarySchema.parse(parsedResponse)

  // 모든 리뷰를 한번씩 분석했는지 확인
  const indexes = validatedResponse.reviews.map((review) => review.index)
  if (indexes.length !== reviews.length)
    throw new Error('Gemini 리뷰 요약의 리뷰 개수가 일치하지 않습니다.')

  const indexSet = new Set(indexes)
  if (indexSet.size !== reviews.length)
    throw new Error('Gemini 리뷰 요약의 리뷰 index가 중복됩니다.')

  if (indexes.some((index) => index >= reviews.length))
    throw new Error('Gemini 리뷰 요약의 리뷰 index 범위가 올바르지 않습니다.')

  // 같은 리뷰 안에서 key가 중복되지 않는지 확인
  validatedResponse.reviews.forEach((review) => {
    const keys = review.aspects.map((aspect) => aspect.key)
    const keySet = new Set(keys)
    if (keys.length !== keySet.size)
      throw new Error('Gemini 리뷰 요약에 같은 항목이 중복됩니다.')
  })

  // 항목별 집계
  type Counts = {
    mentionCount: number
    positiveCount: number
    negativeCount: number
  }

  const countsByKey = new Map<string, Counts>()

  validatedResponse.reviews.forEach((review) => {
    review.aspects.forEach((aspect) => {
      if (!countsByKey.has(aspect.key)) {
        countsByKey.set(aspect.key, {
          mentionCount: 0,
          positiveCount: 0,
          negativeCount: 0,
        })
      }

      const counts = countsByKey.get(aspect.key)!
      counts.mentionCount++
      if (aspect.sentiment === 'positive') {
        counts.positiveCount++
      }
      if (aspect.sentiment === 'negative') {
        counts.negativeCount++
      }
    })
  })

  // 반환값 포맷
  const aspects = Array.from(countsByKey, ([key, counts]) => ({
    key,
    ...counts,
  }))

  return {
    summary: validatedResponse.summary,
    aspects,
  }
}

// 워커가 실행할 함수
export async function generateAndSaveReviewSummary(moverId: string) {
  const reviews = await prisma.review.findMany({
    where: reviewsOf(moverId),
    select: { content: true, rating: true },
  })
  if (reviews.length < 10) {
    await prisma.reviewSummary.deleteMany({ where: { moverId } })
    return
  }

  const summary = await generateReviewSummary(reviews)

  await prisma.reviewSummary.upsert({
    where: { moverId },
    create: {
      moverId,
      reviewCount: reviews.length,
      ...summary,
    },
    update: {
      reviewCount: reviews.length,
      ...summary,
    },
  })
}

export async function getMoverReviewSummary(moverId: string) {
  const mover = await prisma.moverProfile.findUnique({
    where: { userId: moverId },
    select: { userId: true },
  })
  if (!mover) throw new AppError('NOT_FOUND')

  const where = reviewsOf(moverId)

  const reviewCount = await prisma.review.count({
    where,
  })
  if (reviewCount < 10) {
    await prisma.reviewSummary.deleteMany({ where: { moverId } })
    return null
  }

  const savedReviewSummary = await prisma.reviewSummary.findUnique({
    where: { moverId },
    select: {
      reviewCount: true,
      summary: true,
      aspects: true,
    },
  })
  if (savedReviewSummary?.reviewCount === reviewCount) return savedReviewSummary

  // 키가 없으면 생성할 수 없으므로 작업을 큐에 추가하지 않음
  if (!process.env.GEMINI_API_KEY) {
    return savedReviewSummary ?? null
  }

  // 요약이 없거나 리뷰 수가 달라지면 생성 작업을 큐에 추가
  try {
    await boss.send('review-summary', { moverId }, { singletonKey: moverId })
  } catch {
    // 큐에 넣지 못해도 아래 반환을 유지
  }

  return savedReviewSummary ?? null
}
