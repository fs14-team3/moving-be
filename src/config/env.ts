import 'dotenv/config'
import { z } from 'zod'

const isProduction = process.env.NODE_ENV === 'production'
const requiredMessage = '운영 환경(NODE_ENV=production)에서는 필수입니다'

const optional = z.string().optional()
const requiredInProduction = isProduction
  ? z.string({ error: requiredMessage }).min(1, requiredMessage)
  : optional

const signingSecret = z.string().min(32, '32자 이상의 임의 문자열이어야 합니다')

const httpOrigin = z.string().refine((value) => {
  const url = URL.parse(value)
  return (
    url !== null &&
    (url.protocol === 'http:' || url.protocol === 'https:') &&
    url.origin === value
  )
}, '경로나 마지막 /가 없는 HTTP(S) origin이어야 합니다')

const schema = z.object({
  NODE_ENV: z
    .enum(['development', 'production', 'test'])
    .default('development'),
  LOG_LEVEL: z
    .enum(['trace', 'debug', 'info', 'warn', 'error', 'fatal', 'silent'])
    .default('info'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  HOST: optional,
  TRUST_PROXY: z.coerce.number().int().nonnegative().default(0),
  RATE_LIMIT_DISABLED: optional.transform((value) => value === 'true'),

  CLIENT_ORIGIN: requiredInProduction
    .transform((value) =>
      (value ?? 'http://localhost:3000').split(',').map((item) => item.trim()),
    )
    .pipe(z.array(httpOrigin)),
  FRONTEND_URL: requiredInProduction,
  SOCIAL_LOGIN_REDIRECT_PATH: optional,

  DATABASE_URL: requiredInProduction,
  SENTRY_DSN: optional,

  AWS_REGION: optional,
  S3_BUCKET: optional,
  IMAGE_BASE_URL: optional,
  CLOUDFRONT_KEY_PAIR_ID: optional,
  CLOUDFRONT_PRIVATE_KEY: optional,

  SESSION_SECRET: signingSecret,
  SOCIAL_OAUTH_STATE_SECRET: isProduction ? signingSecret : optional,
  GOOGLE_CLIENT_ID: requiredInProduction,
  GOOGLE_CLIENT_SECRET: requiredInProduction,
  GOOGLE_CALLBACK_URL: requiredInProduction,
  KAKAO_CLIENT_ID: requiredInProduction,
  KAKAO_CLIENT_SECRET: requiredInProduction,
  KAKAO_CALLBACK_URL: requiredInProduction,
  NAVER_CLIENT_ID: requiredInProduction,
  NAVER_CLIENT_SECRET: requiredInProduction,
  NAVER_CALLBACK_URL: requiredInProduction,

  GEMINI_API_KEY: optional,
  GEMINI_KEYWORD_API_KEY: optional,
  HOLIDAY_API_KEY: optional,
})

const parsed = schema.safeParse(process.env)

if (!parsed.success) {
  throw new Error(
    `환경 변수가 올바르지 않습니다\n${z.prettifyError(parsed.error)}`,
  )
}

export const env = parsed.data
