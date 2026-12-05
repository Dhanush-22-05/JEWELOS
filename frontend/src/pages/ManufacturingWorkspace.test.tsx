import { describe, expect, it, vi } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { ManufacturingWorkspace, getProductionOrderStageInfo } from './ManufacturingWorkspace'
import { warehouseApi } from '@/api/warehouseApi'
import { productApi } from '@/api/productApi'
import { hrApi } from '@/api/hrApi'
import { inventoryApi } from '@/api/inventoryApi'

const api = vi.hoisted(() => ({
  getMetrics: vi.fn(() => Promise.resolve({
    activeOrders: 0,
    ordersInProduction: 0,
    awaitingQcOrders: 0,
    pendingJobCards: 0,
    activeArtisans: 0,
    monthlyProductionWeight: 0,
    monthlyWastageRecovery: 0,
    totalProductionCost: 0,
  })),
  getOrders: vi.fn(() => Promise.resolve([])),
  getBoms: vi.fn(() => Promise.resolve([])),
  getJobCards: vi.fn(() => Promise.resolve([])),
  getJobCardByIdReal: vi.fn(() => Promise.resolve({})),
  getProductionOutputs: vi.fn(() => Promise.resolve([])),
  getWastageRecoveries: vi.fn(() => Promise.resolve([])),
  getOrderCosting: vi.fn(() => Promise.resolve([])),
  createOrder: vi.fn(() => Promise.resolve({})),
  submitOrder: vi.fn(() => Promise.resolve({})),
  approveOrder: vi.fn(() => Promise.resolve({})),
  startOrder: vi.fn(() => Promise.resolve({})),
  cancelOrder: vi.fn(() => Promise.resolve({})),
  completeOrder: vi.fn(() => Promise.resolve({})),
  getOrderByIdReal: vi.fn(() => Promise.resolve({})),
  createBom: vi.fn(() => Promise.resolve({})),
  cancelJobCard: vi.fn(() => Promise.resolve({})),
  assignJobCard: vi.fn(() => Promise.resolve({})),
  startJobCard: vi.fn(() => Promise.resolve({})),
  completeJobCard: vi.fn(() => Promise.resolve({})),
  createWastageRecovery: vi.fn(() => Promise.resolve({})),
  issueMaterial: vi.fn(() => Promise.resolve({})),
  getMaterialTransactions: vi.fn(() => Promise.resolve([])),
  returnMaterial: vi.fn(() => Promise.resolve({})),
}))

vi.mock('@/api/manufacturingApi', () => ({ manufacturingApi: api }))

function renderRoute(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/manufacturing/:section" element={<ManufacturingWorkspace />} />
      </Routes>
    </MemoryRouter>
  )
}

describe('Manufacturing routes', () => {
  beforeEach(() => {
    localStorage.clear()
    sessionStorage.clear()
    vi.spyOn(productApi, 'getProducts').mockResolvedValue({
      items: [{
        id: 'scrap-gold-22k',
        sku: 'SCRAP-GOLD-22K',
        name: '22K Gold Scrap & Dust Recovery (916)',
        productType: 'RAW_MATERIAL',
        unit: 'GRAM',
        metalType: 'GOLD',
        purity: '22K (916)',
        status: 'ACTIVE',
      }] as any,
      meta: { page: 1, limit: 100, total: 1, totalPages: 1 },
    })
  })
  it.each([
    ['/manufacturing/orders', 'Production Orders', 'getOrders'],
    ['/manufacturing/boms', 'Bills of Materials (BOMs)', 'getBoms'],
    ['/manufacturing/job-cards', 'Job Cards', 'getJobCards'],
    ['/manufacturing/materials', 'Material Issue and Return', 'getOrders'],
    ['/manufacturing/outputs', 'Production Output', 'getProductionOutputs'],
    ['/manufacturing/wastage', 'Wastage Management', 'getWastageRecoveries'],
    ['/manufacturing/costing', 'Production Costing', 'getOrders'],
  ])('renders %s with its matching title and data source', async (path, title, apiMethod) => {
    api.getOrders.mockResolvedValue([])
    api.getBoms.mockResolvedValue([])
    api.getJobCards.mockResolvedValue([])
    api.getProductionOutputs.mockResolvedValue([])
    api.getWastageRecoveries.mockResolvedValue([])
    api.getOrderCosting.mockResolvedValue({})

    renderRoute(path)

    expect(await screen.findByRole('heading', { name: title })).toBeInTheDocument()
    expect(api[apiMethod as keyof typeof api]).toHaveBeenCalled()
    expect(await screen.findByText(/No .* (records are available|have been recorded)\./)).toBeInTheDocument()
  })

  it('records recovered scrap against a real metal product and warehouse', async () => {
    api.getOrders.mockResolvedValue([
      { id: 'order-1', orderNumber: 'MO-001', status: 'IN_PROGRESS', materials: [], jobCards: [] },
    ] as any)
    api.getWastageRecoveries.mockResolvedValue([])
    api.createWastageRecovery.mockResolvedValue({ id: 'recovery-1', recoveryNumber: 'REC-001' })
    vi.spyOn(productApi, 'getProducts').mockResolvedValue({
      items: [{
        id: 'scrap-gold',
        sku: 'SCRAP-GOLD-22K',
        name: '22K Gold Scrap',
        productType: 'RAW_MATERIAL',
        metalType: 'GOLD',
        purity: '22K',
        unit: 'GRAM',
        status: 'ACTIVE',
      }] as any,
      meta: { page: 1, limit: 100, total: 1, totalPages: 1 },
    })
    vi.spyOn(warehouseApi, 'list').mockResolvedValue([
      { id: 'vault-1', name: 'Raw Metal Vault', status: 'ACTIVE', branch: null },
    ] as any)
    vi.spyOn(hrApi, 'getEmployees').mockResolvedValue([])

    renderRoute('/manufacturing/wastage')
    fireEvent.click(await screen.findByRole('button', { name: /Record Wastage \/ Recovery/i }))

    fireEvent.change(await screen.findByLabelText('Production order'), { target: { value: 'order-1' } })
    fireEvent.change(screen.getByLabelText('Scrap / metal inventory product'), { target: { value: 'scrap-gold' } })
    fireEvent.change(screen.getByLabelText('Destination warehouse'), { target: { value: 'vault-1' } })
    fireEvent.change(screen.getByLabelText('Wastage gross weight (g)'), { target: { value: '1.2' } })
    fireEvent.change(screen.getByLabelText('Net weight (g)'), { target: { value: '1.1' } })
    fireEvent.change(screen.getByLabelText('Actual recovered (g)'), { target: { value: '0.9' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() => expect(api.createWastageRecovery).toHaveBeenCalledTimes(1))
    expect(api.createWastageRecovery).toHaveBeenCalledWith(expect.objectContaining({
      idempotencyKey: expect.stringMatching(/^[0-9a-f-]{36}$/i),
      manufacturingOrderId: 'order-1',
      productId: 'scrap-gold',
      warehouseId: 'vault-1',
      actualRecoveryWeight: 0.9,
    }))
  })

  it('displays manufacturing dashboard values returned by the backend', async () => {
    api.getMetrics.mockResolvedValue({
      totalOrders: 5,
      activeOrders: 2,
      completedOrders: 1,
      totalJobCards: 4,
      inProgressJobCards: 1,
      pendingJobCards: 2,
      totalFinishedQty: 3,
      totalFinishedWeight: 12.5,
      totalProductionCost: 0,
      totalScrapWeight: 1.2,
      totalRecoveredWeight: 0.4,
      totalRecoveredValue: 0,
    })
    api.getOrders.mockResolvedValue([])

    renderRoute('/manufacturing/dashboard')

    expect(await screen.findByRole('heading', { name: 'Manufacturing Dashboard' })).toBeInTheDocument()
    expect(await screen.findByText('5')).toBeInTheDocument()
    expect(screen.getByText('3 pcs / 12.5 g')).toBeInTheDocument()
    expect(screen.getByText('1.2 g / 0.4 g')).toBeInTheDocument()
    expect(screen.getByText(/Production Lifecycle Progress/i)).toBeInTheDocument()
    expect(screen.getByText(/Recent Production Orders/i)).toBeInTheDocument()
  })

  it('renders dashboard with actionable alerts and recent orders table', async () => {
    api.getMetrics.mockResolvedValue({
      totalOrders: 2,
      activeOrders: 1,
      completedOrders: 1,
      totalJobCards: 3,
      inProgressJobCards: 1,
      pendingJobCards: 1,
      awaitingQcOrders: 1,
      totalFinishedQty: 1,
      totalFinishedWeight: 15.0,
      totalProductionCost: 120000,
      totalScrapWeight: 0.5,
      totalRecoveredWeight: 0.2,
      totalRecoveredValue: 1200,
      totalIssuedWeight: 18.0,
    })
    api.getOrders.mockResolvedValue([
      {
        id: 'ord-1',
        orderNumber: 'MO-TEST-001',
        status: 'IN_PROGRESS',
        priority: 'HIGH',
        quantity: 1,
        targetWeight: 15.0,
        actualWeight: 0,
        totalCost: 120000,
        notes: 'Category: Ring | Design: 22K Solitaire Ring',
        createdAt: '2026-11-01T10:00:00Z',
      },
    ])

    renderRoute('/manufacturing/dashboard')

    expect(await screen.findByRole('heading', { name: 'Manufacturing Dashboard' })).toBeInTheDocument()
    expect(await screen.findByText('MO-TEST-001')).toBeInTheDocument()
    expect(screen.getByText('22K Solitaire Ring')).toBeInTheDocument()
    expect(screen.getByText(/waiting for quality control inspection/i)).toBeInTheDocument()
    expect(screen.getByText(/awaiting assignment to a karigar/i)).toBeInTheDocument()
  })

  it('handles dashboard load failure gracefully and allows retry', async () => {
    api.getMetrics.mockRejectedValueOnce(new Error('Failed to load dashboard metrics. Please try again.'))
    api.getOrders.mockResolvedValue([])

    renderRoute('/manufacturing/dashboard')

    expect(await screen.findByText('Failed to load data')).toBeInTheDocument()
    expect(screen.getByText('Failed to load dashboard metrics. Please try again.')).toBeInTheDocument()
    const retryBtn = screen.getByRole('button', { name: /try again/i })
    expect(retryBtn).toBeInTheDocument()

    // Successful retry
    api.getMetrics.mockResolvedValueOnce({
      totalOrders: 1,
      activeOrders: 1,
      completedOrders: 0,
      totalJobCards: 1,
      inProgressJobCards: 1,
      pendingJobCards: 0,
      totalFinishedQty: 0,
      totalFinishedWeight: 0,
      totalProductionCost: 0,
      totalScrapWeight: 0,
      totalRecoveredWeight: 0,
      totalRecoveredValue: 0,
    })

    fireEvent.click(retryBtn)
    expect(await screen.findByRole('heading', { name: 'Manufacturing Dashboard' })).toBeInTheDocument()
  })

  it('renders assigned Karigar / artisan name properly in Production Orders table', async () => {
    api.getOrders.mockResolvedValue([
      {
        id: 'order-101',
        orderNumber: 'MO-2026-101',
        status: 'IN_PROGRESS',
        priority: 'HIGH',
        quantity: 1,
        targetWeight: 25.5,
        actualWeight: 0,
        totalCost: 185000,
        notes: 'Category: Necklace | Design: 22K Bridal Gold Necklace | Metal: GOLD 22K (916)',
        createdAt: '2026-10-30T10:00:00Z',
        jobCards: [
          {
            id: 'jc-1',
            jobCardNumber: 'JC-101',
            operation: 'Casting / Production',
            employee: {
              id: 'emp-1',
              name: 'Suresh Karigar',
            },
          },
        ],
      },
    ])
    api.getBoms.mockResolvedValue([])

    renderRoute('/manufacturing/orders')

    expect(await screen.findByText('MO-2026-101')).toBeInTheDocument()
    expect(screen.getByText('Suresh Karigar')).toBeInTheDocument()
    expect(screen.queryByText(/undefined undefined/i)).not.toBeInTheDocument()
  })

  it('renders material movement row with material name, purity, and warehouse', async () => {
    api.getOrders.mockResolvedValue([
      {
        id: 'order-201',
        orderNumber: 'MO-2026-201',
        materialTransactions: [
          {
            id: 'mtx-1',
            transactionType: 'PRODUCTION_ISSUE',
            grossWeight: 25.5,
            netWeight: 25.5,
            fineWeight: 23.358,
            quantity: 1,
            inventoryItem: { name: '22K Gold Bullion Grain', purity: '22K (916)' },
            warehouse: { name: 'Workshop Vault' },
            jobCard: { jobCardNumber: 'JC-201', employee: { name: 'Ramesh Artisan' } },
            createdAt: '2026-10-30T11:00:00Z',
          },
        ],
      },
    ])
    api.getJobCards.mockResolvedValue([])

    renderRoute('/manufacturing/materials')

    expect(await screen.findByText('MO-2026-201')).toBeInTheDocument()
    expect(screen.getByText('22K Gold Bullion Grain')).toBeInTheDocument()
    expect(screen.getByText('22K (916)')).toBeInTheDocument()
    expect(screen.getByText('Workshop Vault')).toBeInTheDocument()
    expect(screen.getByText('Ramesh Artisan')).toBeInTheDocument()
  })

  it('renders reconciliation status and costing values in Production Costing table', async () => {
    api.getOrders.mockResolvedValue([
      {
        id: 'order-301',
        orderNumber: 'MO-2026-301',
        status: 'COMPLETED',
        totalMaterialCost: 150000,
        totalLabourCost: 5000,
        totalOtherCost: 500,
        totalCost: 155500,
      },
    ])
    api.getOrderCosting.mockResolvedValue({
      orderId: 'order-301',
      orderNumber: 'MO-2026-301',
      totalIssuedWeight: 25,
      totalReturnedWeight: 0,
      totalConsumedWeight: 25,
      actualWeight: 25,
      totalRecoveredScrap: 0,
      totalAccountedWeight: 25,
      unexplainedDifference: 0,
      hasDiscrepancy: false,
      discrepancyStatus: 'BALANCED',
    })

    renderRoute('/manufacturing/costing')

    expect(await screen.findByText('MO-2026-301')).toBeInTheDocument()
    expect(screen.getByText('✓ Balanced')).toBeInTheDocument()
  })

  it('renders print tag action in Production Output table', async () => {
    api.getProductionOutputs.mockResolvedValue([
      {
        id: 'out-1',
        outputNumber: 'MOUT-001',
        manufacturingOrderId: 'MO-2026-401',
        productId: 'prod-1',
        product: { name: '22K Gold Royal Kada', sku: 'KADA-22K' },
        barcode: 'JWL-009988',
        quantity: 1,
        grossWeight: 35.2,
        netWeight: 35.2,
        totalCost: 220000,
      },
    ])
    api.getOrders.mockResolvedValue([])
    api.getJobCards.mockResolvedValue([])

    renderRoute('/manufacturing/outputs')

    expect(await screen.findByText('MOUT-001')).toBeInTheDocument()
    expect(screen.getByText('JWL-009988')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Print Tag/i })).toBeInTheDocument()
  })

  it('calculates scaled BOM material requirements when a BOM is selected in the Production Order form', async () => {
    api.getOrders.mockResolvedValue([])
    api.getBoms.mockResolvedValue([
      {
        id: 'bom-101',
        bomNumber: 'BOM-NECK-001',
        name: '22K Diamond Royal Necklace Specification',
        targetQuantity: 1,
        targetUnit: 'PIECE',
        estimatedMetalWeight: 10.0,
        estimatedStoneWeight: 2.0,
        estimatedTotalCost: 75000,
        items: [
          {
            id: 'bitem-1',
            bomId: 'bom-101',
            itemType: 'METAL',
            metalType: 'GOLD',
            purity: '22K (916)',
            quantity: 10,
            unit: 'GRAM',
            expectedWeight: 10.0,
            estimatedCost: 6500,
          },
          {
            id: 'bitem-2',
            bomId: 'bom-101',
            itemType: 'DIAMOND',
            stoneType: 'DIAMOND',
            quantity: 2,
            unit: 'CARAT',
            expectedWeight: 2.0,
            estimatedCost: 5000,
          },
        ],
      },
    ])

    const { fireEvent } = await import('@testing-library/react')
    renderRoute('/manufacturing/orders')

    // Open create order form
    const newBtn = await screen.findByRole('button', { name: /New Production Order/i })
    fireEvent.click(newBtn)

    expect(await screen.findByText('Create New Production Order')).toBeInTheDocument()
    // Select the BOM
    const bomSelect = screen.getByLabelText(/Bill of Materials \(BOM\)/i) as HTMLSelectElement
    fireEvent.change(bomSelect, { target: { value: 'bom-101' } })

    // Change order quantity to 10 pcs
    const qtyInput = screen.getByLabelText(/Planned Quantity \(pcs\)/i) as HTMLInputElement
    fireEvent.change(qtyInput, { target: { value: '10' } })

    // Verify scaled requirements are computed and rendered:
    // 10 necklaces * 10g gold = 100g gold
    // 10 necklaces * 2ct diamonds = 20ct diamonds
    expect(await screen.findByText(/BOM Components Breakdown \(for 10 pcs/i)).toBeInTheDocument()
    expect(screen.getByText('100.000 GRAM')).toBeInTheDocument()
    expect(screen.getByText('20.000 CARAT')).toBeInTheDocument()
  })

  it('displays guidance and create button when no BOMs exist', async () => {
    api.getOrders.mockResolvedValue([])
    api.getBoms.mockResolvedValue([])

    const { fireEvent } = await import('@testing-library/react')
    renderRoute('/manufacturing/orders')

    const newBtn = await screen.findByRole('button', { name: /New Production Order/i })
    fireEvent.click(newBtn)

    expect(await screen.findByText(/No existing BOMs found\. You can create a reusable Bill of Materials first/i)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /\+ Create New BOM/i })).toBeInTheDocument()
  })

  it('prompts user to enter custom jewellery category when "Other" is selected in Create Production Order', async () => {
    api.getOrders.mockResolvedValue([])
    api.getBoms.mockResolvedValue([])
    api.createOrder.mockResolvedValue({ id: 'order-other-1', orderNumber: 'MO-OTHER-001' })
    vi.spyOn(warehouseApi, 'list').mockResolvedValue([
      { id: 'wh-1', name: 'Main Showroom Vault', status: 'ACTIVE', companyId: 'c1' },
    ])

    renderRoute('/manufacturing/orders')

    const newBtn = await screen.findByRole('button', { name: /New Production Order/i })
    fireEvent.click(newBtn)

    expect(await screen.findByText('Create New Production Order')).toBeInTheDocument()

    // Initially, "Enter Jewellery Category *" should not be present
    expect(screen.queryByLabelText(/Enter Jewellery Category/i)).not.toBeInTheDocument()

    // Select "Other" in Jewellery Category dropdown
    const catSelect = screen.getByLabelText(/Jewellery Category \*/i) as HTMLSelectElement
    fireEvent.change(catSelect, { target: { value: 'Other' } })

    // Now "Enter Jewellery Category *" text input should appear
    const customCatInput = await screen.findByLabelText(/Enter Jewellery Category \*/i)
    expect(customCatInput).toBeInTheDocument()
    expect(customCatInput).toHaveAttribute('required')

    // Enter custom category
    fireEvent.change(customCatInput, { target: { value: 'Bridal Waistband (Kamarbandh)' } })

    // Fill source and target warehouse
    const sourceSelect = screen.getByLabelText(/Source Vault \(Raw Metal\) \*/i) as HTMLSelectElement
    fireEvent.change(sourceSelect, { target: { value: 'wh-1' } })
    const targetSelect = screen.getByLabelText(/Target Warehouse \(Finished Goods\) \*/i) as HTMLSelectElement
    fireEvent.change(targetSelect, { target: { value: 'wh-1' } })

    // Submit the form
    const saveBtn = screen.getByRole('button', { name: /Save as Draft/i })
    fireEvent.click(saveBtn)

    await waitFor(() => {
      expect(api.createOrder).toHaveBeenCalledWith(
        expect.objectContaining({
          notes: expect.stringContaining('Category: Bridal Waistband (Kamarbandh)'),
        })
      )
    })
  })

  it('filters Source Vault (Raw Metal) to valid vaults only while displaying all active warehouses in Target Warehouse', async () => {
    api.getOrders.mockResolvedValue([])
    api.getBoms.mockResolvedValue([])
    vi.spyOn(warehouseApi, 'list').mockResolvedValue([
      { id: 'wh-vault-1', name: 'Main Showroom Vault', status: 'ACTIVE', companyId: 'c1' },
      { id: 'wh-vault-2', name: 'Central Bullion Store', status: 'ACTIVE', companyId: 'c1' },
      { id: 'wh-work-3', name: 'Workshop Karigar Store', status: 'ACTIVE', companyId: 'c1' },
      { id: 'wh-counter-1', name: 'Display Counter 1', status: 'ACTIVE', companyId: 'c1' },
      { id: 'wh-showcase-2', name: 'Showcase Floor 2', status: 'ACTIVE', companyId: 'c1' },
      { id: 'wh-inactive', name: 'Decommissioned Vault', status: 'INACTIVE', companyId: 'c1' },
    ])

    renderRoute('/manufacturing/orders')

    const newBtn = await screen.findByRole('button', { name: /New Production Order/i })
    fireEvent.click(newBtn)

    expect(await screen.findByText('Create New Production Order')).toBeInTheDocument()

    // Check Source Vault (Raw Metal) options
    const sourceSelect = await screen.findByLabelText(/Source Vault \(Raw Metal\) \*/i) as HTMLSelectElement
    const sourceOptionLabels = Array.from(sourceSelect.options).map(o => o.text)

    // Should include raw metal and workshop stores
    expect(sourceOptionLabels).toContain('Central Bullion Store')
    expect(sourceOptionLabels).toContain('Workshop Karigar Store')

    // Should strictly exclude finished goods/showroom vaults, retail counters, showcase floors, and inactive warehouses
    expect(sourceOptionLabels).not.toContain('Main Showroom Vault')
    expect(sourceOptionLabels).not.toContain('Display Counter 1')
    expect(sourceOptionLabels).not.toContain('Showcase Floor 2')
    expect(sourceOptionLabels).not.toContain('Decommissioned Vault')

    // Check Target Warehouse (Finished Goods) options
    const targetSelect = screen.getByLabelText(/Target Warehouse \(Finished Goods\) \*/i) as HTMLSelectElement
    const targetOptionLabels = Array.from(targetSelect.options).map(o => o.text)

    // Must show ALL active warehouses (including counters and showcases)
    expect(targetOptionLabels).toContain('Main Showroom Vault')
    expect(targetOptionLabels).toContain('Central Bullion Store')
    expect(targetOptionLabels).toContain('Workshop Karigar Store')
    expect(targetOptionLabels).toContain('Display Counter 1')
    expect(targetOptionLabels).toContain('Showcase Floor 2')

    // Inactive warehouse must not be shown
    expect(targetOptionLabels).not.toContain('Decommissioned Vault')
  })

  describe('Bills of Materials (BOMs) Form Reviews & Validations', () => {
    const mockProducts = [
      { id: 'prod-ring-1', sku: 'RNG-001', name: "Men's 22K Gold Ring", metalType: 'GOLD', purity: '22K (916)', productType: 'JEWELLERY', status: 'ACTIVE' },
      { id: 'mat-gold-1', sku: 'BUL-001', name: '24K Gold Bullion Grains', metalType: 'GOLD', purity: '999', productType: 'RAW_MATERIAL', status: 'ACTIVE' },
    ]

    it('enforces whole integer Target Quantity and Quantity 1 (min=1, step=1)', async () => {
      api.getBoms.mockResolvedValue([])
      vi.spyOn(productApi, 'getProducts').mockResolvedValue({
        items: mockProducts as any,
        meta: { page: 1, limit: 100, total: 2, totalPages: 1 },
      })

      renderRoute('/manufacturing/boms')
      const newBomBtn = await screen.findByRole('button', { name: /New BOM/i })
      fireEvent.click(newBomBtn)

      // Target Quantity must have min=1, step=1, defaultValue=1
      const targetQtyInput = await screen.findByLabelText(/Target quantity/i) as HTMLInputElement
      expect(targetQtyInput.value).toBe('1')
      expect(targetQtyInput.getAttribute('min')).toBe('1')
      expect(targetQtyInput.getAttribute('step')).toBe('1')

      // Quantity 1 must have min=1, step=1, defaultValue=1
      const matQtyInput = screen.getByLabelText(/Quantity 1/i) as HTMLInputElement
      expect(matQtyInput.value).toBe('1')
      expect(matQtyInput.getAttribute('min')).toBe('1')
      expect(matQtyInput.getAttribute('step')).toBe('1')
    })

    it('dynamically adds material lines when clicking Add material', async () => {
      api.getBoms.mockResolvedValue([])
      vi.spyOn(productApi, 'getProducts').mockResolvedValue({
        items: mockProducts as any,
        meta: { page: 1, limit: 100, total: 2, totalPages: 1 },
      })

      renderRoute('/manufacturing/boms')
      const newBomBtn = await screen.findByRole('button', { name: /New BOM/i })
      fireEvent.click(newBomBtn)

      expect(await screen.findByLabelText(/Quantity 1/i)).toBeInTheDocument()
      expect(screen.queryByLabelText(/Quantity 2/i)).not.toBeInTheDocument()

      // Click Add material
      const addMaterialBtn = screen.getByRole('button', { name: /Add material/i })
      fireEvent.click(addMaterialBtn)

      expect(await screen.findByLabelText(/Quantity 2/i)).toBeInTheDocument()
    })

    it('successfully submits valid BOM payload with integer targetQuantity and item quantities to manufacturingApi.createBom', async () => {
      api.getBoms.mockResolvedValue([])
      api.createBom.mockResolvedValue({ id: 'bom-new-1', bomNumber: 'BOM-2026-001', name: 'Wedding Ring 22K' })
      vi.spyOn(productApi, 'getProducts').mockResolvedValue({
        items: mockProducts as any,
        meta: { page: 1, limit: 100, total: 2, totalPages: 1 },
      })

      renderRoute('/manufacturing/boms')
      const newBomBtn = await screen.findByRole('button', { name: /New BOM/i })
      fireEvent.click(newBomBtn)

      // Fill BOM Name
      const nameInput = await screen.findByLabelText(/BOM name/i)
      fireEvent.change(nameInput, { target: { value: 'Wedding Ring 22K' } })

      // Target quantity
      const targetQtyInput = screen.getByLabelText(/Target quantity/i)
      fireEvent.change(targetQtyInput, { target: { value: '1' } })

      // Material type 1
      const matTypeInput = screen.getByLabelText(/Material type 1/i)
      fireEvent.change(matTypeInput, { target: { value: 'METAL' } })

      // Metal 1
      const metalInput = screen.getByLabelText(/Metal 1/i)
      fireEvent.change(metalInput, { target: { value: 'GOLD' } })

      // Purity 1
      const purityInput = screen.getByLabelText(/Purity 1/i)
      fireEvent.change(purityInput, { target: { value: '22K (916)' } })

      // Quantity 1
      const qty1Input = screen.getByLabelText(/Quantity 1/i)
      fireEvent.change(qty1Input, { target: { value: '1' } })

      // Expected weight (g) 1
      const weight1Input = screen.getByLabelText(/Expected weight \(g\) 1/i)
      fireEvent.change(weight1Input, { target: { value: '5.2' } })

      // Submit form
      const submitBtn = screen.getByRole('button', { name: /^Save$/i })
      fireEvent.click(submitBtn)

      await waitFor(() => {
        expect(api.createBom).toHaveBeenCalledWith(expect.objectContaining({
          name: 'Wedding Ring 22K',
          targetQuantity: 1,
          items: expect.arrayContaining([
            expect.objectContaining({
              itemType: 'METAL',
              metalType: 'GOLD',
              purity: '22K (916)',
              quantity: 1,
              expectedWeight: 5.2,
            }),
          ]),
        }))
      })
    })

    it('dynamically displays purity dropdown options based on the selected metal in BOM items', async () => {
      api.getBoms.mockResolvedValue([])
      vi.spyOn(productApi, 'getProducts').mockResolvedValue({
        items: mockProducts as any,
        total: mockProducts.length,
        page: 1,
        limit: 100,
        totalPages: 1,
      })

      renderRoute('/manufacturing/boms')

      const newBomBtn = await screen.findByRole('button', { name: /New BOM/i })
      fireEvent.click(newBomBtn)

      expect(await screen.findByLabelText(/BOM name/i)).toBeInTheDocument()

      const metalInput = screen.getByLabelText(/Metal 1/i)
      const purityInput = screen.getByLabelText(/Purity 1/i) as HTMLSelectElement

      // Purity is rendered as a select dropdown element
      expect(purityInput.tagName).toBe('SELECT')

      // Select GOLD
      fireEvent.change(metalInput, { target: { value: 'GOLD' } })
      expect(purityInput.value).toBe('22K (916)')
      expect(screen.getByRole('option', { name: '24K (999)' })).toBeInTheDocument()
      expect(screen.getByRole('option', { name: '22K (916)' })).toBeInTheDocument()
      expect(screen.getByRole('option', { name: '18K (750)' })).toBeInTheDocument()

      // Change purity to 18K (750)
      fireEvent.change(purityInput, { target: { value: '18K (750)' } })
      expect(purityInput.value).toBe('18K (750)')

      // Select SILVER
      fireEvent.change(metalInput, { target: { value: 'SILVER' } })
      expect(purityInput.value).toBe('925 Sterling')
      expect(screen.getByRole('option', { name: '999 Fine' })).toBeInTheDocument()
      expect(screen.getByRole('option', { name: '925 Sterling' })).toBeInTheDocument()
      expect(screen.getByRole('option', { name: '800' })).toBeInTheDocument()

      // Select PLATINUM
      fireEvent.change(metalInput, { target: { value: 'PLATINUM' } })
      expect(purityInput.value).toBe('950 Platinum')
      expect(screen.getByRole('option', { name: '950 Platinum' })).toBeInTheDocument()
      expect(screen.getByRole('option', { name: '900 Platinum' })).toBeInTheDocument()
    })
  })

  describe('Job Cards Module UI and Workflow', () => {
    const mockJobCards = [
      {
        id: 'jc-001',
        jobCardNumber: 'JC-2026-001',
        manufacturingOrderId: 'mo-001',
        manufacturingOrder: {
          orderNumber: 'MO-2026-001',
          product: { name: '22K Bridal Gold Necklace', sku: 'JWL-NK-001' },
          targetWeight: 25.0,
        },
        operation: 'Casting',
        status: 'IN_PROGRESS',
        priority: 'HIGH',
        plannedQuantity: 5,
        completedQuantity: 0,
        issuedWeight: 25.5,
        returnedWeight: 0,
        lossWeight: 0,
        labourRate: 250,
        employee: {
          id: 'emp-101',
          employeeCode: 'KAR-001',
          name: 'Ramesh Verma',
          firstName: 'Ramesh',
          lastName: 'Verma',
        },
        scaledMaterials: [
          {
            itemType: 'METAL',
            metalType: 'GOLD',
            purity: '22K (916)',
            expectedWeight: 50.0,
            scaledExpectedWeight: 25.0,
            scaledQuantity: 5,
            unit: 'GRAM',
          },
        ],
        transactions: [
          {
            id: 'tx-1',
            transactionType: 'PRODUCTION_ISSUE',
            grossWeight: 25.5,
            netWeight: 25.5,
            fineWeight: 23.358,
            createdAt: '2026-11-02T10:00:00Z',
            warehouse: { name: 'Central Bullion Vault' },
          },
        ],
        productionOutputs: [],
        createdAt: '2026-11-02T09:00:00Z',
      },
      {
        id: 'jc-002',
        jobCardNumber: 'JC-2026-002',
        manufacturingOrderId: 'mo-001',
        manufacturingOrder: {
          orderNumber: 'MO-2026-001',
          product: { name: '22K Bridal Gold Necklace', sku: 'JWL-NK-001' },
          targetWeight: 25.0,
        },
        operation: 'Polishing',
        status: 'PENDING',
        priority: 'MEDIUM',
        plannedQuantity: 5,
        completedQuantity: 0,
        issuedWeight: 0,
        returnedWeight: 0,
        lossWeight: 0,
        labourRate: 150,
        employee: null,
        scaledMaterials: [],
        transactions: [],
        productionOutputs: [],
        createdAt: '2026-11-02T09:30:00Z',
      },
    ]

    it('renders Job Card status ribbon, Karigar filter, and search input', async () => {
      api.getJobCards.mockResolvedValue(mockJobCards)
      api.getOrders.mockResolvedValue([mockJobCards[0].manufacturingOrder])

      renderRoute('/manufacturing/job-cards')

      // Check header
      expect(await screen.findByRole('heading', { name: 'Job Cards' })).toBeInTheDocument()

      // Check status ribbon cards
      expect(screen.getByText('All Job Cards')).toBeInTheDocument()
      expect(screen.getByText('Pending')).toBeInTheDocument()
      expect(screen.getByText('Assigned')).toBeInTheDocument()
      expect(screen.getByText('In Progress')).toBeInTheDocument()

      // Check search input
      expect(screen.getByPlaceholderText(/Search by Job Card #, Order #, stage, or artisan/i)).toBeInTheDocument()

      // Check table renders job card numbers and artisan
      expect(screen.getByText('JC-2026-001')).toBeInTheDocument()
      expect(screen.getByText('JC-2026-002')).toBeInTheDocument()
      expect(screen.getByText('Ramesh Verma')).toBeInTheDocument()
      expect(screen.getByText('Unassigned')).toBeInTheDocument()
    })

    it('opens Job Card Dossier modal and displays scaled BOM and reconciliation', async () => {
      api.getJobCards.mockResolvedValue(mockJobCards)
      api.getJobCardByIdReal.mockResolvedValue(mockJobCards[0])
      api.getOrders.mockResolvedValue([mockJobCards[0].manufacturingOrder])

      renderRoute('/manufacturing/job-cards')

      const dossierBtn = await screen.findByRole('button', { name: /JC-2026-001/i })
      fireEvent.click(dossierBtn)

      await waitFor(() => {
        expect(api.getJobCardByIdReal).toHaveBeenCalledWith('jc-001')
      })

      // Dossier modal assertions
      expect(await screen.findByText('Scaled Bill of Materials (BOM) Requirements')).toBeInTheDocument()
      expect(screen.getByText('Scaled for 5 pcs')).toBeInTheDocument()
      expect(screen.getByText('Metal Reconciliation Status')).toBeInTheDocument()
      expect(screen.getByText('Central Bullion Vault')).toBeInTheDocument()

      // Close modal
      const closeBtn = screen.getByRole('button', { name: /^Close$/i })
      fireEvent.click(closeBtn)
    })
  })

  describe('Professional Product Master & Production Order UI - Clean Metal & Purity and Bespoke Metadata Modal', () => {
    it('displays clean Metal & Purity in orders table and never shows raw BESPOKE_METADATA JSON', async () => {
      const contaminatedOrder = {
        id: 'mo-contam-01',
        orderNumber: 'MO-2026-CHOKER-01',
        status: 'SUBMITTED',
        priority: 'HIGH',
        quantity: 1,
        targetWeight: 45.5,
        actualWeight: 0,
        totalCost: 320000,
        notes: `Category: Necklace | Design: 22K Royal Antique Temple Choker | Metal: GOLD 22K (916)
<!--BESPOKE_METADATA:{"designDescription":"Handcrafted Lakshmi temple choker with uncut rubies and peacock filigree","customerRequirements":"Necklace length 14.5 inches with adjustable back chain","specialDesignInstructions":"Antique matte polish with 22K yellow gold micro-engraving","referenceNotes":"Approved by customer via video consultation on 02/11/2026","references":[{"id":"ref-1","fileName":"choker-design-sample.jpg","fileUrl":"/uploads/ref-1.jpg","fileType":"IMAGE","fileSize":134000},{"id":"ref-2","fileName":"dhanush-intro.mp4","fileUrl":"/uploads/ref-2.mp4","fileType":"VIDEO","fileSize":5662310}]}-->`,
        createdAt: '2026-11-02T10:00:00Z',
        plannedEndDate: '2026-11-20T00:00:00Z',
        jobCards: [],
        references: [
          { id: 'ref-1', fileName: 'choker-design-sample.jpg', fileUrl: '/uploads/ref-1.jpg', fileType: 'IMAGE', fileSize: 134000 },
          { id: 'ref-2', fileName: 'dhanush-intro.mp4', fileUrl: '/uploads/ref-2.mp4', fileType: 'VIDEO', fileSize: 5662310 },
        ],
      }

      api.getOrders.mockResolvedValue([contaminatedOrder])
      api.getBoms.mockResolvedValue([])

      renderRoute('/manufacturing/orders')

      // Check table row displays clean Metal & Purity
      expect(await screen.findByText('MO-2026-CHOKER-01')).toBeInTheDocument()
      expect(screen.getByText('GOLD 22K (916)')).toBeInTheDocument()
      expect(screen.getByText('22K Royal Antique Temple Choker')).toBeInTheDocument()
      expect(screen.getByText('Necklace')).toBeInTheDocument()

      // Ensure raw BESPOKE_METADATA or JSON is NOT rendered in the table
      expect(screen.queryByText(/BESPOKE_METADATA/i)).not.toBeInTheDocument()
      expect(screen.queryByText(/\{"designDescription"/i)).not.toBeInTheDocument()

      // Open the Order Dossier details modal
      const orderBtn = screen.getByRole('button', { name: /View MO-2026-CHOKER-01/i })
      fireEvent.click(orderBtn)

      // Verify modal is open with clean structured fields
      expect(await screen.findByText('Design & Specifications')).toBeInTheDocument()
      expect(screen.getByText('Handcrafted Lakshmi temple choker with uncut rubies and peacock filigree')).toBeInTheDocument()
      expect(screen.getByText('Necklace length 14.5 inches with adjustable back chain')).toBeInTheDocument()
      expect(screen.getByText('Antique matte polish with 22K yellow gold micro-engraving')).toBeInTheDocument()
      expect(screen.getByText('Approved by customer via video consultation on 02/11/2026')).toBeInTheDocument()

      // Ensure raw JSON is NEVER rendered in the modal
      expect(screen.queryByText(/<!--BESPOKE_METADATA/i)).not.toBeInTheDocument()
      expect(screen.queryByText(/<-- BESPOKE_METADATA/i)).not.toBeInTheDocument()
      expect(screen.queryByText(/\{"designDescription":/i)).not.toBeInTheDocument()

      // Verify Design References strip has video and image buttons
      expect(screen.getAllByText(/Design References \(2\)/i).length).toBeGreaterThanOrEqual(1)
      expect(screen.getByText('PLAY VIDEO')).toBeInTheDocument()
    })

    it('handles legacy arrow formatted notes without raw metadata leak', async () => {
      const legacyOrder = {
        id: 'mo-legacy-01',
        orderNumber: 'MO-2026-LEGACY-01',
        status: 'DRAFT',
        priority: 'MEDIUM',
        quantity: 2,
        targetWeight: 10.0,
        actualWeight: 0,
        totalCost: 75000,
        notes: `Category: Ring | Design: 18K Solitaire Diamond Band | Metal: GOLD 18K (750) <-- BESPOKE_METADATA: {"designDescription":"Classic solitaire with 4 prongs","customerRequirements":"Size 7 standard"}`,
        createdAt: '2026-11-02T10:00:00Z',
        jobCards: [],
      }

      api.getOrders.mockResolvedValue([legacyOrder])
      api.getBoms.mockResolvedValue([])

      renderRoute('/manufacturing/orders')

      // Check clean table column
      expect(await screen.findByText('MO-2026-LEGACY-01')).toBeInTheDocument()
      expect(screen.getByText('GOLD 18K (750)')).toBeInTheDocument()
      expect(screen.queryByText(/BESPOKE_METADATA/i)).not.toBeInTheDocument()

      // Click to open modal
      const orderBtn = screen.getByRole('button', { name: /View MO-2026-LEGACY-01/i })
      fireEvent.click(orderBtn)

      // Verify clean fields rendered
      expect(await screen.findByText('Classic solitaire with 4 prongs')).toBeInTheDocument()
      expect(screen.getByText('Size 7 standard')).toBeInTheDocument()
      expect(screen.queryByText(/<-- BESPOKE_METADATA/i)).not.toBeInTheDocument()
    })
  })

  describe('Production Order Card Layout', () => {
    const mockCardOrders = [
      {
        id: 'card-ord-1',
        orderNumber: 'MO-CARD-DRAFT',
        status: 'DRAFT',
        priority: 'LOW',
        quantity: 1,
        targetWeight: 10.5,
        actualWeight: 0,
        notes: 'Category: Ring | Design: 22K Floral Diamond Ring | Metal: GOLD 22K (916)',
        createdAt: '2026-11-01T10:00:00Z',
        plannedEndDate: '2026-11-15T00:00:00Z',
        jobCards: [],
        references: [{ id: 'ref-c1', fileName: 'sample.png', fileUrl: '/uploads/sample.png', fileType: 'IMAGE', fileSize: 12000 }],
      },
      {
        id: 'card-ord-2',
        orderNumber: 'MO-CARD-SUBMITTED',
        status: 'SUBMITTED',
        priority: 'MEDIUM',
        quantity: 2,
        targetWeight: 20.0,
        actualWeight: 0,
        notes: 'Category: Bangle | Design: 22K Temple Kada | Metal: GOLD 22K (916)',
        createdAt: '2026-11-02T10:00:00Z',
        jobCards: [],
      },
      {
        id: 'card-ord-3',
        orderNumber: 'MO-CARD-APPROVED',
        status: 'APPROVED',
        priority: 'HIGH',
        quantity: 1,
        targetWeight: 35.0,
        actualWeight: 0,
        notes: 'Category: Necklace | Design: 22K Royal Choker | Metal: GOLD 22K (916)',
        createdAt: '2026-11-02T11:00:00Z',
        jobCards: [],
      },
      {
        id: 'card-ord-4',
        orderNumber: 'MO-CARD-INPROG',
        status: 'IN_PROGRESS',
        priority: 'URGENT',
        quantity: 3,
        targetWeight: 45.0,
        actualWeight: 44.8,
        notes: 'Category: Mangalsutra | Design: 18K Modern Diamond Mangalsutra | Metal: GOLD 18K (750)',
        createdAt: '2026-11-02T12:00:00Z',
        plannedEndDate: '2026-11-25T00:00:00Z',
        jobCards: [
          {
            id: 'jc-card-1',
            jobCardNumber: 'JC-CARD-101',
            operation: 'Stone Setting',
            employee: { id: 'emp-card-1', name: 'Ramesh Karigar' },
          },
        ],
      },
    ]

    it('renders all card details including header badges, 2x3 metrics, and status-specific action buttons', async () => {
      api.getOrders.mockResolvedValue(mockCardOrders)
      api.getBoms.mockResolvedValue([])

      renderRoute('/manufacturing/orders')

      fireEvent.click(await screen.findByRole('button', { name: /Card Grid View/i }))

      // 1. Verify Card Headers
      expect(await screen.findByText('MO-CARD-DRAFT')).toBeInTheDocument()
      expect(screen.getByText('MO-CARD-SUBMITTED')).toBeInTheDocument()
      expect(screen.getByText('MO-CARD-APPROVED')).toBeInTheDocument()
      expect(screen.getByText('MO-CARD-INPROG')).toBeInTheDocument()

      // Priorities
      expect(screen.getByText('LOW')).toBeInTheDocument()
      expect(screen.getByText('MEDIUM')).toBeInTheDocument()
      expect(screen.getByText('HIGH')).toBeInTheDocument()
      expect(screen.getByText('URGENT')).toBeInTheDocument()

      // Statuses
      expect(screen.getAllByText(/draft/i).length).toBeGreaterThanOrEqual(1)
      expect(screen.getAllByText(/submitted/i).length).toBeGreaterThanOrEqual(1)
      expect(screen.getAllByText(/approved/i).length).toBeGreaterThanOrEqual(1)
      expect(screen.getAllByText(/in progress/i).length).toBeGreaterThanOrEqual(1)

      // 2. Verify Card Body: Product, Category, and References
      expect(screen.getByText('22K Floral Diamond Ring')).toBeInTheDocument()
      expect(screen.getByText('Ring')).toBeInTheDocument()
      expect(screen.getByText(/1 ref/i)).toBeInTheDocument()

      expect(screen.getByText('22K Temple Kada')).toBeInTheDocument()
      expect(screen.getByText('Bangle')).toBeInTheDocument()

      expect(screen.getByText('18K Modern Diamond Mangalsutra')).toBeInTheDocument()
      expect(screen.getByText('Mangalsutra')).toBeInTheDocument()

      // 3. Verify Metrics
      expect(screen.getAllByText('GOLD 22K (916)').length).toBeGreaterThanOrEqual(1)
      expect(screen.getByText('GOLD 18K (750)')).toBeInTheDocument()
      expect(screen.getByText(/3 pcs/)).toBeInTheDocument()
      expect(screen.getByText('45.000 g')).toBeInTheDocument()
      expect(screen.getByText('44.800 g')).toBeInTheDocument()
      expect(screen.getByText('Ramesh Karigar')).toBeInTheDocument()

      // 4. Verify Action Buttons based on order statuses
      expect(screen.getByRole('button', { name: /^Submit$/i })).toBeInTheDocument()
      expect(screen.getByRole('button', { name: /^Approve$/i })).toBeInTheDocument()
      expect(screen.getByRole('button', { name: /^Start$/i })).toBeInTheDocument()
      expect(screen.getAllByRole('button', { name: /Issue Metal/i }).length).toBeGreaterThanOrEqual(1)
      expect(screen.getAllByRole('button', { name: /\+ Job Card/i }).length).toBeGreaterThanOrEqual(1)
      expect(screen.getByRole('button', { name: /^Receive Output$/i })).toBeInTheDocument()
      expect(screen.getByRole('button', { name: /^Complete$/i })).toBeInTheDocument()
      expect(screen.getAllByRole('button', { name: /View Details/i }).length).toBe(4)
    })

    it('filters production order cards using the search bar and resets filters', async () => {
      api.getOrders.mockResolvedValue(mockCardOrders)
      api.getBoms.mockResolvedValue([])

      renderRoute('/manufacturing/orders')

      fireEvent.click(await screen.findByRole('button', { name: /Card Grid View/i }))

      expect(await screen.findByText('MO-CARD-DRAFT')).toBeInTheDocument()
      expect(screen.getByText('MO-CARD-INPROG')).toBeInTheDocument()

      // Search for Ramesh Karigar
      const searchInput = screen.getByPlaceholderText(/Search barcode, order #/i)
      fireEvent.change(searchInput, { target: { value: 'Ramesh' } })

      // Only Mangalsutra order should remain visible
      expect(screen.getByText('MO-CARD-INPROG')).toBeInTheDocument()
      expect(screen.queryByText('MO-CARD-DRAFT')).not.toBeInTheDocument()
      expect(screen.queryByText('MO-CARD-SUBMITTED')).not.toBeInTheDocument()

      // Click Clear Filters
      const clearBtn = screen.getByRole('button', { name: /Clear Filters/i })
      fireEvent.click(clearBtn)

      // All cards should be restored
      expect(screen.getByText('MO-CARD-DRAFT')).toBeInTheDocument()
      expect(screen.getByText('MO-CARD-SUBMITTED')).toBeInTheDocument()
      expect(screen.getByText('MO-CARD-APPROVED')).toBeInTheDocument()
      expect(screen.getByText('MO-CARD-INPROG')).toBeInTheDocument()
    })

    it('toggles between card layout and table layout with the view switcher', async () => {
      api.getOrders.mockResolvedValue(mockCardOrders)
      api.getBoms.mockResolvedValue([])

      renderRoute('/manufacturing/orders')

      expect(await screen.findByText('MO-CARD-DRAFT')).toBeInTheDocument()
      expect(screen.getByRole('columnheader', { name: /Order Number/i })).toBeInTheDocument()
      expect(screen.getByRole('columnheader', { name: /Metal & Purity/i })).toBeInTheDocument()
      expect(screen.queryByPlaceholderText(/Search records/i)).not.toBeInTheDocument()
      expect(screen.queryByRole('combobox', { name: /All statuses/i })).not.toBeInTheDocument()

      // Switch to Cards view
      const cardsToggleBtn = screen.getByRole('button', { name: /Card Grid View/i })
      fireEvent.click(cardsToggleBtn)

      // Verify cards view is restored
      expect(screen.queryByRole('columnheader', { name: /Order Number/i })).not.toBeInTheDocument()
      expect(screen.getByText('MO-CARD-DRAFT')).toBeInTheDocument()
    })
  })

  describe('Manufacturing Workflow Audit & Safety Guards', () => {
    it('opens Cancel Order confirmation modal and warns about irreversible actions', async () => {
      const order = {
        id: 'order-cancel-test',
        orderNumber: 'MO-CANCEL-TEST',
        status: 'APPROVED',
        priority: 'MEDIUM',
        targetWeight: '15.5',
        quantity: 1,
        materials: [],
        jobCards: [],
        productionOutputs: [],
        materialTransactions: [],
        createdAt: '2026-11-01T00:00:00Z',
      }
      api.getOrders.mockResolvedValue([order])
      api.getBoms.mockResolvedValue([])

      renderRoute('/manufacturing/orders')

      expect(await screen.findByText('MO-CANCEL-TEST')).toBeInTheDocument()
      fireEvent.click(screen.getByRole('button', { name: /View MO-CANCEL-TEST/i }))

      const cancelBtn = screen.getByRole('button', { name: /Cancel Order/i })
      fireEvent.click(cancelBtn)

      // Confirmation modal should appear
      expect(screen.getByText('Cancel Production Order')).toBeInTheDocument()
      expect(screen.getByText(/Irreversible Action Warning/i)).toBeInTheDocument()

      // Click Keep Order
      const keepBtn = screen.getByRole('button', { name: /Keep Order/i })
      fireEvent.click(keepBtn)

      // Modal should close without cancelling
      expect(screen.queryByText('Cancel Production Order')).not.toBeInTheDocument()
      expect(api.cancelOrder).not.toHaveBeenCalled()
    })

    it('opens Complete Order confirmation modal and validates pre-flight checklist', async () => {
      const order = {
        id: 'order-complete-test',
        orderNumber: 'MO-COMPLETE-TEST',
        status: 'IN_PROGRESS',
        priority: 'HIGH',
        targetWeight: '25.0',
        quantity: 1,
        materials: [],
        jobCards: [{ id: 'card-1', status: 'IN_PROGRESS' }],
        productionOutputs: [],
        materialTransactions: [],
        createdAt: '2026-11-01T00:00:00Z',
      }
      api.getOrders.mockResolvedValue([order])
      api.getBoms.mockResolvedValue([])

      renderRoute('/manufacturing/orders')

      expect(await screen.findByText('MO-COMPLETE-TEST')).toBeInTheDocument()
      fireEvent.click(screen.getByRole('button', { name: /View MO-COMPLETE-TEST/i }))

      const completeBtn = screen.getByRole('button', { name: /Complete Order/i })
      fireEvent.click(completeBtn)

      // Modal should appear
      expect(screen.getByText('Complete Production Order')).toBeInTheDocument()
      expect(screen.getByText(/Production Completion Pre-flight Checks/i)).toBeInTheDocument()

      // Confirm button should be disabled because job cards are open and no outputs exist
      const confirmCompleteBtn = screen.getByRole('button', { name: /Confirm Complete Order/i })
      expect(confirmCompleteBtn).toBeDisabled()

      // Dismiss modal
      const keepInProgBtn = screen.getByRole('button', { name: /Keep In Progress/i })
      fireEvent.click(keepInProgBtn)
      expect(screen.queryByText('Complete Production Order')).not.toBeInTheDocument()
    })

    it('renders Job Cards table with Karigar name and disables Start if artisan is unassigned', async () => {
      const jobCards = [
        {
          id: 'jc-1',
          jobCardNumber: 'JC-KRG-01',
          manufacturingOrderId: 'order-1',
          operation: 'Stone Setting',
          status: 'PENDING',
          plannedQuantity: '1',
          completedQuantity: '0',
          issuedWeight: '0',
          returnedWeight: '0',
          lossWeight: '0',
          karigar: { id: 'krg-1', name: 'Master Ramesh Jeweller' },
          employee: null,
        },
        {
          id: 'jc-2',
          jobCardNumber: 'JC-UNASSIGNED-02',
          manufacturingOrderId: 'order-1',
          operation: 'Casting',
          status: 'PENDING',
          plannedQuantity: '1',
          completedQuantity: '0',
          issuedWeight: '0',
          returnedWeight: '0',
          lossWeight: '0',
          karigar: null,
          employee: null,
        },
      ]
      api.getJobCards.mockResolvedValue(jobCards)
      api.getOrders.mockResolvedValue([{ id: 'order-1', orderNumber: 'MO-TEST-01' }])

      renderRoute('/manufacturing/job-cards')

      expect(await screen.findByText('JC-KRG-01')).toBeInTheDocument()
      expect(screen.getByText(/Master Ramesh Jeweller/)).toBeInTheDocument()
      expect(screen.getByText('JC-UNASSIGNED-02')).toBeInTheDocument()

      // The unassigned job card Start button should be disabled
      const startButtons = screen.getAllByRole('button', { name: /^Start$/i })
      expect(startButtons[0]).not.toBeDisabled()
      expect(startButtons[1]).toBeDisabled()
    })
  })

  describe('Stage 6 Finished Goods Receipt Restriction', () => {
    it('evaluates stage numbers and Stage 6 readiness helper accurately', () => {
      // 1. DRAFT
      expect(getProductionOrderStageInfo({ status: 'DRAFT', quantity: 1 } as any).stageNumber).toBe(1)
      expect(getProductionOrderStageInfo({ status: 'DRAFT', quantity: 1 } as any).isStage6Ready).toBe(false)
      expect(getProductionOrderStageInfo({ status: 'DRAFT', quantity: 1 } as any).lockReason).toContain('Draft status')

      // 2. SUBMITTED
      expect(getProductionOrderStageInfo({ status: 'SUBMITTED', quantity: 1 } as any).stageNumber).toBe(2)
      expect(getProductionOrderStageInfo({ status: 'SUBMITTED', quantity: 1 } as any).isStage6Ready).toBe(false)

      // 3. APPROVED
      expect(getProductionOrderStageInfo({ status: 'APPROVED', quantity: 1 } as any).stageNumber).toBe(3)
      expect(getProductionOrderStageInfo({ status: 'APPROVED', quantity: 1 } as any).isStage6Ready).toBe(false)

      // 4. IN_PROGRESS with 0 job cards (Stage 4)
      const stage4 = getProductionOrderStageInfo({ status: 'IN_PROGRESS', quantity: 1, jobCards: [] } as any)
      expect(stage4.stageNumber).toBe(4)
      expect(stage4.isStage6Ready).toBe(false)
      expect(stage4.lockReason).toContain('No Job Cards created')

      // 5. IN_PROGRESS with active/pending job cards (Stage 5)
      const stage5 = getProductionOrderStageInfo({
        status: 'IN_PROGRESS',
        quantity: 1,
        jobCards: [{ id: 'jc-1', jobCardNumber: 'JC-1', status: 'IN_PROGRESS' }],
      } as any)
      expect(stage5.stageNumber).toBe(5)
      expect(stage5.isStage6Ready).toBe(false)
      expect(stage5.lockReason).toContain('still active or pending')

      // 6. IN_PROGRESS with all job cards COMPLETED (Stage 6 Ready!)
      const stage6 = getProductionOrderStageInfo({
        status: 'IN_PROGRESS',
        quantity: 1,
        jobCards: [{ id: 'jc-1', jobCardNumber: 'JC-1', status: 'COMPLETED' }],
        productionOutputs: [],
      } as any)
      expect(stage6.stageNumber).toBe(6)
      expect(stage6.isStage6Ready).toBe(true)
      expect(stage6.lockReason).toBeNull()

      // 7. IN_PROGRESS with output already fulfilling planned quantity (Stage 7 Costing)
      const stage7 = getProductionOrderStageInfo({
        status: 'IN_PROGRESS',
        quantity: 1,
        jobCards: [{ id: 'jc-1', jobCardNumber: 'JC-1', status: 'COMPLETED' }],
        productionOutputs: [{ id: 'out-1', qcStatus: 'APPROVED', quantity: 1 }],
      } as any)
      expect(stage7.stageNumber).toBe(7)
      expect(stage7.isStage6Ready).toBe(false)
      expect(stage7.lockReason).toContain('Costing & Reconciliation')

      // 8. COMPLETED
      expect(getProductionOrderStageInfo({ status: 'COMPLETED', quantity: 1 } as any).stageNumber).toBe(8)
      expect(getProductionOrderStageInfo({ status: 'COMPLETED', quantity: 1 } as any).isStage6Ready).toBe(false)
    })

    it('locks Receive Finished Goods button and displays warning banner when order is at Stage 5', async () => {
      const order = {
        id: 'order-locked',
        orderNumber: 'MO-STAGE-5',
        status: 'IN_PROGRESS',
        quantity: 1,
        targetWeight: 20,
        actualWeight: 0,
        priority: 'HIGH',
        jobCards: [
          {
            id: 'jc-pending',
            jobCardNumber: 'JC-PENDING-01',
            operation: 'Casting',
            status: 'IN_PROGRESS',
            plannedQuantity: 1,
            completedQuantity: 0,
            issuedWeight: 20,
            returnedWeight: 0,
            lossWeight: 0,
          },
        ],
        productionOutputs: [],
        materialTransactions: [],
        materials: [],
      }
      api.getOrders.mockResolvedValue([order as any])

      renderRoute('/manufacturing/orders')

      // Open Dossier
      fireEvent.click(await screen.findByRole('button', { name: /View MO-STAGE-5/i }))

      // Navigate to Finished Goods tab
      const finishedGoodsTabBtn = await screen.findByRole('button', { name: /Finished Goods & Tags/i })
      fireEvent.click(finishedGoodsTabBtn)

      // Check locked banner is displayed
      expect(await screen.findByTestId('stage6-locked-banner')).toBeInTheDocument()
      expect(screen.getByText(/Finished Goods Receipt Locked — Restricted to Stage 6/i)).toBeInTheDocument()
      expect(screen.getByText(/Current Stage:/i)).toBeInTheDocument()

      // The single dossier action remains available from every tab and stays locked.
      const footerReceiveBtn = screen.getByTestId('dossier-receive-output-btn')
      expect(footerReceiveBtn).toBeDisabled()
    })

    it('enables Receive Finished Goods button and displays ready banner when order satisfies Stage 6', async () => {
      const order = {
        id: 'order-stage-6',
        orderNumber: 'MO-STAGE-6',
        status: 'IN_PROGRESS',
        quantity: 1,
        targetWeight: 25,
        actualWeight: 0,
        priority: 'MEDIUM',
        jobCards: [
          {
            id: 'jc-completed',
            jobCardNumber: 'JC-DONE-01',
            operation: 'Polishing',
            status: 'COMPLETED',
            plannedQuantity: 1,
            completedQuantity: 1,
            issuedWeight: 26,
            returnedWeight: 0.5,
            lossWeight: 0.5,
          },
        ],
        productionOutputs: [],
        materialTransactions: [],
        materials: [],
      }
      api.getOrders.mockResolvedValue([order as any])

      renderRoute('/manufacturing/orders')

      // Open Dossier
      fireEvent.click(await screen.findByRole('button', { name: /View MO-STAGE-6/i }))

      // Navigate to Finished Goods tab
      const finishedGoodsTabBtn = await screen.findByRole('button', { name: /Finished Goods & Tags/i })
      fireEvent.click(finishedGoodsTabBtn)

      // Check ready banner is displayed
      expect(await screen.findByTestId('stage6-ready-banner')).toBeInTheDocument()
      expect(screen.getByText(/Stage 6 Ready: All artisan operations completed and raw metal reconciled/i)).toBeInTheDocument()

      // The single dossier action is enabled once Stage 6 is ready.
      const footerReceiveBtn = screen.getByTestId('dossier-receive-output-btn')
      expect(footerReceiveBtn).not.toBeDisabled()
    })
  })

  describe('Manufacturing Form Auto-Fill Features', () => {
    it('auto-fills material issue form when selecting a production order', async () => {
      const order = {
        id: 'mo-autofill-1',
        orderNumber: 'MO-AUTO-01',
        status: 'IN_PROGRESS',
        quantity: 1,
        targetWeight: 15.5,
        sourceWarehouseId: 'vault-raw-1',
        targetWarehouseId: 'vault-show-1',
        notes: 'Category: Necklace | Design: Antique Choker | Metal: GOLD 22K (916)',
        materials: [
          {
            id: 'mat-gold-1',
            itemType: 'METAL',
            metalType: 'GOLD',
            purity: '22K (916)',
            requiredWeight: 15.5,
            plannedWeight: 15.5,
            issuedWeight: 5.5,
            description: '22K Gold Bullion Grain',
          },
        ],
        jobCards: [
          {
            id: 'jc-artisan-1',
            jobCardNumber: 'JC-ART-01',
            operation: 'Filing & Mounting',
            status: 'ASSIGNED',
            karigar: { id: 'krg-1', name: 'Ramesh Soni', specialization: 'Handcraft' },
          },
        ],
        productionOutputs: [],
        materialTransactions: [
          { id: 'tx-1', transactionType: 'PRODUCTION_ISSUE', grossWeight: 5.5 },
        ],
      }

      api.getOrders.mockResolvedValue([order as any])
      api.getJobCards.mockResolvedValue(order.jobCards as any)
      vi.spyOn(warehouseApi, 'list').mockResolvedValue([
        { id: 'vault-raw-1', name: 'Raw Metal Vault', status: 'ACTIVE' },
        { id: 'vault-show-1', name: 'Showroom Vault', status: 'ACTIVE' },
      ] as any)
      vi.spyOn(inventoryApi, 'list').mockResolvedValue({
        items: [
          {
            id: 'inv-gold-grain',
            sku: 'RAW-GOLD-22K',
            itemCode: 'RAW-001',
            name: '22K Gold Bullion Grain',
            itemType: 'RAW_MATERIAL',
            quantity: 50,
            unit: 'GRAM',
            grossWeight: 50.0,
            netWeight: 50.0,
            status: 'IN_STOCK',
            purity: '22K (916)',
          },
        ] as any,
        total: 1,
      } as any)

      renderRoute('/manufacturing/materials')

      // Open Issue Material Form
      const openFormBtn = await screen.findByRole('button', { name: /Record Material Movement/i })
      fireEvent.click(openFormBtn)

      // Select Production Order
      const orderSelect = await screen.findByLabelText(/Production order/i)
      fireEvent.change(orderSelect, { target: { value: 'mo-autofill-1' } })

      // Verify Material Balance Summary is rendered
      expect(await screen.findByText(/Target Order Weight:/i)).toBeInTheDocument()
      expect(screen.getByText('15.500 g')).toBeInTheDocument()
      expect(screen.getByText('10.000 g')).toBeInTheDocument() // Unissued balance: 15.5 - 5.5

      // Verify Order Material is auto-populated
      const matSelect = screen.getByLabelText(/Order material/i) as HTMLSelectElement
      expect(matSelect.value).toBe('mat-gold-1')

      // Verify Job Card and Artisan display
      expect(screen.getAllByText(/Ramesh Soni/i).length).toBeGreaterThanOrEqual(1)
      expect(screen.getAllByText(/Filing & Mounting/i).length).toBeGreaterThanOrEqual(1)

      // Verify Warehouse is auto-filled to Source Vault
      const whSelect = screen.getByLabelText(/Warehouse/i) as HTMLSelectElement
      expect(whSelect.value).toBe('vault-raw-1')

      // Verify Gross Weight defaults to remaining balance (10.000g)
      const grossInput = screen.getByLabelText(/Gross weight \(g\)/i) as HTMLInputElement
      expect(Number(grossInput.value)).toBe(10)

      // Verify Fine Weight is calculated accurately: 10 * 0.916 = 9.160g
      const fineInput = screen.getByLabelText('Fine weight (g)') as HTMLInputElement
      expect(Number(fineInput.value)).toBe(9.16)
    })

    it('displays insufficient vault stock alert and blocks submission when requested weight exceeds available stock', async () => {
      const order = {
        id: 'mo-stock-check',
        orderNumber: 'MO-STOCK-01',
        status: 'APPROVED',
        quantity: 1,
        targetWeight: 20.0,
        sourceWarehouseId: 'vault-1',
        materials: [
          {
            id: 'mat-1',
            itemType: 'METAL',
            metalType: 'GOLD',
            purity: '22K (916)',
            requiredWeight: 20.0,
            issuedWeight: 0,
            description: '22K Gold',
          },
        ],
        jobCards: [],
        productionOutputs: [],
        materialTransactions: [],
      }

      api.getOrders.mockResolvedValue([order as any])
      api.getJobCards.mockResolvedValue([])
      vi.spyOn(warehouseApi, 'list').mockResolvedValue([
        { id: 'vault-1', name: 'Raw Vault', status: 'ACTIVE' },
      ] as any)
      vi.spyOn(inventoryApi, 'list').mockResolvedValue({
        items: [
          {
            id: 'inv-limited',
            sku: 'GOLD-GRAIN-SMALL',
            itemCode: 'RAW-SMALL',
            name: 'Gold Ingot',
            itemType: 'RAW_MATERIAL',
            quantity: 5,
            unit: 'GRAM',
            grossWeight: 5.0, // Only 5g available
            netWeight: 5.0,
            status: 'IN_STOCK',
            purity: '22K (916)',
          },
        ] as any,
        total: 1,
      } as any)

      renderRoute('/manufacturing/materials')

      const openFormBtn = await screen.findByRole('button', { name: /Record Material Movement/i })
      fireEvent.click(openFormBtn)

      const orderSelect = await screen.findByLabelText(/Production order/i)
      fireEvent.change(orderSelect, { target: { value: 'mo-stock-check' } })

      // Select inventory item with only 5g available while order requires 20g
      const invSelect = screen.getByLabelText(/Inventory item/i)
      fireEvent.change(invSelect, { target: { value: 'inv-limited' } })

      // Verify insufficient stock warning banner is shown
      expect(await screen.findByText(/Insufficient vault stock: You cannot issue 20.000g because only 5.000g is available/i)).toBeInTheDocument()

      // Verify submit button is disabled
      const submitBtn = screen.getByRole('button', { name: /Confirm & Issue Material/i })
      expect(submitBtn).toBeDisabled()
    })

    it('auto-fills production output form and verifies Stage 6 gating', async () => {
      const orderStage5 = {
        id: 'mo-out-stage5',
        orderNumber: 'MO-STAGE-5',
        status: 'IN_PROGRESS',
        quantity: 2,
        targetWeight: 30.0,
        productId: 'prod-necklace',
        sourceWarehouseId: 'vault-raw-1',
        targetWarehouseId: 'vault-show-1',
        jobCards: [
          { id: 'jc-open', jobCardNumber: 'JC-OPEN-1', operation: 'Stone Setting', status: 'IN_PROGRESS' },
        ],
        productionOutputs: [],
        materialTransactions: [{ id: 'tx-1', transactionType: 'PRODUCTION_ISSUE', grossWeight: 32 }],
      }

      const orderStage6 = {
        id: 'mo-out-stage6',
        orderNumber: 'MO-STAGE-6',
        status: 'IN_PROGRESS',
        quantity: 2,
        targetWeight: 30.0,
        productId: 'prod-necklace',
        sourceWarehouseId: 'vault-raw-1',
        targetWarehouseId: 'vault-show-1',
        jobCards: [
          { id: 'jc-done', jobCardNumber: 'JC-DONE-1', operation: 'Quality Inspection', status: 'COMPLETED' },
        ],
        productionOutputs: [{ id: 'out-1', quantity: 1, grossWeight: 15.0, netWeight: 15.0, qcStatus: 'APPROVED' }],
        materialTransactions: [{ id: 'tx-1', transactionType: 'PRODUCTION_ISSUE', grossWeight: 32 }],
      }

      api.getProductionOutputs.mockResolvedValue([])
      api.getOrders.mockResolvedValue([orderStage5 as any, orderStage6 as any])
      api.getJobCards.mockResolvedValue([...orderStage5.jobCards, ...orderStage6.jobCards] as any)
      vi.spyOn(productApi, 'getProducts').mockResolvedValue({
        items: [{ id: 'prod-necklace', sku: 'NECK-001', name: '22K Antique Necklace', metalType: 'GOLD', purity: '22K (916)' }] as any,
        meta: { page: 1, limit: 100, total: 1, totalPages: 1 },
      })
      vi.spyOn(warehouseApi, 'list').mockResolvedValue([
        { id: 'vault-show-1', name: 'Showroom Vault', status: 'ACTIVE' },
      ] as any)

      renderRoute('/manufacturing/outputs')

      const openFormBtn = await screen.findByRole('button', { name: /Record Finished Goods/i })
      fireEvent.click(openFormBtn)

      // Test Stage 5 Order Selection
      const orderSelect = await screen.findByLabelText(/Production order/i)
      fireEvent.change(orderSelect, { target: { value: 'mo-out-stage5' } })

      // Check Stage 6 restriction banner appears and submit is disabled
      expect(await screen.findByText(/Stage 6 Restriction:/i)).toBeInTheDocument()
      const receiveBtnStage5 = screen.getByRole('button', { name: /Receive Output & Generate Tag/i })
      expect(receiveBtnStage5).toBeDisabled()

      // Switch to Stage 6 Ready Order
      fireEvent.change(orderSelect, { target: { value: 'mo-out-stage6' } })

      // Check Stage 6 verified banner is displayed
      expect(await screen.findByText(/Stage 6 Verified: Required Job Cards completed/i)).toBeInTheDocument()

      // Verify Product is auto-selected
      const prodSelect = screen.getByLabelText('Product') as HTMLSelectElement
      expect(prodSelect.value).toBe('prod-necklace')

      // Verify Warehouse is auto-selected to target showroom warehouse
      const whSelect = screen.getByLabelText('Warehouse (Showroom Vault)') as HTMLSelectElement
      expect(whSelect.value).toBe('vault-show-1')

      // Verify suggested remaining quantity is 1 (Planned 2 - Produced 1)
      const qtyInput = screen.getByLabelText('Quantity') as HTMLInputElement
      expect(Number(qtyInput.value)).toBe(1)

      // Verify expected gross weight for remaining piece is 15.000g (30 / 2 * 1)
      const grossInput = screen.getByLabelText(/Gross weight \(g\)/i) as HTMLInputElement
      expect(Number(grossInput.value)).toBe(15)

      // Verify submit button is now enabled
      const receiveBtnStage6 = screen.getByRole('button', { name: /Receive Output & Generate Tag/i })
      expect(receiveBtnStage6).not.toBeDisabled()
    })

    it('auto-fills wastage form and recalculates fine weight and estimated recovery value', async () => {
      const order = {
        id: 'mo-waste-1',
        orderNumber: 'MO-WASTE-01',
        status: 'IN_PROGRESS',
        quantity: 1,
        targetWeight: 40.0,
        notes: 'Category: Bangle | Design: Temple Kada | Metal: GOLD 22K (916)',
        sourceWarehouseId: 'vault-scrap-store',
        materials: [],
        jobCards: [
          { id: 'jc-polish', jobCardNumber: 'JC-POL-01', operation: 'Polishing & Finishing', status: 'IN_PROGRESS' },
        ],
      }

      api.getWastageRecoveries.mockResolvedValue([])
      api.getOrders.mockResolvedValue([order as any])
      vi.spyOn(productApi, 'getProducts').mockResolvedValue({
        items: [{ id: 'scrap-gold-22k', sku: 'SCRAP-22K', name: '22K Gold Dust', metalType: 'GOLD', purity: '22K', productType: 'RAW_MATERIAL', unit: 'GRAM' }] as any,
        meta: { page: 1, limit: 100, total: 1, totalPages: 1 },
      })
      vi.spyOn(warehouseApi, 'list').mockResolvedValue([
        { id: 'vault-scrap-store', name: 'Refining Vault', status: 'ACTIVE' },
      ] as any)

      renderRoute('/manufacturing/wastage')

      const openFormBtn = await screen.findByRole('button', { name: /Record Wastage \/ Recovery/i })
      fireEvent.click(openFormBtn)

      const orderSelect = await screen.findByLabelText(/Production order/i)
      fireEvent.change(orderSelect, { target: { value: 'mo-waste-1' } })

      // Verify auto-filled Metal and Purity
      const metalInput = screen.getByLabelText('Metal type') as HTMLInputElement
      expect(metalInput.value).toBe('GOLD')
      const purityInput = screen.getByLabelText('Purity') as HTMLInputElement
      expect(purityInput.value).toBe('22K (916)')

      // Verify Destination Warehouse is auto-filled
      const whSelect = screen.getByLabelText('Destination warehouse') as HTMLSelectElement
      expect(whSelect.value).toBe('vault-scrap-store')

      // Verify Scrap Product is auto-selected
      const prodSelect = screen.getByLabelText('Scrap / metal inventory product') as HTMLSelectElement
      expect(prodSelect.value).toBe('scrap-gold-22k')

      // Change gross weight to 2.000g and verify fine weight and value update
      const grossInput = screen.getByLabelText('Wastage gross weight (g)')
      fireEvent.change(grossInput, { target: { value: '2.000' } })

      const fineInput = screen.getByLabelText('Fine weight (g)') as HTMLInputElement
      expect(Number(fineInput.value)).toBe(1.832) // 2.000 * 0.916 = 1.832g

      const estValInput = screen.getByLabelText('Estimated recovery value (₹)') as HTMLInputElement
      expect(Number(estValInput.value)).toBeGreaterThan(10000) // 1.832g * ~7870/g > ₹14,000
    })
  })

  describe('Production Orders → Issue Metal Complete Workflow', () => {
    it('navigates to Material Issue when clicking Issue Metal on a Production Order and auto-populates all details', async () => {
      const order = {
        id: 'mo-issue-nav-1',
        orderNumber: 'MO-ISSUE-001',
        status: 'APPROVED',
        priority: 'HIGH',
        quantity: 1,
        targetWeight: 18.5,
        sourceWarehouseId: 'vault-raw-1',
        materials: [
          {
            id: 'mat-gold-main',
            itemType: 'METAL',
            metalType: 'GOLD',
            purity: '22K (916)',
            requiredWeight: 18.5,
            issuedWeight: 0,
            description: '22K Yellow Gold Casting Grain',
          },
        ],
        jobCards: [
          {
            id: 'jc-issue-1',
            jobCardNumber: 'JC-ISSUE-01',
            operation: 'Filing & Mounting',
            status: 'ASSIGNED',
            karigar: { id: 'k-1', name: 'Gopal Karigar' },
          },
        ],
        materialTransactions: [],
        productionOutputs: [],
      }

      api.getOrders.mockResolvedValue([order as any])
      api.getJobCards.mockResolvedValue(order.jobCards as any)
      vi.spyOn(warehouseApi, 'list').mockResolvedValue([
        { id: 'vault-raw-1', name: 'Central Raw Vault', status: 'ACTIVE' },
      ] as any)
      vi.spyOn(inventoryApi, 'list').mockResolvedValue({
        items: [
          {
            id: 'inv-gold-grain-1',
            sku: 'RAW-GOLD-22K',
            itemCode: 'RAW-001',
            name: '22K Gold Bullion Grain',
            itemType: 'RAW_MATERIAL',
            quantity: 50,
            unit: 'GRAM',
            grossWeight: 50.0,
            netWeight: 50.0,
            status: 'IN_STOCK',
            purity: '22K (916)',
            warehouseId: 'vault-raw-1',
          },
        ] as any,
        total: 1,
      } as any)

      renderRoute('/manufacturing/orders')

      // Locate the Issue Metal button on the order card
      fireEvent.click(await screen.findByRole('button', { name: /Card Grid View/i }))
      const issueBtn = await screen.findByRole('button', { name: /Issue Metal/i })
      fireEvent.click(issueBtn)

      // Verify the Material Issue screen opens and selects the chosen order.
      const orderSelect = await screen.findByLabelText(/Production order/i) as HTMLSelectElement
      expect(orderSelect.value).toBe('mo-issue-nav-1')

      // Verify Order Material is auto-populated
      const matSelect = screen.getByLabelText(/Order material/i) as HTMLSelectElement
      expect(matSelect.value).toBe('mat-gold-main')

      // Verify Job Card and Artisan display
      expect(screen.getAllByText(/Gopal Karigar/i).length).toBeGreaterThanOrEqual(1)
      expect(screen.getAllByText(/Filing & Mounting/i).length).toBeGreaterThanOrEqual(1)

      // Verify Warehouse is auto-filled to Source Vault
      const whSelect = screen.getByLabelText(/Warehouse/i) as HTMLSelectElement
      expect(whSelect.value).toBe('vault-raw-1')

      // Verify compatible Inventory Item is auto-selected
      const invSelect = screen.getByLabelText(/Inventory item/i) as HTMLSelectElement
      await waitFor(() => expect(invSelect.value).toBe('inv-gold-grain-1'))

      // Verify Gross Weight defaults to remaining balance (18.500g)
      const grossInput = screen.getByLabelText(/Gross weight \(g\)/i) as HTMLInputElement
      expect(Number(grossInput.value)).toBe(18.5)

      // Verify Fine Weight is accurately calculated: 18.5 * 0.916 = 16.946g
      const fineInput = screen.getByLabelText('Fine weight (g)') as HTMLInputElement
      expect(Number(fineInput.value)).toBe(16.946)
    })

    it('handles multiple BOM materials, automatically selects unissued material, and dynamic switching updates fields', async () => {
      const order = {
        id: 'mo-multi-bom',
        orderNumber: 'MO-MULTI-BOM',
        status: 'IN_PROGRESS',
        quantity: 1,
        targetWeight: 28.0,
        sourceWarehouseId: 'vault-raw-1',
        materials: [
          {
            id: 'mat-1-gold',
            itemType: 'METAL',
            metalType: 'GOLD',
            purity: '22K (916)',
            requiredWeight: 20.0,
            issuedWeight: 20.0, // Fully issued!
            description: '22K Gold Base Ring',
          },
          {
            id: 'mat-2-silver',
            itemType: 'METAL',
            metalType: 'SILVER',
            purity: '925 Sterling',
            requiredWeight: 8.0,
            issuedWeight: 0, // Unissued balance: 8.0g
            description: 'Sterling Silver Embellishment',
          },
        ],
        jobCards: [
          {
            id: 'jc-multi-1',
            jobCardNumber: 'JC-MUL-01',
            operation: 'Soldering & Assembly',
            status: 'IN_PROGRESS',
            karigar: { id: 'k-2', name: 'Suresh Soni' },
          },
        ],
        materialTransactions: [
          { id: 'tx-gold', transactionType: 'PRODUCTION_ISSUE', grossWeight: 20.0, orderMaterialId: 'mat-1-gold' },
        ],
        productionOutputs: [],
      }

      api.getOrders.mockResolvedValue([order as any])
      api.getJobCards.mockResolvedValue(order.jobCards as any)
      vi.spyOn(warehouseApi, 'list').mockResolvedValue([
        { id: 'vault-raw-1', name: 'Central Raw Vault', status: 'ACTIVE' },
      ] as any)
      vi.spyOn(inventoryApi, 'list').mockResolvedValue({
        items: [
          {
            id: 'inv-gold-grain',
            sku: 'RAW-GOLD-22K',
            itemCode: 'RAW-GOLD',
            name: '22K Gold Bullion Grain',
            itemType: 'RAW_MATERIAL',
            quantity: 50,
            unit: 'GRAM',
            grossWeight: 50.0,
            status: 'IN_STOCK',
            purity: '22K (916)',
            warehouseId: 'vault-raw-1',
          },
          {
            id: 'inv-silver-wire',
            sku: 'RAW-SILVER-925',
            itemCode: 'RAW-SILV',
            name: '925 Silver Wire',
            itemType: 'RAW_MATERIAL',
            quantity: 100,
            unit: 'GRAM',
            grossWeight: 100.0,
            status: 'IN_STOCK',
            purity: '925 Sterling',
            warehouseId: 'vault-raw-1',
          },
        ] as any,
        total: 2,
      } as any)

      renderRoute('/manufacturing/materials')

      const openFormBtn = await screen.findByRole('button', { name: /Record Material Movement/i })
      fireEvent.click(openFormBtn)

      const orderSelect = await screen.findByLabelText(/Production order/i)
      fireEvent.change(orderSelect, { target: { value: 'mo-multi-bom' } })

      // Verify that Material 2 (Silver) was automatically selected because Material 1 (Gold) is fully issued
      const matSelect = screen.getByLabelText(/Order material/i) as HTMLSelectElement
      expect(matSelect.value).toBe('mat-2-silver')

      // Verify Metal type and Purity populated from Silver material
      const metalInput = screen.getByLabelText('Metal type') as HTMLInputElement
      expect(metalInput.value).toBe('SILVER')
      const purityInput = screen.getByLabelText('Purity') as HTMLInputElement
      expect(purityInput.value).toBe('925 Sterling')

      // Verify Gross Weight defaulted to Silver remaining balance (8.000g)
      const grossInput = screen.getByLabelText(/Gross weight \(g\)/i) as HTMLInputElement
      expect(Number(grossInput.value)).toBe(8)

      // Verify Silver inventory item was selected
      const invSelect = screen.getByLabelText(/Inventory item/i) as HTMLSelectElement
      expect(invSelect.value).toBe('inv-silver-wire')

      // Now switch back to Material 1 (Gold)
      fireEvent.change(matSelect, { target: { value: 'mat-1-gold' } })

      // Verify Metal and Purity updated to Gold
      expect((screen.getByLabelText('Metal type') as HTMLInputElement).value).toBe('GOLD')
      expect((screen.getByLabelText('Purity') as HTMLInputElement).value).toBe('22K (916)')

      // Verify Gold inventory item was selected
      expect((screen.getByLabelText(/Inventory item/i) as HTMLSelectElement).value).toBe('inv-gold-grain')
    })

    it('enforces stock validation and remaining requirement limits', async () => {
      const order = {
        id: 'mo-stock-limit',
        orderNumber: 'MO-LIMIT-01',
        status: 'APPROVED',
        quantity: 1,
        targetWeight: 10.0,
        sourceWarehouseId: 'vault-raw-1',
        materials: [
          {
            id: 'mat-limited',
            itemType: 'METAL',
            metalType: 'GOLD',
            purity: '22K (916)',
            requiredWeight: 10.0,
            issuedWeight: 0,
            description: '22K Gold Limited',
          },
        ],
        jobCards: [
          { id: 'jc-limit', jobCardNumber: 'JC-LIM-1', operation: 'Casting', status: 'ASSIGNED', karigar: { id: 'k-3', name: 'Anil' } },
        ],
        materialTransactions: [],
      }

      api.getOrders.mockResolvedValue([order as any])
      api.getJobCards.mockResolvedValue(order.jobCards as any)
      vi.spyOn(warehouseApi, 'list').mockResolvedValue([
        { id: 'vault-raw-1', name: 'Raw Vault', status: 'ACTIVE' },
      ] as any)
      vi.spyOn(inventoryApi, 'list').mockResolvedValue({
        items: [
          {
            id: 'inv-vault-limited',
            sku: 'GOLD-GRAIN-SMALL',
            itemCode: 'RAW-SMALL',
            name: 'Gold Ingot',
            itemType: 'RAW_MATERIAL',
            quantity: 5,
            unit: 'GRAM',
            grossWeight: 5.0, // Only 5g in vault
            status: 'IN_STOCK',
            purity: '22K (916)',
            warehouseId: 'vault-raw-1',
          },
        ] as any,
        total: 1,
      } as any)

      renderRoute('/manufacturing/materials')

      const openFormBtn = await screen.findByRole('button', { name: /Record Material Movement/i })
      fireEvent.click(openFormBtn)

      const orderSelect = await screen.findByLabelText(/Production order/i)
      fireEvent.change(orderSelect, { target: { value: 'mo-stock-limit' } })

      // Enter weight (15g) exceeding remaining requirement (10g) and vault stock (5g)
      const grossInput = screen.getByLabelText(/Gross weight \(g\)/i)
      fireEvent.change(grossInput, { target: { value: '15.000' } })

      // Verify submit button is disabled
      const submitBtn = screen.getByRole('button', { name: /Confirm & Issue Material/i })
      expect(submitBtn).toBeDisabled()

      // Verify validation warning banner appears
      await waitFor(() => {
        expect(screen.getAllByText(/Insufficient vault stock|Exceeds remaining requirement/i).length).toBeGreaterThanOrEqual(1)
      })
    })

    it('successfully submits material issue, calls manufacturingApi.issueMaterial with idempotencyKey, and refreshes records', async () => {
      const order = {
        id: 'mo-issue-success',
        orderNumber: 'MO-SUCC-001',
        status: 'APPROVED',
        quantity: 1,
        targetWeight: 10.0,
        sourceWarehouseId: 'vault-raw-1',
        materials: [
          {
            id: 'mat-succ',
            itemType: 'METAL',
            metalType: 'GOLD',
            purity: '22K (916)',
            requiredWeight: 10.0,
            issuedWeight: 0,
            description: '22K Gold Grain',
          },
        ],
        jobCards: [
          { id: 'jc-succ', jobCardNumber: 'JC-SUCC-1', operation: 'Casting', status: 'ASSIGNED', karigar: { id: 'k-4', name: 'Manish Soni' } },
        ],
        materialTransactions: [],
      }

      api.getOrders.mockResolvedValue([order as any])
      api.getJobCards.mockResolvedValue(order.jobCards as any)
      api.issueMaterial.mockResolvedValue({ id: 'tx-new-1', grossWeight: 10.0 })
      vi.spyOn(warehouseApi, 'list').mockResolvedValue([
        { id: 'vault-raw-1', name: 'Raw Vault', status: 'ACTIVE' },
      ] as any)
      vi.spyOn(inventoryApi, 'list').mockResolvedValue({
        items: [
          {
            id: 'inv-succ',
            sku: 'RAW-GOLD-22K',
            itemCode: 'RAW-SUCC',
            name: '22K Gold Bullion Grain',
            itemType: 'RAW_MATERIAL',
            quantity: 50,
            unit: 'GRAM',
            grossWeight: 50.0,
            status: 'IN_STOCK',
            purity: '22K (916)',
            warehouseId: 'vault-raw-1',
          },
        ] as any,
        total: 1,
      } as any)

      renderRoute('/manufacturing/materials')

      const openFormBtn = await screen.findByRole('button', { name: /Record Material Movement/i })
      fireEvent.click(openFormBtn)

      const orderSelect = await screen.findByLabelText(/Production order/i)
      fireEvent.change(orderSelect, { target: { value: 'mo-issue-success' } })

      // Set a valid gross weight (10.000g)
      const grossInput = screen.getByLabelText(/Gross weight \(g\)/i)
      fireEvent.change(grossInput, { target: { value: '10.000' } })

      // Click submit
      const submitBtn = screen.getByRole('button', { name: /Confirm & Issue Material/i })
      expect(submitBtn).not.toBeDisabled()
      fireEvent.click(submitBtn)

      // Verify manufacturingApi.issueMaterial was called with correct payload
      await waitFor(() => expect(api.issueMaterial).toHaveBeenCalledTimes(1))
      expect(api.issueMaterial).toHaveBeenCalledWith(
        'mo-issue-success',
        expect.objectContaining({
          idempotencyKey: expect.stringMatching(/^[0-9a-f-]{36}$/i),
          orderMaterialId: 'mat-succ',
          jobCardId: 'jc-succ',
          inventoryItemId: 'inv-succ',
          warehouseId: 'vault-raw-1',
          grossWeight: 10,
        })
      )
    })

    it('validates mandatory Initial Labour Rate per piece and renders live Estimated Total Labour Cost preview', async () => {
      api.getOrders.mockResolvedValue([])
      api.getBoms.mockResolvedValue([
        {
          id: 'bom-labour-1',
          code: 'BOM-LABOUR-1',
          name: '22K Gold Bangle BOM',
          productId: 'prod-bangle',
          targetQuantity: 1,
          expectedGrossWeight: 20.0,
          expectedNetWeight: 20.0,
          items: [],
        },
      ])
      vi.spyOn(warehouseApi, 'list').mockResolvedValue([
        { id: 'wh-vault-1', name: 'Central Bullion Store', status: 'ACTIVE', companyId: 'c1' },
      ])

      renderRoute('/manufacturing/orders')

      const newBtn = await screen.findByRole('button', { name: /New Production Order/i })
      fireEvent.click(newBtn)

      expect(await screen.findByText('Create New Production Order')).toBeInTheDocument()

      // Verify Initial Labour Rate input is rendered with required attribute
      const labourInput = screen.getByLabelText(/Initial labour rate per piece \(₹\) \*/i) as HTMLInputElement
      expect(labourInput).toBeInTheDocument()
      expect(labourInput).toHaveAttribute('type', 'number')
      expect(labourInput).toHaveAttribute('required')

      // Check default initial rate (150) with default qty 1 = ₹ 150.00
      expect(screen.getByText('Estimated Total Labour Cost:')).toBeInTheDocument()
      expect(screen.getByText('₹ 150.00')).toBeInTheDocument()

      // Change quantity to 5 and labour rate to 250 -> 5 * 250 = ₹ 1,250.00
      const qtyInput = screen.getByLabelText(/Planned Quantity \(pcs\) \*/i)
      fireEvent.change(qtyInput, { target: { value: '5' } })
      fireEvent.change(labourInput, { target: { value: '250' } })

      expect(await screen.findByText('₹ 1,250.00')).toBeInTheDocument()
    })

    it('automatically fetches compatible source vaults and populates multi-vault chips when a BOM is selected', async () => {
      api.getOrders.mockResolvedValue([])
      api.getBoms.mockResolvedValue([
        {
          id: 'bom-autofetch-1',
          code: 'BOM-AUTO-1',
          name: '22K Heritage Bangle BOM',
          productId: 'prod-bangle-1',
          targetQuantity: 1,
          expectedGrossWeight: 30.0,
          expectedNetWeight: 30.0,
          items: [
            {
              id: 'bom-item-1',
              productId: 'prod-raw-gold-22k',
              materialProductId: 'prod-raw-gold-22k',
              metalType: 'GOLD',
              purity: '22K (916)',
              quantity: 1,
              weight: 30.0,
            },
          ],
        },
      ])
      vi.spyOn(warehouseApi, 'list').mockResolvedValue([
        { id: 'wh-bullion-vault', name: 'Bullion Raw Vault', status: 'ACTIVE', companyId: 'c1' },
        { id: 'wh-workshop-vault', name: 'Foundry Workshop Vault', status: 'ACTIVE', companyId: 'c1' },
      ])
      vi.spyOn(inventoryApi, 'list').mockResolvedValue({
        items: [
          {
            id: 'inv-gold-vault-1',
            productId: 'prod-raw-gold-22k',
            name: '22K Gold Bullion Grain',
            warehouseId: 'wh-bullion-vault',
            status: 'IN_STOCK',
            grossWeight: 100.0,
            metalType: 'GOLD',
            purity: '22K (916)',
          },
        ] as any,
        total: 1,
      } as any)

      renderRoute('/manufacturing/orders')

      const newBtn = await screen.findByRole('button', { name: /New Production Order/i })
      fireEvent.click(newBtn)

      expect(await screen.findByText('Create New Production Order')).toBeInTheDocument()

      // Ensure warehouses have finished loading into dropdown
      const sourceSelect = await screen.findByLabelText(/Source Vault \(Raw Metal\) \*/i)
      expect(sourceSelect).toBeInTheDocument()

      // Select BOM
      const bomSelect = await screen.findByLabelText(/Bill of Materials \(BOM\)/i)
      fireEvent.change(bomSelect, { target: { value: 'bom-autofetch-1' } })

      // Verify auto-match banner appears
      expect(await screen.findByTestId('bom-autofetch-success')).toBeInTheDocument()
      expect(screen.getByText(/Detected 1 compatible source vault\(s\) holding required materials/i)).toBeInTheDocument()

      // Verify primary vault was auto-selected and chip appears
      expect(screen.getByText('Active Source Vaults (1):')).toBeInTheDocument()
      expect(screen.getByText('Bullion Raw Vault')).toBeInTheDocument()
    })

    it('renders fallback warning when selected BOM has no recorded stock in any raw vault', async () => {
      api.getOrders.mockResolvedValue([])
      api.getBoms.mockResolvedValue([
        {
          id: 'bom-nostock-1',
          code: 'BOM-NOSTOCK-1',
          name: 'Platinum Ring BOM',
          productId: 'prod-plat-ring',
          targetQuantity: 1,
          expectedGrossWeight: 10.0,
          expectedNetWeight: 10.0,
          items: [
            {
              id: 'bom-item-plat',
              materialProductId: 'prod-raw-plat-950',
              metalType: 'PLATINUM',
              purity: '950',
              quantity: 1,
              weight: 10.0,
            },
          ],
        },
      ])
      vi.spyOn(warehouseApi, 'list').mockResolvedValue([
        { id: 'wh-bullion-vault', name: 'Bullion Raw Vault', status: 'ACTIVE', companyId: 'c1' },
      ])
      vi.spyOn(inventoryApi, 'list').mockResolvedValue({
        items: [] as any,
        total: 0,
      } as any)

      renderRoute('/manufacturing/orders')

      const newBtn = await screen.findByRole('button', { name: /New Production Order/i })
      fireEvent.click(newBtn)

      expect(await screen.findByText('Create New Production Order')).toBeInTheDocument()

      // Select BOM without inventory stock
      const bomSelect = await screen.findByLabelText(/Bill of Materials \(BOM\)/i)
      fireEvent.change(bomSelect, { target: { value: 'bom-nostock-1' } })

      // Verify fallback alert appears
      expect(await screen.findByTestId('bom-autofetch-fallback')).toBeInTheDocument()
      expect(screen.getByText(/No raw metal vault currently holds recorded stock for this BOM's materials/i)).toBeInTheDocument()
    })
  })

  describe('Sales Order → Manufacturing Integration in Workspace', () => {
    it('displays linked Sales Order reference, Customer name, Quantity & Progress and View SO button in Table view', async () => {
      api.getOrders.mockResolvedValue([
        {
          id: 'mo-so-101',
          orderNumber: 'MO-SO-101',
          status: 'IN_PROGRESS',
          priority: 'HIGH',
          quantity: 5,
          producedQuantity: 2,
          orderType: 'CUSTOMER_ORDER',
          salesOrder: { id: 'so-101', orderNumber: 'SO-2026-001' },
          customer: { id: 'cust-101', firstName: 'Aarav', lastName: 'Shah' },
          notes: 'Category: Ring | Design: 22K Solitaire Ring',
          materials: [{ metalType: 'GOLD', purity: '22K (916)' }],
        },
      ])

      renderRoute('/manufacturing/orders')

      // Switch to Table View if not default
      const tableBtn = await screen.findByRole('button', { name: /Table View/i })
      fireEvent.click(tableBtn)

      // Verify Customer Name is shown
      expect(await screen.findByTestId('row-customer-MO-SO-101')).toHaveTextContent('Aarav Shah')

      // Verify linked Sales Order is displayed with link
      expect(screen.getByTestId('view-so-link-MO-SO-101')).toHaveTextContent('SO: SO-2026-001')

      // Verify Quantity & Progress column
      expect(screen.getByText('2/5 pcs')).toBeInTheDocument()
      expect(screen.getByText('40%')).toBeInTheDocument()

      // Verify View SO action button in row
      expect(screen.getByTestId('action-view-so-MO-SO-101')).toBeInTheDocument()

      // Verify Customer filter dropdown has customer option
      const custFilter = screen.getByTestId('order-customer-filter')
      expect(custFilter).toBeInTheDocument()
      expect(custFilter.textContent).toContain('Aarav Shah')
    })

    it('supports "From Sales Order" mode in Create Production Order form', async () => {
      api.getOrders.mockResolvedValue([])

      renderRoute('/manufacturing/orders')

      const newBtn = await screen.findByRole('button', { name: /New Production Order/i })
      fireEvent.click(newBtn)

      expect(await screen.findByText('Create New Production Order')).toBeInTheDocument()

      // Find "From Sales Order" button in mode switcher
      const fromSoBtn = screen.getByTestId('mode-from-sales-order-btn')
      expect(fromSoBtn).toBeInTheDocument()
      fireEvent.click(fromSoBtn)

      // Verify SO selector appears
      expect(await screen.findByTestId('so-selector')).toBeInTheDocument()
    })

    it('renders sticky horizontal scrollbar across Manufacturing tables (Orders, Job Cards, Dashboard)', async () => {
      api.getMetrics.mockResolvedValue({
        totalOrders: 1,
        activeOrders: 1,
        completedOrders: 0,
        totalJobCards: 1,
        inProgressJobCards: 1,
        pendingJobCards: 0,
        awaitingQcOrders: 0,
        totalFinishedQty: 0,
        totalFinishedWeight: 0,
        totalProductionCost: 0,
        totalScrapWeight: 0,
        totalRecoveredWeight: 0,
        totalRecoveredValue: 0,
        totalIssuedWeight: 10,
      })
      api.getOrders.mockResolvedValue([
        {
          id: 'ord-sticky-1',
          orderNumber: 'MO-STICKY-01',
          status: 'IN_PROGRESS',
          priority: 'HIGH',
          quantity: 5,
          producedQuantity: 1,
          targetWeight: 42.5,
          notes: 'Category: Necklace | Design: 22K Royal Antique Temple Choker',
          materials: [{ metalType: 'GOLD', purity: '22K (916)' }],
          createdAt: '2026-11-02T10:00:00Z',
        },
      ])

      const { unmount } = renderRoute('/manufacturing/orders')
      fireEvent.click(await screen.findByRole('button', { name: /Table View/i }))

      const tableRegion = await screen.findByTestId('manufacturing-table-region')
      expect(tableRegion).toHaveAttribute('role', 'region')
      const tableViewport = tableRegion.querySelector('.sticky-table-scroll') as HTMLDivElement
      expect(tableViewport).toBeInTheDocument()

      Object.defineProperties(tableViewport, {
        scrollWidth: { configurable: true, value: 1600 },
        clientWidth: { configurable: true, value: 900 },
      })
      fireEvent(window, new Event('resize'))

      const ordersScrollbar = await screen.findByLabelText('Production Orders horizontal scrollbar')
      expect(ordersScrollbar.parentElement).toHaveClass('sticky-table-root')
      expect(ordersScrollbar).toHaveStyle({ position: 'sticky', bottom: '0' })

      ordersScrollbar.scrollLeft = 210
      fireEvent.scroll(ordersScrollbar)
      expect(tableViewport.scrollLeft).toBe(210)

      // When overflowing below the viewport on initial load, it floats sticky at the viewport bottom
      Object.defineProperty(window, 'innerHeight', { configurable: true, writable: true, value: 768 })
      Object.defineProperty(window, 'innerWidth', { configurable: true, writable: true, value: 1366 })
      tableViewport.getBoundingClientRect = () => ({
        top: 340,
        bottom: 920,
        left: 240,
        right: 1140,
        width: 900,
        height: 580,
        x: 240,
        y: 340,
        toJSON: () => {},
      })
      fireEvent(window, new Event('resize'))
      await waitFor(() => {
        expect(ordersScrollbar).toHaveStyle({ position: 'fixed', bottom: '0px' })
      })

      unmount()

      // Dashboard recent orders table also uses StickyTableContainer
      renderRoute('/manufacturing/dashboard')
      expect(await screen.findByText('MO-STICKY-01')).toBeInTheDocument()
      const dashViewport = document.querySelector('.sticky-table-scroll') as HTMLDivElement
      expect(dashViewport).toBeInTheDocument()
      Object.defineProperties(dashViewport, {
        scrollWidth: { configurable: true, value: 1200 },
        clientWidth: { configurable: true, value: 700 },
      })
      fireEvent(window, new Event('resize'))
      expect(await screen.findByLabelText('Recent Production Orders horizontal scrollbar')).toBeInTheDocument()
    })
  })
})
