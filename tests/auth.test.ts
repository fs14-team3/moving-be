import request from 'supertest'
import { beforeEach, describe, expect, it } from 'vitest'
import { createApp } from '../src/app'
import { api, resetDatabase } from './helpers'
import { prisma } from '../src/lib/prisma'

describe('Auth API', () => {
  beforeEach(async () => {
    await resetDatabase()
  })

  it('회원가입 성공 시 Me 스키마를 반환한다', async () => {
    const response = await api().post('/api/auth/signup').send({
      role: 'CUSTOMER',
      name: '테스트 사용자',
      email: 'signup@example.com',
      phone: '01012345678',
      password: 'Test1234!',
    })

    expect(response.status).toBe(201)

    expect(response.body).toEqual(
      expect.objectContaining({
        id: expect.any(String),
        role: 'CUSTOMER',
        name: '테스트 사용자',
        email: 'signup@example.com',
        phone: '01012345678',
        hasProfile: expect.any(Boolean),
      }),
    )

    expect(
      response.body.customerProfile === null ||
        typeof response.body.customerProfile === 'object',
    ).toBe(true)

    expect(response.body.moverProfile).toBeNull()
    expect(response.body).not.toHaveProperty('password')
    expect(response.body).not.toHaveProperty('passwordHash')
  })

  it('회원가입하면 바로 로그인 세션이 발급된다', async () => {
    const agent = request.agent(createApp())

    await agent
      .post('/api/auth/signup')
      .send({
        role: 'CUSTOMER',
        name: '테스트 사용자',
        email: 'signup-session@example.com',
        phone: '01012345678',
        password: 'Test1234!',
      })
      .expect(201)

    // 세션이 없으면 401, 로그인 상태면 프로필 미등록으로 403
    const response = await agent.get('/api/customers/me/favorites')

    expect(response.status).toBe(403)
    expect(response.body.error.code).toBe('PROFILE_REQUIRED')
  })

  it('같은 역할로 이미 가입된 이메일이면 409 EMAIL_ALREADY_EXISTS를 반환한다', async () => {
    const body = {
      role: 'CUSTOMER',
      name: '테스트 사용자',
      email: 'duplicate@example.com',
      phone: '01012345678',
      password: 'Test1234!',
    }
    await api().post('/api/auth/signup').send(body).expect(201)

    const response = await api().post('/api/auth/signup').send(body)

    expect(response.status).toBe(409)
    expect(response.body.error.code).toBe('EMAIL_ALREADY_EXISTS')
  })

  it('로그인 성공 시 사용자 정보를 반환한다', async () => {
    await api().post('/api/auth/signup').send({
      role: 'CUSTOMER',
      name: '테스트 사용자',
      email: 'login@example.com',
      phone: '01012345678',
      password: 'Test1234!',
    })

    const response = await api().post('/api/auth/login').send({
      role: 'CUSTOMER',
      email: 'login@example.com',
      password: 'Test1234!',
    })

    expect(response.status).toBe(200)

    expect(response.body).toEqual(
      expect.objectContaining({
        user: expect.objectContaining({
          id: expect.any(String),
          role: 'CUSTOMER',
          name: '테스트 사용자',
          email: 'login@example.com',
          phone: '01012345678',
          hasProfile: expect.any(Boolean),
          customerProfile: null,
          moverProfile: null,
        }),
      }),
    )

    expect(response.body).not.toHaveProperty('password')
    expect(response.body).not.toHaveProperty('passwordHash')
    expect(response.body.user).not.toHaveProperty('password')
    expect(response.body.user).not.toHaveProperty('passwordHash')
    expect(response.body).not.toHaveProperty('accessToken')
  })

  it('비밀번호 16자는 허용하고 17자는 거부한다', async () => {
    const validResponse = await api().post('/api/auth/signup').send({
      role: 'CUSTOMER',
      name: '테스트 사용자',
      email: 'password16@example.com',
      phone: '01012345678',
      password: 'Abcdef1234567!XY',
    })

    expect(validResponse.status).toBe(201)

    const invalidResponse = await api().post('/api/auth/signup').send({
      role: 'CUSTOMER',
      name: '테스트 사용자',
      email: 'password17@example.com',
      phone: '01012345679',
      password: 'Abcdef1234567!XYZ',
    })

    expect(invalidResponse.status).toBe(400)
  })

  it('이름이 2자 미만이면 회원 정보 수정과 같은 메시지로 거부한다', async () => {
    const response = await api().post('/api/auth/signup').send({
      role: 'CUSTOMER',
      name: '김',
      email: 'short-name@example.com',
      phone: '01012345678',
      password: 'Test1234!',
    })

    expect(response.status).toBe(400)
    expect(response.body.error.details).toEqual([
      { field: 'name', reason: '이름은 2자 이상이어야 합니다' },
    ])
  })

  it('존재하지 않는 이메일로 로그인하면 500 없이 401을 반환한다', async () => {
    const response = await api().post('/api/auth/login').send({
      role: 'CUSTOMER',
      email: 'missing@example.com',
      password: 'Test1234!',
    })

    expect(response.status).toBe(401)
    expect(response.body.error.code).toBe('INVALID_CREDENTIALS')
  })

  it('틀린 비밀번호는 400이 아니라 401을 반환한다', async () => {
    await api().post('/api/auth/signup').send({
      role: 'CUSTOMER',
      name: '테스트 사용자',
      email: 'wrong-password@example.com',
      phone: '01012345678',
      password: 'Test1234!',
    })

    const response = await api().post('/api/auth/login').send({
      role: 'CUSTOMER',
      email: 'wrong-password@example.com',
      password: 'wrong',
    })

    expect(response.status).toBe(401)
    expect(response.body.error.code).toBe('INVALID_CREDENTIALS')
  })

  it('CUSTOMER는 닉네임 없이 서비스 유형과 지역을 등록하면 프로필이 완성된 것으로 반환한다', async () => {
    const signupResponse = await api().post('/api/auth/signup').send({
      role: 'CUSTOMER',
      name: '테스트 고객',
      email: 'customer-profile@example.com',
      phone: '01012345678',
      password: 'Test1234!',
    })

    expect(signupResponse.status).toBe(201)

    await prisma.customerProfile.create({
      data: {
        userId: signupResponse.body.id,
        serviceTypes: ['HOME'],
        regions: ['서울'],
      },
    })

    const loginResponse = await api().post('/api/auth/login').send({
      role: 'CUSTOMER',
      email: 'customer-profile@example.com',
      password: 'Test1234!',
    })

    expect(loginResponse.status).toBe(200)
    expect(loginResponse.body.user).toEqual(
      expect.objectContaining({
        hasProfile: true,
        isProfileComplete: true,
      }),
    )
  })

  it('MOVER는 닉네임이 없으면 프로필이 완성되지 않은 것으로 반환한다', async () => {
    const signupResponse = await api().post('/api/auth/signup').send({
      role: 'MOVER',
      name: '테스트 기사',
      email: 'mover-incomplete@example.com',
      phone: '01012345678',
      password: 'Test1234!',
    })

    expect(signupResponse.status).toBe(201)

    await prisma.moverProfile.create({
      data: {
        userId: signupResponse.body.id,
        nickname: null,
        careerYears: 3,
        intro: '안녕하세요.',
        description: '꼼꼼하게 이사 서비스를 제공합니다.',
        serviceTypes: ['HOME'],
        regions: ['서울'],
      },
    })

    const loginResponse = await api().post('/api/auth/login').send({
      role: 'MOVER',
      email: 'mover-incomplete@example.com',
      password: 'Test1234!',
    })

    expect(loginResponse.status).toBe(200)
    expect(loginResponse.body.user).toEqual(
      expect.objectContaining({
        hasProfile: true,
        isProfileComplete: false,
      }),
    )
  })

  it('MOVER가 모든 필수 프로필 정보를 등록하면 프로필이 완성된 것으로 반환한다', async () => {
    const signupResponse = await api().post('/api/auth/signup').send({
      role: 'MOVER',
      name: '테스트 기사',
      email: 'mover-complete@example.com',
      phone: '01012345678',
      password: 'Test1234!',
    })

    expect(signupResponse.status).toBe(201)

    await prisma.moverProfile.create({
      data: {
        userId: signupResponse.body.id,
        nickname: '친절한 기사',
        careerYears: 3,
        intro: '안녕하세요.',
        description: '꼼꼼하게 이사 서비스를 제공합니다.',
        serviceTypes: ['HOME'],
        regions: ['서울'],
      },
    })

    const loginResponse = await api().post('/api/auth/login').send({
      role: 'MOVER',
      email: 'mover-complete@example.com',
      password: 'Test1234!',
    })

    expect(loginResponse.status).toBe(200)
    expect(loginResponse.body.user).toEqual(
      expect.objectContaining({
        hasProfile: true,
        isProfileComplete: true,
      }),
    )
  })
})
