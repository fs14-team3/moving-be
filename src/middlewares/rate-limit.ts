import { rateLimit, type Options } from 'express-rate-limit'
import { env } from '../config/env'
import { AppError } from '../errors/app-error'

const MINUTE = 60 * 1000
const UNLIMITED_PATHS = ['/health', '/ready']

const shared = {
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  handler: (_req, _res, next) => next(new AppError('RATE_LIMITED')),
} satisfies Partial<Options>

export const createApiRateLimit = () =>
  rateLimit({
    ...shared,
    windowMs: MINUTE,
    limit: 300,
    skip: (req) =>
      env.RATE_LIMIT_DISABLED || UNLIMITED_PATHS.includes(req.path),
  })

export const createAuthRateLimit = () =>
  rateLimit({
    ...shared,
    windowMs: 15 * MINUTE,
    limit: 20,
    skipSuccessfulRequests: true,
    skip: () => env.RATE_LIMIT_DISABLED,
  })
