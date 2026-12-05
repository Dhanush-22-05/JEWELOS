import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Server } from 'node:http'
import { parseCustomerInput } from '../routes/api.routes'
import { app } from '../app'

test('parseCustomerInput requires first name and 10-digit mobile', () => {
  // Empty input
  assert.equal(parseCustomerInput({}), null)

  // Missing mobile
  assert.equal(parseCustomerInput({ firstName: 'Aarav' }), null)

  // Invalid mobile length
  assert.equal(parseCustomerInput({ firstName: 'Aarav', mobile: '98765' }), null)
  assert.equal(parseCustomerInput({ firstName: 'Aarav', mobile: '987654321099' }), null)

  // Missing first name
  assert.equal(parseCustomerInput({ firstName: '   ', mobile: '9876543210' }), null)
})

test('parseCustomerInput accepts empty last name, empty email, empty PAN and empty address', () => {
  const result = parseCustomerInput({
    firstName: 'Pooja',
    mobile: '9811223344',
  })

  assert.ok(result)
  assert.equal(result.firstName, 'Pooja')
  assert.equal(result.lastName, '')
  assert.equal(result.mobile, '9811223344')
  assert.equal(result.email, '')
  assert.equal(result.panNo, '')
  assert.equal(result.city, '')
  assert.equal(result.state, '')
  assert.equal(result.pincode, '')
})

test('parseCustomerInput rejects invalid optional values when provided', () => {
  // Invalid email
  assert.equal(parseCustomerInput({
    firstName: 'Pooja',
    mobile: '9811223344',
    email: 'not-an-email',
  }), null)

  // Invalid PAN (not 10-char format)
  assert.equal(parseCustomerInput({
    firstName: 'Pooja',
    mobile: '9811223344',
    panNo: '12345',
  }), null)

  // Invalid Pincode (not 6 digits)
  assert.equal(parseCustomerInput({
    firstName: 'Pooja',
    mobile: '9811223344',
    pincode: '4001',
  }), null)
})

test('parseCustomerInput validates valid optional values and capitalizes PAN', () => {
  const result = parseCustomerInput({
    firstName: 'Rahul',
    lastName: 'Sharma',
    mobile: '9822334455',
    email: 'rahul@example.com',
    panNo: 'abcde1234f',
    city: 'Mumbai',
    state: 'Maharashtra',
    pincode: '400050',
  })

  assert.ok(result)
  assert.equal(result.firstName, 'Rahul')
  assert.equal(result.lastName, 'Sharma')
  assert.equal(result.panNo, 'ABCDE1234F')
  assert.equal(result.city, 'Mumbai')
  assert.equal(result.pincode, '400050')
})

test('parseCustomerInput discards client-supplied createdAt to guarantee authoritative backend timestamps', () => {
  const clientPayload = {
    firstName: 'Meera',
    mobile: '9833445566',
    createdAt: '1999-01-01T00:00:00.000Z',
  }

  const result = parseCustomerInput(clientPayload) as unknown as Record<string, unknown>
  assert.ok(result)
  assert.equal(result.createdAt, undefined)
})

test('POST /api/v1/customers rejects unauthenticated requests', async () => {
  const server = app.listen(0, '127.0.0.1')

  try {
    await new Promise<void>((resolve, reject) => {
      server.once('listening', resolve)
      server.once('error', reject)
    })

    const address = (server as Server).address()
    assert.ok(address && typeof address !== 'string')

    const response = await fetch(`http://127.0.0.1:${address.port}/api/v1/customers`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ firstName: 'Unauth', mobile: '9988776655' }),
    })

    assert.equal(response.status, 401)
    assert.equal((await response.json()).code, 'UNAUTHORIZED')
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close(error => error ? reject(error) : resolve())
    })
  }
})
