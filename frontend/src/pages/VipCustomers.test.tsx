import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, fireEvent } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router-dom'
import { VipCustomers } from './VipCustomers'
import { toast } from 'sonner'
import * as customerApiModule from '@/api/customerApi'

vi.mock('@/store/AuthContext', () => ({
  useAuth: () => ({
    user: { id: 'usr-1', firstName: 'Owner', role: 'ADMIN' },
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

const MOCK_VIP_CUSTOMERS: customerApiModule.VipCustomer[] = [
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
    outstanding: 0,
    loyaltyPoints: 1250,
    lifetimeSpend: 850000,
    purchaseCount: 14,
    avgOrderValue: 60714,
    tier: 'PLATINUM',
    lastPurchase: '2026-10-10T00:00:00.000Z',
    createdAt: '2026-01-01',
  },
  {
    id: 'cust-2',
    firstName: 'Priya',
    lastName: 'Mehta',
    mobile: '9845123456',
    email: 'priya@example.com',
    city: 'Pune',
    state: 'Maharashtra',
    pincode: '411001',
    status: 'ACTIVE',
    outstanding: 25000,
    loyaltyPoints: 650,
    lifetimeSpend: 320000,
    purchaseCount: 6,
    avgOrderValue: 53333,
    tier: 'GOLD',
    lastPurchase: '2026-09-20T00:00:00.000Z',
    createdAt: '2026-02-15',
  },
  {
    id: 'cust-3',
    firstName: 'Ramesh',
    lastName: 'Iyer',
    mobile: '9912345678',
    email: 'ramesh@example.com',
    city: 'Chennai',
    state: 'Tamil Nadu',
    pincode: '600001',
    status: 'ACTIVE',
    outstanding: 0,
    loyaltyPoints: 250,
    lifetimeSpend: 95000,
    purchaseCount: 2,
    avgOrderValue: 47500,
    tier: 'SILVER',
    lastPurchase: '2026-08-15T00:00:00.000Z',
    createdAt: '2026-03-10',
  },
]

function renderWithClient(ui: React.ReactElement) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  })
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        {ui}
      </MemoryRouter>
    </QueryClientProvider>
  )
}

describe('VipCustomers Page Suite', () => {
  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
  })

  it('renders VIP & Loyal Customers page with KPI cards and table rows', async () => {
    vi.spyOn(customerApiModule, 'useVipCustomers').mockReturnValue({
      data: MOCK_VIP_CUSTOMERS,
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as any)

    renderWithClient(<VipCustomers />)

    expect(screen.getByRole('heading', { name: 'VIP & Loyal Customers' })).toBeInTheDocument()
    expect(screen.getByText('VIP Customers')).toBeInTheDocument()
    expect(screen.getByText('VIP Lifetime Revenue')).toBeInTheDocument()
    expect(screen.getByText('Average VIP Spend')).toBeInTheDocument()

    // Table rows
    expect(screen.getByText('Arun Kumar')).toBeInTheDocument()
    expect(screen.getByText('Platinum VIP')).toBeInTheDocument()
    expect(screen.getByText('Priya Mehta')).toBeInTheDocument()
    expect(screen.getByText('Gold Member')).toBeInTheDocument()
    expect(screen.getByText('Silver Elite')).toBeInTheDocument()
  })

  it('filters customers by tier filter chips', async () => {
    vi.spyOn(customerApiModule, 'useVipCustomers').mockReturnValue({
      data: MOCK_VIP_CUSTOMERS,
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as any)

    renderWithClient(<VipCustomers />)

    // Filter to Platinum only
    const platinumBtn = screen.getByRole('button', { name: /Platinum/i })
    fireEvent.click(platinumBtn)

    expect(screen.getByText('Arun Kumar')).toBeInTheDocument()
    expect(screen.queryByText('Priya Mehta')).not.toBeInTheDocument()
    expect(screen.queryByText('Ramesh Iyer')).not.toBeInTheDocument()
  })

  it('shows purchase-earned loyalty points without manual adjustment controls', () => {
    vi.spyOn(customerApiModule, 'useVipCustomers').mockReturnValue({
      data: MOCK_VIP_CUSTOMERS,
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as any)

    renderWithClient(<VipCustomers />)

    expect(screen.getByText('1,250')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Award or Adjust Loyalty Points/ })).not.toBeInTheDocument()
  })
})

