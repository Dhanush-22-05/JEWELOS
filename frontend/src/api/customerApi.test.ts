import { afterEach, describe, expect, it, vi } from 'vitest'
import { customerApi, type Customer, type CustomerProfileData } from './customerApi'

afterEach(() => {
  vi.unstubAllGlobals()
  localStorage.clear()
  sessionStorage.clear()
})

const customer: Customer = {
  id: 'customer-1',
  firstName: 'Arun',
  lastName: 'Kumar',
  mobile: '9876543210',
  email: 'arun@example.com',
  city: 'Mumbai',
  state: 'Maharashtra',
  pincode: '400001',
  status: 'ACTIVE',
  outstanding: 0,
  loyaltyPoints: 0,
  lastPurchase: null,
  createdAt: '2026-10-05T00:00:00.000Z',
}

function stubResponse(body: unknown, status = 200) {
  const fetch = vi.fn().mockImplementation(async () => new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  }))
  vi.stubGlobal('fetch', fetch)
  return fetch
}

describe('customerApi', () => {
  it('loads a schema-backed customer profile by id', async () => {
    const profile: CustomerProfileData = {
      ...customer,
      dateOfBirth: null,
      anniversary: null,
    }
    const fetch = stubResponse(profile)

    await expect(customerApi.getCustomerById(customer.id)).resolves.toEqual(profile)
    expect(fetch).toHaveBeenCalledWith(
      expect.stringMatching(/\/customers\/customer-1$/),
      expect.objectContaining({ headers: expect.objectContaining({ 'Content-Type': 'application/json' }) }),
    )
  })

  it('creates customers using the selected branch query and schema fields', async () => {
    const fetch = stubResponse(customer, 201)
    const input = {
      firstName: customer.firstName,
      lastName: customer.lastName,
      mobile: customer.mobile,
      city: customer.city ?? undefined,
      state: customer.state ?? undefined,
      pincode: customer.pincode ?? undefined,
    }

    await expect(customerApi.createCustomer(input, { branchId: 'branch-1' })).resolves.toEqual(customer)
    const [url, request] = fetch.mock.calls[0] as [string, RequestInit]
    expect(url).toMatch(/\/customers\?branchId=branch-1$/)
    expect(request.method).toBe('POST')
    expect(JSON.parse(request.body as string)).toEqual(input)
  })

  it('updates and deactivates customers through matching API routes', async () => {
    const fetch = stubResponse(customer)
    const input = {
      firstName: customer.firstName,
      lastName: customer.lastName,
      mobile: customer.mobile,
      city: customer.city ?? undefined,
      state: customer.state ?? undefined,
      pincode: customer.pincode ?? undefined,
    }
    await customerApi.updateCustomer(customer.id, input)
    expect(fetch).toHaveBeenNthCalledWith(
      1,
      expect.stringMatching(/\/customers\/customer-1$/),
      expect.objectContaining({ method: 'PUT' }),
    )

    await customerApi.deleteCustomer(customer.id)
    expect(fetch).toHaveBeenNthCalledWith(
      2,
      expect.stringMatching(/\/customers\/customer-1$/),
      expect.objectContaining({ method: 'DELETE' }),
    )
  })
})
