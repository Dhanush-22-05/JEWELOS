import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Server } from 'node:http'
import { app } from './app'

test('keeps login and health public while protecting business routes', async () => {
  const server = app.listen(0, '127.0.0.1')

  try {
    await new Promise<void>((resolve, reject) => {
      server.once('listening', resolve)
      server.once('error', reject)
    })

    const address = (server as Server).address()
    assert.ok(address && typeof address !== 'string')
    const baseUrl = `http://127.0.0.1:${address.port}`

    const loginResponse = await fetch(`${baseUrl}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'invalid', password: '' }),
    })
    assert.equal(loginResponse.status, 400)
    assert.equal((await loginResponse.json()).code, 'INVALID_REQUEST')

    const businessResponse = await fetch(`${baseUrl}/api/v1/customers`)
    assert.equal(businessResponse.status, 401)
    assert.equal((await businessResponse.json()).code, 'UNAUTHORIZED')

    const tagDetailResponse = await fetch(`${baseUrl}/api/v1/tags/tag-123`)
    assert.equal(tagDetailResponse.status, 401)
    assert.equal((await tagDetailResponse.json()).code, 'UNAUTHORIZED')

    const customerDetailResponse = await fetch(`${baseUrl}/api/v1/customers/cust-123`)
    assert.equal(customerDetailResponse.status, 401)
    assert.equal((await customerDetailResponse.json()).code, 'UNAUTHORIZED')

    const createCustomerResponse = await fetch(`${baseUrl}/api/v1/customers`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ firstName: 'Test', lastName: 'User', mobile: '9876543210' }),
    })
    assert.equal(createCustomerResponse.status, 401)
    assert.equal((await createCustomerResponse.json()).code, 'UNAUTHORIZED')

    const deleteCustomerResponse = await fetch(`${baseUrl}/api/v1/customers/cust-123`, { method: 'DELETE' })
    assert.equal(deleteCustomerResponse.status, 401)
    assert.equal((await deleteCustomerResponse.json()).code, 'UNAUTHORIZED')

    const onboardingReviewResponse = await fetch(`${baseUrl}/api/v1/onboarding/applications`)
    assert.equal(onboardingReviewResponse.status, 401)
    assert.equal((await onboardingReviewResponse.json()).code, 'UNAUTHORIZED')

    const activationResponse = await fetch(`${baseUrl}/api/v1/onboarding/public/activate`, { method: 'POST' })
    assert.equal(activationResponse.status, 401)
    assert.equal((await activationResponse.json()).code, 'UNAUTHORIZED')

    const healthResponse = await fetch(`${baseUrl}/health`)
    assert.equal(healthResponse.status, 200)
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close(error => error ? reject(error) : resolve())
    })
  }
})

test('requires authentication before serving application documents', async () => {
  const server = app.listen(0, '127.0.0.1')

  try {
    await new Promise<void>((resolve, reject) => {
      server.once('listening', resolve)
      server.once('error', reject)
    })
    const address = (server as Server).address()
    assert.ok(address && typeof address !== 'string')
    const response = await fetch('http://127.0.0.1:' + address.port + '/api/v1/onboarding/applications/sample-id/documents')
    assert.equal(response.status, 401)
    assert.equal((await response.json()).code, 'UNAUTHORIZED')
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close(error => error ? reject(error) : resolve())
    })
  }
})
