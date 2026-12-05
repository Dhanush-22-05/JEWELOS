import type { Request, Response, NextFunction, ErrorRequestHandler } from 'express'
import { Prisma } from '@prisma/client'
import { ZodError } from 'zod'
import { AppError, TooManyRequestsError } from '../errors/app-error'
import { createErrorResponse } from '../types/api-response'
import { logger } from '../utils/logger'

export const errorHandler: ErrorRequestHandler = (
  error: unknown,
  req: Request,
  res: Response,
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  _next: NextFunction
): void => {
  const requestId = req.id

  if (error instanceof TooManyRequestsError) {
    res.setHeader('Retry-After', String(error.retryAfterSeconds))
    res.status(429).json({
      ...createErrorResponse(error.message, error.errorCode, undefined, { requestId }),
      retryAfterSeconds: error.retryAfterSeconds,
    })
    return
  }

  if (error instanceof AppError) {
    if (error.statusCode >= 500) {
      logger.error(`Application error (${error.errorCode}): ${error.message}`, {
        statusCode: error.statusCode,
        errorCode: error.errorCode,
        requestId,
        path: req.path,
        method: req.method,
      })
    }
    res.status(error.statusCode).json(createErrorResponse(error.message, error.errorCode, undefined, { requestId }))
    return
  }

  if (error instanceof ZodError) {
    const errorMsg = error.issues.map((i) => i.message).join(', ') || 'Validation failed.'
    res.status(400).json(createErrorResponse(errorMsg, 'VALIDATION_ERROR', error.issues, { requestId }))
    return
  }

  if ((error as any)?.name === 'MulterError') {
    const multerError = error as { code: string; message: string }
    if (multerError.code === 'LIMIT_FILE_SIZE') {
      res.status(400).json(createErrorResponse('File size exceeds the 5 MB limit.', 'FILE_TOO_LARGE', undefined, { requestId }))
      return
    }
    res.status(400).json(createErrorResponse(`File upload error: ${multerError.message}`, 'FILE_UPLOAD_ERROR', undefined, { requestId }))
    return
  }

  if (error instanceof Prisma.PrismaClientInitializationError) {
    logger.error('Database connection initialization error', {
      errorCode: error.errorCode,
      requestId,
    })
    res.status(503).json(createErrorResponse('Database service is temporarily unavailable.', 'DATABASE_UNAVAILABLE', undefined, { requestId }))
    return
  }

  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    logger.error(`Prisma known request error (${error.code})`, {
      code: error.code,
      meta: error.meta,
      requestId,
    })

    if (error.code === 'P2002') {
      const target = error.meta?.target
      let fieldDesc = ''
      if (Array.isArray(target) && target.length > 0) {
        fieldDesc = ` (${target.join(', ')})`
      } else if (typeof target === 'string') {
        fieldDesc = ` (${target})`
      }
      res.status(409).json(
        createErrorResponse(
          `A record with matching unique field${fieldDesc} already exists.`,
          'CONFLICT',
          undefined,
          { requestId, target: error.meta?.target }
        )
      )
      return
    }

    if (error.code === 'P2003') {
      res.status(400).json(createErrorResponse('Referenced record does not exist or relation constraint failed.', 'FOREIGN_KEY_VIOLATION', undefined, { requestId }))
      return
    }

    if (error.code === 'P2025') {
      res.status(404).json(createErrorResponse('Requested record was not found.', 'NOT_FOUND', undefined, { requestId }))
      return
    }

    res.status(500).json(createErrorResponse('Database operation failed.', 'DATABASE_ERROR', undefined, { requestId }))
    return
  }

  const errName = error instanceof Error ? error.name : 'UnknownError'
  const errMessage = error instanceof Error ? error.message : 'Internal server error occurred'
  logger.error(`Unhandled error: ${errMessage}`, {
    name: errName,
    requestId,
    path: req.path,
    method: req.method,
  })

  res.status(500).json(createErrorResponse('An unexpected internal error occurred.', 'INTERNAL_ERROR', undefined, { requestId }))
}

