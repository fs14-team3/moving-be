import request from 'supertest'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp } from '../src/app'
import { env } from '../src/config/env'
import { createSessionMiddleware } from '../src/middlewares/session'
import { resetDatabase } from './helpers'

const rateLimited = {
  error: { code: 'RATE_LIMITED', message: expect.any(String) },
}

async function exhaustApiLimit(client = request.agent(createApp())) {
  for (let i = 0; i < 300; i++) {
    await client.get('/api/movers').expect(200)
  }
  return client
}

const signup = {
  role: 'CUSTOMER',
  name: '테스트 사용자',
  email: 'rate-limit@example.com',
  phone: '01012345678',
  password: 'Test1234!',
}
const login = {
  role: signup.role,
  email: signup.email,
  password: signup.password,
}
const wrongLogin = { ...login, password: 'Wrong1234!' }

describe('요청 제한', () => {
  beforeEach(async () => {
    await resetDatabase()
  })

  it('같은 클라이언트가 1분에 300번 넘게 요청하면 429와 공통 오류 응답을 반환한다', async () => {
    const sessionMiddleware = vi.fn(createSessionMiddleware())
    const client = await exhaustApiLimit(
      request.agent(createApp(sessionMiddleware)),
    )
    sessionMiddleware.mockClear()

    const response = await client
      .post('/api/movers')
      .set('Origin', env.CLIENT_ORIGIN[0])
      .set('Content-Type', 'application/json')
      .send('{')
      .expect(429)

    expect(sessionMiddleware).not.toHaveBeenCalled()
    expect(response.body).toEqual(rateLimited)
    expect(response.headers['retry-after']).toMatch(/^\d+$/)
    expect(response.headers['access-control-expose-headers']).toMatch(
      /\bRetry-After\b/i,
    )
    expect(response.headers['cache-control']).toBe('no-store')
  })

  it('상태 확인 API는 제한하지 않는다', async () => {
    const client = await exhaustApiLimit()

    await client.get('/api/health').expect(200)
    await client.get('/api/ready').expect(200)
  })

  it('로그인과 회원가입 실패를 합쳐 15분에 20번을 넘으면 둘 다 429를 반환한다', async () => {
    const client = request.agent(createApp())
    for (let i = 0; i < 10; i++) {
      await client.post('/api/auth/login').send(wrongLogin).expect(401)
      await client
        .post('/api/auth/signup')
        .set('Content-Type', 'application/json')
        .send('{')
        .expect(400)
    }

    const response = await client
      .post('/api/auth/login')
      .send(wrongLogin)
      .expect(429)

    expect(response.body).toEqual(rateLimited)
    await client.post('/api/auth/signup').send(signup).expect(429)
  })

  it('성공한 로그인·회원가입은 실패 횟수에 넣지 않는다', async () => {
    const client = request.agent(createApp())
    await client.post('/api/auth/signup').send(signup).expect(201)
    for (let i = 0; i < 20; i++) {
      await client.post('/api/auth/login').send(login).expect(200)
    }

    await client.post('/api/auth/login').send(wrongLogin).expect(401)
  }, 20_000)

  it('RATE_LIMIT_DISABLED면 요청을 제한하지 않는다', async () => {
    const original = env.RATE_LIMIT_DISABLED
    env.RATE_LIMIT_DISABLED = true

    try {
      const client = await exhaustApiLimit()
      await client.get('/api/movers').expect(200)
      for (let i = 0; i < 21; i++) {
        await client.post('/api/auth/signup').send({}).expect(400)
      }
    } finally {
      env.RATE_LIMIT_DISABLED = original
    }
  })
})
