import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, fireEvent, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router-dom'
import { Branches, deriveCodeFromName } from './Branches'
import * as branchApiModule from '@/api/branchApi'
import { toast } from 'sonner'

vi.mock('@/store/AuthContext', () => ({
  useAuth: () => ({
    user: { id: 'usr-admin', firstName: 'Admin', role: 'ADMIN' },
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

const MOCK_BRANCHES: branchApiModule.Branch[] = [
  {
    id: 'br-1',
    companyId: 'comp-1',
    name: 'Main Showroom Flagship',
    code: 'MS',
    status: 'ACTIVE',
    createdAt: '2025-01-01T00:00:00.000Z',
    updatedAt: '2025-01-01T00:00:00.000Z',
    warehousesCount: 2,
    membersCount: 4,
    inventoryItemsCount: 150,
    warehouses: [
      { id: 'wh-1', name: 'Main Vault', status: 'ACTIVE', city: 'Mumbai' },
      { id: 'wh-2', name: 'Showroom Counter', status: 'ACTIVE', city: 'Mumbai' },
    ],
    members: [
      { userId: 'u-1', userName: 'Rajesh Kumar', userEmail: 'rajesh@example.com', roleCode: 'MANAGER', roleName: 'Branch Manager' },
      { userId: 'u-2', userName: 'Amit Verma', userEmail: 'amit@example.com', roleCode: 'SALES', roleName: 'Sales Executive' },
    ],
  },
  {
    id: 'br-2',
    companyId: 'comp-1',
    name: 'Bandra Branch',
    code: 'BB',
    status: 'ACTIVE',
    createdAt: '2025-03-15T00:00:00.000Z',
    updatedAt: '2025-03-15T00:00:00.000Z',
    warehousesCount: 1,
    membersCount: 2,
    inventoryItemsCount: 80,
    warehouses: [
      { id: 'wh-3', name: 'Bandra Retail Vault', status: 'ACTIVE', city: 'Mumbai' },
    ],
    members: [
      { userId: 'u-3', userName: 'Priya Sharma', userEmail: 'priya@example.com', roleCode: 'MANAGER', roleName: 'Branch Manager' },
    ],
  },
  {
    id: 'br-3',
    companyId: 'comp-1',
    name: 'Pune Branch',
    code: 'PB',
    status: 'INACTIVE',
    createdAt: '2026-01-05T00:00:00.000Z',
    updatedAt: '2026-01-05T00:00:00.000Z',
    warehousesCount: 1,
    membersCount: 1,
    inventoryItemsCount: 0,
    warehouses: [
      { id: 'wh-4', name: 'Pune Storage', status: 'INACTIVE', city: 'Pune' },
    ],
    members: [
      { userId: 'u-4', userName: 'Vikram Joshi', userEmail: 'vikram@example.com', roleCode: 'MANAGER', roleName: 'Branch Manager' },
    ],
  },
]

const MOCK_STATS: branchApiModule.BranchStats = {
  totalBranches: 3,
  activeBranches: 2,
  inactiveBranches: 1,
  totalWarehouses: 4,
  totalAssignedStaff: 7,
}

function renderBranches(initialEntries: string[] = ['/branches']) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
    },
  })

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={initialEntries}>
        <Branches />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('JewelOS — Branch Management Page Tests', () => {
  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
  })

  it('renders page header, action buttons, and KPI stat cards', async () => {
    vi.spyOn(branchApiModule.branchApi, 'list').mockResolvedValue(MOCK_BRANCHES)
    vi.spyOn(branchApiModule.branchApi, 'getStats').mockResolvedValue(MOCK_STATS)

    renderBranches()

    expect(await screen.findByText('Branch Management')).toBeInTheDocument()
    expect(screen.getByText(/Configure jewellery showroom branches/i)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Add Showroom Branch/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Export CSV/i })).toBeInTheDocument()

    // Verify KPI stats
    expect(screen.getByText('Total Showrooms')).toBeInTheDocument()
    expect(screen.getByText('Active Branches')).toBeInTheDocument()
    expect(screen.getByText('Operating Vaults')).toBeInTheDocument()
    expect(screen.getByText('Assigned Staff')).toBeInTheDocument()
  })

  it('renders branch list with code, name, status badges, and counts', async () => {
    vi.spyOn(branchApiModule.branchApi, 'list').mockResolvedValue(MOCK_BRANCHES)
    vi.spyOn(branchApiModule.branchApi, 'getStats').mockResolvedValue(MOCK_STATS)

    renderBranches()

    expect(await screen.findByText('Main Showroom Flagship')).toBeInTheDocument()
    expect(screen.getByText('MS')).toBeInTheDocument()
    expect(screen.getByText('Bandra Branch')).toBeInTheDocument()
    expect(screen.getByText('BB')).toBeInTheDocument()
    expect(screen.getByText('Pune Branch')).toBeInTheDocument()
    expect(screen.getByText('PB')).toBeInTheDocument()

    // Status badges
    expect(screen.getAllByText('Active').length).toBeGreaterThanOrEqual(2)
    expect(screen.getByText('Inactive')).toBeInTheDocument()

    // Vault counts
    expect(screen.getByText('2 Vaults')).toBeInTheDocument()
  })

  it('filters branches by search query', async () => {
    vi.spyOn(branchApiModule.branchApi, 'list').mockImplementation(async (params) => {
      let result = MOCK_BRANCHES
      if (params?.search) {
        const q = params.search.toLowerCase()
        result = result.filter(b => b.name.toLowerCase().includes(q) || b.code.toLowerCase().includes(q))
      }
      return result
    })
    vi.spyOn(branchApiModule.branchApi, 'getStats').mockResolvedValue(MOCK_STATS)

    renderBranches()

    expect(await screen.findByText('Main Showroom Flagship')).toBeInTheDocument()

    const searchInput = screen.getByPlaceholderText(/Search branches by code, name, or city/i)
    fireEvent.change(searchInput, { target: { value: 'Bandra' } })

    // Only Bandra Branch should remain
    expect(await screen.findByText('Bandra Branch')).toBeInTheDocument()
    expect(screen.queryByText('Main Showroom Flagship')).not.toBeInTheDocument()
    expect(screen.queryByText('Pune Branch')).not.toBeInTheDocument()
  })

  it('filters branches by status filter dropdown', async () => {
    vi.spyOn(branchApiModule.branchApi, 'list').mockImplementation(async (params) => {
      let result = MOCK_BRANCHES
      if (params?.status) {
        result = result.filter(b => b.status === params.status)
      }
      return result
    })
    vi.spyOn(branchApiModule.branchApi, 'getStats').mockResolvedValue(MOCK_STATS)

    renderBranches()

    expect(await screen.findByText('Main Showroom Flagship')).toBeInTheDocument()

    const statusSelect = screen.getByRole('combobox')
    fireEvent.change(statusSelect, { target: { value: 'INACTIVE' } })

    // Only Pune Branch should remain
    expect(await screen.findByText('Pune Branch')).toBeInTheDocument()
    expect(screen.queryByText('Main Showroom Flagship')).not.toBeInTheDocument()
    expect(screen.queryByText('Bandra Branch')).not.toBeInTheDocument()
  })

  it('opens Add Branch modal and validates duplicate branch name or code', async () => {
    vi.spyOn(branchApiModule.branchApi, 'list').mockResolvedValue(MOCK_BRANCHES)
    vi.spyOn(branchApiModule.branchApi, 'getStats').mockResolvedValue(MOCK_STATS)

    renderBranches()

    const addBtn = await screen.findByRole('button', { name: /Add Showroom Branch/i })
    fireEvent.click(addBtn)

    expect(screen.getByText('Showroom Branch Name')).toBeInTheDocument()

    const nameInput = screen.getByPlaceholderText(/Bandra Showroom, Zaveri Bazaar Flagship/i)
    // Enter an already existing branch name
    fireEvent.change(nameInput, { target: { value: 'Main Showroom Flagship' } })

    // Duplicate warning should appear
    expect(screen.getByText(/already exists/i)).toBeInTheDocument()
  })

  it('submits valid new branch successfully', async () => {
    vi.spyOn(branchApiModule.branchApi, 'list').mockResolvedValue(MOCK_BRANCHES)
    vi.spyOn(branchApiModule.branchApi, 'getStats').mockResolvedValue(MOCK_STATS)
    const createSpy = vi.spyOn(branchApiModule.branchApi, 'create').mockResolvedValue({
      id: 'br-new',
      companyId: 'comp-1',
      name: 'Andheri West Showroom',
      code: 'AWS',
      status: 'ACTIVE',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      warehousesCount: 0,
      membersCount: 0,
      inventoryItemsCount: 0,
    })

    renderBranches()

    const addBtn = await screen.findByRole('button', { name: /Add Showroom Branch/i })
    fireEvent.click(addBtn)

    const nameInput = screen.getByPlaceholderText(/Bandra Showroom, Zaveri Bazaar Flagship/i)
    fireEvent.change(nameInput, { target: { value: 'Andheri West Showroom' } })

    const submitBtn = screen.getByRole('button', { name: /Add Branch/i })
    fireEvent.click(submitBtn)

    await waitFor(() => {
      expect(createSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          name: 'Andheri West Showroom',
          code: 'AWS',
          status: 'ACTIVE',
        }),
      )
    })
    expect(toast.success).toHaveBeenCalledWith(expect.stringContaining('created successfully'))
  })

  it('allows toggling Operating Status to Inactive via status cards when creating branch', async () => {
    vi.spyOn(branchApiModule.branchApi, 'list').mockResolvedValue(MOCK_BRANCHES)
    vi.spyOn(branchApiModule.branchApi, 'getStats').mockResolvedValue(MOCK_STATS)
    const createSpy = vi.spyOn(branchApiModule.branchApi, 'create').mockResolvedValue({
      id: 'br-inactive',
      companyId: 'comp-1',
      name: 'South Bombay Annex',
      code: 'SBA',
      status: 'INACTIVE',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      warehousesCount: 0,
      membersCount: 0,
      inventoryItemsCount: 0,
    })

    renderBranches()

    const addBtn = await screen.findByRole('button', { name: /Add Showroom Branch/i })
    fireEvent.click(addBtn)

    const nameInput = screen.getByPlaceholderText(/Bandra Showroom, Zaveri Bazaar Flagship/i)
    fireEvent.change(nameInput, { target: { value: 'South Bombay Annex' } })

    // Click Inactive status card
    const inactiveCard = screen.getByTestId('status-card-inactive')
    fireEvent.click(inactiveCard)

    const submitBtn = screen.getByRole('button', { name: /Add Branch/i })
    fireEvent.click(submitBtn)

    await waitFor(() => {
      expect(createSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          name: 'South Bombay Annex',
          code: 'SBA',
          status: 'INACTIVE',
        }),
      )
    })
    expect(toast.success).toHaveBeenCalledWith(expect.stringContaining('created successfully'))
  })

  it('opens View Details modal with warehouse and staff information', async () => {
    vi.spyOn(branchApiModule.branchApi, 'list').mockResolvedValue(MOCK_BRANCHES)
    vi.spyOn(branchApiModule.branchApi, 'getStats').mockResolvedValue(MOCK_STATS)

    renderBranches()

    const viewButtons = await screen.findAllByRole('button', { name: /View/i })
    fireEvent.click(viewButtons[0])

    // Details modal opens
    expect(screen.getByText(/Showroom is Currently Active/i)).toBeInTheDocument()
    expect(screen.getByText('Operating Vaults & Warehouses (2)')).toBeInTheDocument()
    expect(screen.getByText('Main Vault')).toBeInTheDocument()
    expect(screen.getByText('Showroom Counter')).toBeInTheDocument()
    expect(screen.getByText('Assigned Staff Members (4)')).toBeInTheDocument()
    expect(screen.getByText('Rajesh Kumar')).toBeInTheDocument()
  })

  it('opens Deactivate confirmation modal and toggles status', async () => {
    vi.spyOn(branchApiModule.branchApi, 'list').mockResolvedValue(MOCK_BRANCHES)
    vi.spyOn(branchApiModule.branchApi, 'getStats').mockResolvedValue(MOCK_STATS)
    const toggleSpy = vi.spyOn(branchApiModule.branchApi, 'toggleStatus').mockResolvedValue({
      ...MOCK_BRANCHES[0],
      status: 'INACTIVE',
    })

    renderBranches()

    const deactivateBtn = (await screen.findAllByRole('button', { name: /Deactivate/i }))[0]
    fireEvent.click(deactivateBtn)

    expect(screen.getByText(/Are you sure you want to mark showroom branch/i)).toBeInTheDocument()

    const confirmBtn = screen.getByRole('button', { name: /Confirm Deactivation/i })
    fireEvent.click(confirmBtn)

    await waitFor(() => {
      expect(toggleSpy).toHaveBeenCalledWith('br-1', 'INACTIVE')
    })
    expect(toast.success).toHaveBeenCalledWith(expect.stringContaining('is now Inactive'))
  })

  it('switches between Showroom Branches and Operating Vaults tabs and excludes redundant transfer section', async () => {
    vi.spyOn(branchApiModule.branchApi, 'list').mockResolvedValue(MOCK_BRANCHES)
    vi.spyOn(branchApiModule.branchApi, 'getStats').mockResolvedValue(MOCK_STATS)

    renderBranches()

    // 1. Click Vaults / Counters tab
    const vaultsTab = await screen.findByRole('button', { name: /Branch Counters/i })
    fireEvent.click(vaultsTab)
    expect(screen.getByText('Branch Counters, Vaults & Trays')).toBeInTheDocument()
    expect(screen.getByText('Main Vault')).toBeInTheDocument()

    // 2. Verify redundant Multi-Location Consolidations section is removed from Branch Management
    expect(screen.queryByRole('button', { name: /Multi-Location Consolidations/i })).not.toBeInTheDocument()
    expect(screen.queryByText('Multi-Location Stock Movement & Consolidations')).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Open Stock Transfers Hub/i })).not.toBeInTheDocument()
  })

  it('gracefully handles legacy /branches?tab=consolidation URL by defaulting to Showroom Branches without redundant transfer sections', async () => {
    vi.spyOn(branchApiModule.branchApi, 'list').mockResolvedValue(MOCK_BRANCHES)
    vi.spyOn(branchApiModule.branchApi, 'getStats').mockResolvedValue(MOCK_STATS)

    renderBranches(['/branches?tab=consolidation'])

    expect(screen.queryByText('Multi-Location Stock Movement & Consolidations')).not.toBeInTheDocument()
    expect(await screen.findByText('Main Showroom Flagship')).toBeInTheDocument()
  })

  it('activates Branch Counters tab when visiting /branches?tab=counters', async () => {
    vi.spyOn(branchApiModule.branchApi, 'list').mockResolvedValue(MOCK_BRANCHES)
    vi.spyOn(branchApiModule.branchApi, 'getStats').mockResolvedValue(MOCK_STATS)

    renderBranches(['/branches?tab=counters'])

    expect(await screen.findByText('Branch Counters, Vaults & Trays')).toBeInTheDocument()
    expect(screen.getByText('Main Vault')).toBeInTheDocument()
  })

  describe('deriveCodeFromName helper', () => {
    it('correctly generates initials and short codes from showroom branch names', () => {
      expect(deriveCodeFromName('Bandra Showroom')).toBe('BS')
      expect(deriveCodeFromName('Main Showroom Flagship')).toBe('MSF')
      expect(deriveCodeFromName('Zaveri Bazaar')).toBe('ZB')
      expect(deriveCodeFromName('Andheri West Showroom')).toBe('AWS')
      expect(deriveCodeFromName('Pune')).toBe('PUN')
      expect(deriveCodeFromName('Tiffany & Co.')).toBe('TC')
      expect(deriveCodeFromName('Store 101')).toBe('S1')
      expect(deriveCodeFromName('')).toBe('')
      expect(deriveCodeFromName('   ')).toBe('')
    })
  })

  it('automatically generates branch code when user enters showroom branch name in modal', async () => {
    vi.spyOn(branchApiModule.branchApi, 'list').mockResolvedValue(MOCK_BRANCHES)
    vi.spyOn(branchApiModule.branchApi, 'getStats').mockResolvedValue(MOCK_STATS)

    renderBranches()

    const addBtn = await screen.findByRole('button', { name: /Add Showroom Branch/i })
    fireEvent.click(addBtn)

    const nameInput = screen.getByPlaceholderText(/Bandra Showroom, Zaveri Bazaar Flagship/i)
    const codeInput = screen.getByPlaceholderText(/e\.g\. BS, ZB, MS01/i) as HTMLInputElement

    // 1. Enter branch name -> branch code auto-generates immediately
    fireEvent.change(nameInput, { target: { value: 'Bandra Showroom' } })
    expect(codeInput.value).toBe('BS')
    expect(screen.getByText('Auto-Generated')).toBeInTheDocument()

    // 2. Further update branch name -> branch code updates in real-time
    fireEvent.change(nameInput, { target: { value: 'Bandra Showroom Flagship' } })
    expect(codeInput.value).toBe('BSF')

    // 3. User manually overrides code
    fireEvent.change(codeInput, { target: { value: 'BND-01' } })
    expect(codeInput.value).toBe('BND-01')

    // Name change shouldn't overwrite user's manual override
    fireEvent.change(nameInput, { target: { value: 'Bandra Showroom Luxury' } })
    expect(codeInput.value).toBe('BND-01')

    // 4. Reset to auto-code button resets back to derived code
    const resetBtn = screen.getByRole('button', { name: /Reset to Auto-Code/i })
    fireEvent.click(resetBtn)
    expect(codeInput.value).toBe('BSL')
  })
})
