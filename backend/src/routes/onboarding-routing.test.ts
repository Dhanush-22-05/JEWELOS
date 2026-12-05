import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Server } from 'node:http'
import { app } from '../app'
import { prisma } from '../lib/prisma'

test('GET correction links use the correction lookup route and rate limit', async () => {
  const previousHashKey = process.env.ONBOARDING_HASH_KEY
  process.env.ONBOARDING_HASH_KEY = 'test-onboarding-hash-key-with-at-least-32-bytes'
  const rateLimitDelegate = prisma.onboardingRateLimitWindow
  const applicationDelegate = prisma.onboardingApplication
  const originalRateLimitUpsert = Object.getOwnPropertyDescriptor(rateLimitDelegate, 'upsert')
  const originalCorrectionLookup = Object.getOwnPropertyDescriptor(applicationDelegate, 'findFirst')
  const rateLimitScopes: string[] = []
  let lookupCount = 0
  const correction = {
    invite: {
      authorizedRoleCode: 'EMPLOYEE',
      authorizedRole: { code: 'EMPLOYEE', name: 'Employee' },
    },
    company: { name: 'Example Company' },
    branch: { id: 'branch-1', name: 'Main Branch' },
    name: 'Test Candidate',
    email: 'candidate@example.test',
    phone: '1234567890',
    address: 'Test Address',
    emergencyContactName: null,
    emergencyContactPhone: null,
    employmentDetails: { department: 'Sales' },
  }
  Object.defineProperty(rateLimitDelegate, 'upsert', {
    configurable: true,
    value: async (input: { create: { scope: string } }) => {
      rateLimitScopes.push(input.create.scope)
      return { attempts: 1 }
    },
  })
  Object.defineProperty(applicationDelegate, 'findFirst', {
    configurable: true,
    value: async () => lookupCount++ === 0 ? null : correction,
  })
  const server = app.listen(0, '127.0.0.1')

  try {
    await new Promise<void>((resolve, reject) => {
      server.once('listening', resolve)
      server.once('error', reject)
    })
    const address = (server as Server).address()
    assert.ok(address && typeof address !== 'string')

    const response = await fetch(`http://127.0.0.1:${address.port}/api/v1/onboarding/public/corrections/correction-token`)

    assert.equal(response.status, 410)
    assert.deepEqual(await response.json(), {
      code: 'CORRECTION_UNAVAILABLE',
      message: 'This correction link has expired or was already used.',
      status: 410,
    })

    const successfulResponse = await fetch(`http://127.0.0.1:${address.port}/api/v1/onboarding/public/corrections/valid-correction-token`)

    assert.equal(successfulResponse.status, 200)
    assert.equal(successfulResponse.headers.get('cache-control'), 'no-store')
    assert.deepEqual(await successfulResponse.json(), {
      formType: 'employee',
      company: 'Example Company',
      branch: 'Main Branch',
      branchId: 'branch-1',
      role: { code: 'EMPLOYEE', name: 'Employee' },
      name: 'Test Candidate',
      email: 'candidate@example.test',
      phone: '1234567890',
      address: 'Test Address',
      emergencyContactName: null,
      emergencyContactPhone: null,
      employmentDetails: { department: 'Sales' },
    })
    assert.deepEqual(rateLimitScopes, ['correction-link-read', 'correction-link-read'])
  } finally {
    if (originalRateLimitUpsert) Object.defineProperty(rateLimitDelegate, 'upsert', originalRateLimitUpsert)
    if (originalCorrectionLookup) Object.defineProperty(applicationDelegate, 'findFirst', originalCorrectionLookup)
    if (previousHashKey === undefined) delete process.env.ONBOARDING_HASH_KEY
    else process.env.ONBOARDING_HASH_KEY = previousHashKey
    await new Promise<void>((resolve, reject) => {
      server.close(error => error ? reject(error) : resolve())
    })
  }
})
