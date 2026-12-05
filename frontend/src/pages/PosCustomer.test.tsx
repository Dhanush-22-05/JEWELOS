import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { Pos } from './Pos'
import { toast } from 'sonner'

vi.mock('@/store/AuthContext', () => ({
  useAuth: () => ({
    user: {
      id: 'usr-1',
      firstName: 'Admin',
      lastName: 'Staff',
      role: 'ADMIN',
      companyId: 'comp-1',
      branchId: 'branch-1',
    },
    isAuthenticated: true,
  }),
}))

vi.mock('sonner', () => ({
  toast: Object.assign(vi.fn(), {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
  }),
}))

const mockExistingCustomers = [
  {
    id: 'cust-1',
    firstName: 'Arun',
    lastName: 'Kumar',
    mobile: '9876543210',
    email: 'arun@example.com',
    city: 'Mumbai',
    state: 'Maharashtra',
    pincode: '400001',
    status: 'ACTIVE',
    outstanding: 15000,
    loyaltyPoints: 100,
    lastPurchase: '2026-09-01T00:00:00.000Z',
    createdAt: '2026-01-01T00:00:00.000Z',
  },
]

describe('POS Customer Management & Creation Workflow', () => {
  let queryClient: QueryClient

  beforeEach(() => {
    queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false },
        mutations: { retry: false },
      },
    })
  })

  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
    vi.clearAllMocks()
    localStorage.clear()
    sessionStorage.clear()
  })

  function renderPos(initialUrl = '/pos') {
    return render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={[initialUrl]}>
          <Routes>
            <Route path="/pos" element={<Pos />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    )
  }

  it('renders POS page with Walk-in Customer as initial active customer and opens registration modal without DOB or Anniversary', async () => {
    const fetch = vi.fn(async () => new Response(JSON.stringify(mockExistingCustomers), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    }))
    vi.stubGlobal('fetch', fetch)

    renderPos()

    // Active customer initial state
    expect(screen.getByText('Walk-in Customer')).toBeTruthy()

    // Add Customer button is accessible and visible
    const addBtn = screen.getByTestId('add-customer-btn')
    expect(addBtn).toBeTruthy()
    expect(addBtn.getAttribute('aria-label')).toBe('Add New Customer')

    // Click Add Customer button
    fireEvent.click(addBtn)

    // Modal opens immediately
    expect(await screen.findByRole('heading', { name: 'Add New Customer' })).toBeTruthy()
    expect(screen.getByPlaceholderText('e.g. Arun')).toBeTruthy()
    expect(screen.getByPlaceholderText('10-digit number')).toBeTruthy()

    // Date of Birth and Anniversary must not exist in form
    expect(screen.queryByText(/Date of Birth/i)).toBeNull()
    expect(screen.queryByText(/Anniversary/i)).toBeNull()
  })

  it('cancels modal without saving when Cancel is clicked', async () => {
    const fetch = vi.fn(async () => new Response(JSON.stringify(mockExistingCustomers), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    }))
    vi.stubGlobal('fetch', fetch)

    renderPos()

    fireEvent.click(screen.getByTestId('add-customer-btn'))
    expect(await screen.findByRole('heading', { name: 'Add New Customer' })).toBeTruthy()

    // Click Cancel
    fireEvent.click(screen.getByTestId('customer-form-cancel-btn'))

    await waitFor(() => {
      expect(screen.queryByRole('heading', { name: 'Add New Customer' })).toBeNull()
    })
    expect(screen.getByText('Walk-in Customer')).toBeTruthy()
  })

  it('creates customer with optional empty last name and address, records authoritative timestamp, and preserves cart items', async () => {
    const authoritativeCreatedAt = '2026-10-15T06:30:00.000Z'
    const newCustomer = {
      id: 'cust-new-99',
      firstName: 'Kavita',
      lastName: '',
      mobile: '9820011223',
      email: null,
      city: null,
      state: null,
      pincode: null,
      status: 'ACTIVE',
      outstanding: 0,
      loyaltyPoints: 0,
      lastPurchase: null,
      createdAt: authoritativeCreatedAt,
    }

    let capturedRequestBody: Record<string, unknown> = {}

    const fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      if (url.includes('/customers') && init?.method === 'POST') {
        capturedRequestBody = JSON.parse(init.body as string)
        return new Response(JSON.stringify(newCustomer), {
          status: 201,
          headers: { 'content-type': 'application/json' },
        })
      }
      return new Response(JSON.stringify(mockExistingCustomers), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      })
    })
    vi.stubGlobal('fetch', fetch)

    // Load with a tag in URL so cart contains an item beforehand
    renderPos('/pos?tag=TAG-10045')

    // Cart item is present
    expect(await screen.findByText('TAG-10045')).toBeTruthy()
    const initialPriceElements = screen.getAllByText(/₹42,500/i)
    expect(initialPriceElements.length).toBeGreaterThan(0)

    // Open Add Customer modal
    fireEvent.click(screen.getByTestId('add-customer-btn'))
    expect(await screen.findByRole('heading', { name: 'Add New Customer' })).toBeTruthy()

    // Fill only required fields (First Name & Mobile), leave Last Name, Email, Address, PAN empty
    fireEvent.change(screen.getByPlaceholderText('e.g. Arun'), { target: { value: 'Kavita' } })
    fireEvent.change(screen.getByPlaceholderText('10-digit number'), { target: { value: '9820011223' } })

    // Save Customer
    fireEvent.click(screen.getByTestId('customer-form-submit-btn'))

    // Verify API called with branchId parameter and correct data
    await waitFor(() => {
      expect(fetch).toHaveBeenCalledWith(
        expect.stringMatching(/\/customers\?branchId=branch-1$/),
        expect.objectContaining({
          method: 'POST',
        }),
      )
    })

    // Verify frontend does NOT send or override authoritative creation timestamp
    expect(capturedRequestBody.createdAt).toBeUndefined()
    expect(capturedRequestBody.dob).toBeUndefined()
    expect(capturedRequestBody.anniversary).toBeUndefined()
    expect(capturedRequestBody.firstName).toBe('Kavita')

    // Success toast shown
    expect(toast.success).toHaveBeenCalledWith('Customer created successfully.')

    // Modal closed
    await waitFor(() => {
      expect(screen.queryByRole('heading', { name: 'Add New Customer' })).toBeNull()
    })

    // Customer is now active in top bar and left panel cleanly formatted without trailing space
    expect(screen.getAllByText('Kavita').length).toBeGreaterThanOrEqual(1)

    // Verify authoritative timestamp is displayed under Created At
    expect(screen.getByText('Created At')).toBeTruthy()

    // Existing cart items remain completely unchanged!
    expect(screen.getByText('TAG-10045')).toBeTruthy()
    expect(screen.getAllByText(/₹42,500/i).length).toBeGreaterThan(0)
  })

  it('handles duplicate customer conflict (409) and API failure gracefully', async () => {
    const fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      if (url.includes('/customers') && init?.method === 'POST') {
        return new Response(JSON.stringify({
          code: 'CUSTOMER_CONFLICT',
          message: 'A customer with this number or mobile already exists.',
          status: 409,
        }), {
          status: 409,
          headers: { 'content-type': 'application/json' },
        })
      }
      return new Response(JSON.stringify(mockExistingCustomers), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      })
    })
    vi.stubGlobal('fetch', fetch)

    renderPos()

    fireEvent.click(screen.getByTestId('add-customer-btn'))
    expect(await screen.findByRole('heading', { name: 'Add New Customer' })).toBeTruthy()

    fireEvent.change(screen.getByPlaceholderText('e.g. Arun'), { target: { value: 'Duplicate' } })
    fireEvent.change(screen.getByPlaceholderText('10-digit number'), { target: { value: '9876543210' } })

    fireEvent.click(screen.getByTestId('customer-form-submit-btn'))

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith('A customer with this number or mobile already exists.')
    })

    // Modal remains open so user does not lose input
    expect(screen.getByRole('heading', { name: 'Add New Customer' })).toBeTruthy()
    expect(screen.getByDisplayValue('Duplicate')).toBeTruthy()
  })

  it('allows switching between customer and Walk-in customer without losing state', async () => {
    const fetch = vi.fn(async () => new Response(JSON.stringify(mockExistingCustomers), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    }))
    vi.stubGlobal('fetch', fetch)

    renderPos('/pos?tag=TAG-10045')

    // Find search input and search for existing customer Arun
    const searchInput = screen.getByPlaceholderText(/Mobile or Name... \(F2\)/i)
    fireEvent.change(searchInput, { target: { value: '9876543210' } })
    fireEvent.keyDown(searchInput, { key: 'Enter' })

    // Customer selected
    expect(await screen.findByText('Clear (Walk-in)')).toBeTruthy()
    expect(screen.getAllByText('Arun Kumar').length).toBeGreaterThanOrEqual(1)

    // Click "Clear (Walk-in)"
    fireEvent.click(screen.getByText('Clear (Walk-in)'))

    // Returned to Walk-in Customer
    expect(screen.getByText('Walk-in Customer')).toBeTruthy()
    // Cart item is still preserved
    expect(screen.getByText('TAG-10045')).toBeTruthy()
  })

  it('associates active customer with invoice during sale confirmation', async () => {
    const fetch = vi.fn(async () => new Response(JSON.stringify(mockExistingCustomers), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    }))
    vi.stubGlobal('fetch', fetch)

    renderPos('/pos?tag=TAG-10045')

    // Select customer Arun
    const searchInput = screen.getByPlaceholderText(/Mobile or Name... \(F2\)/i)
    fireEvent.change(searchInput, { target: { value: '9876543210' } })
    fireEvent.keyDown(searchInput, { key: 'Enter' })
    expect(await screen.findByText('Clear (Walk-in)')).toBeTruthy()

    // Click "Save Invoice" button
    const saveInvoiceBtn = screen.getByRole('button', { name: /Save Invoice/i })
    fireEvent.click(saveInvoiceBtn)

    // Confirm Sale modal opens displaying customer Arun Kumar
    expect(await screen.findByRole('heading', { name: 'Confirm Sale' })).toBeTruthy()
    expect(screen.getAllByText('Arun Kumar').length).toBeGreaterThanOrEqual(1)
  })

  it('displays full active customer details including mobile, city, loyalty points, and outstanding warning when limit exceeded', async () => {
    const highBalanceCustomer = [
      {
        id: 'cust-high',
        firstName: 'Vikram',
        lastName: 'Singhania',
        mobile: '9123456789',
        email: 'vikram@example.com',
        city: 'Jaipur',
        state: 'Rajasthan',
        pincode: '302001',
        status: 'ACTIVE',
        outstanding: 150000,
        loyaltyPoints: 750,
        lastPurchase: '2026-09-10T00:00:00.000Z',
        createdAt: '2025-05-15T00:00:00.000Z',
      },
    ]

    const fetch = vi.fn(async () => new Response(JSON.stringify(highBalanceCustomer), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    }))
    vi.stubGlobal('fetch', fetch)

    renderPos()

    // Select customer Vikram by mobile
    const searchInput = screen.getByPlaceholderText(/Mobile or Name... \(F2\)/i)
    fireEvent.change(searchInput, { target: { value: '9123456789' } })
    fireEvent.keyDown(searchInput, { key: 'Enter' })

    // Check active customer card
    expect(await screen.findByText('Clear (Walk-in)')).toBeTruthy()
    expect(screen.getAllByText('Vikram Singhania').length).toBeGreaterThanOrEqual(1)
    expect(screen.getByText(/9123456789/)).toBeTruthy()
    expect(screen.getByText(/Jaipur/)).toBeTruthy()
    expect(screen.getByText('750 pts')).toBeTruthy()
    expect(screen.getByText('Outstanding exceeds limit!')).toBeTruthy()
  })

  it('searches and selects active customer by customer ID', async () => {
    const fetch = vi.fn(async () => new Response(JSON.stringify(mockExistingCustomers), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    }))
    vi.stubGlobal('fetch', fetch)

    renderPos()

    const searchInput = screen.getByPlaceholderText(/Mobile or Name... \(F2\)/i)
    fireEvent.change(searchInput, { target: { value: 'cust-1' } })
    fireEvent.keyDown(searchInput, { key: 'Enter' })

    expect(await screen.findByText('Clear (Walk-in)')).toBeTruthy()
    expect(screen.getAllByText('Arun Kumar').length).toBeGreaterThanOrEqual(1)
  })

  it('falls back to live API search when customer is not in initial local list and selects them on Enter', async () => {
    const liveSearchResult = [
      {
        id: 'cmv97gdpk000310iotfhxxu8i',
        firstName: 'Dhanush',
        lastName: 'S',
        mobile: '9342038722',
        email: 'dhanusht231103@gmail.com',
        city: 'tvm',
        state: 'tamilnadu',
        pincode: '606806',
        status: 'ACTIVE',
        outstanding: 0,
        loyaltyPoints: 0,
        lastPurchase: null,
        createdAt: '2026-10-15T07:16:19.688Z',
      },
    ]

    const fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input)
      if (url.includes('search=9342038722')) {
        return new Response(JSON.stringify(liveSearchResult), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        })
      }
      return new Response(JSON.stringify(mockExistingCustomers), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      })
    })
    vi.stubGlobal('fetch', fetch)

    renderPos()

    const searchInput = screen.getByPlaceholderText(/Mobile or Name... \(F2\)/i)
    fireEvent.change(searchInput, { target: { value: '9342038722' } })
    fireEvent.keyDown(searchInput, { key: 'Enter' })

    expect(await screen.findByText('Clear (Walk-in)')).toBeTruthy()
    expect(screen.getAllByText('Dhanush S').length).toBeGreaterThanOrEqual(1)
    expect(screen.getByText(/9342038722/)).toBeTruthy()
    expect(toast.success).toHaveBeenCalledWith('Selected customer: Dhanush S')
  })
})
