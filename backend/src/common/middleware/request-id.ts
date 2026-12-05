import { randomUUID } from 'node:crypto'
import type { Request, Response, NextFunction } from 'express'

declare global {
  namespace Express {
    interface Request {
      id?: string
    }
  }
}

export function requestIdMiddleware(req: Request, res: Response, next: NextFunction): void {
  const incomingId = req.header('x-request-id')
  const requestId = incomingId && /^[a-zA-Z0-9_-]{1,64}$/.test(incomingId) ? incomingId : randomUUID()
  req.id = requestId
  res.setHeader('X-Request-Id', requestId)
  next()
}

