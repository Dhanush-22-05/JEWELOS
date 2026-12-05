import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { CustomerProfile } from './CustomerProfile'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  localStorage.clear()
  sessionStorage.clear()
})

describe('CustomerProfile', () => {
  it('loads and renders the selected customer from the API', async () => {
    const fetch = vi.fn(async () => new Response(JSON.stringify({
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
      dateOfBirth: null,
      anniversary: null,
    }), { status: 200, headers: { 'content-type': 'application/json' } }))
    vi.stubGlobal('fetch', fetch)
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })

    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={['/customers/customer-1']}>
          <Routes>
            <Route path="/customers/:id" element={<CustomerProfile />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    )

    expect(await screen.findByRole('heading', { name: 'Arun Kumar' })).toBeTruthy()
    expect(screen.getAllByText('arun@example.com').length).toBeGreaterThan(0)
    expect(fetch).toHaveBeenCalledWith(
      expect.stringMatching(/\/customers\/customer-1$/),
      expect.any(Object),
    )
  })
})
