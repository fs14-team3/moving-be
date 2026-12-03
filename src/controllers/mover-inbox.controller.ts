import type { RequestHandler } from 'express'

import { AppError } from '../errors/app-error'
import { listReceivedRequests as listReceivedRequestsService } from '../services/mover-inbox.service'
import { receivedRequestsQuerySchema } from '../validators/mover-inbox.validator'
import { validate } from '../validators/validate'

export const listReceivedRequests: RequestHandler = async (req, res) => {
  const user = req.user

  if (!user) {
    throw new AppError('UNAUTHORIZED')
  }

  if (user.role !== 'MOVER') {
    throw new AppError('FORBIDDEN')
  }

  const query = validate(receivedRequestsQuerySchema, req.query)

  const result = await listReceivedRequestsService({
    moverId: user.id,
    ...query,
  })

  res.status(200).json(result)
}
