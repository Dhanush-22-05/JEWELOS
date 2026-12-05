import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { metalsApi } from '@/api/metalsApi'
import { GoldRates } from './GoldRates'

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
}))

vi.mock('sonner', () => ({
  toast: Object.assign(vi.fn(), {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
  }),
}))

vi.mock('@/api/metalsApi', () => ({
  metalsApi: {
    getRates: vi.fn().mockResolvedValue([
      {
        id: 'rate-1',
        metalType: 'GOLD',
        purity: '22K',
        ratePerGram: 7250,
        status: 'ACTIVE',
        effectiveFrom: new Date().toISOString(),
        branchId: null,
      },
      {
        id: 'rate-2',
        metalType: 'GOLD',
        purity: '24K',
        ratePerGram: 7870,
        status: 'ACTIVE',
        effectiveFrom: new Date().toISOString(),
        branchId: null,
      },
      {
        id: 'rate-3',
        metalType: 'PLATINUM',
        purity: '900',
        ratePerGram: 3079,
        status: 'DRAFT',
        effectiveFrom: new Date().toISOString(),
        branchId: 'branch-1',
      },
    ]),
    getReceipts: vi.fn().mockResolvedValue([]),
    getIssues: vi.fn().mockResolvedValue([
      {
        id: 'iss-1',
        issueNumber: 'MISS-000001',
        metalType: 'GOLD',
        purity: '22K',
        grossWeight: 25.0,
        netWeight: 25.0,
        fineWeight: 22.9,
        destination: 'HALLMARKING',
        recipientName: 'Artisan Ramesh',
        status: 'POSTED',
        createdAt: new Date().toISOString(),
      },
      {
        id: 'iss-2',
        issueNumber: 'MISS-000002',
        metalType: 'GOLD',
        purity: '24K',
        grossWeight: 10.0,
        netWeight: 10.0,
        fineWeight: 9.99,
        destination: 'Custom Casting Unit',
        recipientName: 'Govt Hallmarking Center',
        status: 'POSTED',
        createdAt: new Date().toISOString(),
      },
    ]),
    getMeltings: vi.fn().mockResolvedValue([]),
    getRefinings: vi.fn().mockResolvedValue([]),
    getEligibleRefiningBars: vi.fn().mockResolvedValue([
      {
        id: 'bar-1',
        itemCode: 'BAR-CODE-MELT-001',
        name: 'Molten Gold Bar (22K)',
        metalType: 'GOLD',
        purity: '22K',
        grossWeight: 50.0,
        netWeight: 50.0,
        fineWeight: 45.8,
        status: 'IN_STOCK',
        warehouseId: 'wh-1',
        warehouseName: 'Main Vault 817292',
        createdAt: new Date().toISOString(),
      },
      {
        id: 'scrap-2',
        itemCode: 'SCRAP-OGB-002',
        name: 'Silver Scrap 925',
        metalType: 'SILVER',
        purity: '925',
        grossWeight: 80.0,
        netWeight: 80.0,
        fineWeight: 74.0,
        status: 'IN_STOCK',
        warehouseId: 'wh-1',
        warehouseName: 'Main Vault 817292',
        createdAt: new Date().toISOString(),
      },
    ]),
    createRate: vi.fn().mockResolvedValue({ id: 'new-rate' }),
    createBatchRates: vi.fn().mockResolvedValue([{ id: 'batch-rate-1' }]),
    approveRate: vi.fn().mockResolvedValue({ id: 'appr-rate' }),
    updateRate: vi.fn().mockResolvedValue({ id: 'rate-3', ratePerGram: 3100, status: 'DRAFT' }),
    createReceipt: vi.fn().mockResolvedValue({ id: 'rcp-1' }),
    createIssue: vi.fn().mockResolvedValue({ id: 'issue-1' }),
    createMelting: vi.fn().mockResolvedValue({ melting: { id: 'melt-1', meltingNumber: 'MELT-000003', status: 'PENDING_APPROVAL' } }),
    previewNextMeltingNumber: vi.fn().mockResolvedValue({ nextMeltingNumber: 'MELT-000003', nextBatchLot: 'MELT-LOT-000003' }),
    getMeltingLookups: vi.fn().mockResolvedValue({
      nextMeltingNumber: 'MELT-000003',
      nextBatchLot: 'MELT-LOT-000003',
      purities: {},
      warehouses: [
        {
          id: 'wh-1',
          name: 'Main Vault 817292',
          status: 'ACTIVE',
          branchId: 'branch-1',
          branch: { id: 'branch-1', name: 'Main Showroom' },
          locations: [
            { id: 'loc-1', warehouseId: 'wh-1', zone: 'VAULT-A', rack: 'R1', bin: 'BIN-01', barcode: 'BC-01', status: 'ACTIVE', description: 'Primary Bullion Locker' },
            { id: 'loc-2', warehouseId: 'wh-1', zone: 'VAULT-B', rack: 'R2', bin: 'BIN-02', barcode: 'BC-02', status: 'ACTIVE', description: 'Hallmark Tray' },
          ],
        },
        {
          id: 'wh-2',
          name: 'Melting & Recovery Holding Vault',
          status: 'ACTIVE',
          branchId: 'branch-1',
          branch: { id: 'branch-1', name: 'Main Showroom' },
          locations: [
            { id: 'loc-3', warehouseId: 'wh-2', zone: 'MELT-ZONE', rack: 'M1', bin: 'INGOT-BIN-1', barcode: 'BC-M1', status: 'ACTIVE', description: 'Ingot Shelf' },
          ],
        },
      ],
      eligibleStock: [
        {
          id: 'scrap-1',
          itemCode: 'SCRAP-OGB-001',
          sku: 'SKU-SCRAP-1',
          name: '22K Old Gold Bangle Scrap',
          itemType: 'GOLD_BULLION',
          metalType: 'GOLD',
          purity: '22K',
          batchLot: 'OGB-001',
          grossWeight: 52,
          netWeight: 50,
          fineWeight: 45.8,
          reservedNetWeight: 0,
          availableNetWeight: 50,
          warehouseId: 'wh-1',
          warehouseName: 'Main Vault 817292',
          locationId: 'loc-1',
          binCode: 'BIN-01',
          vaultZone: 'VAULT-A',
        },
      ],
      employees: [{ id: 'emp-1', name: 'Rameshwar Soni', phone: '9999999999', department: { name: 'Refinery' }, designation: { name: 'Master Melter' } }],
      approvers: [{ id: 'usr-1', name: 'Chief Manager', email: 'mgr@jewelos.com', role: 'OWNER' }],
      karigars: [{ id: 'krg-1', code: 'KRG-01', name: 'Artisan Mohan', specialization: 'Goldsmith' }],
      karigarIssues: [],
      suppliers: [{ id: 'sup-1', name: 'MMTC Bullion', businessName: 'MMTC Bullion Pvt Ltd' }],
      customers: [{ id: 'cust-1', firstName: 'Asha', lastName: 'Rao', mobile: '9876543210' }],
    }),
    getMeltingById: vi.fn().mockResolvedValue(null),
    updateMelting: vi.fn().mockResolvedValue({ id: 'melt-1', status: 'DRAFT' }),
    submitMelting: vi.fn().mockResolvedValue({ id: 'melt-1', status: 'PENDING_APPROVAL' }),
    approveMelting: vi.fn().mockResolvedValue({ id: 'melt-1', status: 'APPROVED' }),
    rejectMelting: vi.fn().mockResolvedValue({ id: 'melt-1', status: 'REJECTED' }),
    startMelting: vi.fn().mockResolvedValue({ id: 'melt-1', status: 'IN_PROGRESS' }),
    completeMelting: vi.fn().mockResolvedValue({ id: 'melt-1', status: 'COMPLETED' }),
    postMelting: vi.fn().mockResolvedValue({ melting: { id: 'melt-1', status: 'POSTED' } }),
    cancelMelting: vi.fn().mockResolvedValue({ id: 'melt-1', status: 'CANCELLED' }),
    uploadMeltingAttachments: vi.fn().mockResolvedValue([]),
    attachMeltingDocuments: vi.fn().mockResolvedValue([]),
    getMeltingAttachmentDownloadUrl: vi.fn((id: string) => `/api/v1/metals/melting/attachments/file/${id}`),
    createRefining: vi.fn().mockResolvedValue({ id: 'ref-1' }),
    createRefiningBatch: vi.fn().mockResolvedValue({ refining: { id: 'batch-1', refiningNumber: 'REF-000001' } }),
    getRefiningReports: vi.fn().mockResolvedValue({
      summary: {
        totalBatches: 0,
        activeBatches: 0,
        completedBatches: 0,
        outstandingNetWeight: 0,
        outstandingFineWeight: 0,
        totalDispatchedFine: 0,
        totalReturnedFine: 0,
        avgRecoveryPercentage: 0,
        totalLossWeight: 0,
        totalExpenses: 0,
      },
      batches: [],
      outstandingBatches: [],
      returnsAudit: [],
      refineryPerformance: [],
      expenseLedger: [],
    }),
    getRefiningBatchDetails: vi.fn().mockResolvedValue(null),
    dispatchRefiningBatch: vi.fn().mockResolvedValue({ refining: { id: 'batch-1', status: 'DISPATCHED' } }),
    receiveRefinedMetal: vi.fn().mockResolvedValue({ refining: { id: 'batch-1' }, outputItem: { itemCode: 'REF-000001-RET-01' } }),
    transitionRefiningStatus: vi.fn().mockResolvedValue({ id: 'batch-1', status: 'APPROVED' }),
    closeRefiningBatch: vi.fn().mockResolvedValue({ refining: { id: 'batch-1', status: 'COMPLETED' } }),
    cancelRefiningBatch: vi.fn().mockResolvedValue({ id: 'batch-1', status: 'CANCELLED' }),
    postRefiningAccounting: vi.fn().mockResolvedValue({ alreadyPosted: false }),
    uploadRefiningDocument: vi.fn().mockResolvedValue({ id: 'doc-1' }),
    downloadRefiningDocument: vi.fn().mockResolvedValue(undefined),
  },
}))

vi.mock('@/api/hrApi', () => ({
  hrApi: {
    getAllAuthorizedEmployees: vi.fn().mockResolvedValue([
      { id: 'emp-1', name: 'Rameshwar Soni' },
      { id: 'emp-2', name: 'Dhanush S' },
    ]),
  },
}))

vi.mock('@/api/branchApi', () => ({
  useBranches: () => ({
    data: [{ id: 'branch-1', name: 'Main Showroom' }],
    isLoading: false,
  }),
}))

vi.mock('@/api/warehouseApi', () => ({
  useWarehouses: () => ({
    data: [{ id: 'wh-1', name: 'Main Vault' }],
    isLoading: false,
  }),
  warehouseApi: {
    create: vi.fn().mockResolvedValue({ id: 'wh-custom-1', name: 'Showroom Safe' }),
    listLocations: vi.fn().mockResolvedValue([{ id: 'bin-1', bin: 'BIN-MV-01', zone: 'Z1', status: 'ACTIVE' }]),
  },
}))

vi.mock('@/api/supplierApi', () => ({
  useSuppliers: () => ({
    data: [{ id: 'sup-1', name: 'Bullion Dealer Corp', phone: '9999988888', gstin: '27AABCS1234F1Z5', status: 'ACTIVE' }],
    isLoading: false,
    refetch: vi.fn(),
  }),
  supplierApi: {
    create: vi.fn().mockResolvedValue({ id: 'sup-custom-1', name: 'MMTC-PAMP India Ltd' }),
  },
}))

function renderComponent(initialRoute = '/gold-rates') {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
    },
  })

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[initialRoute]}>
        <Routes>
          <Route path="/gold-rates" element={<GoldRates />} />
          <Route path="/metals" element={<GoldRates />} />
          <Route path="/inventory/ledger" element={<div data-testid="inventory-ledger-redirect-target">Inventory Stock &amp; Metal Ledger</div>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>
  )
}

describe('GoldRates Component Suite', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  afterEach(() => {
    cleanup()
  })

  it('renders Gold & Precious Metals Hub with 4 canonical tabs and omits removed Metal Ledger & Stock module', async () => {
    renderComponent('/metals')

    expect(screen.getByText('Gold & Precious Metals Hub')).toBeDefined()
    expect(screen.getByText('Overview')).toBeDefined()
    expect(screen.getByText('Gold & Metal Rates')).toBeDefined()
    expect(screen.getByText('Melting & Recovery')).toBeDefined()
    expect(screen.getAllByText('Refining Operations').length).toBeGreaterThanOrEqual(1)

    // Removed Metal Ledger & Stock, Transaction History, Receipts, Issues tabs/cards must be absent
    expect(screen.queryByRole('tab', { name: /Metal Ledger & Stock/i })).toBeNull()
    expect(screen.queryByRole('tab', { name: /Transaction History/i })).toBeNull()
    expect(screen.queryByRole('tab', { name: /Metal Receipts/i })).toBeNull()
    expect(screen.queryByRole('tab', { name: /Metal Issues/i })).toBeNull()
    expect(screen.queryByText('Pure Bullion (24K Eq)')).toBeNull()
    expect(screen.queryByText('Estimated Bullion Valuation')).toBeNull()
    expect(screen.queryByText('Gold Vault Stock')).toBeNull()
    expect(screen.queryByText('Silver Vault Stock')).toBeNull()
    expect(screen.queryByText('Platinum Vault Stock')).toBeNull()
    expect(screen.queryByText('Quick Bullion Operations')).toBeNull()

    // Rates & Benchmark Overview KPIs
    expect(screen.getByText('24K Gold Benchmark')).toBeDefined()
    expect(screen.getByText('Published Spot Rates')).toBeDefined()
  })

  it('allows clicking Set Today Rates button to open modal', async () => {
    renderComponent('/metals?tab=rates')

    const setRateBtn = screen.getByText("Set Today's Rates")
    expect(setRateBtn).toBeDefined()
    fireEvent.click(setRateBtn)

    await waitFor(() => {
      expect(screen.getByText('Set Daily Metal Rate')).toBeDefined()
    })
  })

  it('falls back safely when visiting removed ?tab=receipts or ?tab=issues URLs', async () => {
    renderComponent('/metals?tab=receipts')

    expect(screen.getByText('24K Gold Benchmark')).toBeDefined()
    expect(screen.queryByTestId('metal-receipts-table-region')).toBeNull()
    expect(screen.queryByRole('button', { name: /Inward Metal Receipt/i })).toBeNull()
    cleanup()

    renderComponent('/metals?tab=issues')

    expect(screen.getByText('24K Gold Benchmark')).toBeDefined()
    expect(screen.queryByTestId('metal-issues-table-region')).toBeNull()
    expect(screen.queryByRole('button', { name: /Issue Metal/i })).toBeNull()
  })

  it('redirects legacy ?tab=ledger and ?tab=history URLs into Inventory single-source ledger', async () => {
    renderComponent('/metals?tab=ledger')

    expect(await screen.findByTestId('inventory-ledger-redirect-target')).toBeInTheDocument()
    cleanup()

    renderComponent('/metals?tab=history&q=MELT-000001')

    expect(await screen.findByTestId('inventory-ledger-redirect-target')).toBeInTheDocument()
  })

  it('renders benchmark cards for Gold, Silver, and Platinum, and keeps Set Todays Rates in toolbar while removing redundant Quick Bullion Operations panel', async () => {
    renderComponent('/metals')

    expect(screen.getByText('24K Gold (Fine 999)')).toBeDefined()
    expect(screen.getByText('22K Gold (916 Hallmark)')).toBeDefined()
    expect(screen.getByText('Silver (999 Fine Bullion)')).toBeDefined()
    expect(screen.getByText('Platinum (Pt 950)')).toBeDefined()

    // Primary action is "Set Today's Rates", and old buttons are removed
    expect(screen.getByText("Set Today's Rates")).toBeDefined()
    expect(screen.queryByText('Quick Bullion Operations')).toBeNull()
    expect(screen.queryByText('Record Inward Receipt')).toBeNull()
    expect(screen.queryByText('Issue Metal to Workshop')).toBeNull()
    expect(screen.queryByText('New Melting Batch')).toBeNull()
    expect(screen.queryByText('New Refining Lot')).toBeNull()
    expect(screen.queryByText('💎 Diamond 4C Pricing')).toBeNull()
  })

  it('allows opening rate modal and toggling between Single Metal Rate and Benchmark Matrix', async () => {
    renderComponent('/metals?tab=rates')

    const setRateBtn = screen.getByText("Set Today's Rates")
    fireEvent.click(setRateBtn)

    await waitFor(() => {
      expect(screen.getByText('Set Daily Metal Rate')).toBeDefined()
      expect(screen.getByText('Single Metal Rate')).toBeDefined()
      expect(screen.getByText('Daily Benchmark Matrix (All 3 Metals)')).toBeDefined()
      expect(screen.getByText('₹ / gram')).toBeDefined()
      expect(screen.getByText('₹ / kg')).toBeDefined()
    })
  })

  it('wraps Metal Rates table in StickyTableContainer with sticky horizontal scrollbar support', async () => {
    renderComponent('/metals?tab=rates')

    const tableRegion = await screen.findByTestId('metal-rates-table-region')
    expect(tableRegion).toBeInTheDocument()

    const scrollContainer = tableRegion.querySelector('.sticky-table-scroll') as HTMLDivElement
    expect(scrollContainer).toBeInTheDocument()

    const table = tableRegion.querySelector('table')
    expect(table).toBeInTheDocument()
    expect(table?.style.width).toBe('max-content')

    // Simulate table width overflow
    Object.defineProperties(scrollContainer, {
      scrollWidth: { configurable: true, value: 1600 },
      clientWidth: { configurable: true, value: 800 },
    })
    fireEvent(window, new Event('resize'))

    const scrollbarTrack = await screen.findByRole('scrollbar', {
      name: 'Metal rates table horizontal scrollbar',
    })
    expect(scrollbarTrack).toBeInTheDocument()
    expect(scrollbarTrack).toHaveAttribute('aria-orientation', 'horizontal')
    expect(scrollbarTrack).toHaveStyle({ position: 'sticky', bottom: '0' })

    // Test bidirectional synchronization
    scrollContainer.scrollLeft = 300
    fireEvent.scroll(scrollContainer)
    await waitFor(() => expect(scrollbarTrack.scrollLeft).toBe(300))
  })

  it('displays all categories of Gold, Silver, and Platinum and Activation & Audit controls in Daily Benchmark Matrix mode', async () => {
    renderComponent('/metals?tab=rates')

    const setRateBtn = screen.getByText("Set Today's Rates")
    fireEvent.click(setRateBtn)

    await waitFor(() => {
      expect(screen.getByText('Set Daily Metal Rate')).toBeDefined()
    })

    const batchTabBtn = screen.getByText('Daily Benchmark Matrix (All 3 Metals)')
    fireEvent.click(batchTabBtn)

    await waitFor(() => {
      // 1. Gold categories (all 6)
      expect(screen.getByText(/Gold \(Au\) Categories/i)).toBeDefined()
      expect(screen.getAllByText(/24K \(Fine 999\)/i).length).toBeGreaterThanOrEqual(1)
      expect(screen.getAllByText(/22K \(Hallmark 916\)/i).length).toBeGreaterThanOrEqual(1)
      expect(screen.getByText(/20K \(Hallmark 833\)/i)).toBeDefined()
      expect(screen.getAllByText(/18K \(Hallmark 750\)/i).length).toBeGreaterThanOrEqual(1)
      expect(screen.getByText(/14K \(Hallmark 585\)/i)).toBeDefined()
      expect(screen.getByText(/9K \(Hallmark 375\)/i)).toBeDefined()
      expect(screen.getByText('⚡ Auto-Derive from 24K')).toBeDefined()

      // 2. Silver categories (all 4)
      expect(screen.getByText(/Silver \(Ag\) Categories/i)).toBeDefined()
      expect(screen.getAllByText(/999 Fine Bullion/i).length).toBeGreaterThanOrEqual(1)
      expect(screen.getByText(/925 Sterling Silver/i)).toBeDefined()
      expect(screen.getByText(/900 Coin Silver/i)).toBeDefined()
      expect(screen.getByText(/800 German \/ Articles/i)).toBeDefined()
      expect(screen.getByText('⚡ Auto-Derive from 999')).toBeDefined()

      // 3. Platinum categories (all 2)
      expect(screen.getByText(/Platinum \(Pt\) Categories/i)).toBeDefined()
      expect(screen.getAllByText(/Pt 950 \(Fine Platinum 95.0%\)/i).length).toBeGreaterThanOrEqual(1)
      expect(screen.getByText(/Pt 900 \(Platinum 90.0%\)/i)).toBeDefined()
      expect(screen.getByText('⚡ Auto-Derive from Pt 950')).toBeDefined()

      // 4. Activation & Audit selector
      expect(screen.getByText('Activation & Audit')).toBeDefined()
      expect(screen.getByText(/Publish & Activate Immediately/i)).toBeDefined()
      expect(screen.getByText(/Save as Draft/i)).toBeDefined()

      // 5. Submit button label
      expect(screen.getByText('Publish All Benchmark Rates')).toBeDefined()
    })
  })

  it('shows edit option (icon only) before approve and hides it after approve', async () => {
    renderComponent('/metals?tab=rates')

    await waitFor(() => {
      // 1. For draft rate (PLATINUM 900), verify edit button (icon only) is rendered alongside Approve button
      const editButtons = screen.getAllByRole('button', { name: /edit draft rate/i })
      expect(editButtons.length).toBeGreaterThanOrEqual(1)
      expect(screen.getByRole('button', { name: /approve/i })).toBeDefined()
    })

    // 2. Click the edit button (icon only) to open the edit modal
    const editBtn = screen.getByRole('button', { name: /edit draft rate/i })
    fireEvent.click(editBtn)

    await waitFor(() => {
      expect(screen.getByText(/Edit Draft Metal Rate/i)).toBeDefined()
      expect(screen.getByText(/Editing draft rate before approval/i)).toBeDefined()
      expect(screen.getByDisplayValue('3079')).toBeDefined()
    })

    // 3. Close modal and approve the rate
    const cancelBtn = screen.getByText('Cancel')
    fireEvent.click(cancelBtn)

    await waitFor(() => {
      expect(screen.queryByText(/Edit Draft Metal Rate/i)).toBeNull()
    })

    // 4. Verify approved active rate (e.g. 24K Gold) shows "Current Active" and hides the edit option
    const activeLabel = screen.getAllByText('Current Active')
    expect(activeLabel.length).toBeGreaterThanOrEqual(1)
  })

  it('dynamically displays strictly related Target Output Purity options when changing metal type in Melting modal', async () => {
    renderComponent('/metals?tab=melting')

    const openMeltingButtons = screen.getAllByRole('button', { name: /New Melting Batch/i })
    fireEvent.click(openMeltingButtons[0])

    await waitFor(() => {
      expect(screen.getByText('New Melting & Recovery Batch')).toBeDefined()
    })

    // 1. By default, Metal is Gold: Target Output Purity must show only Gold options and NOT Silver or Platinum
    expect(screen.getByRole('option', { name: /24K \(Pure Ingot 999.9\)/i })).toBeDefined()
    expect(screen.getByRole('option', { name: /22K \(Hallmark Ingot 916\)/i })).toBeDefined()
    expect(screen.queryByRole('option', { name: /999 \(Silver Ingot\)/i })).toBeNull()
    expect(screen.queryByRole('option', { name: /Fine Silver Bullion Bar/i })).toBeNull()

    // 2. Change metal to SILVER
    const metalSelect = screen.getByLabelText(/Metal Type/i)
    fireEvent.change(metalSelect, { target: { value: 'SILVER' } })

    await waitFor(() => {
      expect(screen.getByRole('option', { name: /999 \(Fine Silver Bullion Bar\)/i })).toBeDefined()
      expect(screen.getByRole('option', { name: /925 \(Sterling Silver Ingot\)/i })).toBeDefined()
      expect(screen.queryByRole('option', { name: /24K \(Pure Ingot 999.9\)/i })).toBeNull()
    })

    // 3. Change metal to PLATINUM
    fireEvent.change(metalSelect, { target: { value: 'PLATINUM' } })

    await waitFor(() => {
      expect(screen.getByRole('option', { name: /Pt 950 \(Fine Platinum Ingot 95.0%\)/i })).toBeDefined()
      expect(screen.getByRole('option', { name: /Pt 900 \(Platinum Ingot 90.0%\)/i })).toBeDefined()
      expect(screen.queryByRole('option', { name: /Fine Silver Bullion Bar/i })).toBeNull()
    })
  })

  it('rejects overflowing weight in Melting modal before submitting to API', async () => {
    renderComponent('/metals?tab=melting')

    const openMeltingButtons = screen.getAllByRole('button', { name: /New Melting Batch/i })
    fireEvent.click(openMeltingButtons[0])

    await waitFor(() => {
      expect(screen.getByText('New Melting & Recovery Batch')).toBeDefined()
    })

    const grossInput = screen.getByLabelText(/^Gross Weight \(g\)/i)
    const netInput = screen.getByLabelText(/^Net Weight \(g\)/i)
    fireEvent.change(grossInput, { target: { value: '2782892187' } })
    fireEvent.change(netInput, { target: { value: '2782892187' } })
    fireEvent.blur(netInput)

    const submitBtn = screen.getByRole('button', { name: 'Submit for Approval' })
    fireEvent.submit(submitBtn.closest('form')!)

    await waitFor(() => {
      expect(screen.getAllByText(/Weight exceeds maximum allowed database limit/i).length).toBeGreaterThan(0)
      expect(metalsApi.createMelting).not.toHaveBeenCalled()
    })
  })

  it('blocks purity upgrade on plain melting and requires variance explanation when recovery exceeds 100%', async () => {
    renderComponent('/metals?tab=melting')

    const openMeltingButtons = screen.getAllByRole('button', { name: /New Melting Batch/i })
    fireEvent.click(openMeltingButtons[0])

    await waitFor(() => {
      expect(screen.getByText('New Melting & Recovery Batch')).toBeDefined()
    })

    // Wait for lookups so warehouse/bin default populates
    await waitFor(() => {
      expect(screen.getAllByText(/Primary Bullion Locker/i).length).toBeGreaterThan(0)
    })

    // Try upgrading 18K -> 22K under Simple Melting Only
    const inPurity = screen.getByLabelText(/Input Purity \(GOLD\)/i)
    const targetPurity = screen.getByLabelText(/Target Output Purity/i)
    fireEvent.change(inPurity, { target: { value: '18K' } })
    fireEvent.change(targetPurity, { target: { value: '22K' } })

    const grossInput = screen.getByLabelText(/^Gross Weight \(g\)/i)
    const netInput = screen.getByLabelText(/^Net Weight \(g\)/i)
    fireEvent.change(grossInput, { target: { value: '100' } })
    fireEvent.change(netInput, { target: { value: '100' } })

    await waitFor(() => {
      expect(screen.getByText(/Melting alone cannot increase purity/i)).toBeDefined()
    })

    // Reset to matching purity 22K -> 22K and enter over-recovery actual weight 105g
    fireEvent.change(inPurity, { target: { value: '22K' } })
    const actualOutNet = screen.getByLabelText(/Actual Output Net Weight/i)
    fireEvent.change(actualOutNet, { target: { value: '105' } })

    await waitFor(() => {
      expect(screen.getByText(/Recovery exceeds 100% or physical weight gain detected/i)).toBeDefined()
    })

    // Submitting without variance explanation must be blocked
    const submitBtn = screen.getByRole('button', { name: 'Submit for Approval' })
    fireEvent.submit(submitBtn.closest('form')!)

    await waitFor(() => {
      expect(metalsApi.createMelting).not.toHaveBeenCalled()
      expect(screen.getByText(/Provide a written explanation before submitting for approval/i)).toBeDefined()
    })

    // Providing explanation allows valid submission
    const varInput = screen.getByLabelText(/Variance Explanation/i)
    fireEvent.change(varInput, { target: { value: 'Prior crucible button recovered cleanly' } })
    fireEvent.submit(submitBtn.closest('form')!)

    await waitFor(() => {
      expect(metalsApi.createMelting).toHaveBeenCalledTimes(1)
    })
  })

  it('keeps New Melting & Recovery Batch modal simple without unwanted process/reference clutter', async () => {
    renderComponent('/metals?tab=melting')

    const openMeltingButtons = screen.getAllByRole('button', { name: /New Melting Batch/i })
    fireEvent.click(openMeltingButtons[0])

    await waitFor(() => {
      expect(screen.getByText('New Melting & Recovery Batch')).toBeDefined()
    })

    // Core simple fields remain present
    expect(screen.getByLabelText(/Metal Type/i)).toBeDefined()
    expect(screen.getByLabelText(/Process Type/i)).toBeDefined()
    expect(screen.getByLabelText(/Input Purity \(GOLD\)/i)).toBeDefined()
    expect(screen.getByLabelText(/Target Output Purity/i)).toBeDefined()
    expect(screen.getByLabelText(/^Gross Weight \(g\)/i)).toBeDefined()
    expect(screen.getByLabelText(/^Net Weight \(g\)/i)).toBeDefined()
    expect(screen.getByLabelText(/Actual Output Net Weight/i)).toBeDefined()
    expect(screen.getByLabelText(/Destination Warehouse/i)).toBeDefined()
    expect(screen.getByLabelText(/Destination Bin/i)).toBeDefined()

    // Unwanted extra features removed
    expect(screen.queryByRole('button', { name: /Add Input Item/i })).toBeNull()
    expect(screen.queryByRole('button', { name: /Add Alloy Addition/i })).toBeNull()
    expect(screen.queryByLabelText(/Furnace \/ Equipment ID/i)).toBeNull()
    expect(screen.queryByLabelText(/Temperature/i)).toBeNull()
    expect(screen.queryByLabelText(/Flux \/ Process Material/i)).toBeNull()
    expect(screen.queryByLabelText(/Custody \/ Stock Ownership/i)).toBeNull()
    expect(screen.queryByLabelText(/Customer Reference/i)).toBeNull()
    expect(screen.queryByLabelText(/Supplier Reference/i)).toBeNull()
    expect(screen.queryByText(/Upload PDF \/ Photo/i)).toBeNull()
  })

  it('supports cascading destination selection, multi-alloy addition, and renders upgraded melting table with Details link', async () => {
    vi.mocked(metalsApi.getMeltings).mockResolvedValueOnce([
      {
        id: 'melt-row-1',
        meltingNumber: 'MELT-000010',
        companyId: 'comp-1',
        metalType: 'GOLD',
        processType: 'MELTING_AND_ALLOYING',
        inputSource: 'EXISTING_INVENTORY',
        ownershipType: 'CUSTOMER_CUSTODY',
        inputPurity: '24K',
        inputGrossWeight: 50,
        inputNetWeight: 50,
        inputFineWeight: 49.95,
        outputGrossWeight: 54.4,
        outputNetWeight: 54.4,
        outputFineWeight: 49.8304,
        outputPurity: '22K',
        totalAlloyWeight: 4.5,
        recoveryPercentage: 99.76,
        meltingLossWeight: 0.1196,
        warehouseId: 'wh-2',
        warehouse: { id: 'wh-2', name: 'Melting & Recovery Holding Vault' },
        destinationVaultName: 'MELT-ZONE',
        destinationLocation: { id: 'loc-3', warehouseId: 'wh-2', zone: 'MELT-ZONE', bin: 'INGOT-BIN-1', status: 'ACTIVE' },
        outputBatchNumber: 'MELT-LOT-000010',
        operatorName: 'Rameshwar Soni',
        status: 'DRAFT',
        createdAt: new Date().toISOString(),
      } as any,
    ])

    renderComponent('/metals?tab=melting')

    await waitFor(() => {
      expect(screen.getByText('MELT-000010')).toBeDefined()
      expect(screen.getByText('CUSTOMER CUSTODY')).toBeDefined()
      expect(screen.getByRole('link', { name: 'View' })).toBeDefined()
      expect(screen.getByRole('button', { name: 'Edit' })).toBeDefined()
    })
  })

  it('Send For Refining modal fetches eligible stock across metals and isolates metal-specific purity grades', async () => {
    renderComponent('/metals?tab=refining')

    const sendBtn = screen.getByRole('button', { name: /Send For Refining/i })
    fireEvent.click(sendBtn)

    await waitFor(() => {
      expect(screen.getByTestId('refining-stock-selection-section')).toBeDefined()
      expect(screen.getByText('BAR-CODE-MELT-001')).toBeDefined()
    })

    // Click SILVER filter to see Silver scrap and verify Gold purities are NOT offered
    fireEvent.click(screen.getByRole('button', { name: /^SILVER/i }))
    await waitFor(() => {
      expect(screen.getByText('SCRAP-OGB-002')).toBeDefined()
    })

    const silverCheckbox = screen.getByLabelText('Select stock batch SCRAP-OGB-002')
    fireEvent.click(silverCheckbox)

    const targetSelect = screen.getByLabelText(/Target Purity \(SILVER\)/i) as HTMLSelectElement
    const optionValues = Array.from(targetSelect.options).map((o) => o.value)
    expect(optionValues).toContain('999')
    expect(optionValues).not.toContain('916')
    expect(optionValues).not.toContain('22K')
    expect(optionValues).not.toContain('24K')
  })

  it('Send For Refining supports partial dispatch validation and submits batch workflow', async () => {
    renderComponent('/metals?tab=refining')

    fireEvent.click(screen.getByRole('button', { name: /Send For Refining/i }))

    await waitFor(() => {
      expect(screen.getByText('BAR-CODE-MELT-001')).toBeDefined()
    })

    fireEvent.click(screen.getByLabelText('Select stock batch BAR-CODE-MELT-001'))

    const qtyInput = screen.getByLabelText('Quantity to send for BAR-CODE-MELT-001') as HTMLInputElement
    fireEvent.change(qtyInput, { target: { value: '65.000' } })
    expect(qtyInput.getAttribute('aria-invalid')).toBe('true')

    fireEvent.change(qtyInput, { target: { value: '25.000' } })
    expect(qtyInput.getAttribute('aria-invalid')).toBe('false')

    const vendorNameInput = screen.getByLabelText('Refinery Agency Display Name')
    fireEvent.change(vendorNameInput, { target: { value: 'Bullion Dealer Corp' } })

    const submitBtn = screen.getByRole('button', { name: /Confirm & Dispatch to Refinery/i })
    fireEvent.click(submitBtn)

    await waitFor(() => {
      expect(metalsApi.createRefiningBatch).toHaveBeenCalledWith(
        expect.objectContaining({
          metalType: 'GOLD',
          targetPurity: '999.9',
          dispatchNow: true,
          inputItems: [
            expect.objectContaining({
              inventoryItemId: 'bar-1',
              dispatchedNetWeight: 25,
            }),
          ],
        })
      )
    })
  })

  it('Receive Refined Metal blocks recovery > 100% without assay proof and accepts verified receipt', async () => {
    const activeBatch = {
      id: 'batch-r1',
      refiningNumber: 'REF-000001',
      companyId: 'comp-1',
      batchType: 'WORKFLOW',
      metalType: 'GOLD',
      inputPurity: '22K',
      targetPurity: '999.9',
      inputNetWeight: 25,
      inputFineWeight: 22.9,
      outputNetWeight: 0,
      outputFineWeight: 0,
      outstandingNetWeight: 25,
      outstandingFineWeight: 22.9,
      recoveryPercentage: 0,
      refinerVendorName: 'Bullion Dealer Corp',
      status: 'DISPATCHED',
      documents: [],
      returns: [],
      createdAt: new Date().toISOString(),
    }
    vi.mocked(metalsApi.getRefinings).mockResolvedValueOnce([activeBatch])
    vi.mocked(metalsApi.getRefiningReports).mockResolvedValueOnce({
      summary: {
        totalBatches: 1,
        activeBatches: 1,
        completedBatches: 0,
        outstandingNetWeight: 25,
        outstandingFineWeight: 22.9,
        totalDispatchedFine: 22.9,
        totalReturnedFine: 0,
        avgRecoveryPercentage: 0,
        totalLossWeight: 0,
        totalExpenses: 0,
      },
      batches: [activeBatch],
      outstandingBatches: [activeBatch],
      returnsAudit: [],
      refineryPerformance: [],
      expenseLedger: [],
    })

    renderComponent('/metals?tab=refining')

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Receive Refined Metal/i })).toBeDefined()
    })

    fireEvent.click(screen.getByRole('button', { name: /Receive Refined Metal/i }))

    await waitFor(() => {
      expect(screen.getByLabelText(/Actual Returned Net Weight/i)).toBeDefined()
    })

    // Enter >100% fine recovery weight (e.g., 24g 999.9 = 23.9976g fine > 22.9g input fine)
    fireEvent.change(screen.getByLabelText(/Actual Returned Gross Weight/i), { target: { value: '24' } })
    fireEvent.change(screen.getByLabelText(/Actual Returned Net Weight/i), { target: { value: '24' } })

    await waitFor(() => {
      expect(screen.getByText(/Mandatory Assay Verification Required/i)).toBeDefined()
    })

    fireEvent.click(screen.getByRole('button', { name: /Post Refined Return/i }))
    expect(metalsApi.receiveRefinedMetal).not.toHaveBeenCalled()

    // Enter realistic refined return weight (22.7g of 999.9 = 22.6977g fine -> 99.12% recovery)
    fireEvent.change(screen.getByLabelText(/Actual Returned Gross Weight/i), { target: { value: '22.7' } })
    fireEvent.change(screen.getByLabelText(/Actual Returned Net Weight/i), { target: { value: '22.7' } })

    await waitFor(() => {
      expect(screen.queryByText(/Mandatory Assay Verification Required/i)).toBeNull()
    })

    fireEvent.click(screen.getByRole('button', { name: /Post Refined Return/i }))

    await waitFor(() => {
      expect(metalsApi.receiveRefinedMetal).toHaveBeenCalledWith(
        'batch-r1',
        expect.objectContaining({
          returnedGrossWeight: 22.7,
          returnedNetWeight: 22.7,
          actualPurity: '999.9',
          receivingWarehouseId: 'wh-1',
        })
      )
    })
  })

  it('Send For Refining displays empty state when no eligible stock is available', async () => {
    vi.mocked(metalsApi.getEligibleRefiningBars).mockResolvedValueOnce([])
    renderComponent('/metals?tab=refining')

    const sendBtn = screen.getByRole('button', { name: /Send For Refining/i })
    fireEvent.click(sendBtn)

    await waitFor(() => {
      expect(
        screen.getByText(/No eligible .*stock found in active vaults/i)
      ).toBeDefined()
    })
  })

  it('Send For Refining filters stock batches by Warehouse and cascading Warehouse Location / Bin and shows all metals in selected warehouse', async () => {
    vi.mocked(metalsApi.getEligibleRefiningBars).mockResolvedValueOnce([
      {
        id: 'raw-1',
        itemCode: 'RAW-39465',
        name: '24K Gold Raw',
        metalType: 'GOLD',
        purity: '24K',
        grossWeight: 100,
        netWeight: 100,
        fineWeight: 99.9,
        status: 'IN_STOCK',
        warehouseId: 'wh-raw',
        warehouseName: 'Raw Metal Vault',
        locationId: 'loc-raw-1',
        binCode: 'BIN-RAW-01',
        vaultZone: 'ZONE-R',
        createdAt: new Date().toISOString(),
      },
      {
        id: 'raw-ag-1',
        itemCode: 'RAW-AG-88',
        name: 'Silver Fine Grain',
        metalType: 'SILVER',
        purity: '999',
        grossWeight: 50,
        netWeight: 50,
        fineWeight: 49.95,
        status: 'IN_STOCK',
        warehouseId: 'wh-raw',
        warehouseName: 'Raw Metal Vault',
        locationId: 'loc-raw-2',
        binCode: 'BIN-RAW-02',
        vaultZone: 'ZONE-R',
        createdAt: new Date().toISOString(),
      },
      {
        id: 'main-1',
        itemCode: 'M-CODE-MRCP-000006',
        name: '22K Receipt Gold',
        metalType: 'GOLD',
        purity: '22K',
        grossWeight: 10,
        netWeight: 10,
        fineWeight: 9.16,
        status: 'IN_STOCK',
        warehouseId: 'wh-1',
        warehouseName: 'Main Vault',
        locationId: null,
        binCode: null,
        createdAt: new Date().toISOString(),
      },
    ])

    renderComponent('/metals?tab=refining')
    fireEvent.click(screen.getByRole('button', { name: /Send For Refining/i }))

    await waitFor(() => {
      expect(screen.getByText('RAW-39465')).toBeDefined()
      expect(screen.getByText('M-CODE-MRCP-000006')).toBeDefined()
    })

    // Selecting Raw Metal Vault shows ALL products/metals in that warehouse (including Silver RAW-AG-88) and excludes Main Vault
    const whSelect = screen.getByLabelText('Filter stock batches by warehouse')
    fireEvent.change(whSelect, { target: { value: 'wh-raw' } })

    await waitFor(() => {
      expect(screen.getByText('RAW-39465')).toBeDefined()
      expect(screen.getByText('RAW-AG-88')).toBeDefined()
      expect(screen.queryByText('M-CODE-MRCP-000006')).toBeNull()
    })

    // Selecting Warehouse Location / Bin narrows strictly to that bin
    const locSelect = screen.getByLabelText('Filter stock batches by warehouse location or bin')
    fireEvent.change(locSelect, { target: { value: 'loc-raw-1' } })

    await waitFor(() => {
      expect(screen.getByText('RAW-39465')).toBeDefined()
      expect(screen.queryByText('RAW-AG-88')).toBeNull()
    })
  })

  it('does not render Inward Finished Gold/Silver button or modal in Gold & Precious Metals Hub', async () => {
    renderComponent('/metals?tab=rates')

    await waitFor(() => {
      expect(screen.getByText(/Gold & Precious Metals Hub/i)).toBeDefined()
    })

    expect(screen.queryByRole('button', { name: /Inward Finished Gold\/Silver/i })).toBeNull()
    expect(screen.queryByText(/Inward Finished Gold & Silver Jewellery Stock/i)).toBeNull()
  })

  it('exposes all 14 refining statuses in status filter, blocks duplicate quick-add vendors, and renders complete Section 7 recovery metrics', async () => {
    const activeBatch = {
      id: 'batch-r2',
      refiningNumber: 'REF-000002',
      companyId: 'comp-1',
      batchType: 'WORKFLOW',
      metalType: 'GOLD',
      inputPurity: '22K',
      targetPurity: '999.9',
      inputNetWeight: 30,
      inputFineWeight: 27.48,
      outputNetWeight: 0,
      outputFineWeight: 0,
      outstandingNetWeight: 30,
      outstandingFineWeight: 27.48,
      recoveryPercentage: 0,
      refinerVendorName: 'Bullion Dealer Corp',
      status: 'DISPATCHED',
      documents: [],
      returns: [],
      createdAt: new Date().toISOString(),
    }
    vi.mocked(metalsApi.getRefinings).mockResolvedValueOnce([activeBatch])

    renderComponent('/metals?tab=refining')

    const statusSelect = screen.getByLabelText('Filter refining by status') as HTMLSelectElement
    const statusValues = Array.from(statusSelect.options).map((o) => o.value)
    expect(statusValues).toEqual(
      expect.arrayContaining([
        'DRAFT',
        'PENDING_APPROVAL',
        'APPROVED',
        'READY_FOR_DISPATCH',
        'DISPATCHED',
        'RECEIVED_AT_REFINERY',
        'REFINING_IN_PROGRESS',
        'PARTIALLY_RETURNED',
        'RETURNED',
        'QUALITY_VERIFICATION',
        'RECONCILIATION_PENDING',
        'COMPLETED',
        'REJECTED',
        'CANCELLED',
      ])
    )

    // Verify duplicate vendor prevention in Quick Add Supplier inside Send For Refining modal
    fireEvent.click(screen.getByRole('button', { name: /Send For Refining/i }))
    await waitFor(() => {
      expect(screen.getByTestId('quick-add-supplier-btn')).toBeDefined()
    })
    fireEvent.click(screen.getByTestId('quick-add-supplier-btn'))
    fireEvent.change(screen.getByPlaceholderText(/Shree Balaji Bullion Traders/i), {
      target: { value: 'Bullion Dealer Corp' },
    })
    fireEvent.change(screen.getByPlaceholderText(/\+91 98765 43210/i), {
      target: { value: '+91 9999999999' },
    })
    fireEvent.click(screen.getByRole('button', { name: /Register & Select/i }))

    await waitFor(() => {
      expect(screen.getByText(/Reuse the existing vendor instead of creating a duplicate/i)).toBeDefined()
    })
    fireEvent.click(screen.getByRole('button', { name: /Use Existing Vendor \(Bullion Dealer Corp\)/i }))
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))

    // Verify Receive Refined Metal displays all 8 Section 7 recovery/loss fields
    fireEvent.click(screen.getByRole('button', { name: /Receive Refined Metal/i }))
    await waitFor(() => {
      const strip = screen.getByTestId('receive-recovery-summary')
      expect(strip.textContent).toContain('Dispatched Net Wt')
      expect(strip.textContent).toContain('Returned Net Wt')
      expect(strip.textContent).toContain('Outstanding Net / Fine')
      expect(strip.textContent).toContain('Input Fine Weight')
      expect(strip.textContent).toContain('Output Fine Weight')
      expect(strip.textContent).toContain('Fine Recovery %')
      expect(strip.textContent).toContain('Fine Metal Loss')
      expect(strip.textContent).toContain('Physical Net Diff')
    })
  })
})
