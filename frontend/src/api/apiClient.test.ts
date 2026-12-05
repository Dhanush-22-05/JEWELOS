import { afterEach, describe, expect, it, vi } from 'vitest'
import { apiClient, ApiError } from './apiClient'

afterEach(() => {
  vi.unstubAllGlobals()
  localStorage.clear()
  sessionStorage.clear()
})

function stubResponse(body: unknown, status = 200) {
  const fetchMock = vi.fn().mockImplementation(async () => new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  }))
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

describe('apiClient', () => {
  it('makes GET requests with auth token and query params', async () => {
    localStorage.setItem('jwl_access_token', 'test-token')
    const fetchMock = stubResponse({ success: true })

    const result = await apiClient.get('/test', { foo: 'bar' })
    expect(result).toEqual({ success: true })
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining('/test?foo=bar'),
      expect.objectContaining({
        headers: expect.objectContaining({
          Authorization: 'Bearer test-token',
          'Content-Type': 'application/json',
        }),
      })
    )
  })

  it('fetches protected binary resources with authentication and no JSON content type', async () => {
    localStorage.setItem('jwl_access_token', 'receipt-token')
    localStorage.setItem('jwl_active_branch_id', 'branch-7')
    const receipt = new Blob(['pdf content'], { type: 'application/pdf' })
    const fetchMock = vi.fn().mockResolvedValue(new Response(receipt, {
      status: 200,
      headers: { 'content-type': 'application/pdf' },
    }))
    vi.stubGlobal('fetch', fetchMock)

    const result = await apiClient.getBlob('/hr/expenses/claim-1/receipt')
    expect(result.type).toBe('application/pdf')
    expect(result.size).toBeGreaterThan(0)
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining('/hr/expenses/claim-1/receipt'),
      expect.objectContaining({
        headers: {
          Authorization: 'Bearer receipt-token',
          'x-branch-id': 'branch-7',
        },
        cache: 'no-store',
      }),
    )
  })

  it('surfaces authorization errors when fetching a protected binary resource', async () => {
    stubResponse({ code: 'FORBIDDEN', message: 'Not authorized' }, 403)

    await expect(apiClient.getBlob('/hr/expenses/claim-1/receipt')).rejects.toThrow(ApiError)
  })

  it('makes POST requests with body', async () => {
    const fetchMock = stubResponse({ id: 1 })

    const result = await apiClient.post('/test', { name: 'Item' })
    expect(result).toEqual({ id: 1 })
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining('/test'),
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ name: 'Item' }),
      })
    )
  })

  it('makes PUT requests with body', async () => {
    const fetchMock = stubResponse({ id: 1, updated: true })

    const result = await apiClient.put('/test/1', { name: 'Updated' })
    expect(result).toEqual({ id: 1, updated: true })
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining('/test/1'),
      expect.objectContaining({
        method: 'PUT',
        body: JSON.stringify({ name: 'Updated' }),
      })
    )
  })

  it('makes PATCH requests with body and query params', async () => {
    localStorage.setItem('jwl_access_token', 'jwt-patch-token')
    const fetchMock = stubResponse({ id: 'adv-1', intendedMaterial: 'GOLD' })

    const result = await apiClient.patch('/sales/advances/adv-1', {
      intendedMaterial: 'GOLD',
      itemDescription: '22K Chain',
    })

    expect(result).toEqual({ id: 'adv-1', intendedMaterial: 'GOLD' })
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining('/sales/advances/adv-1'),
      expect.objectContaining({
        method: 'PATCH',
        headers: expect.objectContaining({
          Authorization: 'Bearer jwt-patch-token',
          'Content-Type': 'application/json',
        }),
        body: JSON.stringify({
          intendedMaterial: 'GOLD',
          itemDescription: '22K Chain',
        }),
      })
    )
  })

  it('makes DELETE requests', async () => {
    const fetchMock = stubResponse({ success: true })

    const result = await apiClient.delete('/test/1')
    expect(result).toEqual({ success: true })
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining('/test/1'),
      expect.objectContaining({
        method: 'DELETE',
      })
    )
  })

  it('throws ApiError with error details on failure', async () => {
    stubResponse({ message: 'Validation failed', errorCode: 'VALIDATION_FAILED' }, 400)

    await expect(apiClient.patch('/test', {})).rejects.toThrow(ApiError)
  })
})

