import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { Karigars } from './Karigars'

const { mockKarigars, mockRepairs } = vi.hoisted(() => {
  const karigars = [
    {
      id: 'k-1',
      code: 'CW-0001',
      name: 'Ramesh Goldsmith',
      artisanType: 'CONTRACT_WORKER' as const,
      workshopName: 'Benchmark Studio',
      specialization: 'Gold Filigree',
      category: 'Gold Filigree',
      phone: '9840112345',
      mobile: '9840112345',
      address: 'Chennai',
      labourRate: 500,
      labourRateType: 'PER_PIECE',
      status: 'ACTIVE' as const,
      notes: '',
      joinedDate: '2026-01-01',
      activeJobs: 2,
      materialBalance: 12.5,
      fineBalance: 11.4,
      labourOwed: 2500,
    },
    {
      id: 'k-2',
      code: 'EA-0002',
      name: 'Somu Setter (Inactive)',
      artisanType: 'EXTERNAL_ARTISAN' as const,
      workshopName: 'Somu Workshop',
      specialization: 'Gemstone Setting',
      category: 'Gemstone Setting',
      phone: '9840122222',
      mobile: '9840122222',
      address: 'Madurai',
      labourRate: 800,
      labourRateType: 'PER_JOB',
      status: 'INACTIVE' as const,
      notes: '',
      joinedDate: '2026-01-01',
      activeJobs: 0,
      materialBalance: 0,
      fineBalance: 0,
      labourOwed: 0,
    },
  ]

  const repairs = [
    {
      id: 'rep-1',
      repairNo: 'RPR-2001',
      customer: 'Kavitha Raman',
      customerId: 'c-1',
      phone: '9876543210',
      item: '22K Gold Antique Bangle (Broken Hinge)',
      category: 'Bangles',
      metal: 'Gold',
      purity: '22K',
      weight: 38.500,
      problem: 'Hinge pin broken, requires replacement and pin realignment.',
      photos: [],
      estimate: 2400,
      actualCost: 0,
      assignedTo: '',
      assignedKarigarId: null,
      assignedKarigar: null,
      status: 'APPROVED' as const,
      quoteStatus: 'APPROVED' as const,
      receivedDate: '2026-11-01',
      expectedDelivery: '2026-11-15',
      deliveredDate: null,
      notes: 'Customer confirmed via phone.',
      advancePaid: 1000,
      deliveredWeight: undefined,
      qcPassed: false,
    },
    {
      id: 'rep-2',
      repairNo: 'RPR-2002',
      customer: 'Venkatesh Iyer',
      customerId: 'c-2',
      phone: '9845123456',
      item: '18K Diamond Solitaire Ring (Loose Prong)',
      category: 'Rings',
      metal: 'Gold',
      purity: '18K',
      weight: 5.200,
      problem: 'Prong #2 bent outward, stone loose.',
      photos: [],
      estimate: 1500,
      actualCost: 0,
      assignedTo: 'Ramesh Goldsmith',
      assignedKarigarId: 'k-1',
      assignedKarigar: {
        id: 'k-1',
        name: 'Ramesh Goldsmith',
        code: 'CW-0001',
        artisanType: 'CONTRACT_WORKER',
        specialization: 'Gold Filigree',
        phone: '9840112345',
        status: 'ACTIVE',
      },
      status: 'IN_REPAIR' as const,
      quoteStatus: 'APPROVED' as const,
      receivedDate: '2026-11-02',
      expectedDelivery: '2026-11-12',
      deliveredDate: null,
      notes: 'Customer in wedding urgency.',
      advancePaid: 1500,
      deliveredWeight: undefined,
      qcPassed: false,
    },
  ]

  return { mockKarigars: karigars, mockRepairs: repairs }
})

vi.mock('@/api/karigarApi', () => ({
  karigarApi: {
    list: vi.fn().mockResolvedValue({ items: mockKarigars, meta: { total: 2, page: 1, limit: 100, totalPages: 1 } }),
    ledger: vi.fn().mockResolvedValue({ items: [], meta: { total: 0, page: 1, limit: 100, totalPages: 1 } }),
    settlements: vi.fn().mockResolvedValue({ items: [], meta: { total: 0, page: 1, limit: 100, totalPages: 1 } }),
    wastageLimits: vi.fn().mockResolvedValue([]),
    wastageRecords: vi.fn().mockResolvedValue([]),
    wastageDashboard: vi.fn().mockResolvedValue({
      materialInCustodyFineWeight: 0,
      actualWastageFineWeight: 0,
      allowedWastageFineWeight: 0,
      excessWastageFineWeight: 0,
      pendingReviews: 0,
      recoveryOutstandingFineWeight: 0,
    }),
    lookups: vi.fn().mockResolvedValue({ stock: [], warehouses: [], jobCards: [] }),
  },
  newIdempotencyKey: () => 'test-key',
}))

vi.mock('@/api/repairApi', () => ({
  repairApi: {
    getRepairs: vi.fn().mockImplementation(() => Promise.resolve(mockRepairs)),
    getApprovedQueue: vi.fn().mockImplementation(() => Promise.resolve(mockRepairs)),
    assignArtisan: vi.fn().mockImplementation((id: string, karigarId: string) => {
      const rep = mockRepairs.find(r => r.id === id)
      if (rep) {
        rep.assignedKarigarId = karigarId
        rep.assignedTo = 'Ramesh Goldsmith'
        rep.status = 'ASSIGNED'
      }
      return Promise.resolve(rep)
    }),
    startRepair: vi.fn().mockImplementation((id: string) => {
      const rep = mockRepairs.find(r => r.id === id)
      if (rep) rep.status = 'IN_REPAIR'
      return Promise.resolve(rep)
    }),
    submitQc: vi.fn().mockImplementation((id: string, data: any) => {
      const rep = mockRepairs.find(r => r.id === id)
      if (rep) {
        rep.status = data.passed ? 'READY' : 'IN_REPAIR'
        rep.qcPassed = data.passed
        rep.deliveredWeight = data.deliveredWeight
      }
      return Promise.resolve(rep)
    }),
    deliverRepair: vi.fn().mockImplementation((id: string) => {
      const rep = mockRepairs.find(r => r.id === id)
      if (rep) rep.status = 'DELIVERED'
      return Promise.resolve(rep)
    }),
  },
}))

describe('Karigars Repair Work & Assignments Frontend Suite', () => {
  afterEach(() => {
    cleanup()
    vi.clearAllMocks()
  })

  it('renders Repair Work tab and displays approved repairs queue', async () => {
    render(
      <MemoryRouter initialEntries={['/karigars?tab=repairs']}>
        <Karigars />
      </MemoryRouter>
    )

    await waitFor(() => {
      expect(screen.getByText('RPR-2001')).toBeInTheDocument()
      expect(screen.getByText('RPR-2002')).toBeInTheDocument()
    })

    // Verify Customer and Defect are displayed
    expect(screen.getByText('Kavitha Raman')).toBeInTheDocument()
    expect(screen.getByText('Venkatesh Iyer')).toBeInTheDocument()
    expect(screen.getByText(/Broken Hinge/)).toBeInTheDocument()

    // Verify unassigned badge and action button
    expect(screen.getByText('Unassigned')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /assign/i })).toBeInTheDocument()
  })

  it('opens Assign Artisan modal with only active branch artisans and submits assignment', async () => {
    render(
      <MemoryRouter initialEntries={['/karigars?tab=repairs']}>
        <Karigars />
      </MemoryRouter>
    )

    await waitFor(() => {
      expect(screen.getByText('RPR-2001')).toBeInTheDocument()
    })

    const assignBtn = screen.getByRole('button', { name: /assign/i })
    fireEvent.click(assignBtn)

    // Modal opens
    await waitFor(() => {
      expect(screen.getByRole('dialog', { name: /assign artisan/i })).toBeInTheDocument()
    })

    // Verify active artisan is available in select dropdown, but inactive is not
    const dialog = screen.getByRole('dialog', { name: /assign artisan/i })
    const select = screen.getByLabelText(/select artisan/i)
    expect(select).toBeInTheDocument()
    expect(within(dialog).getByText(/Ramesh Goldsmith \(CW-0001\)/)).toBeInTheDocument()
    expect(within(dialog).queryByText(/Somu Setter/)).not.toBeInTheDocument()

    // Select artisan and confirm assignment
    fireEvent.change(select, { target: { value: 'k-1' } })
    const confirmBtn = screen.getByRole('button', { name: /confirm assignment/i })
    fireEvent.click(confirmBtn)

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })
  })

  it('opens QC modal and submits Quality Check with weight verification', async () => {
    render(
      <MemoryRouter initialEntries={['/karigars?tab=repairs']}>
        <Karigars />
      </MemoryRouter>
    )

    await waitFor(() => {
      expect(screen.getByText('RPR-2002')).toBeInTheDocument()
    })

    const submitQcBtn = screen.getByRole('button', { name: /submit qc/i })
    fireEvent.click(submitQcBtn)

    await waitFor(() => {
      expect(screen.getByRole('dialog', { name: /quality check/i })).toBeInTheDocument()
    })

    // Enter returned weight: 5.250g (original: 5.200g, diff: +0.050g)
    const weightInput = screen.getByPlaceholderText(/45.250/i)
    fireEvent.change(weightInput, { target: { value: '5.250' } })

    // Verify weight variance calculation shows up
    await waitFor(() => {
      expect(screen.getByText(/Weight Variance:/)).toBeInTheDocument()
      expect(screen.getByText(/\+0.050 g/)).toBeInTheDocument()
    })

    // Pass QC
    const passBtn = screen.getByRole('button', { name: /pass qc/i })
    fireEvent.click(passBtn)

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })
  })

  it('does not allow karigar to deliver directly and displays Ready for Delivery status when repair is in READY state', async () => {
    // Add a ready repair to mockRepairs
    mockRepairs.push({
      id: 'rep-ready-3',
      repairNo: 'RPR-2003',
      customer: 'Anita Sharma',
      customerId: 'c-3',
      phone: '9845112233',
      item: '22K Gold Chain',
      category: 'Chains',
      metal: 'Gold',
      purity: '22K',
      weight: 12.000,
      problem: 'Clasp fixed',
      photos: [],
      estimate: 1200,
      actualCost: 1200,
      assignedTo: 'Ramesh Goldsmith',
      assignedKarigarId: 'k-1',
      assignedKarigar: mockKarigars[0],
      status: 'READY' as const,
      quoteStatus: 'APPROVED' as const,
      receivedDate: '2026-11-05',
      expectedDelivery: '2026-11-12',
      deliveredDate: null,
      notes: '',
      advancePaid: 1200,
      deliveredWeight: 12.000,
      qcPassed: true,
    } as any)

    render(
      <MemoryRouter initialEntries={['/karigars?tab=repairs']}>
        <Karigars />
      </MemoryRouter>
    )

    await waitFor(() => {
      expect(screen.getByText('RPR-2003')).toBeInTheDocument()
    })

    // Assert that the Deliver button is NOT rendered in Karigar section
    expect(screen.queryByRole('button', { name: /^deliver$/i })).not.toBeInTheDocument()

    // Assert that the Ready for Delivery badge is rendered instead
    const readyBadges = screen.getAllByTestId('karigar-ready-badge')
    expect(readyBadges.length).toBeGreaterThan(0)
    expect(readyBadges[0]).toHaveTextContent(/ready for delivery/i)
  })
})
