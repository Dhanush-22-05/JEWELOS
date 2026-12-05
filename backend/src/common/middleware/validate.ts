import type { Request, Response, NextFunction } from 'express'
import { z } from 'zod'
import { createErrorResponse } from '../types/api-response'

export type ZodSchemaInput = z.ZodType<unknown>

function isWrappedHttpSchema(s: any): boolean {
  let target = s
  while (target && target._def && target._def.schema) {
    target = target._def.schema
  }
  const shape = target && typeof target.shape === 'object' ? target.shape : null
  return Boolean(shape && ('body' in shape || 'query' in shape || 'params' in shape))
}

export function validateRequest(schema: ZodSchemaInput) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (isWrappedHttpSchema(schema)) {
        const parsed = await schema.parseAsync({
          body: req.body,
          query: req.query,
          params: req.params,
        }) as { body?: typeof req.body; query?: typeof req.query; params?: typeof req.params }

        if (parsed.body !== undefined) {
          req.body = parsed.body
        }
        if (parsed.query !== undefined) {
          try {
            req.query = parsed.query
          } catch {
            Object.defineProperty(req, 'query', {
              value: parsed.query,
              writable: true,
              enumerable: true,
              configurable: true,
            })
          }
        }
        if (parsed.params !== undefined) {
          try {
            req.params = parsed.params
          } catch {
            Object.defineProperty(req, 'params', {
              value: parsed.params,
              writable: true,
              enumerable: true,
              configurable: true,
            })
          }
        }
      } else {
        const parsed = await schema.parseAsync(req.body)
        if (parsed !== undefined) req.body = parsed
      }
      next()
    } catch (error) {
      if (error instanceof z.ZodError) {
        const issues = error.issues ?? (error as unknown as { errors: Array<{ path: (string | number)[]; message: string; code: string }> }).errors ?? []
        const errorDetails = issues.map(err => ({
          field: Array.isArray(err.path) ? err.path.filter(p => p !== 'body' && p !== 'query' && p !== 'params').join('.') : String(err.path ?? ''),
          message: err.message,
          code: String(err.code ?? 'INVALID_FIELD'),
        }))
        res.status(400).json(createErrorResponse('Validation failed for the supplied request.', 'INVALID_REQUEST', errorDetails, {
          requestId: req.id,
        }))
        return
      }
      next(error)
    }
  }
}

