import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { Purchases } from './Purchases'

const { mockPurchaseApi, mockSupplierApi, mockWarehouseApi, mockBranchApi, mockToast } = vi.hoisted(() => ({
  mockPurchaseApi: {
    orders: {
      list: vi.fn(),
      create: vi.fn(),
      getById: vi.fn(),
      getItems: vi.fn(),
      update: vi.fn(),
      submit: vi.fn(),
      approve: vi.fn(),
      cancel: vi.fn(),
    },
    invoices: {
      list: vi.fn(),
      create: vi.fn(),
      getById: vi.fn(),
    },
    grn: {
      list: vi.fn(),
      create: vi.fn(),
      getById: vi.fn(),
    },
    returns: {
      list: vi.fn(),
      create: vi.fn(),
      getById: vi.fn(),
      update: vi.fn(),
      submit: vi.fn(),
      approve: vi.fn(),
      reject: vi.fn(),
      post: vi.fn(),
      complete: vi.fn(),
      cancel: vi.fn(),
      adjustCredit: vi.fn(),
      refundCredit: vi.fn(),
    },
    payments: {
      list: vi.fn(),
      create: vi.fn(),
    },
    ledger: {
      getBySupplier: vi.fn(),
      getPayableSummary: vi.fn(),
    },
    audit: {
      list: vi.fn(),
    },
  },
  mockSupplierApi: {
    list: vi.fn(),
  },
  mockWarehouseApi: {
    list: vi.fn(),
  },
  mockBranchApi: {
    getAuthorized: vi.fn(),
  },
  mockToast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn(), info: vi.fn() }),
}))

vi.mock('@/api/purchaseApi', () => ({
  purchaseApi: mockPurchaseApi,
}))

vi.mock('@/api/supplierApi', () => ({
  supplierApi: mockSupplierApi,
}))

vi.mock('@/api/warehouseApi', () => ({
  warehouseApi: mockWarehouseApi,
}))

vi.mock('@/api/branchApi', () => ({
  branchApi: mockBranchApi,
}))

vi.mock('sonner', () => ({
  toast: mockToast,
}))

const testSuppliers = [
  { id: 's-1', name: 'Manoj Jewellers Ltd', phone: '+91 98765 11111', status: 'ACTIVE', companyId: 'comp-1', createdAt: '', updatedAt: '' },
  { id: 's-2', name: 'Kundan House', phone: '+91 98765 22222', status: 'ACTIVE', companyId: 'comp-1', createdAt: '', updatedAt: '' },
]

const testWarehouses = [
  { id: 'wh-1', code: 'WH-VAULT', name: 'Main Vault (Bullion & Cast)', status: 'ACTIVE', companyId: 'comp-1' },
  { id: 'wh-2', code: 'WH-WORK', name: 'Workshop Holding Vault', status: 'ACTIVE', companyId: 'comp-1' },
]

const testInvoices = [
  {
    id: 'pi-1',
    invoiceNumber: 'PI-000001',
    supplierInvoiceNo: 'SUP-INV-2026-081',
    companyId: 'comp-1',
    supplierId: 's-1',
    invoiceDate: '2026-08-15',
    dueDate: '2026-09-15',
    status: 'PAID' as const,
    subtotalAmount: 3058252,
    discountAmount: 0,
    taxableAmount: 3058252,
    totalTaxAmount: 91748,
    totalAmount: 3150000,
    paidAmount: 3150000,
    balanceAmount: 0,
    totalGrossWeight: 45.2,
    supplier: { id: 's-1', name: 'Manoj Jewellers Ltd', phone: '+91 98765 11111', supplierType: 'MANUFACTURER' },
    items: [{ id: 'pi-it-1', quantity: 1, grossWeight: 45.2, unitPrice: 3058252, taxRate: 3.0 }],
    createdAt: '2026-08-15T10:00:00Z',
    updatedAt: '2026-08-15T10:00:00Z',
  },
]

const testOrders = [
  {
    id: 'po-1',
    poNumber: 'PO-000088',
    companyId: 'comp-1',
    supplierId: 's-1',
    orderDate: '2026-08-14',
    expectedDeliveryDate: '2026-08-25',
    status: 'ORDERED' as const,
    requestedByUserId: 'usr-1',
    currency: 'INR',
    totalGrossWeight: 350.5,
    totalNetWeight: 340.0,
    totalFineWeight: 311.44,
    subtotalAmount: 2400000,
    discountAmount: 0,
    taxableAmount: 2400000,
    totalTaxAmount: 72000,
    totalAmount: 2472000,
    supplier: { id: 's-1', name: 'Manoj Jewellers Ltd', phone: '+91 98765 11111' },
    createdAt: '2026-08-14T10:00:00Z',
    updatedAt: '2026-08-14T10:00:00Z',
  },
  {
    id: 'po-2',
    poNumber: 'PO-000089',
    companyId: 'comp-1',
    supplierId: 's-2',
    orderDate: '2026-08-16',
    expectedDeliveryDate: '2026-08-30',
    status: 'DRAFT' as const,
    requestedByUserId: 'usr-1',
    currency: 'INR',
    totalGrossWeight: 180.25,
    totalNetWeight: 175.0,
    totalFineWeight: 160.3,
    subtotalAmount: 1250000,
    discountAmount: 0,
    taxableAmount: 1250000,
    totalTaxAmount: 37500,
    totalAmount: 1287500,
    supplier: { id: 's-2', name: 'Kundan House', phone: '+91 98765 22222' },
    createdAt: '2026-08-16T10:00:00Z',
    updatedAt: '2026-08-16T10:00:00Z',
  },
]

const testGrns = [
  {
    id: 'grn-1',
    grnNumber: 'GRN-000041',
    companyId: 'comp-1',
    warehouseId: 'wh-1',
    supplierId: 's-1',
    purchaseOrderId: 'po-1',
    receiptDate: '2026-08-15',
    chalanNumber: 'CHALAN-9921',
    status: 'POSTED' as const,
    receivedByUserId: 'usr-1',
    remarks: 'Received in secure transit box. Assay verified.',
    supplier: { id: 's-1', name: 'Manoj Jewellers Ltd', phone: '+91 98765 11111', supplierType: 'MANUFACTURER' },
    warehouse: { id: 'wh-1', name: 'Main Vault (Bullion & Cast)' },
    createdAt: '2026-08-15T12:00:00Z',
    updatedAt: '2026-08-15T12:00:00Z',
    items: [{ id: 'grn-it-1', receivedQuantity: 5, receivedGrossWeight: 350.5, unitCost: 480000 }],
  },
]

const testReturns = [
  {
    id: 'pret-1',
    returnNumber: 'PR-2026-001',
    companyId: 'comp-1',
    supplierId: 's-2',
    purchaseInvoiceId: 'pi-2',
    returnDate: '2026-08-16',
    reason: 'Purity mismatch on independent assay (expected 916, tested 895)',
    status: 'COMPLETED' as const,
    totalGrossWeight: 25.5,
    totalNetWeight: 25.5,
    totalFineWeight: 23.358,
    totalAmount: 178500,
    supplier: { id: 's-2', name: 'Kundan House', phone: '+91 98765 22222' },
    createdAt: '2026-08-16T14:00:00Z',
    updatedAt: '2026-08-16T14:00:00Z',
  },
]

function renderPurchases(path = '/purchases') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/purchases" element={<Purchases />} />
      </Routes>
    </MemoryRouter>
  )
}

describe('Purchases & Procurement Module — 4 Specialized Sections & Navigation Sync', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockSupplierApi.list.mockResolvedValue(testSuppliers)
    mockWarehouseApi.list.mockResolvedValue(testWarehouses)
    mockPurchaseApi.invoices.list.mockResolvedValue(testInvoices)
    mockPurchaseApi.orders.list.mockResolvedValue(testOrders)
    mockPurchaseApi.grn.list.mockResolvedValue(testGrns)
    mockPurchaseApi.returns.list.mockResolvedValue(testReturns)
    mockPurchaseApi.payments.list.mockResolvedValue([])
    mockPurchaseApi.ledger.getBySupplier.mockResolvedValue([])
    mockPurchaseApi.ledger.getPayableSummary.mockResolvedValue({
      supplierId: 's-1',
      totalInvoiced: 0,
      totalPaid: 0,
      totalAdvance: 0,
      totalReturned: 0,
      invoiceOutstanding: 0,
      netPayableBalance: 0,
      creditBalance: 0,
      ledgerBalance: 0,
      openInvoices: [],
    })
    mockPurchaseApi.audit.list.mockResolvedValue([])
    mockPurchaseApi.orders.getById.mockImplementation(async (id: string) => testOrders.find(o => o.id === id) ?? null)
    mockPurchaseApi.invoices.getById.mockImplementation(async (id: string) => {
      const invList = await mockPurchaseApi.invoices.list()
      const found = Array.isArray(invList) ? invList.find((i: any) => i.id === id || i.invoiceNumber === id) : null
      return found ?? testInvoices.find(i => i.id === id) ?? null
    })
    mockBranchApi.getAuthorized.mockResolvedValue([{ id: 'br-1', name: 'Main Branch', code: 'MB', isDefault: true }])
  })

  afterEach(() => {
    cleanup()
  })

  it('renders all 4 inner sections on the horizontal tab bar and removes duplicate Suppliers Directory', async () => {
    renderPurchases('/purchases')

    // 4 specialized tabs
    expect(screen.getByRole('tab', { name: /Purchase Invoices/i })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: /Purchase Orders/i })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: /Goods Receipts \(GRN\)/i })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: /Purchase Returns/i })).toBeInTheDocument()

    // Confirms duplicate Suppliers Directory tab has been removed
    expect(screen.queryByRole('tab', { name: /Suppliers Directory/i })).not.toBeInTheDocument()
  })

  it('defaults to Purchase Invoices view and renders invoices table with real data', async () => {
    renderPurchases('/purchases')

    await waitFor(() => {
      expect(screen.getByText('PI-000001')).toBeInTheDocument()
      expect(screen.getByText('SUP-INV-2026-081')).toBeInTheDocument()
      expect(screen.getByRole('button', { name: /New Purchase Invoice/i })).toBeInTheDocument()
    })
  })

  it('switches to Purchase Orders view when navigating with ?tab=orders', async () => {
    renderPurchases('/purchases?tab=orders')

    await waitFor(() => {
      expect(screen.getByText('PO-000088')).toBeInTheDocument()
      expect(screen.getByText('PO-000089')).toBeInTheDocument()
      expect(screen.getByRole('button', { name: /New Purchase Order/i })).toBeInTheDocument()
      expect(screen.getByText(/350.500g/i)).toBeInTheDocument()
    })
  })

  it('switches to Goods Receipts (GRN) view when navigating with ?tab=grn', async () => {
    renderPurchases('/purchases?tab=grn')

    await waitFor(() => {
      expect(screen.getByText('GRN-000041')).toBeInTheDocument()
      expect(screen.getByText('Main Vault (Bullion & Cast)')).toBeInTheDocument()
      expect(screen.getByText('CHALAN-9921')).toBeInTheDocument()
      expect(screen.getByRole('button', { name: /New Goods Receipt \(GRN\)/i })).toBeInTheDocument()
    })
  })

  it('switches to Purchase Returns view when navigating with ?tab=returns', async () => {
    renderPurchases('/purchases?tab=returns')

    await waitFor(() => {
      expect(screen.getByText('PR-2026-001')).toBeInTheDocument()
      expect(screen.getByText(/Purity mismatch on independent assay/i)).toBeInTheDocument()
      expect(screen.getByRole('button', { name: /New Purchase Return/i })).toBeInTheDocument()
    })
  })

  it('allows clicking tabs dynamically and switching views within the component', async () => {
    renderPurchases('/purchases')

    await waitFor(() => {
      expect(screen.getByText('PI-000001')).toBeInTheDocument()
    })

    // Click Purchase Orders tab
    fireEvent.click(screen.getByRole('tab', { name: /Purchase Orders/i }))

    await waitFor(() => {
      expect(screen.getByText('PO-000088')).toBeInTheDocument()
    })

    // Click Goods Receipts tab
    fireEvent.click(screen.getByRole('tab', { name: /Goods Receipts \(GRN\)/i }))

    await waitFor(() => {
      expect(screen.getByText('GRN-000041')).toBeInTheDocument()
    })
  })

  it('opens New Purchase Order modal and submits order via API', async () => {
    mockPurchaseApi.orders.create.mockResolvedValue({
      id: 'po-new',
      poNumber: 'PO-000090',
      status: 'DRAFT',
      totalAmount: 741600,
    })

    renderPurchases('/purchases?tab=orders')

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /New Purchase Order/i })).toBeInTheDocument()
    })

    fireEvent.click(screen.getByRole('button', { name: /New Purchase Order/i }))

    expect(screen.getAllByText('Create Purchase Order').length).toBeGreaterThan(0)
    const submitBtn = screen.getByRole('button', { name: /Create Purchase Order/i })
    fireEvent.click(submitBtn)

    await waitFor(() => {
      expect(mockPurchaseApi.orders.create).toHaveBeenCalled()
    })
  })

  it('allows approving a DRAFT Purchase Order directly from the table', async () => {
    mockPurchaseApi.orders.approve.mockResolvedValue({
      ...testOrders[1],
      status: 'APPROVED',
    })

    vi.spyOn(window, 'confirm').mockReturnValue(true)

    renderPurchases('/purchases?tab=orders')

    await waitFor(() => {
      expect(screen.getByText('PO-000089')).toBeInTheDocument()
    })

    const approveBtn = screen.getByRole('button', { name: 'Approve' })
    fireEvent.click(approveBtn)

    await waitFor(() => {
      expect(mockPurchaseApi.orders.approve).toHaveBeenCalledWith('po-2', { approved: true })
    })
  })

  it('opens New Purchase Invoice modal, displays searchable Supplier combobox with canonical suppliers, and records invoice', async () => {
    mockPurchaseApi.invoices.create.mockResolvedValue({
      id: 'pi-new',
      invoiceNumber: 'PI-000004',
      status: 'APPROVED',
      totalAmount: 1802500,
    })

    renderPurchases('/purchases')

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /New Purchase Invoice/i })).toBeInTheDocument()
    })

    fireEvent.click(screen.getByRole('button', { name: /New Purchase Invoice/i }))

    expect(screen.getByRole('heading', { name: /New Purchase Invoice/i })).toBeInTheDocument()
    expect(screen.getByTestId('selected-supplier-card')).toBeInTheDocument()

    // Submitting the invoice
    const recordBtn = screen.getByRole('button', { name: /Record Invoice/i })
    fireEvent.click(recordBtn)

    await waitFor(() => {
      expect(mockPurchaseApi.invoices.create).toHaveBeenCalledWith(
        expect.objectContaining({
          supplierId: expect.any(String),
          items: expect.arrayContaining([
            expect.objectContaining({
              description: '22K Hallmarked Gold Chains',
              quantity: 5,
              unitPrice: 350000,
            }),
          ]),
        })
      )
    })
  })

  it('merges database suppliers with canonical suppliers when only 1 DB supplier exists (State Trading Corporation)', async () => {
    // Simulating user database returning only State Trading Corporation (STC)
    mockSupplierApi.list.mockResolvedValueOnce([
      { id: 'db-stc-1', name: 'State Trading Corporation (STC)', phone: '+91 11 2331 3000', status: 'ACTIVE', companyId: 'comp-1' }
    ])

    renderPurchases('/purchases')

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /New Purchase Invoice/i })).toBeInTheDocument()
    })

    fireEvent.click(screen.getByRole('button', { name: /New Purchase Invoice/i }))

    // Click Change to open supplier search
    const changeBtn = screen.getByTestId('change-supplier-btn')
    fireEvent.click(changeBtn)

    // The search input should be open
    const searchInput = screen.getByTestId('supplier-search-input')
    expect(searchInput).toBeInTheDocument()

    // Even though DB returned only 1 supplier, canonical suppliers must be merged so options include Manoj, Kundan, etc.
    expect(screen.getByTestId('supplier-option-db-stc-1')).toBeInTheDocument()
    expect(screen.getByTestId('supplier-option-s-1')).toBeInTheDocument()
    expect(screen.getByTestId('supplier-option-s-2')).toBeInTheDocument()

    // Filter by typing 'Kundan'
    fireEvent.change(searchInput, { target: { value: 'Kundan' } })
    expect(screen.getByTestId('supplier-option-s-2')).toBeInTheDocument()
    expect(screen.queryByTestId('supplier-option-db-stc-1')).not.toBeInTheDocument()

    // Select Kundan House
    fireEvent.click(screen.getByTestId('supplier-option-s-2'))

    // Supplier card should now display Kundan House
    await waitFor(() => {
      expect(screen.getByTestId('selected-supplier-card')).toHaveTextContent(/Kundan House/i)
    })
  })

  it('allows registering a new supplier on-the-fly via quick-add modal and automatically selects it', async () => {
    renderPurchases('/purchases')

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /New Purchase Invoice/i })).toBeInTheDocument()
    })

    fireEvent.click(screen.getByRole('button', { name: /New Purchase Invoice/i }))

    // Click Quick Add New Supplier
    const quickAddBtn = screen.getByTestId('quick-add-supplier-btn')
    fireEvent.click(quickAddBtn)

    expect(screen.getByText('Register New Supplier')).toBeInTheDocument()

    // Fill form
    fireEvent.change(screen.getByPlaceholderText(/Shree Balaji Bullion Traders/i), {
      target: { value: 'Royal Diamond Importers' }
    })
    fireEvent.change(screen.getByPlaceholderText(/\+91 98765 43210/i), {
      target: { value: '+91 98111 22233' }
    })

    // Submit quick add
    fireEvent.click(screen.getByRole('button', { name: /Register & Select/i }))

    // Modal closes and newly created supplier is selected
    await waitFor(() => {
      expect(screen.queryByText('Register New Supplier')).not.toBeInTheDocument()
      expect(screen.getByTestId('selected-supplier-card')).toHaveTextContent(/Royal Diamond Importers/i)
    })
  })

  it('loads default GST rate (3%) and dynamically recalculates when user selects 5% or 0%', async () => {
    renderPurchases('/purchases')

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /New Purchase Invoice/i })).toBeInTheDocument()
    })

    fireEvent.click(screen.getByRole('button', { name: /New Purchase Invoice/i }))

    // Default item: 5 qty * ₹3,50,000 = ₹17,50,000
    // Check initial subtotal, 3% GST (₹52,500), and Grand Total (₹18,02,500)
    await waitFor(() => {
      expect(screen.getByTestId('invoice-subtotal')).toHaveTextContent(/17,50,000/i)
      expect(screen.getByTestId('invoice-gst-amount')).toHaveTextContent(/52,500/i)
      expect(screen.getByTestId('invoice-grand-total')).toHaveTextContent(/18,02,500/i)
    })

    // Change GST Rate to 5%
    const rateSelect = screen.getByTestId('invoice-gst-rate-select')
    fireEvent.change(rateSelect, { target: { value: '5' } })

    // Verify recalculation: GST = ₹87,500, Grand Total = ₹18,37,500
    await waitFor(() => {
      expect(screen.getByTestId('invoice-gst-amount')).toHaveTextContent(/87,500/i)
      expect(screen.getByTestId('invoice-grand-total')).toHaveTextContent(/18,37,500/i)
      expect(screen.getByTestId('invoice-cgst')).toHaveTextContent(/43,750/i)
      expect(screen.getByTestId('invoice-sgst')).toHaveTextContent(/43,750/i)
    })

    // Change GST Rate to 0% (Tax-Exempt)
    fireEvent.change(rateSelect, { target: { value: '0' } })

    // Verify recalculation: GST = ₹0, Grand Total = ₹17,50,000
    await waitFor(() => {
      expect(screen.getByTestId('invoice-gst-amount')).toHaveTextContent(/₹0/i)
      expect(screen.getByTestId('invoice-grand-total')).toHaveTextContent(/17,50,000/i)
    })
  })

  it('supports custom editable GST rate input and inter-state IGST calculation', async () => {
    renderPurchases('/purchases')

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /New Purchase Invoice/i })).toBeInTheDocument()
    })

    fireEvent.click(screen.getByRole('button', { name: /New Purchase Invoice/i }))

    // Toggle to Inter-State (IGST)
    const typeSelect = screen.getByTestId('invoice-tax-type-select')
    fireEvent.change(typeSelect, { target: { value: 'INTER_STATE' } })

    // Type a custom GST rate, e.g. 18%
    const rateInput = screen.getByTestId('invoice-gst-rate-input')
    fireEvent.change(rateInput, { target: { value: '18' } })

    // Subtotal ₹17,50,000 * 18% = ₹3,15,000 IGST, Grand Total = ₹20,65,000
    await waitFor(() => {
      expect(screen.getByTestId('invoice-igst')).toHaveTextContent(/3,15,000/i)
      expect(screen.getByTestId('invoice-gst-amount')).toHaveTextContent(/3,15,000/i)
      expect(screen.getByTestId('invoice-grand-total')).toHaveTextContent(/20,65,000/i)
      expect(screen.queryByTestId('invoice-cgst')).not.toBeInTheDocument()
    })

    // Submit invoice and verify API call receives updated taxRate and isInterState
    fireEvent.click(screen.getByRole('button', { name: /Record Invoice/i }))

    await waitFor(() => {
      expect(mockPurchaseApi.invoices.create).toHaveBeenCalledWith(
        expect.objectContaining({
          taxRate: 18,
          isInterState: true,
        })
      )
    })
  })

  it('allows configuring GST rate in Purchase Order modal and calculates totals dynamically', async () => {
    renderPurchases('/purchases?tab=orders')

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /New Purchase Order/i })).toBeInTheDocument()
    })

    fireEvent.click(screen.getByRole('button', { name: /New Purchase Order/i }))

    // Default PO Item: unitRate 720000
    await waitFor(() => {
      expect(screen.getByTestId('order-subtotal')).toHaveTextContent(/7,20,000/i)
      expect(screen.getByTestId('order-gst-amount')).toHaveTextContent(/21,600/i)
      expect(screen.getByTestId('order-grand-total')).toHaveTextContent(/7,41,600/i)
    })

    // Change PO GST to 5%
    const rateSelect = screen.getByTestId('order-gst-rate-select')
    fireEvent.change(rateSelect, { target: { value: '5' } })

    // 7,20,000 * 5% = 36,000, Total = 7,56,000
    await waitFor(() => {
      expect(screen.getByTestId('order-gst-amount')).toHaveTextContent(/36,000/i)
      expect(screen.getByTestId('order-grand-total')).toHaveTextContent(/7,56,000/i)
    })
  })

  it('locks supplier to the original Purchase Invoice and prevents manual supplier editing', async () => {
    renderPurchases('/purchases?tab=returns')

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /New Purchase Return/i })).toBeInTheDocument()
    })

    fireEvent.click(screen.getByRole('button', { name: /New Purchase Return/i }))

    // Initial state: No transaction selected, shows empty prompt
    await waitFor(() => {
      expect(screen.getByTestId('locked-supplier-empty')).toHaveTextContent(/Select an original purchase invoice or GRN/i)
      expect(screen.getByTestId('create-return-submit-btn')).toBeDisabled()
    })

    // Select original invoice 'pi-1'
    const invoiceSelect = screen.getByTestId('return-invoice-select')
    fireEvent.change(invoiceSelect, { target: { value: 'pi-1' } })

    // Verify supplier card is auto-fetched, displayed, and locked
    await waitFor(() => {
      expect(screen.getByTestId('locked-supplier-card')).toBeInTheDocument()
      expect(screen.getByTestId('locked-supplier-name')).toHaveTextContent('Manoj Jewellers Ltd')
      expect(screen.getByTestId('locked-supplier-category')).toHaveTextContent(/Manufacturer/i)
      expect(screen.getByTestId('locked-supplier-phone')).toHaveTextContent('+91 98765 11111')
      expect(screen.getByTestId('locked-invoice-ref')).toHaveTextContent('PI-000001')
      expect(screen.getByTestId('locked-supplier-indicator')).toHaveTextContent('Original Supplier')
    })

    // Verify Change button and Add New Supplier button are completely absent
    expect(screen.queryByRole('button', { name: /Change/i })).not.toBeInTheDocument()
    expect(screen.queryByTestId('quick-add-supplier-btn')).not.toBeInTheDocument()
  })

  it('locks supplier to the original Goods Receipt (GRN) when GRN is selected', async () => {
    renderPurchases('/purchases?tab=returns')

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /New Purchase Return/i })).toBeInTheDocument()
    })

    fireEvent.click(screen.getByRole('button', { name: /New Purchase Return/i }))

    // Switch source type to GRN
    fireEvent.click(screen.getByTestId('source-type-grn-btn'))

    // Select original GRN 'grn-1'
    const grnSelect = screen.getByTestId('return-grn-select')
    fireEvent.change(grnSelect, { target: { value: 'grn-1' } })

    // Verify supplier card is auto-fetched with GRN reference
    await waitFor(() => {
      expect(screen.getByTestId('locked-supplier-card')).toBeInTheDocument()
      expect(screen.getByTestId('locked-supplier-name')).toHaveTextContent('Manoj Jewellers Ltd')
      expect(screen.getByTestId('locked-grn-ref')).toHaveTextContent('GRN-000041')
      expect(screen.getByTestId('locked-supplier-indicator')).toHaveTextContent('Original Supplier')
    })
  })

  it('prevents return exceeding original weight and recalculates debit note value', async () => {
    renderPurchases('/purchases?tab=returns')

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /New Purchase Return/i })).toBeInTheDocument()
    })

    fireEvent.click(screen.getByRole('button', { name: /New Purchase Return/i }))

    // Select invoice with 45.2g received weight
    const invoiceSelect = screen.getByTestId('return-invoice-select')
    fireEvent.change(invoiceSelect, { target: { value: 'pi-1' } })

    await waitFor(() => {
      expect(screen.getByTestId('locked-supplier-card')).toBeInTheDocument()
    })

    // Exceed weight (e.g. 50g)
    const weightInput = screen.getByTestId('return-weight-input')
    fireEvent.change(weightInput, { target: { value: '50' } })

    await waitFor(() => {
      expect(screen.getByTestId('weight-exceeded-warning')).toHaveTextContent(/Exceeds original received weight/i)
      expect(screen.getByTestId('create-return-submit-btn')).toBeDisabled()
    })

    // Set valid weight (e.g. 20g)
    fireEvent.change(weightInput, { target: { value: '20' } })

    await waitFor(() => {
      expect(screen.queryByTestId('weight-exceeded-warning')).not.toBeInTheDocument()
      expect(screen.getByTestId('create-return-submit-btn')).not.toBeDisabled()
    })

    // Fill return reason
    fireEvent.change(screen.getByTestId('return-reason-input'), {
      target: { value: 'Purity mismatch on independent assay test' },
    })

    // Submit return
    fireEvent.click(screen.getByTestId('create-return-submit-btn'))

    await waitFor(() => {
      expect(mockPurchaseApi.returns.create).toHaveBeenCalledWith(
        expect.objectContaining({
          purchaseInvoiceId: 'pi-1',
          supplierId: 's-1',
          reason: 'Purity mismatch on independent assay test',
          items: expect.arrayContaining([
            expect.objectContaining({
              quantity: 1,
              grossWeight: 20,
            }),
          ]),
        })
      )
    })
  })

  it('opens pre-linked Goods Receipt modal from Receive (GRN) action on Purchase Order and posts linked GRN', async () => {
    const orderedPoWithItems = {
      ...testOrders[0],
      items: [
        {
          id: 'poi-100',
          purchaseOrderId: 'po-1',
          productId: 'prod-gold-22k',
          description: '22K Bullion Bar',
          itemType: 'GOLD_BULLION',
          purity: '22K (916)',
          grossWeight: 100,
          netWeight: 100,
          fineWeight: 91.6,
          stoneWeight: 0,
          quantity: 1,
          receivedQuantity: 0,
          receivedGrossWeight: 0,
          unit: 'PIECE',
          unitRate: 700000,
          metalRate: 7000,
          makingCharge: 0,
          taxRate: 3,
          totalAmount: 721000,
          status: 'PENDING',
        },
      ],
    }
    mockPurchaseApi.orders.list.mockResolvedValue([orderedPoWithItems])
    mockPurchaseApi.grn.create.mockResolvedValue({ id: 'grn-new', grnNumber: 'GRN-000099' })

    renderPurchases('/purchases?tab=orders')

    await waitFor(() => {
      expect(screen.getByText('PO-000088')).toBeInTheDocument()
    })

    fireEvent.click(screen.getByRole('button', { name: /Receive \(GRN\)/i }))

    await waitFor(() => {
      expect(screen.getByRole('dialog', { name: /New Goods Receipt \(GRN\)/i })).toBeInTheDocument()
    })

    const poSelect = await screen.findByTestId('grn-po-select')
    await waitFor(() => {
      expect((poSelect as HTMLSelectElement).value).toBe('po-1')
    })

    fireEvent.click(screen.getByRole('button', { name: /Post Goods Receipt/i }))

    await waitFor(() => {
      expect(mockPurchaseApi.grn.create).toHaveBeenCalledWith(
        expect.objectContaining({
          purchaseOrderId: 'po-1',
          supplierId: 's-1',
          items: expect.arrayContaining([
            expect.objectContaining({
              poItemId: 'poi-100',
              productId: 'prod-gold-22k',
              name: '22K Bullion Bar',
              receivedGrossWeight: 100,
            }),
          ]),
        }),
      )
    })
  })

  it('links a GRN inside New Purchase Invoice without duplicating stock and submits goodsReceiptId', async () => {
    const grnWithFullItem = {
      ...testGrns[0],
      items: [
        {
          id: 'grn-it-1',
          goodsReceiptId: 'grn-1',
          poItemId: 'poi-100',
          productId: 'prod-gold-22k',
          name: '22K Gold Grain',
          itemType: 'GOLD_BULLION',
          purity: '22K (916)',
          receivedQuantity: 1,
          receivedGrossWeight: 100,
          receivedNetWeight: 100,
          receivedFineWeight: 91.6,
          receivedStoneWeight: 0,
          rejectionQuantity: 0,
          unit: 'PIECE',
          unitCost: 700000,
          totalCost: 700000,
          status: 'ACCEPTED' as const,
        },
      ],
    }
    mockPurchaseApi.grn.list.mockResolvedValue([grnWithFullItem])
    mockPurchaseApi.invoices.create.mockResolvedValue({ id: 'pi-grn-1', invoiceNumber: 'PI-000099' })

    renderPurchases('/purchases')

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /New Purchase Invoice/i })).toBeInTheDocument()
    })
    fireEvent.click(screen.getByRole('button', { name: /New Purchase Invoice/i }))

    const grnSelect = await screen.findByTestId('invoice-grn-select')
    fireEvent.change(grnSelect, { target: { value: 'grn-1' } })

    expect(screen.getByTestId('grn-linked-banner')).toHaveTextContent(/will NOT be duplicated/i)

    fireEvent.click(screen.getByRole('button', { name: /Record Invoice/i }))

    await waitFor(() => {
      expect(mockPurchaseApi.invoices.create).toHaveBeenCalledWith(
        expect.objectContaining({
          goodsReceiptId: 'grn-1',
          purchaseOrderId: 'po-1',
          items: expect.arrayContaining([
            expect.objectContaining({
              grnItemId: 'grn-it-1',
              poItemId: 'poi-100',
              description: '22K Gold Grain',
            }),
          ]),
        }),
      )
    })
  })

  it('records supplier payment against an unpaid Purchase Invoice', async () => {
    const unpaidInvoice = {
      ...testInvoices[0],
      id: 'pi-unpaid',
      invoiceNumber: 'PI-000077',
      status: 'APPROVED' as const,
      paidAmount: 0,
      balanceAmount: 500000,
    }
    mockPurchaseApi.invoices.list.mockResolvedValue([unpaidInvoice])
    mockPurchaseApi.payments.create.mockResolvedValue({
      id: 'pay-1',
      paymentNumber: 'PAY-000001',
    })

    renderPurchases('/purchases')

    await waitFor(() => {
      expect(screen.getByText('PI-000077')).toBeInTheDocument()
    })

    fireEvent.click(screen.getByTestId('record-payment-pi-unpaid'))
    expect(screen.getByRole('dialog', { name: /Record Supplier Payment/i })).toBeInTheDocument()

    fireEvent.change(screen.getByTestId('payment-ref-input'), {
      target: { value: 'UTR-AXIS-7788' },
    })
    fireEvent.click(screen.getByTestId('submit-payment-btn'))

    await waitFor(() => {
      expect(mockPurchaseApi.payments.create).toHaveBeenCalledWith(
        expect.objectContaining({
          supplierId: 's-1',
          purchaseInvoiceId: 'pi-unpaid',
          amount: 500000,
          referenceNo: 'UTR-AXIS-7788',
        }),
      )
    })
  })

  it('renders Supplier Payments as 5th tab and validates SPLIT payment breakdown in SupplierPaymentModal', async () => {
    const unpaidInvoice = {
      ...testInvoices[0],
      id: 'pi-unpaid-2',
      invoiceNumber: 'PI-000088',
      status: 'UNPAID' as const,
      totalAmount: 500000,
      paidAmount: 0,
      balanceAmount: 500000,
    }
    mockPurchaseApi.invoices.list.mockResolvedValue([unpaidInvoice])
    mockPurchaseApi.payments.list.mockResolvedValue([])
    mockPurchaseApi.payments.create.mockResolvedValue({ id: 'pay-split-1', paymentNumber: 'PAY-000002' })

    renderPurchases('/purchases?tab=payments')

    await waitFor(() => {
      expect(screen.getByRole('tab', { name: /Supplier Payments/i })).toBeInTheDocument()
      expect(screen.getByTestId('quick-pay-pi-unpaid-2')).toBeInTheDocument()
    })

    fireEvent.click(screen.getByTestId('quick-pay-pi-unpaid-2'))
    expect(screen.getByRole('dialog', { name: /Record Supplier Payment/i })).toBeInTheDocument()

    // Switch to SPLIT mode
    fireEvent.change(screen.getByTestId('payment-mode-select'), { target: { value: 'SPLIT' } })
    expect(screen.getByTestId('split-payment-builder')).toBeInTheDocument()

    // Mismatched split sum (200k + 100k != 500k) -> blocked client-side
    fireEvent.change(screen.getByTestId('split-line-amount-0'), { target: { value: '200000' } })
    fireEvent.change(screen.getByTestId('split-line-amount-1'), { target: { value: '100000' } })
    fireEvent.click(screen.getByTestId('submit-payment-btn'))

    await waitFor(() => {
      expect(mockToast.error).toHaveBeenCalledWith(expect.stringMatching(/Split payment lines/i))
    })
    expect(mockPurchaseApi.payments.create).not.toHaveBeenCalled()

    // Match exact total (200k + 300k = 500k)
    fireEvent.change(screen.getByTestId('split-line-amount-1'), { target: { value: '300000' } })
    fireEvent.click(screen.getByTestId('submit-payment-btn'))

    await waitFor(() => {
      expect(mockPurchaseApi.payments.create).toHaveBeenCalledWith(
        expect.objectContaining({
          supplierId: 's-1',
          purchaseInvoiceId: 'pi-unpaid-2',
          paymentMode: 'SPLIT',
          amount: 500000,
          splitLines: expect.arrayContaining([
            expect.objectContaining({ paymentMode: 'BANK_TRANSFER', amount: 200000 }),
            expect.objectContaining({ paymentMode: 'UPI', amount: 300000 }),
          ]),
        })
      )
    })
  })

  it('prominently displays Outstanding Balance breakdown and handles ₹0 balance with No Outstanding Invoices banner and Advance Payment toggle', async () => {
    mockPurchaseApi.ledger.getPayableSummary.mockResolvedValue({
      supplierId: 's-1',
      totalInvoiced: 0,
      totalPaid: 0,
      totalAdvance: 0,
      totalReturned: 0,
      invoiceOutstanding: 0,
      netPayableBalance: 0,
      creditBalance: 0,
      ledgerBalance: 0,
      openInvoices: [],
    })
    mockPurchaseApi.payments.list.mockResolvedValue([])
    mockPurchaseApi.payments.create.mockResolvedValue({
      id: 'pay-adv-test',
      paymentNumber: 'PAY-ADV-001',
    })

    renderPurchases('/purchases?tab=payments')

    await waitFor(() => {
      expect(screen.getByRole('tab', { name: /Supplier Payments/i })).toBeInTheDocument()
    })

    // Click Record Supplier Payment button
    const recordBtn = screen.getByRole('button', { name: /Record Supplier Payment/i })
    fireEvent.click(recordBtn)

    await waitFor(() => {
      expect(screen.getByRole('dialog', { name: /Record Supplier Payment/i })).toBeInTheDocument()
    })

    // 1. Verify prominent Outstanding Balance display card and metrics
    const balanceCard = screen.getByTestId('supplier-balance-card')
    expect(balanceCard).toBeInTheDocument()
    expect(screen.getByTestId('total-invoiced-amount')).toHaveTextContent(/₹0/)
    expect(screen.getByTestId('already-paid-amount')).toHaveTextContent(/₹0/)
    expect(screen.getByTestId('outstanding-balance-amount')).toHaveTextContent(/₹0/)

    // 2. Verify "No Outstanding Invoices" banner appears when balance is ₹0
    expect(screen.getByTestId('no-outstanding-invoices-banner')).toBeInTheDocument()
    expect(screen.getByTestId('no-outstanding-invoices-banner')).toHaveTextContent(/No Outstanding Invoices/i)

    // 3. Verify submit button is disabled for invoice settlement when balance is ₹0
    expect(screen.getByTestId('submit-payment-btn')).toBeDisabled()

    // 4. Click Switch to Supplier Advance Payment
    fireEvent.click(screen.getByTestId('switch-to-advance-btn'))

    // 5. Verify Advance Payment notice is displayed and submit is ready
    expect(screen.getByTestId('advance-payment-notice')).toBeInTheDocument()
    expect(screen.getByTestId('payment-type-advance')).toHaveTextContent(/Supplier Advance Payment/i)

    // 6. Enter advance payment details
    fireEvent.change(screen.getByTestId('payment-amount-input'), { target: { value: '50000' } })
    fireEvent.change(screen.getByTestId('payment-account-input'), { target: { value: 'HDFC Current - 9912' } })
    fireEvent.change(screen.getByTestId('payment-ref-input'), { target: { value: 'ADV-UTR-1001' } })

    expect(screen.getByTestId('submit-payment-btn')).toBeEnabled()
    fireEvent.click(screen.getByTestId('submit-payment-btn'))

    await waitFor(() => {
      expect(mockPurchaseApi.payments.create).toHaveBeenCalledWith(
        expect.objectContaining({
          supplierId: 's-1',
          isAdvance: true,
          amount: 50000,
          accountName: 'HDFC Current - 9912',
          referenceNo: 'ADV-UTR-1001',
        })
      )
    })
  })

  it('prominently displays invoice balance metrics, supports Pay Full quick button, and warns on overpayment in settlement mode', async () => {
    const unpaidInvoice = {
      ...testInvoices[0],
      id: 'pi-metrics-test',
      invoiceNumber: 'PI-METRICS-001',
      totalAmount: 100000,
      paidAmount: 40000,
      balanceAmount: 60000,
      supplierId: 's-1',
    }
    mockPurchaseApi.invoices.list.mockResolvedValue([unpaidInvoice])
    mockPurchaseApi.invoices.getById.mockResolvedValue(unpaidInvoice)
    mockPurchaseApi.ledger.getPayableSummary.mockResolvedValue({
      supplierId: 's-1',
      totalInvoiced: 100000,
      totalPaid: 40000,
      totalAdvance: 0,
      totalReturned: 0,
      invoiceOutstanding: 60000,
      netPayableBalance: 60000,
      creditBalance: 0,
      ledgerBalance: 60000,
      openInvoices: [unpaidInvoice],
    })
    mockPurchaseApi.payments.create.mockResolvedValue({
      id: 'pay-settle-1',
      paymentNumber: 'PAY-SETTLE-001',
    })

    renderPurchases('/purchases')

    await waitFor(() => {
      expect(screen.getByTestId('record-payment-pi-metrics-test')).toBeInTheDocument()
    })

    fireEvent.click(screen.getByTestId('record-payment-pi-metrics-test'))

    await waitFor(() => {
      expect(screen.getByRole('dialog', { name: /Record Supplier Payment/i })).toBeInTheDocument()
    })

    // 1. Verify prominent balance card displays correct invoice metrics
    expect(screen.getByTestId('total-invoiced-amount')).toHaveTextContent(/₹1,00,000/)
    expect(screen.getByTestId('already-paid-amount')).toHaveTextContent(/₹40,000/)
    expect(screen.getByTestId('outstanding-balance-amount')).toHaveTextContent(/₹60,000/)

    // 2. Verify Pay Full button
    const payFullBtn = screen.getByTestId('pay-full-balance-btn')
    expect(payFullBtn).toBeInTheDocument()
    fireEvent.click(payFullBtn)
    expect(screen.getByTestId('payment-amount-input')).toHaveValue(60000)

    // 3. Test overpayment in settlement mode triggers warning banner and disables submit
    fireEvent.change(screen.getByTestId('payment-amount-input'), { target: { value: '85000' } })
    expect(screen.getByTestId('settlement-overpayment-warning')).toBeInTheDocument()
    expect(screen.getByTestId('settlement-overpayment-warning')).toHaveTextContent(/exceeds outstanding balance/i)
    expect(screen.getByTestId('submit-payment-btn')).toBeDisabled()

    // 4. Reset to valid settlement amount (60,000)
    fireEvent.change(screen.getByTestId('payment-amount-input'), { target: { value: '60000' } })
    expect(screen.queryByTestId('settlement-overpayment-warning')).not.toBeInTheDocument()
    expect(screen.getByTestId('submit-payment-btn')).toBeEnabled()

    fireEvent.change(screen.getByTestId('payment-ref-input'), { target: { value: 'UTR-FULL-99' } })
    fireEvent.click(screen.getByTestId('submit-payment-btn'))

    await waitFor(() => {
      expect(mockPurchaseApi.payments.create).toHaveBeenCalledWith(
        expect.objectContaining({
          supplierId: 's-1',
          purchaseInvoiceId: 'pi-metrics-test',
          amount: 60000,
          referenceNo: 'UTR-FULL-99',
        })
      )
    })
  })

  it('calculates PO subtotal as Qty * Unit Rate, auto-updates purity on metal change, and supports Draft, Edit, and Cancel PO flows', async () => {
    mockPurchaseApi.orders.create.mockResolvedValue({
      id: 'po-draft-new',
      poNumber: 'PO-000095',
      status: 'DRAFT',
      totalAmount: 309000,
    })
    mockPurchaseApi.orders.update.mockResolvedValue({ ...testOrders[1], totalAmount: 1300000 })
    mockPurchaseApi.orders.cancel.mockResolvedValue({ ...testOrders[1], status: 'CANCELLED' })

    renderPurchases('/purchases?tab=orders')

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /New Purchase Order/i })).toBeInTheDocument()
      expect(screen.getByTestId('edit-po-po-2')).toBeInTheDocument()
    })

    // 1. Create Draft PO: Qty 3 * Unit Rate 100,000 = Subtotal ₹3,00,000 + metal SILVER -> purity 999 Silver
    fireEvent.click(screen.getByRole('button', { name: /New Purchase Order/i }))
    fireEvent.change(screen.getByTestId('po-item-qty-0'), { target: { value: '3' } })
    fireEvent.change(screen.getByTestId('po-item-rate-0'), { target: { value: '100000' } })
    expect(screen.getByTestId('order-subtotal')).toHaveTextContent('3,00,000')

    fireEvent.change(screen.getByTestId('po-item-metal-0'), { target: { value: 'SILVER' } })
    expect((screen.getByTestId('po-item-purity-0') as HTMLSelectElement).value).toBe('999 Silver')

    fireEvent.click(screen.getByTestId('po-save-draft-btn'))
    await waitFor(() => {
      expect(mockPurchaseApi.orders.create).toHaveBeenCalledWith(
        expect.objectContaining({
          saveAsDraft: true,
          status: 'DRAFT',
          items: expect.arrayContaining([
            expect.objectContaining({
              metalType: 'SILVER',
              purity: '999 Silver',
              quantity: 3,
              unitRate: 100000,
            }),
          ]),
        })
      )
    })

    // 2. Edit Draft PO po-2
    fireEvent.click(screen.getByTestId('edit-po-po-2'))
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Save Changes/i })).toBeInTheDocument()
    })
    fireEvent.click(screen.getByRole('button', { name: /Save Changes/i }))
    await waitFor(() => {
      expect(mockPurchaseApi.orders.update).toHaveBeenCalledWith('po-2', expect.any(Object))
    })

    // 3. Cancel Draft PO po-2
    fireEvent.click(screen.getByTestId('cancel-po-po-2'))
    fireEvent.change(screen.getByTestId('cancel-po-reason-input'), {
      target: { value: 'Vendor delayed shipment indefinitely' },
    })
    fireEvent.click(screen.getByTestId('confirm-cancel-po-btn'))
    await waitFor(() => {
      expect(mockPurchaseApi.orders.cancel).toHaveBeenCalledWith('po-2', {
        reason: 'Vendor delayed shipment indefinitely',
      })
    })
  })

  it('submits GRN with Damaged Qty, Damaged Reason, and Rejected Qty segregation', async () => {
    mockPurchaseApi.grn.create.mockResolvedValue({
      id: 'grn-dmg-1',
      grnNumber: 'GRN-000099',
      status: 'POSTED',
    })

    renderPurchases('/purchases?tab=grn')

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /New Goods Receipt \(GRN\)/i })).toBeInTheDocument()
    })

    fireEvent.click(screen.getByRole('button', { name: /New Goods Receipt \(GRN\)/i }))
    fireEvent.change(screen.getByPlaceholderText('Item name / purity description'), {
      target: { value: '22K Kundan Choker Set' },
    })
    fireEvent.change(screen.getByLabelText('GRN item 1 received qty'), { target: { value: '5' } })
    fireEvent.change(screen.getByPlaceholderText('Gross Wt (g)'), { target: { value: '125' } })
    fireEvent.change(screen.getByLabelText('GRN item 1 rejected qty'), { target: { value: '1' } })
    fireEvent.change(screen.getByTestId('grn-damaged-qty-0'), { target: { value: '1' } })
    fireEvent.change(screen.getByTestId('grn-damaged-reason-0'), { target: { value: 'Bent clasp in transit' } })

    expect(screen.getByText(/3 pcs Accepted \(Rejected\/Damaged Segregated\)/i)).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /Post Goods Receipt/i }))

    await waitFor(() => {
      expect(mockPurchaseApi.grn.create).toHaveBeenCalledWith(
        expect.objectContaining({
          items: expect.arrayContaining([
            expect.objectContaining({
              name: '22K Kundan Choker Set',
              receivedQuantity: 5,
              acceptedQuantity: 3,
              rejectionQuantity: 1,
              damagedQuantity: 1,
              damagedReason: 'Bent clasp in transit',
            }),
          ]),
        })
      )
    })
  })

  it('submits item-level Purchase Return with per-unit unitCost & GST and approves DRAFT return', async () => {
    const draftReturn = {
      ...testReturns[0],
      id: 'pret-draft-1',
      returnNumber: 'PR-2026-099',
      status: 'DRAFT' as const,
    }
    const multiUnitInvoice = {
      ...testInvoices[0],
      id: 'pi-multi-1',
      invoiceNumber: 'PI-000999',
      totalAmount: 206000,
      items: [
        {
          id: 'pi-it-multi',
          description: '22K Temple Bangle',
          quantity: 2,
          grossWeight: 50,
          unitPrice: 100000,
          taxRate: 3.0,
        },
      ],
    }
    mockPurchaseApi.returns.list.mockResolvedValue([draftReturn])
    mockPurchaseApi.returns.approve.mockResolvedValue({ ...draftReturn, status: 'COMPLETED' })
    mockPurchaseApi.returns.create.mockResolvedValue({ id: 'ret-new', returnNumber: 'PR-2026-100' })
    mockPurchaseApi.invoices.list.mockResolvedValue([multiUnitInvoice])

    renderPurchases('/purchases?tab=returns')

    await waitFor(() => {
      expect(screen.getByTestId('approve-return-pret-draft-1')).toBeInTheDocument()
    })

    // 1. Approve & Post DRAFT return
    fireEvent.click(screen.getByTestId('approve-return-pret-draft-1'))
    await waitFor(() => {
      expect(mockPurchaseApi.returns.approve).toHaveBeenCalledWith('pret-draft-1')
    })

    // 2. Open New Purchase Return & submit partial qty (1 of 2 pcs -> unitCost 100,000 + 3% GST = 1,03,000)
    fireEvent.click(screen.getByRole('button', { name: /New Purchase Return/i }))
    await waitFor(() => {
      expect(screen.getByTestId('return-invoice-select')).toHaveTextContent('PI-000999')
    })
    fireEvent.change(screen.getByTestId('return-invoice-select'), { target: { value: 'pi-multi-1' } })

    await waitFor(() => {
      expect(screen.getByTestId('return-line-qty-0')).toBeInTheDocument()
    })

    fireEvent.change(screen.getByTestId('return-line-qty-0'), { target: { value: '1' } })
    expect(screen.getByTestId('return-total-debit-display')).toHaveTextContent('1,03,000')

    fireEvent.click(screen.getByTestId('create-return-submit-btn'))

    await waitFor(() => {
      expect(mockPurchaseApi.returns.create).toHaveBeenCalledWith(
        expect.objectContaining({
          purchaseInvoiceId: 'pi-multi-1',
          supplierId: 's-1',
          items: expect.arrayContaining([
            expect.objectContaining({
              invoiceItemId: 'pi-it-multi',
              quantity: 1,
              unitCost: 100000,
              taxRate: 3.0,
            }),
          ]),
        })
      )
    })
  })

  it('always shows Purchase Order select in New GRN modal including listed orders and allows switching POs', async () => {
    mockPurchaseApi.orders.list.mockResolvedValue([
      {
        id: 'po-test-1',
        poNumber: 'PO-000088',
        supplierId: 's-1',
        supplier: { id: 's-1', name: 'Manoj Jewellers Ltd' },
        status: 'ORDERED',
        totalGrossWeight: 350.5,
        items: [{ id: 'poi-1', description: '22K Gold Casting Grain & Bars', itemType: 'GOLD_BULLION', purity: '22K (916)', grossWeight: 350.5, quantity: 1, unitCost: 2400000 }],
      },
      {
        id: 'po-test-2',
        poNumber: 'PO-000089',
        supplierId: 's-2',
        supplier: { id: 's-2', name: 'Kundan House' },
        status: 'APPROVED',
        totalGrossWeight: 180.25,
        items: [{ id: 'poi-2', description: '22K Heritage Kundan Necklace Set', itemType: 'FINISHED_JEWELLERY', purity: '22K (916)', grossWeight: 180.25, quantity: 2, unitCost: 625000 }],
      },
    ])

    renderPurchases('/purchases?tab=grn')

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /New Goods Receipt \(GRN\)/i })).toBeInTheDocument()
    })

    fireEvent.click(screen.getByRole('button', { name: /New Goods Receipt \(GRN\)/i }))

    const poSelect = (await screen.findByTestId('grn-po-select')) as HTMLSelectElement
    await waitFor(() => {
      expect(poSelect).toHaveTextContent('PO-000088')
      expect(poSelect).toHaveTextContent('PO-000089')
    })

    fireEvent.change(poSelect, { target: { value: 'po-test-2' } })

    expect(poSelect.value).toBe('po-test-2')
    expect((screen.getByTestId('supplier-native-select') as HTMLSelectElement).value).toBe('s-2')
    expect((screen.getByPlaceholderText('Item name / purity description') as HTMLInputElement).value).toBe('22K Heritage Kundan Necklace Set')
  })

  it('auto-selects the clicked Purchase Order when Receive (GRN) is clicked from Purchase Orders list', async () => {
    const secondPo = {
      ...testOrders[0],
      id: 'po-2',
      poNumber: 'PO-000089',
      supplierId: 's-2',
      status: 'APPROVED' as const,
      supplier: { id: 's-2', name: 'Kundan House', phone: '+91 98765 22222' },
      items: [
        {
          id: 'poi-200',
          purchaseOrderId: 'po-2',
          description: '22K Kundan Bridal Necklace',
          itemType: 'FINISHED_JEWELLERY',
          purity: '22K (916)',
          grossWeight: 180.25,
          netWeight: 175.0,
          fineWeight: 160.3,
          stoneWeight: 5.25,
          quantity: 1,
          receivedQuantity: 0,
          receivedGrossWeight: 0,
          unit: 'PIECE',
          unitRate: 1250000,
          metalRate: 7142.85,
          makingCharge: 0,
          taxRate: 3,
          totalAmount: 1287500,
          status: 'PENDING',
        },
      ],
    }
    mockPurchaseApi.orders.list.mockResolvedValue([testOrders[0], secondPo])

    renderPurchases('/purchases?tab=orders')

    await waitFor(() => {
      expect(screen.getByText('PO-000089')).toBeInTheDocument()
    })

    const receiveButtons = screen.getAllByRole('button', { name: /Receive \(GRN\)/i })
    fireEvent.click(receiveButtons[1])

    const poSelect = (await screen.findByTestId('grn-po-select')) as HTMLSelectElement
    await waitFor(() => {
      expect(poSelect.value).toBe('po-2')
      expect((screen.getByTestId('supplier-native-select') as HTMLSelectElement).value).toBe('s-2')
      expect((screen.getByPlaceholderText('Item name / purity description') as HTMLInputElement).value).toBe('22K Kundan Bridal Necklace')
    })
  })

  it('renders GRN detail table inside horizontal scroll container without clipping QC badge', async () => {
    renderPurchases('/purchases?tab=grn')

    await waitFor(() => {
      expect(screen.getByText('GRN-000041')).toBeInTheDocument()
    })

    fireEvent.click(screen.getByRole('button', { name: /View Items/i }))

    const dialog = await screen.findByRole('dialog', { name: /Goods Receipt — GRN-000041/i })
    expect(dialog).toBeInTheDocument()
    expect(screen.getByText('ACCEPTED')).toBeInTheDocument()
  })

  it('calculates exact ₹14,75,000 return (never ₹15,19,250), excludes cancelled invoices, and supports Save Draft with dispatch metadata', async () => {
    const invoice1475 = {
      id: 'pi-1475',
      invoiceNumber: 'PI-001475',
      supplierInvoiceNo: 'SUP-1475',
      companyId: 'comp-1',
      supplierId: 's-2',
      invoiceDate: '2026-08-18',
      dueDate: '2026-09-18',
      status: 'UNPAID' as const,
      subtotalAmount: 1432039,
      discountAmount: 0,
      taxableAmount: 1432039,
      totalTaxAmount: 42961,
      taxRate: 3,
      isInterState: false,
      totalAmount: 1475000,
      paidAmount: 0,
      balanceAmount: 1475000,
      totalGrossWeight: 210.2,
      supplier: { id: 's-2', name: 'Kundan House', phone: '+91 98765 22222', supplierType: 'WHOLESALER' },
      items: [
        {
          id: 'pi-it-1475',
          description: '22K Heritage Polki Set',
          hsnCode: '7113',
          quantity: 15,
          unit: 'PIECE',
          grossWeight: 210.2,
          netWeight: 210.2,
          fineWeight: 192.543,
          unitPrice: 95469.27,
          taxableAmount: 1432039,
          taxRate: 3,
          taxAmount: 42961,
          totalAmount: 1475000,
        },
      ],
      createdAt: '2026-08-18T10:00:00Z',
      updatedAt: '2026-08-18T10:00:00Z',
    }
    const cancelledInv = {
      ...invoice1475,
      id: 'pi-canc',
      invoiceNumber: 'PI-CANCELLED-99',
      status: 'CANCELLED' as const,
    }
    mockPurchaseApi.invoices.list.mockResolvedValue([invoice1475, cancelledInv])
    mockPurchaseApi.returns.list.mockResolvedValue([])
    mockPurchaseApi.returns.create.mockResolvedValue({
      id: 'pret-draft-new',
      returnNumber: 'PR-2026-NEW',
      companyId: 'comp-1',
      supplierId: 's-2',
      purchaseInvoiceId: 'pi-1475',
      returnDate: '2026-08-19',
      reason: 'Polki setting mismatch',
      status: 'DRAFT',
      totalGrossWeight: 210.2,
      totalAmount: 1475000,
      createdAt: '2026-08-19T10:00:00Z',
      updatedAt: '2026-08-19T10:00:00Z',
    })

    renderPurchases('/purchases?tab=returns')

    const newBtn = await screen.findByRole('button', { name: /New Purchase Return/i })
    fireEvent.click(newBtn)

    const invSelect = (await screen.findByTestId('return-invoice-select')) as HTMLSelectElement
    expect(invSelect).toHaveTextContent('PI-001475')
    expect(invSelect).not.toHaveTextContent('PI-CANCELLED-99')

    fireEvent.change(invSelect, { target: { value: 'pi-1475' } })

    await waitFor(() => {
      expect(screen.getByTestId('return-tx-summary-card')).toBeInTheDocument()
      expect(screen.getByTestId('return-total-debit-display')).toHaveTextContent('₹14,75,000')
    })
    expect(screen.getByTestId('return-total-debit-display')).not.toHaveTextContent('15,19,250')
    expect(screen.getByTestId('return-gst-breakdown')).toHaveTextContent('CGST')
    expect(screen.getByTestId('return-gst-breakdown')).toHaveTextContent('SGST')

    fireEvent.change(screen.getByTestId('return-reason-input'), { target: { value: 'Polki setting mismatch' } })
    fireEvent.change(screen.getByTestId('return-courier-input'), { target: { value: 'Sequel Secure' } })
    fireEvent.change(screen.getByTestId('return-gatepass-input'), { target: { value: 'GP-2026-77' } })

    fireEvent.click(screen.getByTestId('save-return-draft-btn'))

    await waitFor(() => {
      expect(mockPurchaseApi.returns.create).toHaveBeenCalledWith(
        expect.objectContaining({
          purchaseInvoiceId: 'pi-1475',
          supplierId: 's-2',
          status: 'DRAFT',
          courierName: 'Sequel Secure',
          gatePassNo: 'GP-2026-77',
          items: expect.arrayContaining([
            expect.objectContaining({
              invoiceItemId: 'pi-it-1475',
              quantity: 15,
            }),
          ]),
        })
      )
    })
  })

  it('renders workflow controls (Approve Only / Reject) for SUBMITTED return and Print DN + Credit Adjustment for POSTED return', async () => {
    const submittedRet = {
      ...testReturns[0],
      id: 'pret-sub-1',
      returnNumber: 'PR-SUB-001',
      status: 'SUBMITTED' as const,
      subtotalAmount: 100000,
      totalTaxAmount: 3000,
      cgstAmount: 1500,
      sgstAmount: 1500,
      igstAmount: 0,
      taxRate: 3,
      totalAmount: 103000,
    }
    const postedCreditRet = {
      ...testReturns[0],
      id: 'pret-post-1',
      returnNumber: 'PR-POST-001',
      debitNoteNumber: 'DN-000099',
      status: 'POSTED' as const,
      subtotalAmount: 100000,
      totalTaxAmount: 3000,
      totalAmount: 103000,
      supplierCreditAmount: 103000,
      adjustedAmount: 0,
      refundedAmount: 0,
    }
    mockPurchaseApi.returns.list.mockResolvedValue([submittedRet, postedCreditRet])
    mockPurchaseApi.returns.approve.mockResolvedValue({ ...submittedRet, status: 'APPROVED' })

    renderPurchases('/purchases?tab=returns')

    await waitFor(() => {
      expect(screen.getByText('PR-SUB-001')).toBeInTheDocument()
      expect(screen.getByText('PR-POST-001')).toBeInTheDocument()
    })

    // Click row / details for PR-SUB-001
    fireEvent.click(screen.getByText('PR-SUB-001'))

    const approveOnlyBtn = await screen.findByTestId('return-detail-approve-only-btn')
    expect(screen.getByTestId('return-detail-reject-btn')).toBeInTheDocument()
    fireEvent.click(approveOnlyBtn)

    await waitFor(() => {
      expect(mockPurchaseApi.returns.approve).toHaveBeenCalledWith('pret-sub-1', { postImmediately: false })
    })

    // Open PR-POST-001 detail modal to verify Print Debit Note, Complete & Credit controls
    fireEvent.click(screen.getByText('PR-POST-001'))
    await waitFor(() => {
      expect(screen.getByTestId('return-detail-print-dn-btn')).toBeInTheDocument()
      expect(screen.getByTestId('return-detail-complete-btn')).toBeInTheDocument()
      expect(screen.getByTestId('return-detail-adjust-credit-btn')).toBeInTheDocument()
      expect(screen.getByTestId('return-detail-refund-credit-btn')).toBeInTheDocument()
    })
  })

  it('PO item searchable dropdown fetches items, filters by search, displays remaining counts, auto-populates fields, validates over-receipt, and locks duplicate submit', async () => {
    const multiItemPo = {
      ...testOrders[0],
      id: 'po-multi-1',
      poNumber: 'PO-MULTI-001',
      status: 'PARTIALLY_RECEIVED' as const,
      items: [
        {
          id: 'po-it-neck',
          purchaseOrderId: 'po-multi-1',
          productId: 'prod-1',
          description: '22K Kundan Bridal Necklace',
          itemType: 'FINISHED_JEWELLERY',
          metalType: 'GOLD',
          purity: '22K (916)',
          grossWeight: 100,
          netWeight: 95,
          fineWeight: 87.02,
          stoneWeight: 5,
          quantity: 5,
          unit: 'PIECE',
          unitRate: 150000,
          metalRate: 7000,
          makingCharge: 1200,
          taxRate: 3,
          totalAmount: 772500,
          receivedQuantity: 2,
          receivedGrossWeight: 40,
          alreadyReceivedQuantity: 2,
          alreadyReceivedGrossWeight: 40,
          remainingQuantity: 3,
          remainingGrossWeight: 60,
          status: 'PARTIAL',
        },
        {
          id: 'po-it-coins',
          purchaseOrderId: 'po-multi-1',
          productId: 'prod-2',
          description: '24K Sovereign Gold Bar',
          itemType: 'GOLD_BULLION',
          metalType: 'GOLD',
          purity: '24K (999)',
          grossWeight: 50,
          netWeight: 50,
          fineWeight: 49.95,
          stoneWeight: 0,
          quantity: 5,
          unit: 'PIECE',
          unitRate: 75000,
          metalRate: 7500,
          makingCharge: 0,
          taxRate: 3,
          totalAmount: 386250,
          receivedQuantity: 0,
          receivedGrossWeight: 0,
          alreadyReceivedQuantity: 0,
          alreadyReceivedGrossWeight: 0,
          remainingQuantity: 5,
          remainingGrossWeight: 50,
          status: 'PENDING',
        },
      ],
    }

    mockPurchaseApi.orders.list.mockResolvedValue([multiItemPo])
    mockPurchaseApi.orders.getItems.mockResolvedValue(multiItemPo.items)
    mockPurchaseApi.grn.list.mockResolvedValue([])
    mockPurchaseApi.grn.create.mockImplementation(
      () => new Promise(resolve => setTimeout(() => resolve({ id: 'grn-multi-ok', grnNumber: 'GRN-MULTI-1' }), 30)),
    )

    renderPurchases('/purchases?tab=grn')

    fireEvent.click(await screen.findByRole('button', { name: /New Goods Receipt/i }))

    const poSelect = await screen.findByTestId('grn-po-select')
    await waitFor(() => {
      expect(poSelect).toHaveTextContent('PO-MULTI-001')
    })
    fireEvent.change(poSelect, { target: { value: 'po-multi-1' } })

    await waitFor(() => {
      expect(mockPurchaseApi.orders.getItems).toHaveBeenCalledWith('po-multi-1')
    })

    // Searchable PO item dropdown rendered on lines 0 and 1 with required metadata
    const select0 = (await screen.findByTestId('grn-po-item-select-0')) as HTMLSelectElement
    expect(select0).toHaveTextContent('22K Kundan Bridal Necklace (Finished Jewellery) — Ordered: 5 | Ord Wt: 100.000g | Already Recv: 2 | Remaining: 3')
    expect(select0).toHaveTextContent('24K Sovereign Gold Bar (Gold Bullion) — Ordered: 5 | Ord Wt: 50.000g | Already Recv: 0 | Remaining: 5')

    // Search box filters the PO item options on line 0 (while keeping selected option visible)
    const search0 = screen.getByTestId('grn-po-item-search-0')
    fireEvent.change(search0, { target: { value: 'Sovereign' } })
    expect(select0).toHaveTextContent('24K Sovereign Gold Bar')

    // Auto-populated description, purity, and purchase rate on line 0
    expect(screen.getByDisplayValue('22K Kundan Bridal Necklace')).toHaveAttribute('readonly')
    expect(screen.getByLabelText('GRN item 1 unit cost')).toHaveValue(150000)
    expect(screen.getByLabelText('GRN item 1 received qty')).toHaveValue(3)

    // Attempt over-receipt above remaining qty (3 -> 4) -> displays validation warning and blocks submit
    fireEvent.change(screen.getByLabelText('GRN item 1 received qty'), { target: { value: '4' } })
    expect(await screen.findByTestId('grn-validation-error')).toHaveTextContent(
      /Received quantity \(4\) exceeds remaining receivable quantity \(3\)/,
    )

    fireEvent.click(screen.getByRole('button', { name: /Post Goods Receipt/i }))
    expect(mockPurchaseApi.grn.create).not.toHaveBeenCalled()

    // Correct back to 3 accepted/received (2 accepted + 1 rejected) and submit; rapid double click only invokes API once
    fireEvent.change(screen.getByLabelText('GRN item 1 received qty'), { target: { value: '3' } })
    fireEvent.change(screen.getByLabelText('GRN item 1 rejected qty'), { target: { value: '1' } })
    fireEvent.change(screen.getByLabelText('GRN item 1 rejection reason'), { target: { value: 'Enamel chip' } })

    const submitBtn = screen.getByRole('button', { name: /Post Goods Receipt/i })
    fireEvent.click(submitBtn)
    fireEvent.click(submitBtn)

    await waitFor(() => {
      expect(mockPurchaseApi.grn.create).toHaveBeenCalledTimes(1)
    })

    expect(mockPurchaseApi.grn.create).toHaveBeenCalledWith(
      expect.objectContaining({
        purchaseOrderId: 'po-multi-1',
        items: expect.arrayContaining([
          expect.objectContaining({
            poItemId: 'po-it-neck',
            receivedQuantity: 3,
            acceptedQuantity: 2,
            rejectionQuantity: 1,
            rejectionReason: 'Enamel chip',
          }),
          expect.objectContaining({
            poItemId: 'po-it-coins',
            receivedQuantity: 5,
            acceptedQuantity: 5,
          }),
        ]),
      }),
    )
  })

  it('supports Metal (Platinum / Diamond) & Stock Category (Loose / Ready-Made) selectors in New Purchase Invoice modal and submits operational fields', async () => {
    mockPurchaseApi.invoices.create.mockResolvedValue({
      id: 'pi-op-1',
      invoiceNumber: 'PI-000099',
      status: 'APPROVED',
      totalAmount: 100250,
    })

    renderPurchases('/purchases')

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /New Purchase Invoice/i })).toBeInTheDocument()
    })

    fireEvent.click(screen.getByRole('button', { name: /New Purchase Invoice/i }))

    // Switch item 1 to Diamond + Loose Stock
    fireEvent.change(screen.getByLabelText('Item 1 metal'), { target: { value: 'DIAMOND' } })
    fireEvent.change(screen.getByLabelText('Item 1 stock category'), { target: { value: 'LOOSE' } })
    fireEvent.change(screen.getByLabelText('Item 1 diamond carat'), { target: { value: '1.75' } })
    fireEvent.change(screen.getByLabelText('Item 1 shape'), { target: { value: 'Oval' } })
    fireEvent.change(screen.getByLabelText('Item 1 cert no'), { target: { value: 'IGI-UI-991' } })

    const recordBtn = screen.getByRole('button', { name: /Record Invoice/i })
    fireEvent.click(recordBtn)

    await waitFor(() => {
      expect(mockPurchaseApi.invoices.create).toHaveBeenCalledWith(
        expect.objectContaining({
          items: expect.arrayContaining([
            expect.objectContaining({
              metalType: 'DIAMOND',
              stockCategory: 'LOOSE',
              itemType: 'DIAMONDS',
              diamondCarat: 1.75,
              shape: 'Oval',
              certificateNumber: 'IGI-UI-991',
            }),
          ]),
        }),
      )
    })
  })

  it('displays error banner and blocks payment submission when invoice is not found in database (e.g. pi-2)', async () => {
    const staleInvoice = {
      ...testInvoices[0],
      id: 'pi-2',
      invoiceNumber: 'PI-000002',
      status: 'APPROVED' as const,
      balanceAmount: 675000,
    }
    mockPurchaseApi.invoices.list.mockResolvedValue([staleInvoice])
    mockPurchaseApi.invoices.getById.mockRejectedValue(new Error("Purchase invoice 'pi-2' not found."))

    renderPurchases('/purchases')

    await waitFor(() => {
      expect(screen.getByTestId('record-payment-pi-2')).toBeInTheDocument()
    })

    fireEvent.click(screen.getByTestId('record-payment-pi-2'))

    await waitFor(() => {
      expect(screen.getByTestId('payment-invoice-error')).toBeInTheDocument()
      expect(screen.getByTestId('payment-invoice-error')).toHaveTextContent(/Purchase invoice 'pi-2' not found/i)
      expect(screen.getByTestId('submit-payment-btn')).toBeDisabled()
    })
  })

  it('renders empty state when no invoices exist in database without showing mock invoices', async () => {
    mockPurchaseApi.invoices.list.mockResolvedValue([])

    renderPurchases('/purchases')

    await waitFor(() => {
      expect(screen.getByText(/No purchase invoices match your filter/i)).toBeInTheDocument()
    })

    // Must never contain mock invoices such as PI-000002 or pi-2
    expect(screen.queryByText('PI-000002')).not.toBeInTheDocument()
    expect(screen.queryByTestId('record-payment-pi-2')).not.toBeInTheDocument()
  })

  it('supports 3 Purchase Workflow options in New Purchase Order modal: Option 1 PO -> GRN -> Invoice', async () => {
    mockPurchaseApi.orders.create.mockResolvedValue({
      id: 'po-wf-1',
      poNumber: 'PO-2026-WF1',
      status: 'PENDING_APPROVAL',
      workflow: 'PO_GRN_INVOICE',
      targetWarehouseId: 'wh-1',
    })

    renderPurchases('/purchases?tab=orders')

    await waitFor(() => {
      expect(screen.getByTestId('new-po-button')).toBeInTheDocument()
    })

    fireEvent.click(screen.getByTestId('new-po-button'))

    // Verify all 3 workflow options are visible
    expect(screen.getByTestId('purchase-workflow-select')).toBeInTheDocument()
    expect(screen.getByTestId('workflow-opt-po-grn-invoice')).toBeInTheDocument()
    expect(screen.getByTestId('workflow-opt-direct-invoice')).toBeInTheDocument()
    expect(screen.getByTestId('workflow-opt-invoice-linked-grn')).toBeInTheDocument()

    // Default workflow is PO_GRN_INVOICE
    expect(screen.getByTestId('purchase-workflow-select')).toHaveValue('PO_GRN_INVOICE')
    expect(screen.getByTestId('po-target-warehouse-select')).toBeInTheDocument()
    expect(screen.getByTestId('submit-po-btn')).toBeInTheDocument()

    // Select warehouse
    fireEvent.change(screen.getByTestId('po-target-warehouse-select'), { target: { value: 'wh-1' } })

    // Submit PO
    fireEvent.click(screen.getByTestId('submit-po-btn'))

    await waitFor(() => {
      expect(mockPurchaseApi.orders.create).toHaveBeenCalledWith(
        expect.objectContaining({
          workflow: 'PO_GRN_INVOICE',
          targetWarehouseId: 'wh-1',
        })
      )
    })
  })

  it('supports Option 2: Direct Purchase Invoice (Without GRN) with target warehouse stock intake', async () => {
    mockPurchaseApi.invoices.create.mockResolvedValue({
      id: 'inv-direct-1',
      invoiceNumber: 'PINV-DIRECT-001',
      directPurchase: true,
      workflow: 'DIRECT_INVOICE',
      warehouseId: 'wh-1',
    })

    renderPurchases('/purchases?tab=orders')

    await waitFor(() => {
      expect(screen.getByTestId('new-po-button')).toBeInTheDocument()
    })

    fireEvent.click(screen.getByTestId('new-po-button'))

    await waitFor(() => {
      expect(screen.getByTestId('workflow-opt-direct-invoice')).toBeInTheDocument()
    })

    // Switch to Direct Purchase Invoice
    fireEvent.click(screen.getByTestId('workflow-opt-direct-invoice'))

    await waitFor(() => {
      expect(screen.getByTestId('purchase-workflow-select')).toHaveValue('DIRECT_INVOICE')
    })
    expect(screen.getByText(/Direct Purchase Invoice:/i)).toBeInTheDocument()
    expect(screen.getByTestId('direct-target-warehouse-select')).toBeInTheDocument()
    expect(screen.getByTestId('direct-supplier-invoice-no')).toBeInTheDocument()
    expect(screen.getByTestId('submit-direct-invoice-btn')).toBeInTheDocument()

    // Fill in required fields
    fireEvent.change(screen.getByTestId('direct-target-warehouse-select'), { target: { value: 'wh-1' } })
    fireEvent.change(screen.getByTestId('direct-supplier-invoice-no'), { target: { value: 'SUP-INV-8877' } })

    // Submit Direct Invoice
    fireEvent.click(screen.getByTestId('submit-direct-invoice-btn'))

    await waitFor(() => {
      expect(mockPurchaseApi.invoices.create).toHaveBeenCalledWith(
        expect.objectContaining({
          directPurchase: true,
          workflow: 'DIRECT_INVOICE',
          targetWarehouseId: 'wh-1',
          supplierInvoiceNo: 'SUP-INV-8877',
        })
      )
    })
  })

  it('supports Option 3: Purchase Invoice Linked to GRN with auto-populated received items', async () => {
    mockPurchaseApi.grn.list.mockResolvedValue([
      {
        id: 'grn-link-101',
        grnNumber: 'GRN-2026-101',
        supplierId: 'sup-1',
        warehouseId: 'wh-1',
        chalanNumber: 'DC-9922',
        supplier: { id: 'sup-1', name: 'Zaveri & Co Bullion' },
        items: [
          {
            id: 'grn-it-1',
            name: '24K Gold Bar',
            receivedQuantity: 2,
            acceptedQuantity: 2,
            unitCost: 750000,
            receivedGrossWeight: 100,
            metalType: 'GOLD',
            purity: '24K (999)',
          },
        ],
      },
    ])

    mockPurchaseApi.invoices.create.mockResolvedValue({
      id: 'inv-linked-1',
      invoiceNumber: 'PINV-LINKED-001',
      goodsReceiptId: 'grn-link-101',
      directPurchase: false,
      workflow: 'INVOICE_LINKED_GRN',
    })

    renderPurchases('/purchases?tab=orders')

    await waitFor(() => {
      expect(screen.getByTestId('new-po-button')).toBeInTheDocument()
    })

    fireEvent.click(screen.getByTestId('new-po-button'))

    await waitFor(() => {
      expect(screen.getByTestId('workflow-opt-invoice-linked-grn')).toBeInTheDocument()
    })

    // Switch to Invoice Linked to GRN
    fireEvent.click(screen.getByTestId('workflow-opt-invoice-linked-grn'))

    await waitFor(() => {
      expect(screen.getByTestId('purchase-workflow-select')).toHaveValue('INVOICE_LINKED_GRN')
    })
    expect(screen.getByText(/Purchase Invoice Linked to GRN:/i)).toBeInTheDocument()
    expect(screen.getByTestId('linked-grn-select')).toBeInTheDocument()

    await waitFor(() => {
      expect(screen.getByTestId('linked-grn-select')).toHaveValue('grn-link-101')
    })

    // Supplier invoice number is pre-filled from chalan or can be modified
    expect(screen.getByTestId('linked-supplier-invoice-no')).toHaveValue('DC-9922')
    expect(screen.getByTestId('submit-linked-invoice-btn')).toBeInTheDocument()

    // Submit linked invoice
    fireEvent.click(screen.getByTestId('submit-linked-invoice-btn'))

    await waitFor(() => {
      expect(mockPurchaseApi.invoices.create).toHaveBeenCalledWith(
        expect.objectContaining({
          goodsReceiptId: 'grn-link-101',
          directPurchase: false,
          workflow: 'INVOICE_LINKED_GRN',
          supplierInvoiceNo: 'DC-9922',
        })
      )
    })
  })

  it('renders empty state when no purchase returns exist in database without showing mock returns (e.g. pret-2)', async () => {
    mockPurchaseApi.returns.list.mockResolvedValue([])

    renderPurchases('/purchases?tab=returns')

    await waitFor(() => {
      expect(screen.getByText(/No purchase returns match your filter/i)).toBeInTheDocument()
    })

    // Must never contain mock returns such as PR-2026-002 or pret-2
    expect(screen.queryByText('PR-2026-002')).not.toBeInTheDocument()
    expect(screen.queryByTestId('post-return-pret-2')).not.toBeInTheDocument()
  })

  it('supports 3 Purchase Workflow options in New Purchase Invoice modal: renders selector, cards, and allows switching between all 3 workflows', async () => {
    renderPurchases('/purchases')

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /New Purchase Invoice/i })).toBeInTheDocument()
    })

    fireEvent.click(screen.getByRole('button', { name: /New Purchase Invoice/i }))

    // 1. Selector and all 3 workflow options are visible
    expect(screen.getByTestId('invoice-workflow-select')).toBeInTheDocument()
    expect(screen.getByTestId('workflow-opt-invoice-grn')).toBeInTheDocument()
    expect(screen.getByTestId('workflow-opt-direct-invoice')).toBeInTheDocument()
    expect(screen.getByTestId('workflow-opt-invoice-po')).toBeInTheDocument()

    // Default workflow is INVOICE_LINKED_GRN
    expect(screen.getByTestId('invoice-workflow-select')).toHaveValue('INVOICE_LINKED_GRN')
    expect(screen.getByTestId('invoice-grn-select')).toBeInTheDocument()
    expect(screen.queryByTestId('direct-invoice-banner')).not.toBeInTheDocument()
    expect(screen.queryByTestId('invoice-po-select')).not.toBeInTheDocument()

    // 2. Switch to Option 2: Direct Purchase Invoice
    fireEvent.click(screen.getByTestId('workflow-opt-direct-invoice'))
    expect(screen.getByTestId('invoice-workflow-select')).toHaveValue('DIRECT_INVOICE')
    expect(screen.getByTestId('direct-invoice-banner')).toBeInTheDocument()
    expect(screen.getByTestId('invoice-warehouse-select')).toBeInTheDocument()
    expect(screen.queryByTestId('invoice-grn-select')).not.toBeInTheDocument()
    expect(screen.queryByTestId('invoice-po-select')).not.toBeInTheDocument()

    // 3. Switch to Option 3: Purchase Invoice from Purchase Order
    fireEvent.click(screen.getByTestId('workflow-opt-invoice-po'))
    expect(screen.getByTestId('invoice-workflow-select')).toHaveValue('PO_GRN_INVOICE')
    expect(screen.getByTestId('invoice-po-select')).toBeInTheDocument()
    expect(screen.queryByTestId('invoice-grn-select')).not.toBeInTheDocument()
    expect(screen.queryByTestId('direct-invoice-banner')).not.toBeInTheDocument()

    // 4. Switch back to Option 1 via select dropdown
    fireEvent.change(screen.getByTestId('invoice-workflow-select'), { target: { value: 'INVOICE_LINKED_GRN' } })
    expect(screen.getByTestId('invoice-workflow-select')).toHaveValue('INVOICE_LINKED_GRN')
    expect(screen.getByTestId('invoice-grn-select')).toBeInTheDocument()
  })

  it('New Purchase Invoice Option 1 (Invoice with GRN): selects GRN, auto-populates items, locks supplier, and posts with workflow INVOICE_LINKED_GRN', async () => {
    mockPurchaseApi.invoices.create.mockResolvedValue({
      id: 'pi-linked-grn-1',
      invoiceNumber: 'PINV-GRN-001',
      workflow: 'INVOICE_LINKED_GRN',
      goodsReceiptId: 'grn-1',
    })

    renderPurchases('/purchases')

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /New Purchase Invoice/i })).toBeInTheDocument()
    })

    fireEvent.click(screen.getByRole('button', { name: /New Purchase Invoice/i }))

    // Select GRN
    const grnSelect = await screen.findByTestId('invoice-grn-select')
    await waitFor(() => {
      expect(screen.getByText(/GRN-000041/i)).toBeInTheDocument()
    })
    fireEvent.change(grnSelect, { target: { value: 'grn-1' } })

    await waitFor(() => {
      expect(screen.getByTestId('grn-linked-banner')).toBeInTheDocument()
      expect(screen.getByText(/Supplier locked to GRN/i)).toBeInTheDocument()
    })

    // Submit invoice
    fireEvent.click(screen.getByRole('button', { name: /Record Invoice/i }))

    await waitFor(() => {
      expect(mockPurchaseApi.invoices.create).toHaveBeenCalledWith(
        expect.objectContaining({
          workflow: 'INVOICE_LINKED_GRN',
          goodsReceiptId: 'grn-1',
          directPurchase: false,
        })
      )
    })
  })

  it('New Purchase Invoice Option 2 (Direct Invoice without GRN): requires warehouse, sets directPurchase true, and posts with workflow DIRECT_INVOICE', async () => {
    mockPurchaseApi.invoices.create.mockResolvedValue({
      id: 'pi-direct-1',
      invoiceNumber: 'PINV-DIR-001',
      workflow: 'DIRECT_INVOICE',
      directPurchase: true,
      warehouseId: 'wh-1',
    })

    renderPurchases('/purchases')

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /New Purchase Invoice/i })).toBeInTheDocument()
    })

    fireEvent.click(screen.getByRole('button', { name: /New Purchase Invoice/i }))

    // Switch to Direct Purchase Invoice
    fireEvent.click(screen.getByTestId('workflow-opt-direct-invoice'))

    expect(screen.getByTestId('direct-invoice-banner')).toBeInTheDocument()
    expect(screen.getByTestId('invoice-warehouse-select')).toBeInTheDocument()

    // Select target warehouse
    fireEvent.change(screen.getByTestId('invoice-warehouse-select'), { target: { value: 'wh-1' } })

    // Submit invoice
    fireEvent.click(screen.getByRole('button', { name: /Record Invoice/i }))

    await waitFor(() => {
      expect(mockPurchaseApi.invoices.create).toHaveBeenCalledWith(
        expect.objectContaining({
          workflow: 'DIRECT_INVOICE',
          directPurchase: true,
          warehouseId: 'wh-1',
          targetWarehouseId: 'wh-1',
        })
      )
    })
  })

  it('New Purchase Invoice Option 3 (Invoice from Purchase Order): selects PO, auto-populates items & supplier, and posts with workflow PO_GRN_INVOICE', async () => {
    mockPurchaseApi.orders.list.mockResolvedValue([
      {
        id: 'po-test-99',
        poNumber: 'PO-2026-099',
        companyId: 'comp-1',
        supplierId: 's-1',
        status: 'APPROVED',
        totalAmount: 500000,
        supplier: { id: 's-1', name: 'Manoj Jewellers Ltd' },
        items: [
          {
            id: 'poi-99-1',
            description: '22K Gold Bangles',
            itemType: 'FINISHED_JEWELLERY',
            metalType: 'GOLD',
            purity: '22K (916)',
            quantity: 2,
            orderedQuantity: 2,
            invoicedQuantity: 0,
            grossWeight: 40,
            unitRate: 250000,
            taxRate: 3,
          },
        ],
      },
    ])

    mockPurchaseApi.invoices.create.mockResolvedValue({
      id: 'pi-po-1',
      invoiceNumber: 'PINV-PO-001',
      workflow: 'PO_GRN_INVOICE',
      purchaseOrderId: 'po-test-99',
      directPurchase: false,
    })

    renderPurchases('/purchases')

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /New Purchase Invoice/i })).toBeInTheDocument()
    })

    fireEvent.click(screen.getByRole('button', { name: /New Purchase Invoice/i }))

    // Switch to Invoice from Purchase Order
    fireEvent.click(screen.getByTestId('workflow-opt-invoice-po'))

    await waitFor(() => {
      expect(screen.getByTestId('invoice-po-select')).toBeInTheDocument()
    })

    // Select PO
    fireEvent.change(screen.getByTestId('invoice-po-select'), { target: { value: 'po-test-99' } })

    expect(screen.getByTestId('po-linked-banner')).toBeInTheDocument()
    expect(screen.getByText(/Supplier locked to Purchase Order/i)).toBeInTheDocument()

    // Line items were populated from PO
    expect(screen.getByDisplayValue('22K Gold Bangles')).toBeInTheDocument()

    // Submit invoice
    fireEvent.click(screen.getByRole('button', { name: /Record Invoice/i }))

    await waitFor(() => {
      expect(mockPurchaseApi.invoices.create).toHaveBeenCalledWith(
        expect.objectContaining({
          workflow: 'PO_GRN_INVOICE',
          purchaseOrderId: 'po-test-99',
          directPurchase: false,
        })
      )
    })
  })
})
