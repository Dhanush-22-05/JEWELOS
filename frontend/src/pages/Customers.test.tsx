import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, fireEvent, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router-dom'
import { Customers } from './Customers'
import { toast } from 'sonner'

vi.mock('@/store/AuthContext', () => ({
  useAuth: () => ({
    user: {
      id: 'usr-1',
      firstName: 'Owner',
      lastName: 'Jeweller',
      role: 'ADMIN',
      companyId: 'comp-1',
      branchId: 'branch-1',
    },
    isAuthenticated: true,
  }),
  useHasPermission: () => true,
}))

vi.mock('sonner', () => ({
  toast: Object.assign(vi.fn(), {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
  }),
}))

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  localStorage.clear()
  sessionStorage.clear()
})

const MOCK_CUSTOMERS = [
  {
    id: 'cust-1',
    firstName: 'Arun',
    lastName: 'Kumar',
    mobile: '9876543210',
    email: 'arun@example.com',
    city: 'Madurai',
    state: 'Tamil Nadu',
    pincode: '625001',
    status: 'ACTIVE',
    outstanding: 50000,
    loyaltyPoints: 100,
    lastPurchase: '2026-08-15T10:00:00.000Z',
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'cust-2',
    firstName: 'Priya',
    lastName: 'Mehta',
    mobile: '9845123456',
    email: 'priya@example.com',
    city: 'Mumbai',
    state: 'Maharashtra',
    pincode: '400001',
    status: 'ACTIVE',
    outstanding: 0,
    loyaltyPoints: 50,
    lastPurchase: null,
    createdAt: '2026-02-01T00:00:00.000Z',
  },
  {
    id: 'cust-3',
    firstName: 'Arjun',
    lastName: 'Patel',
    mobile: '9765432109',
    email: 'arjun@example.com',
    city: 'Ahmedabad',
    state: 'Gujarat',
    pincode: '380001',
    status: 'INACTIVE',
    outstanding: 0,
    loyaltyPoints: 0,
    lastPurchase: null,
    createdAt: '2026-03-01T00:00:00.000Z',
  },
]

describe('Customers Page', () => {
  it('renders customers table with last purchase dates properly formatted', async () => {
    const fetch = vi.fn(async (url: string) => {
      if (url.includes('/customers')) {
        return new Response(JSON.stringify(MOCK_CUSTOMERS), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        })
      }
      return new Response('[]', { status: 200 })
    })
    vi.stubGlobal('fetch', fetch)

    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })

    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <Customers />
        </MemoryRouter>
      </QueryClientProvider>,
    )

    expect(await screen.findByText('Arun Kumar')).toBeTruthy()
    expect(screen.getByText('Priya Mehta')).toBeTruthy()
    expect(screen.getByText('Arjun Patel')).toBeTruthy()

    // Last purchase formatted for cust-1 (15 Aug 2026)
    expect(screen.getByText(/15 Aug 2026/i)).toBeTruthy()
    // Null last purchase should show dash (—)
    const dashes = screen.getAllByText('—')
    expect(dashes.length).toBeGreaterThan(0)
  })

  it('toggles advanced filter panel, filters by status and city, and resets filters', async () => {
    const fetch = vi.fn(async () => {
      return new Response(JSON.stringify(MOCK_CUSTOMERS), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      })
    })
    vi.stubGlobal('fetch', fetch)

    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })

    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <Customers />
        </MemoryRouter>
      </QueryClientProvider>,
    )

    expect(await screen.findByText('Arun Kumar')).toBeTruthy()

    // Open Advanced Filter
    const filterBtn = screen.getByRole('button', { name: /filter/i })
    fireEvent.click(filterBtn)

    expect(screen.getByText('Advanced Filters')).toBeTruthy()

    // Filter by Status: Inactive Only
    const statusSelect = screen.getByLabelText(/status/i)
    fireEvent.change(statusSelect, { target: { value: 'INACTIVE' } })

    // Now only Arjun Patel should be visible in the table
    expect(screen.getByText('Arjun Patel')).toBeTruthy()
    expect(screen.queryByText('Arun Kumar')).toBeNull()
    expect(screen.queryByText('Priya Mehta')).toBeNull()

    // Reset filters
    const resetBtn = screen.getByRole('button', { name: /reset/i })
    fireEvent.click(resetBtn)

    // All customers should be visible again
    expect(screen.getByText('Arun Kumar')).toBeTruthy()
    expect(screen.getByText('Priya Mehta')).toBeTruthy()
    expect(screen.getByText('Arjun Patel')).toBeTruthy()
  })

  it('handles customer deletion with confirm dialog and API call', async () => {
    let deletedId: string | null = null
    const fetch = vi.fn(async (url: string, init?: RequestInit) => {
      if (init?.method === 'DELETE' && url.includes('/customers/cust-3')) {
        deletedId = 'cust-3'
        return new Response(JSON.stringify({ success: true, id: 'cust-3', deleted: true }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        })
      }
      return new Response(JSON.stringify(MOCK_CUSTOMERS), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      })
    })
    vi.stubGlobal('fetch', fetch)

    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })

    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <Customers />
        </MemoryRouter>
      </QueryClientProvider>,
    )

    expect(await screen.findByText('Arjun Patel')).toBeTruthy()

    // Click delete button for customer
    const deleteButtons = screen.getAllByTitle('Delete')
    expect(deleteButtons.length).toBe(3)
    fireEvent.click(deleteButtons[2]!)

    // Confirm dialog should be open
    expect(screen.getByText('Delete Customer')).toBeTruthy()
    expect(screen.getByText(/Are you sure you want to delete this customer\?/i)).toBeTruthy()

    // Confirm deletion
    const confirmBtn = screen.getByRole('button', { name: /confirm/i })
    fireEvent.click(confirmBtn)

    await waitFor(() => {
      expect(deletedId).toBe('cust-3')
    })
  })

  it('only displays valid registered Indian states in State dropdown, normalizes casing, and does not show cities like tvm', async () => {
    const dirtyCustomers = [
      {
        id: 'c1',
        firstName: 'Dhanush',
        mobile: '9876500001',
        city: 'Tiruvannamalai',
        state: 'tamilnadu',
        status: 'ACTIVE',
        outstanding: 0,
        lastPurchase: null,
        createdAt: '2026-01-01',
      },
      {
        id: 'c2',
        firstName: 'Nithish',
        mobile: '9876500002',
        city: 'Madurai',
        state: 'Tamil Nadu',
        status: 'ACTIVE',
        outstanding: 0,
        lastPurchase: null,
        createdAt: '2026-01-01',
      },
      {
        id: 'c3',
        firstName: 'Raj',
        mobile: '9876500003',
        city: 'Tiruvannamalai',
        state: 'tvm',
        status: 'ACTIVE',
        outstanding: 0,
        lastPurchase: null,
        createdAt: '2026-01-01',
      },
    ]

    const fetch = vi.fn(async () => {
      return new Response(JSON.stringify(dirtyCustomers), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      })
    })
    vi.stubGlobal('fetch', fetch)

    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })

    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <Customers />
        </MemoryRouter>
      </QueryClientProvider>,
    )

    expect(await screen.findByText('Dhanush')).toBeTruthy()

    // Open filter panel
    fireEvent.click(screen.getByRole('button', { name: /filter/i }))

    const stateSelect = screen.getByLabelText(/state/i) as HTMLSelectElement
    const optionTexts = Array.from(stateSelect.options).map(o => o.text)

    // Option texts should NEVER include "tvm" or separate "tamilnadu"
    expect(optionTexts).not.toContain('tvm')
    expect(optionTexts).not.toContain('tamilnadu')

    // It should include clean canonical "Tamil Nadu" and header
    expect(optionTexts).toContain('Tamil Nadu')
    expect(optionTexts).toContain('All States (1)')

    // Filtering by Tamil Nadu should match all 3 customers
    fireEvent.change(stateSelect, { target: { value: 'Tamil Nadu' } })
    expect(screen.getByText('Dhanush')).toBeTruthy()
    expect(screen.getByText('Nithish')).toBeTruthy()
    expect(screen.getByText('Raj')).toBeTruthy()
  })

  describe('Customer CSV Export Feature', () => {
    it('initiates real browser CSV download and shows success toast when Export is clicked', async () => {
      let createdBlob: Blob | null = null
      const createObjectURLMock = vi.fn((blob: Blob) => {
        createdBlob = blob
        return 'blob:mock-customer-csv'
      })
      const revokeObjectURLMock = vi.fn()
      window.URL.createObjectURL = createObjectURLMock
      window.URL.revokeObjectURL = revokeObjectURLMock

      const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})

      const fetch = vi.fn(async () => {
        return new Response(JSON.stringify(MOCK_CUSTOMERS), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        })
      })
      vi.stubGlobal('fetch', fetch)

      const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })

      render(
        <QueryClientProvider client={queryClient}>
          <MemoryRouter>
            <Customers />
          </MemoryRouter>
        </QueryClientProvider>,
      )

      expect(await screen.findByText('Arun Kumar')).toBeTruthy()

      // Click the Export button
      const exportBtn = screen.getByRole('button', { name: /export/i })
      fireEvent.click(exportBtn)

      await waitFor(() => {
        expect(createObjectURLMock).toHaveBeenCalled()
        expect(clickSpy).toHaveBeenCalled()
        expect(toast.success).toHaveBeenCalledWith('Successfully exported 3 customers to CSV.')
      })

      // Verify the generated Blob has CSV MIME type
      expect(createdBlob).not.toBeNull()
      expect(createdBlob?.type).toBe('text/csv;charset=utf-8;')
    })

    it('respects active filters and search when exporting', async () => {
      const createObjectURLMock = vi.fn(() => 'blob:mock-filtered-csv')
      window.URL.createObjectURL = createObjectURLMock
      window.URL.revokeObjectURL = vi.fn()

      const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})

      const fetch = vi.fn(async () => {
        return new Response(JSON.stringify(MOCK_CUSTOMERS), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        })
      })
      vi.stubGlobal('fetch', fetch)

      const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })

      render(
        <QueryClientProvider client={queryClient}>
          <MemoryRouter>
            <Customers />
          </MemoryRouter>
        </QueryClientProvider>,
      )

      expect(await screen.findByText('Arun Kumar')).toBeTruthy()

      // Search for "Priya" in DataTable search
      const searchInput = screen.getByPlaceholderText(/search customers/i)
      fireEvent.change(searchInput, { target: { value: 'Priya' } })

      expect(screen.getByText('Priya Mehta')).toBeTruthy()
      expect(screen.queryByText('Arun Kumar')).toBeNull()

      // Click Export button
      const exportBtn = screen.getByRole('button', { name: /export/i })
      fireEvent.click(exportBtn)

      await waitFor(() => {
        expect(createObjectURLMock).toHaveBeenCalled()
        expect(clickSpy).toHaveBeenCalled()
        expect(toast.success).toHaveBeenCalledWith('Successfully exported 1 customer to CSV.')
      })
    })

    it('handles empty datasets without downloading and shows user-friendly notification', async () => {
      const createObjectURLMock = vi.fn()
      window.URL.createObjectURL = createObjectURLMock

      const fetch = vi.fn(async () => {
        return new Response(JSON.stringify(MOCK_CUSTOMERS), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        })
      })
      vi.stubGlobal('fetch', fetch)

      const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })

      render(
        <QueryClientProvider client={queryClient}>
          <MemoryRouter>
            <Customers />
          </MemoryRouter>
        </QueryClientProvider>,
      )

      expect(await screen.findByText('Arun Kumar')).toBeTruthy()

      // Search for nonexistent name
      const searchInput = screen.getByPlaceholderText(/search customers/i)
      fireEvent.change(searchInput, { target: { value: 'NonexistentPerson12345' } })

      // Export button is clicked
      const exportBtn = screen.getByRole('button', { name: /export/i })
      fireEvent.click(exportBtn)

      await waitFor(() => {
        expect(toast.info).toHaveBeenCalledWith('No customer records match the criteria to export.')
        expect(createObjectURLMock).not.toHaveBeenCalled()
      })
    })
  })
})

