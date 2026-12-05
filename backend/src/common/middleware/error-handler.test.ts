import test from 'node:test'
import assert from 'node:assert/strict'
import { Prisma } from '@prisma/client'
import { errorHandler } from './error-handler'

test('errorHandler formats Prisma P2002 with target field names', () => {
  let statusCode = 0
  let jsonBody: any = null

  const mockReq = { id: 'req-123', path: '/test', method: 'POST' } as any
  const mockRes = {
    status(code: number) {
      statusCode = code
      return this
    },
    json(body: any) {
      jsonBody = body
      return this
    },
    setHeader() {},
  } as any

  const p2002Error = new Prisma.PrismaClientKnownRequestError('Unique constraint failed on the fields: (`sku`)', {
    code: 'P2002',
    clientVersion: '5.21.0',
    meta: { target: ['sku'] },
  })

  errorHandler(p2002Error, mockReq, mockRes, (() => {}) as any)

  assert.equal(statusCode, 409)
  assert.equal(jsonBody.success, false)
  assert.equal(jsonBody.code, 'CONFLICT')
  assert.match(jsonBody.message, /sku/)
  assert.deepEqual(jsonBody.meta.target, ['sku'])
})
