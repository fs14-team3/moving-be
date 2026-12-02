import { afterEach, describe, expect, it, vi } from 'vitest'

const secret = 'x'.repeat(32)

const productionEnv = {
  NODE_ENV: 'production',
  SESSION_SECRET: secret,
  DATABASE_URL: 'postgresql://localhost:5432/moving',
  CLIENT_ORIGIN: 'https://moving.example.com',
  FRONTEND_URL: 'https://moving.example.com',
  SOCIAL_OAUTH_STATE_SECRET: secret,
  GOOGLE_CLIENT_ID: 'google-id',
  GOOGLE_CLIENT_SECRET: 'google-secret',
  GOOGLE_CALLBACK_URL: 'https://api.example.com/api/auth/google/callback',
  KAKAO_CLIENT_ID: 'kakao-id',
  KAKAO_CLIENT_SECRET: 'kakao-secret',
  KAKAO_CALLBACK_URL: 'https://api.example.com/api/auth/kakao/callback',
  NAVER_CLIENT_ID: 'naver-id',
  NAVER_CLIENT_SECRET: 'naver-secret',
  NAVER_CALLBACK_URL: 'https://api.example.com/api/auth/naver/callback',
}

function stubEnv(values: Record<string, string>) {
  for (const [name, value] of Object.entries(values)) {
    vi.stubEnv(name, value)
  }
}

function loadEnv() {
  vi.resetModules()
  return import('../src/config/env.js')
}

afterEach(() => {
  vi.unstubAllEnvs()
})

describe('환경 변수 검증', () => {
  it('운영 환경에서 필수 값이 모두 있으면 통과한다', async () => {
    stubEnv(productionEnv)

    const { env } = await loadEnv()

    expect(env.NODE_ENV).toBe('production')
  })

  it('운영 환경에서 필수 값이 비어 있으면 그 이름과 함께 실패한다', async () => {
    stubEnv({ ...productionEnv, FRONTEND_URL: '' })

    await expect(loadEnv()).rejects.toThrow(/FRONTEND_URL/)
  })

  it.each([
    ['SOCIAL_OAUTH_STATE_SECRET', 'x'.repeat(31)],
    ['PORT', '65536'],
    ['CLIENT_ORIGIN', ' , '],
    ['CLIENT_ORIGIN', 'https://moving.example.com/path'],
  ])('운영 환경에서 잘못된 %s 값을 거부한다', async (name, value) => {
    stubEnv({ ...productionEnv, [name]: value })

    await expect(loadEnv()).rejects.toThrow(name)
  })

  it('CLIENT_ORIGIN을 쉼표로 나눠 앞뒤 공백을 지운다', async () => {
    stubEnv({
      SESSION_SECRET: secret,
      CLIENT_ORIGIN: 'https://a.example.com, https://b.example.com',
    })

    const { env } = await loadEnv()

    expect(env.CLIENT_ORIGIN).toEqual([
      'https://a.example.com',
      'https://b.example.com',
    ])
  })

  it('잘못된 값은 드러내지 않고 이름과 이유만 알린다', async () => {
    stubEnv({ SESSION_SECRET: 'short-session-secret', PORT: 'abc' })

    const error = await loadEnv().catch((caught: Error) => caught)

    expect(error).toBeInstanceOf(Error)
    expect((error as Error).message).toMatch(/SESSION_SECRET/)
    expect((error as Error).message).toMatch(/PORT/)
    expect((error as Error).message).not.toContain('short-session-secret')
  })
})
