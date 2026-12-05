import assert from 'node:assert/strict'
import { test } from 'node:test'
import express from 'express'
import type { Server } from 'node:http'
import { requireAuth } from './require-auth'

async function requestProtectedRoute(authorization?: string) {
  const app = express()
  app.get('/protected', requireAuth, (_req, res) => res.json({ status: 'ok' }))
  const server = app.listen(0, '127.0.0.1')

  try {
    await new Promise<void>((resolve, reject) => {
      server.once('listening', resolve)
      server.once('error', reject)
    })

    const address = (server as Server).address()
    assert.ok(address && typeof address !== 'string')

    const requestOptions: RequestInit = {}
    if (authorization) requestOptions.headers = { Authorization: authorization }
    return await fetch(`http://127.0.0.1:${address.port}/protected`, requestOptions)
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close(error => error ? reject(error) : resolve())
    })
  }
}

test('rejects requests without a bearer token', async () => {
  const response = await requestProtectedRoute()

  assert.equal(response.status, 401)
  assert.deepEqual(await response.json(), {
    code: 'UNAUTHORIZED',
    message: 'Authentication is required.',
    status: 401,
  })
})

test('rejects malformed bearer tokens', async () => {
  const response = await requestProtectedRoute('Bearer not-a-jwt')

  assert.equal(response.status, 401)
  assert.deepEqual(await response.json(), {
    code: 'UNAUTHORIZED',
    message: 'Authentication is required.',
    status: 401,
  })
})
