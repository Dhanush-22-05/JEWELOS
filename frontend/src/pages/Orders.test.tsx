import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { Orders, getManufacturingStatusDetails } from './Orders'
import { toast } from 'sonner'

vi.mock('sonner', () => ({
  toast: Object.assign(vi.fn(), {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
  }),
}))

const mockEmptySalesOrders: any[] = []

vi.mock('@/api/salesApi', () => ({
  useSalesOrders: () => ({ data: mockEmptySalesOrders, refetch: vi.fn(), isLoading: false }),
  useSalesOrderManufacturingSummary: () => ({ data: null, isLoading: false, refetch: vi.fn() }),
  useGenerateBomFromSalesOrderItem: () => ({ mutateAsync: vi.fn(), isPending: false }),
  salesApi: {
    createOrder: vi.fn().mockResolvedValue({ id: 'test-order-1', orderNumber: 'ORD-1005' }),
    deleteOrder: vi.fn().mockResolvedValue({ success: true }),
  },
}))

vi.mock('@/api/customerApi', () => ({
  useCustomers: () => ({ data: [], isLoading: false }),
  customerApi: {
    createCustomer: vi.fn(),
  },
  formatCustomerName: (c: any) => `${c.firstName} ${c.lastName || ''}`.trim(),
}))

describe('Custom Orders Management Workflow', () => {
  let queryClient: QueryClient

  beforeEach(() => {
    localStorage.clear()
    sessionStorage.clear()
    queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false },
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

  function renderOrders() {
    return render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={['/orders']}>
          <Routes>
            <Route path="/orders" element={<Orders />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    )
  }

  it('renders Custom Orders page with Table view by default, displaying Product Type, Order Date, and Advance Paid columns', () => {
    renderOrders()

    expect(screen.getByText('Custom Orders')).toBeTruthy()
    expect(screen.getByText('New Order')).toBeTruthy()

    // Table Headers
    expect(screen.getByText('Product Type')).toBeTruthy()
    expect(screen.getByText('Order Date')).toBeTruthy()
    expect(screen.getByText('Advance Paid')).toBeTruthy()
    expect(screen.getByText('Balance Due')).toBeTruthy()

    // Check row data
    const tableBadges = screen.getAllByTestId('table-product-type-badge')
    expect(tableBadges.length).toBeGreaterThan(0)
    expect(screen.getAllByText('₹2,00,000').length).toBeGreaterThan(0)
  })

  it('switches to Kanban View and displays Product Type, Order Date, and Advance on cards', () => {
    renderOrders()

    // Switch to Kanban View
    const kanbanBtn = screen.getByTestId('view-kanban-btn')
    fireEvent.click(kanbanBtn)

    // Kanban cards display product type badges
    const productTypeBadges = screen.getAllByTestId('kanban-product-type-badge')
    expect(productTypeBadges.length).toBeGreaterThan(0)
    expect(productTypeBadges[0].textContent).toBe('Gold')

    // Kanban cards display Advance Paid and Balance in the financials pill
    const financialsPills = screen.getAllByTestId('kanban-financials-pill')
    expect(financialsPills.length).toBeGreaterThan(0)
    expect(financialsPills[0].textContent).toContain('Advance:')
    expect(financialsPills.some(p => p.textContent?.includes('₹2,00,000'))).toBe(true)
    expect(financialsPills[0].textContent).toContain('Balance:')
  })

  it('opens New Custom Order modal with product type dropdown and auto-taken order date', () => {
    renderOrders()

    // Open modal
    fireEvent.click(screen.getByTestId('new-order-btn'))

    expect(screen.getByText('New Custom Order')).toBeTruthy()

    // Product Type select exists and has Gold, Silver, Platinum, Diamond
    const productTypeSelect = screen.getByTestId('order-product-type-select') as HTMLSelectElement
    expect(productTypeSelect).toBeTruthy()
    expect(productTypeSelect.value).toBe('Gold')

    // Purity select defaults to 22K for Gold
    const puritySelect = screen.getByTestId('order-purity-select') as HTMLSelectElement
    expect(puritySelect).toBeTruthy()
    expect(puritySelect.value).toBe('22K')

    // Order date is auto-taken with today's date
    const todayStr = new Date().toISOString().split('T')[0]
    const orderDateInput = screen.getByTestId('order-date-input') as HTMLInputElement
    expect(orderDateInput).toBeTruthy()
    expect(orderDateInput.value).toBe(todayStr)
    expect(screen.getByText('Auto-recorded')).toBeTruthy()
  })

  it('automatically updates purity and available purity options when metal type changes', () => {
    renderOrders()
    fireEvent.click(screen.getByTestId('new-order-btn'))

    const metalSelect = screen.getByTestId('order-product-type-select') as HTMLSelectElement
    const puritySelect = screen.getByTestId('order-purity-select') as HTMLSelectElement

    // Default is Gold -> 22K
    expect(metalSelect.value).toBe('Gold')
    expect(puritySelect.value).toBe('22K')

    // Change to Silver -> auto changes to 925
    fireEvent.change(metalSelect, { target: { value: 'Silver' } })
    expect(puritySelect.value).toBe('925')
    expect(screen.getByText('925 (Sterling Silver)')).toBeTruthy()
    expect(screen.getByText('999 (Fine Silver)')).toBeTruthy()

    // Change to Platinum -> auto changes to 950
    fireEvent.change(metalSelect, { target: { value: 'Platinum' } })
    expect(puritySelect.value).toBe('950')
    expect(screen.getByText('950 (Platinum 95%)')).toBeTruthy()

    // Change to Diamond -> auto changes to 18K
    fireEvent.change(metalSelect, { target: { value: 'Diamond' } })
    expect(puritySelect.value).toBe('18K')
    expect(screen.getByText('18K (750 Gold Setting)')).toBeTruthy()

    // Change back to Gold -> auto changes to 22K
    fireEvent.change(metalSelect, { target: { value: 'Gold' } })
    expect(puritySelect.value).toBe('22K')
    expect(screen.getByText('22K (916)')).toBeTruthy()
  })

  it('validates required fields when saving an order', () => {
    renderOrders()

    fireEvent.click(screen.getByTestId('new-order-btn'))

    // Attempt to submit empty form
    fireEvent.click(screen.getByTestId('order-submit-btn'))

    expect(toast.error).toHaveBeenCalledWith('Customer name is required')
  })

  it('automatically calculates balance due when price and advance are entered', () => {
    renderOrders()

    fireEvent.click(screen.getByTestId('new-order-btn'))

    const priceInput = screen.getByTestId('order-price-input')
    const advanceInput = screen.getByTestId('order-advance-input')
    const balanceDisplay = screen.getByTestId('order-balance-display')

    fireEvent.change(priceInput, { target: { value: '150000' } })
    fireEvent.change(advanceInput, { target: { value: '50000' } })

    expect(balanceDisplay.textContent).toBe('₹1,00,000')
  })

  it('creates a new custom order with product type (e.g. Silver), auto-taken order date, and advance amount', async () => {
    renderOrders()

    // Open modal
    fireEvent.click(screen.getByTestId('new-order-btn'))

    // Fill form
    fireEvent.change(screen.getByTestId('order-customer-input'), { target: { value: 'Vikram Singhania' } })
    fireEvent.change(screen.getByTestId('order-product-type-select'), { target: { value: 'Silver' } })
    fireEvent.change(screen.getByTestId('order-item-input'), { target: { value: 'Antique Silver Thali Set' } })
    fireEvent.change(screen.getByTestId('order-weight-input'), { target: { value: '450.000g' } })
    fireEvent.change(screen.getByTestId('order-price-input'), { target: { value: '65000' } })
    fireEvent.change(screen.getByTestId('order-advance-input'), { target: { value: '25000' } })
    fireEvent.change(screen.getByTestId('order-delivery-date-input'), { target: { value: '2026-11-25' } })

    // Submit form
    fireEvent.click(screen.getByTestId('order-submit-btn'))

    // Confirmation toast
    expect(toast.success).toHaveBeenCalledWith(expect.stringContaining('created for Vikram Singhania'))

    // Switch to table view to verify columns
    fireEvent.click(screen.getByTestId('view-table-btn'))

    expect(await screen.findByText('Vikram Singhania')).toBeTruthy()
    expect(screen.getByText('Antique Silver Thali Set')).toBeTruthy()
    expect(screen.getAllByText('Silver').length).toBeGreaterThanOrEqual(1)
    expect(screen.getByText('₹25,000')).toBeTruthy()
    expect(screen.getByText('₹40,000')).toBeTruthy()
  })

  it('opens Order Details modal displaying product type, order date, and advance amount summary', async () => {
    renderOrders()

    // Switch to table view and click first row
    fireEvent.click(screen.getByTestId('view-table-btn'))

    const firstRow = screen.getByTestId('order-row-ORD-1001')
    fireEvent.click(firstRow)

    // Order detail modal opens
    expect(await screen.findByTestId('order-detail-modal')).toBeTruthy()
    expect(screen.getAllByText('ORD-1001').length).toBeGreaterThanOrEqual(2)
    expect(screen.getAllByText('Gold').length).toBeGreaterThanOrEqual(1)
    expect(screen.getByText('Payment & Billing Summary')).toBeTruthy()
    expect(screen.getByText('Advance Paid:')).toBeTruthy()
    expect(screen.getAllByText('₹2,00,000').length).toBeGreaterThan(0)
    expect(screen.getByText('Balance Due:')).toBeTruthy()
    expect(screen.getAllByText('₹6,50,000').length).toBeGreaterThan(0)
  })

  it('filters orders by product type when searching', () => {
    renderOrders()

    const searchInput = screen.getByTestId('search-orders-input')

    // Search for "Diamond"
    fireEvent.change(searchInput, { target: { value: 'Diamond' } })

    // Only Diamond order should be visible
    expect(screen.getByText('ORD-1002')).toBeTruthy()
    expect(screen.queryByText('ORD-1001')).toBeNull()
  })

  it('renders Reference Images upload dropzone, file input, and URL toggle in New Custom Order modal', () => {
    renderOrders()

    fireEvent.click(screen.getByTestId('new-order-btn'))

    expect(screen.getByText('Reference Images')).toBeTruthy()
    expect(screen.getByTestId('order-image-dropzone')).toBeTruthy()
    expect(screen.getByTestId('order-image-file-input')).toBeTruthy()
    expect(screen.getByTestId('order-add-image-url-toggle')).toBeTruthy()
  })

  it('allows adding and removing reference images via URL in New Custom Order modal', () => {
    renderOrders()

    fireEvent.click(screen.getByTestId('new-order-btn'))

    // Toggle URL input
    fireEvent.click(screen.getByTestId('order-add-image-url-toggle'))
    const urlInput = screen.getByTestId('order-image-url-input')
    const addUrlBtn = screen.getByTestId('order-add-image-url-btn')

    // Enter reference image URL
    fireEvent.change(urlInput, { target: { value: 'https://example.com/choker-design.jpg' } })
    fireEvent.click(addUrlBtn)

    expect(screen.getByTestId('order-image-previews')).toBeTruthy()
    expect(screen.getByTestId('order-image-preview-0')).toBeTruthy()
    expect(screen.getByText('Main')).toBeTruthy()

    // Remove image
    fireEvent.click(screen.getByTestId('order-remove-image-0'))
    expect(screen.queryByTestId('order-image-preview-0')).toBeNull()
  })

  it('creates custom order with reference image and renders it in Order Details and Kanban', async () => {
    renderOrders()

    fireEvent.click(screen.getByTestId('new-order-btn'))

    // Fill required fields
    fireEvent.change(screen.getByTestId('order-customer-input'), { target: { value: 'Meera Kapoor' } })
    fireEvent.change(screen.getByTestId('order-item-input'), { target: { value: 'Kundan Choker Set' } })
    fireEvent.change(screen.getByTestId('order-price-input'), { target: { value: '180000' } })
    fireEvent.change(screen.getByTestId('order-advance-input'), { target: { value: '50000' } })
    fireEvent.change(screen.getByTestId('order-delivery-date-input'), { target: { value: '2026-12-10' } })

    // Add reference image via URL
    fireEvent.click(screen.getByTestId('order-add-image-url-toggle'))
    fireEvent.change(screen.getByTestId('order-image-url-input'), { target: { value: 'https://example.com/kundan-sample.jpg' } })
    fireEvent.click(screen.getByTestId('order-add-image-url-btn'))

    // Create Order
    fireEvent.click(screen.getByTestId('order-submit-btn'))
    expect(toast.success).toHaveBeenCalledWith(expect.stringContaining('created for Meera Kapoor'))

    // Switch to Kanban to verify Kanban card thumbnail
    fireEvent.click(screen.getByTestId('view-kanban-btn'))

    expect(await screen.findByText('Kundan Choker Set')).toBeTruthy()
    const thumbnails = screen.getAllByTestId('kanban-card-thumbnail')
    expect(thumbnails.length).toBeGreaterThan(0)

    // Open detail modal for the newly created order
    const card = screen.getByText('Kundan Choker Set').closest('[draggable="true"]')
    expect(card).toBeTruthy()
    if (card) {
      fireEvent.click(card)
    }

    expect(await screen.findByTestId('order-detail-modal')).toBeTruthy()
    expect(screen.getByTestId('order-detail-images')).toBeTruthy()
    expect(screen.getByTestId('order-detail-image-0')).toBeTruthy()

    // Click on thumbnail to open lightbox preview
    fireEvent.click(screen.getByTestId('order-detail-image-0'))
    expect(screen.getByTestId('order-image-lightbox')).toBeTruthy()
  })

  it('correctly maps all canonical manufacturing statuses', () => {
    expect(getManufacturingStatusDetails('DRAFT').label).toBe('Not Started')
    expect(getManufacturingStatusDetails('PRODUCTION_PLANNED').label).toBe('Production Planned')
    expect(getManufacturingStatusDetails({ mfgStatus: 'CONFIRMED', linkedMoNumbers: ['MO-1001'] }).label).toBe('Production Planned')
    expect(getManufacturingStatusDetails('IN_PRODUCTION').label).toBe('In Progress')
    expect(getManufacturingStatusDetails('PARTIALLY_IN_PRODUCTION').label).toBe('Production Planned')
    expect(getManufacturingStatusDetails('PARTIALLY_MANUFACTURED').label).toBe('Partially Completed')
    expect(getManufacturingStatusDetails('QC_PENDING').label).toBe('QC Pending')
    expect(getManufacturingStatusDetails('READY_FOR_DELIVERY').label).toBe('Ready for Delivery')
    expect(getManufacturingStatusDetails('MANUFACTURED').label).toBe('Completed')
    expect(getManufacturingStatusDetails('DELIVERED').label).toBe('Delivered')
  })

  it('renders Manufacturing column with canonical status badges and Manufacture action buttons', () => {
    renderOrders()

    expect(screen.getByText('Manufacturing')).toBeTruthy()
    const manufactureButtons = screen.getAllByRole('button', { name: /\+ Manufacture|Manufacture/i })
    expect(manufactureButtons.length).toBeGreaterThan(0)
  })

  it('renders "Create Production Order" action in Order Details modal header', async () => {
    renderOrders()

    const orderRow = screen.getByTestId('order-row-ORD-1001')
    fireEvent.click(orderRow)

    expect(await screen.findByTestId('order-detail-modal')).toBeTruthy()
    const createMoBtn = screen.getByTestId('header-create-production-order-btn')
    expect(createMoBtn).toBeTruthy()
    expect(createMoBtn.textContent).toContain('Create Production Order')
  })
})
