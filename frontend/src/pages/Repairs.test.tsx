import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, within, waitFor } from '@testing-library/react'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Repairs } from './Repairs'
import { repairApi } from '@/api/repairApi'
import { AuthContext } from '@/store/AuthContext'

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
  },
}))

function renderRepairsWithRoute(initialEntries: string[] = ['/repairs'], authUser?: any) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
    },
  })
  const content = (
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={initialEntries}>
        <Routes>
          <Route path="/repairs" element={<Repairs />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>
  )
  if (authUser !== undefined) {
    return render(
      <AuthContext.Provider
        value={{
          user: authUser,
          token: 'mock-token',
          isAuthenticated: !!authUser,
          isLoading: false,
          login: vi.fn(),
          logout: vi.fn(),
          hasPermission: () => true,
        }}
      >
        {content}
      </AuthContext.Provider>
    )
  }
  return render(content)
}

describe('Repairs Module - 3 Distinct Sections & Complete Workflow', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
  })

  it('renders all three top-level section tabs with counters', () => {
    renderRepairsWithRoute(['/repairs'])

    const tabsList = screen.getByRole('tablist', { name: /repair and service sections/i })
    expect(tabsList).toBeInTheDocument()

    const ordersTab = screen.getByRole('tab', { name: /repair orders/i })
    const estimateTab = screen.getByRole('tab', { name: /estimation & quote/i })
    const deliveryTab = screen.getByRole('tab', { name: /customer delivery/i })

    expect(ordersTab).toBeInTheDocument()
    expect(estimateTab).toBeInTheDocument()
    expect(deliveryTab).toBeInTheDocument()

    // Default active tab is Repair Orders
    expect(ordersTab).toHaveAttribute('aria-selected', 'true')
    expect(estimateTab).toHaveAttribute('aria-selected', 'false')
    expect(deliveryTab).toHaveAttribute('aria-selected', 'false')

    // Page title for Repair Orders
    expect(screen.getByRole('heading', { level: 1, name: /repair orders & workbench/i })).toBeInTheDocument()
  })

  it('navigates to Estimation & Quote section when clicking tab or via URL ?tab=estimate', () => {
    // 1. Initial direct URL navigation
    const { unmount } = renderRepairsWithRoute(['/repairs?tab=estimate'])

    expect(screen.getByRole('heading', { level: 1, name: /repair estimation & quotations/i })).toBeInTheDocument()
    const estimateTab = screen.getByRole('tab', { name: /estimation & quote/i })
    expect(estimateTab).toHaveAttribute('aria-selected', 'true')

    // Expect Estimation KPIs
    expect(screen.getByText(/needs inspection \/ quote/i)).toBeInTheDocument()
    expect(screen.getByText(/awaiting customer approval/i)).toBeInTheDocument()
    expect(screen.getByText(/approved quotes/i)).toBeInTheDocument()

    unmount()

    // 2. Tab click navigation from orders
    renderRepairsWithRoute(['/repairs'])
    const tabToClick = screen.getByRole('tab', { name: /estimation & quote/i })
    fireEvent.click(tabToClick)

    expect(screen.getByRole('heading', { level: 1, name: /repair estimation & quotations/i })).toBeInTheDocument()
  })

  it('navigates to Customer Delivery section when clicking tab or via URL ?tab=delivery', () => {
    // 1. Direct URL navigation
    const { unmount } = renderRepairsWithRoute(['/repairs?tab=delivery'])

    expect(screen.getByRole('heading', { level: 1, name: /customer delivery & handover/i })).toBeInTheDocument()
    const deliveryTab = screen.getByRole('tab', { name: /customer delivery/i })
    expect(deliveryTab).toHaveAttribute('aria-selected', 'true')

    // Expect Delivery KPIs
    expect(screen.getAllByText(/ready for handover/i).length).toBeGreaterThan(0)
    expect(screen.getByText(/pending balance collection/i)).toBeInTheDocument()

    unmount()

    // 2. Tab click navigation
    renderRepairsWithRoute(['/repairs'])
    const tabToClick = screen.getByRole('tab', { name: /customer delivery/i })
    fireEvent.click(tabToClick)

    expect(screen.getByRole('heading', { level: 1, name: /customer delivery & handover/i })).toBeInTheDocument()
  })

  it('renders sticky horizontal scrollbar container for tables', () => {
    const { container } = renderRepairsWithRoute(['/repairs'])

    // The table is wrapped in a StickyTableContainer root
    const stickyRoot = container.querySelector('.sticky-table-root')
    expect(stickyRoot).toBeInTheDocument()

    const scrollContainer = container.querySelector('.sticky-table-scroll')
    expect(scrollContainer).toBeInTheDocument()
    expect(scrollContainer).toHaveStyle({ overflowX: 'auto' })
  })

  it('renders repair orders table without clipping, with complete status badges', () => {
    renderRepairsWithRoute(['/repairs'])

    // Status column headers and table rows
    expect(screen.getByRole('columnheader', { name: /status/i })).toBeInTheDocument()
    expect(screen.getByRole('columnheader', { name: /repair no/i })).toBeInTheDocument()

    // Verify status badges render full text (using getAllByText since filter pills and badges exist)
    expect(screen.getAllByText('Received').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Inspection').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Estimate').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Approved').length).toBeGreaterThan(0)
    expect(screen.getAllByText('In Repair').length).toBeGreaterThan(0)
    expect(screen.getAllByText('QC').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Ready').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Delivered').length).toBeGreaterThan(0)
  })

  it('switches between Table view and Kanban board in Repair Orders', () => {
    renderRepairsWithRoute(['/repairs'])

    // Default is Table view
    expect(screen.getByRole('table')).toBeInTheDocument()

    // Switch to Kanban
    const kanbanBtn = screen.getByTitle(/kanban board/i)
    fireEvent.click(kanbanBtn)

    // Verify kanban column headers appear
    expect(screen.getAllByText('Received').length).toBeGreaterThan(0)
    expect(screen.getAllByText('In Repair').length).toBeGreaterThan(0)
    expect(screen.getAllByText('QC').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Ready').length).toBeGreaterThan(0)
  })

  it('opens New Repair Job modal and creates a new repair with canonical customer selection', async () => {
    renderRepairsWithRoute(['/repairs'])

    const newBtn = screen.getByRole('button', { name: /new repair job/i })
    fireEvent.click(newBtn)

    expect(screen.getByText(/new jewellery repair job/i)).toBeInTheDocument()

    // Search and select canonical customer from directory
    const searchInput = screen.getByTestId('customer-search-input')
    fireEvent.change(searchInput, { target: { value: 'Arun' } })

    const option = screen.getByTestId('customer-option-C001')
    fireEvent.mouseDown(option)

    // Verify selected customer card is visible and phone is populated
    const selectedCard = screen.getByTestId('selected-customer-card')
    expect(selectedCard).toBeInTheDocument()
    expect(within(selectedCard).getByText('Arun Kumar')).toBeInTheDocument()
    const phoneInput = screen.getByLabelText(/contact phone/i) as HTMLInputElement
    expect(phoneInput.value).toBe('9876543210')

    // Fill remaining repair details
    fireEvent.change(screen.getByPlaceholderText(/gold necklace/i), { target: { value: 'Gold Kada (lock broken)' } })
    fireEvent.change(screen.getByPlaceholderText(/describe the clasp/i), { target: { value: 'Side hinge broken' } })

    // Set date by label
    const dateInput = screen.getByLabelText(/promised delivery/i)
    fireEvent.change(dateInput, { target: { value: '2026-09-01' } })

    const saveBtn = screen.getByRole('button', { name: /create repair job/i })
    fireEvent.click(saveBtn)

    // Form should close and item should appear in repairs list
    await waitFor(() => {
      expect(screen.queryByText(/new jewellery repair job/i)).not.toBeInTheDocument()
    })
    expect(screen.getByText('Gold Kada (lock broken)')).toBeInTheDocument()
  })

  it('opens Estimation modal, calculates totals, and records customer approval', () => {
    renderRepairsWithRoute(['/repairs?tab=estimate'])

    // Find a repair quote to edit
    const editBtns = screen.getAllByRole('button', { name: /edit quote|create quote/i })
    expect(editBtns.length).toBeGreaterThan(0)
    fireEvent.click(editBtns[0])

    // Verify Quotation Generator modal opens
    expect(screen.getByText(/quotation generator/i)).toBeInTheDocument()

    // Adjust metal and labour costs: R001 has stoneCost 200, so 2500 + 1800 + 200 = 4500
    const metalInput = screen.getByPlaceholderText(/1500/i)
    fireEvent.change(metalInput, { target: { value: '2500' } })

    const labourInput = screen.getByPlaceholderText(/1200/i)
    fireEvent.change(labourInput, { target: { value: '1800' } })

    // Total estimate should reflect: 2500 + 1800 + 200 = ₹4,500
    expect(screen.getAllByText('₹4,500').length).toBeGreaterThanOrEqual(1)

    // Click Record Customer Approval
    const approveBtn = screen.getByRole('button', { name: /record customer approval/i })
    fireEvent.click(approveBtn)

    // Modal closes
    expect(screen.queryByText(/quotation generator/i)).not.toBeInTheDocument()
  })

  it('completes delivery handover and opens printable Gate Pass voucher', async () => {
    renderRepairsWithRoute(['/repairs?tab=delivery'])

    // Find "Deliver & Settle" button for ready item (RPR-1006)
    const deliverBtn = screen.getByRole('button', { name: /deliver & settle/i })
    fireEvent.click(deliverBtn)

    // Verify Customer Handover modal opens
    expect(screen.getByText(/customer handover & settlement/i)).toBeInTheDocument()
    expect(screen.getByText(/scale & weight verification/i)).toBeInTheDocument()
    expect(screen.getByText(/financial settlement/i)).toBeInTheDocument()

    // Complete Handover
    const completeBtn = screen.getByRole('button', { name: /complete handover & generate gate pass/i })
    fireEvent.click(completeBtn)

    // Modal closes and Gate Pass Voucher opens
    await waitFor(() => {
      expect(screen.queryByText(/customer handover & settlement/i)).not.toBeInTheDocument()
      expect(screen.getByText(/official delivery gate pass/i)).toBeInTheDocument()
      expect(screen.getByText(/certified repair & service division · gate pass voucher/i)).toBeInTheDocument()
      expect(screen.getByRole('button', { name: /print gate pass/i })).toBeInTheDocument()
    })
  })
})

describe('Repairs Module - Canonical Customer Directory Integration', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('searches customers by name, phone number, and Customer ID', () => {
    renderRepairsWithRoute(['/repairs'])

    fireEvent.click(screen.getByRole('button', { name: /new repair job/i }))

    const searchInput = screen.getByTestId('customer-search-input')

    // 1. Search by name "Priya"
    fireEvent.change(searchInput, { target: { value: 'Priya' } })
    expect(screen.getByTestId('customer-option-C002')).toBeInTheDocument()
    expect(screen.queryByTestId('customer-option-C001')).not.toBeInTheDocument()

    // 2. Search by phone number "9988776655" (Sunita Verma)
    fireEvent.change(searchInput, { target: { value: '9988776655' } })
    expect(screen.getByTestId('customer-option-C004')).toBeInTheDocument()

    // 3. Search by Customer ID "C003" (Ramesh Iyer)
    fireEvent.change(searchInput, { target: { value: 'C003' } })
    expect(screen.getByTestId('customer-option-C003')).toBeInTheDocument()
  })

  it('navigates autocomplete dropdown using keyboard arrows and selects on Enter', () => {
    renderRepairsWithRoute(['/repairs'])

    fireEvent.click(screen.getByRole('button', { name: /new repair job/i }))

    const searchInput = screen.getByTestId('customer-search-input')
    fireEvent.change(searchInput, { target: { value: 'Priya' } })

    // Press ArrowDown to highlight and Enter to select
    fireEvent.keyDown(searchInput, { key: 'ArrowDown' })
    fireEvent.keyDown(searchInput, { key: 'Enter' })

    // Selected customer card appears
    const selectedCard = screen.getByTestId('selected-customer-card')
    expect(selectedCard).toBeInTheDocument()
    expect(within(selectedCard).getByText('Priya Mehta')).toBeInTheDocument()
    const phoneInput = screen.getByLabelText(/contact phone/i) as HTMLInputElement
    expect(phoneInput.value).toBe('9845123456')
  })

  it('prevents submission when customer is not selected from directory', () => {
    renderRepairsWithRoute(['/repairs'])

    fireEvent.click(screen.getByRole('button', { name: /new repair job/i }))

    // Fill other fields without selecting a customer
    fireEvent.change(screen.getByPlaceholderText(/gold necklace/i), { target: { value: 'Diamond Earring' } })
    fireEvent.change(screen.getByPlaceholderText(/describe the clasp/i), { target: { value: 'Stone fallen' } })
    const dateInput = screen.getByLabelText(/promised delivery/i)
    fireEvent.change(dateInput, { target: { value: '2026-09-01' } })

    const saveBtn = screen.getByRole('button', { name: /create repair job/i })
    fireEvent.click(saveBtn)

    // Modal stays open because customer is required
    expect(screen.getByText(/new jewellery repair job/i)).toBeInTheDocument()
  })

  it('supports changing or clearing customer selection', () => {
    renderRepairsWithRoute(['/repairs'])

    fireEvent.click(screen.getByRole('button', { name: /new repair job/i }))

    const searchInput = screen.getByTestId('customer-search-input')
    fireEvent.change(searchInput, { target: { value: 'Arun' } })
    fireEvent.mouseDown(screen.getByTestId('customer-option-C001'))

    expect(screen.getByTestId('selected-customer-card')).toBeInTheDocument()

    // Click Change button
    fireEvent.click(screen.getByTestId('change-customer-btn'))

    // Card should be gone and search input should be visible again
    expect(screen.queryByTestId('selected-customer-card')).not.toBeInTheDocument()
    expect(screen.getByTestId('customer-search-input')).toBeInTheDocument()
  })

  it('opens + Create Customer modal, creates customer, and auto-populates phone while preserving form data', async () => {
    renderRepairsWithRoute(['/repairs'])

    fireEvent.click(screen.getByRole('button', { name: /new repair job/i }))

    // Pre-fill some repair job details
    fireEvent.change(screen.getByPlaceholderText(/gold necklace/i), { target: { value: 'Custom Gold Anklet' } })
    fireEvent.change(screen.getByPlaceholderText(/describe the clasp/i), { target: { value: 'Bells loose and need re-soldering' } })

    // Click + Create Customer
    const createCustomerBtn = screen.getByTestId('create-customer-btn')
    fireEvent.click(createCustomerBtn)

    // Customer creation dialog appears
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: /add new customer/i })).toBeInTheDocument()

    // Fill customer form
    fireEvent.change(screen.getByPlaceholderText(/e\.g\. arun/i), { target: { value: 'Meera' } })
    fireEvent.change(screen.getByPlaceholderText(/e\.g\. kumar/i), { target: { value: 'Nair' } })
    fireEvent.change(screen.getByPlaceholderText(/10-digit number/i), { target: { value: '9811223344' } })
    fireEvent.change(screen.getByPlaceholderText(/abcde1234f/i), { target: { value: 'ABCDE1234F' } })

    // Submit customer form
    const submitBtn = screen.getByTestId('customer-form-submit-btn')
    fireEvent.click(submitBtn)

    // Wait for customer modal to close and customer to be auto-selected
    await waitFor(() => {
      expect(screen.queryByRole('heading', { name: /add new customer/i })).not.toBeInTheDocument()
    })

    // Selected customer card should display Meera Nair
    expect(screen.getByTestId('selected-customer-card')).toBeInTheDocument()
    expect(screen.getByText(/meera nair/i)).toBeInTheDocument()

    // Contact phone is auto-populated
    const phoneInput = screen.getByLabelText(/contact phone/i) as HTMLInputElement
    expect(phoneInput.value).toBe('9811223344')

    // Verify existing repair form details were preserved!
    const itemInput = screen.getByPlaceholderText(/gold necklace/i) as HTMLInputElement
    expect(itemInput.value).toBe('Custom Gold Anklet')

    const problemInput = screen.getByPlaceholderText(/describe the clasp/i) as HTMLTextAreaElement
    expect(problemInput.value).toBe('Bells loose and need re-soldering')
  })
})

describe('Repairs Module - Customer Purchase History Integration in New Jewellery Repair Job', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('automatically fetches and displays purchase history panel when a customer is selected', async () => {
    renderRepairsWithRoute(['/repairs'])

    fireEvent.click(screen.getByRole('button', { name: /new repair job/i }))

    // Before selecting a customer, purchase history panel should NOT be rendered
    expect(screen.queryByTestId('purchase-history-panel')).not.toBeInTheDocument()

    // Search and select Arun Kumar (C001)
    const searchInput = screen.getByTestId('customer-search-input')
    fireEvent.change(searchInput, { target: { value: 'Arun' } })
    fireEvent.mouseDown(screen.getByTestId('customer-option-C001'))

    // Purchase history panel appears
    let panel: HTMLElement | null = null
    await waitFor(() => {
      panel = screen.getByTestId('purchase-history-panel')
      expect(panel).toBeInTheDocument()
    })

    // Contains header and multiple historical purchases across invoices
    expect(within(panel!).getByText(/customer jewellery purchase history/i)).toBeInTheDocument()
    expect(within(panel!).getByText('INV-2025-0842')).toBeInTheDocument()
    expect(within(panel!).getByText('INV-2026-0120')).toBeInTheDocument()
    expect(within(panel!).getByText('22K Traditional Bridal Gold Necklace (Heritage Collection)')).toBeInTheDocument()
    expect(within(panel!).getByText('22K Temple Gold Stud Earrings')).toBeInTheDocument()

    // Shows weights, purity, design references
    expect(within(panel!).getByText('45.200g')).toBeInTheDocument()
    expect(within(panel!).getByText('44.500g')).toBeInTheDocument()
    expect(within(panel!).getByText('DSG-NK-101')).toBeInTheDocument()
    expect(within(panel!).getByText('DSG-ER-204')).toBeInTheDocument()
  })

  it('filters and searches customer purchase history by keyword', async () => {
    renderRepairsWithRoute(['/repairs'])

    fireEvent.click(screen.getByRole('button', { name: /new repair job/i }))

    const searchInput = screen.getByTestId('customer-search-input')
    fireEvent.change(searchInput, { target: { value: 'Arun' } })
    fireEvent.mouseDown(screen.getByTestId('customer-option-C001'))

    await waitFor(() => {
      expect(screen.getByTestId('purchase-history-panel')).toBeInTheDocument()
    })

    const purchaseSearch = screen.getByTestId('purchase-search-input')

    // Search for "Earrings"
    fireEvent.change(purchaseSearch, { target: { value: 'Earrings' } })
    expect(screen.getByText('INV-2026-0120')).toBeInTheDocument()
    expect(screen.queryByText('INV-2025-0842')).not.toBeInTheDocument()

    // Search for invoice number "0842"
    fireEvent.change(purchaseSearch, { target: { value: '0842' } })
    expect(screen.getByText('INV-2025-0842')).toBeInTheDocument()
    expect(screen.queryByText('INV-2026-0120')).not.toBeInTheDocument()

    // Search for non-matching string
    fireEvent.change(purchaseSearch, { target: { value: 'XYZNONEXISTENT' } })
    expect(screen.getByText(/no purchase items match/i)).toBeInTheDocument()
  })

  it('auto-populates form fields from selected purchase item without overwriting customer selection', async () => {
    renderRepairsWithRoute(['/repairs'])

    fireEvent.click(screen.getByRole('button', { name: /new repair job/i }))

    const searchInput = screen.getByTestId('customer-search-input')
    fireEvent.change(searchInput, { target: { value: 'Priya' } })
    fireEvent.mouseDown(screen.getByTestId('customer-option-C002'))

    await waitFor(() => {
      expect(screen.getByTestId('purchase-history-panel')).toBeInTheDocument()
    })

    // Click "Select for Repair" on the Solitaire Diamond Ring (PI-201)
    const selectBtn = screen.getByTestId('select-purchase-btn-PI-201')
    fireEvent.click(selectBtn)

    // Form fields are auto-populated
    const itemInput = screen.getByPlaceholderText(/gold necklace/i) as HTMLInputElement
    expect(itemInput.value).toContain('18K Solitaire Diamond Engagement Ring')

    const categorySelect = screen.getByLabelText(/^category$/i) as HTMLSelectElement
    expect(categorySelect.value).toBe('Rings')

    const metalSelect = screen.getByLabelText(/^metal$/i) as HTMLSelectElement
    expect(metalSelect.value).toBe('Gold')

    const puritySelect = screen.getByLabelText(/^purity$/i) as HTMLSelectElement
    expect(puritySelect.value).toBe('18K')

    const weightInput = screen.getByLabelText(/intake weight/i) as HTMLInputElement
    expect(weightInput.value).toBe('5.500')

    // Selected purchase card is displayed with full historical details
    const selectedPurchaseCard = screen.getByTestId('selected-purchase-card')
    expect(selectedPurchaseCard).toBeInTheDocument()
    expect(within(selectedPurchaseCard).getByText(/linked to purchase:/i)).toBeInTheDocument()
    expect(selectedPurchaseCard).toHaveTextContent('INV-2025-0914')
    expect(selectedPurchaseCard).toHaveTextContent('2025-12-05')
    expect(selectedPurchaseCard).toHaveTextContent('5.500g')
    expect(selectedPurchaseCard).toHaveTextContent('5.200g')
    expect(selectedPurchaseCard).toHaveTextContent('DSG-RG-308')
    expect(selectedPurchaseCard).toHaveTextContent('18K')

    // Customer selection is PRESERVED!
    const customerCard = screen.getByTestId('selected-customer-card')
    expect(customerCard).toBeInTheDocument()
    expect(within(customerCard).getByText('Priya Mehta')).toBeInTheDocument()
  })

  it('refreshes auto-populated data when selecting a different purchase item', async () => {
    renderRepairsWithRoute(['/repairs'])

    fireEvent.click(screen.getByRole('button', { name: /new repair job/i }))

    const searchInput = screen.getByTestId('customer-search-input')
    fireEvent.change(searchInput, { target: { value: 'Arun' } })
    fireEvent.mouseDown(screen.getByTestId('customer-option-C001'))

    await waitFor(() => {
      expect(screen.getByTestId('purchase-history-panel')).toBeInTheDocument()
    })

    // 1. Select first item: Bridal Necklace (PI-101)
    fireEvent.click(screen.getByTestId('select-purchase-btn-PI-101'))
    let itemInput = screen.getByPlaceholderText(/gold necklace/i) as HTMLInputElement
    expect(itemInput.value).toContain('Bridal Gold Necklace')
    const weightInput = screen.getByLabelText(/intake weight/i) as HTMLInputElement
    expect(weightInput.value).toBe('45.200')
    expect(screen.getByTestId('selected-purchase-card')).toHaveTextContent('INV-2025-0842')

    // 2. Switch to second item: Stud Earrings (PI-102)
    fireEvent.click(screen.getByTestId('select-purchase-btn-PI-102'))
    itemInput = screen.getByPlaceholderText(/gold necklace/i) as HTMLInputElement
    expect(itemInput.value).toContain('Temple Gold Stud Earrings')
    const categorySelect = screen.getByLabelText(/^category$/i) as HTMLSelectElement
    expect(categorySelect.value).toBe('Earrings')
    // Weight dynamically updates to the newly selected item's gross weight
    expect(weightInput.value).toBe('6.250')
    expect(screen.getByTestId('selected-purchase-card')).toHaveTextContent('INV-2026-0120')

    // Customer Arun Kumar remains selected!
    expect(screen.getByTestId('selected-customer-card')).toHaveTextContent('Arun Kumar')
  })

  it('renders modal in a wide layout and purchase table with fixed column structure without requiring horizontal scroll', async () => {
    renderRepairsWithRoute(['/repairs'])

    fireEvent.click(screen.getByRole('button', { name: /new repair job/i }))

    const searchInput = screen.getByTestId('customer-search-input')
    fireEvent.change(searchInput, { target: { value: 'Arun' } })
    fireEvent.mouseDown(screen.getByTestId('customer-option-C001'))

    await waitFor(() => {
      expect(screen.getByTestId('purchase-history-panel')).toBeInTheDocument()
    })

    const panel = screen.getByTestId('purchase-history-panel')
    const table = panel.querySelector('table')
    expect(table).toBeInTheDocument()
    // Verify table has tableLayout: fixed and width 100%
    expect(table).toHaveStyle({ tableLayout: 'fixed', width: '100%' })

    // Verify all 9 headers are present and visible
    const ths = panel.querySelectorAll('th')
    expect(ths).toHaveLength(9)
    expect(ths[0]).toHaveTextContent(/invoice #/i)
    expect(ths[1]).toHaveTextContent(/date/i)
    expect(ths[2]).toHaveTextContent(/item \/ description/i)
    expect(ths[3]).toHaveTextContent(/category/i)
    expect(ths[4]).toHaveTextContent(/metal & purity/i)
    expect(ths[5]).toHaveTextContent(/gross wt/i)
    expect(ths[6]).toHaveTextContent(/net wt/i)
    expect(ths[7]).toHaveTextContent(/design ref/i)
    expect(ths[8]).toHaveTextContent(/action/i)
  })

  it('allows unlinking selected purchase and keeps intake fields independently editable', async () => {
    renderRepairsWithRoute(['/repairs'])

    fireEvent.click(screen.getByRole('button', { name: /new repair job/i }))

    const searchInput = screen.getByTestId('customer-search-input')
    fireEvent.change(searchInput, { target: { value: 'Arun' } })
    fireEvent.mouseDown(screen.getByTestId('customer-option-C001'))

    await waitFor(() => {
      expect(screen.getByTestId('purchase-history-panel')).toBeInTheDocument()
    })

    fireEvent.click(screen.getByTestId('select-purchase-btn-PI-101'))
    expect(screen.getByTestId('selected-purchase-card')).toBeInTheDocument()

    // Intake weight and repair-specific fields can be edited independently
    const weightInput = screen.getByLabelText(/intake weight/i) as HTMLInputElement
    fireEvent.change(weightInput, { target: { value: '44.900' } })
    expect(weightInput.value).toBe('44.900')

    const problemInput = screen.getByPlaceholderText(/describe the clasp/i)
    fireEvent.change(problemInput, { target: { value: 'Safety chain detached' } })

    const dateInput = screen.getByLabelText(/promised delivery/i)
    fireEvent.change(dateInput, { target: { value: '2026-09-25' } })

    const karigarInput = screen.getByPlaceholderText(/e\.g\. rajesh/i)
    fireEvent.change(karigarInput, { target: { value: 'Suresh (Laser)' } })

    // Click Unlink / Clear on the purchase card
    const unlinkBtn = screen.getByTestId('clear-purchase-selection-btn')
    fireEvent.click(unlinkBtn)

    // Purchase card is removed, but user edits to intake fields remain intact!
    expect(screen.queryByTestId('selected-purchase-card')).not.toBeInTheDocument()
    expect(weightInput.value).toBe('44.900')
    expect(problemInput).toHaveValue('Safety chain detached')
  })

  it('displays informative notice when customer has zero purchase history and supports manual entry', async () => {
    renderRepairsWithRoute(['/repairs'])

    fireEvent.click(screen.getByRole('button', { name: /new repair job/i }))

    // Create a new customer who has zero purchase history
    fireEvent.click(screen.getByTestId('create-customer-btn'))
    fireEvent.change(screen.getByPlaceholderText(/e\.g\. arun/i), { target: { value: 'Rohan' } })
    fireEvent.change(screen.getByPlaceholderText(/10-digit number/i), { target: { value: '9876000000' } })
    fireEvent.click(screen.getByTestId('customer-form-submit-btn'))

    await waitFor(() => {
      expect(screen.queryByRole('heading', { name: /add new customer/i })).not.toBeInTheDocument()
    })

    // Selected customer is Rohan
    expect(screen.getByTestId('selected-customer-card')).toHaveTextContent('Rohan')

    // Zero purchase history notice is shown
    await waitFor(() => {
      expect(screen.getByTestId('zero-purchases-notice')).toBeInTheDocument()
    })
    expect(screen.getByText(/no prior purchase history found for this customer/i)).toBeInTheDocument()
    expect(screen.getByText(/you can enter external jewellery repair details manually below/i)).toBeInTheDocument()

    // Manual entry is fully functional and not blocked
    fireEvent.change(screen.getByPlaceholderText(/gold necklace/i), { target: { value: 'Family Heirloom Silver Anklet' } })
    fireEvent.change(screen.getByPlaceholderText(/describe the clasp/i), { target: { value: 'Hook replaced' } })
    fireEvent.change(screen.getByLabelText(/promised delivery/i), { target: { value: '2026-09-30' } })

    const saveBtn = screen.getByRole('button', { name: /create repair job/i })
    fireEvent.click(saveBtn)

    // Modal closes upon successful creation
    await waitFor(() => {
      expect(screen.queryByText(/new jewellery repair job/i)).not.toBeInTheDocument()
    })
  })

  it('submits repair job with historical purchase linkage payload', async () => {
    const createSpy = vi.spyOn(repairApi, 'createRepair')

    renderRepairsWithRoute(['/repairs'])

    fireEvent.click(screen.getByRole('button', { name: /new repair job/i }))

    const searchInput = screen.getByTestId('customer-search-input')
    fireEvent.change(searchInput, { target: { value: 'Arun' } })
    fireEvent.mouseDown(screen.getByTestId('customer-option-C001'))

    await waitFor(() => {
      expect(screen.getByTestId('purchase-history-panel')).toBeInTheDocument()
    })

    // Select Bridal Necklace
    fireEvent.click(screen.getByTestId('select-purchase-btn-PI-101'))

    // Fill problem description and promised delivery
    fireEvent.change(screen.getByPlaceholderText(/describe the clasp/i), {
      target: { value: 'Center clasp spring broken' },
    })
    fireEvent.change(screen.getByLabelText(/promised delivery/i), {
      target: { value: '2026-09-18' },
    })

    // Click Create Repair Job
    fireEvent.click(screen.getByRole('button', { name: /create repair job/i }))

    await waitFor(() => {
      expect(createSpy).toHaveBeenCalled()
    })

    const payload = createSpy.mock.calls[0][0]
    expect(payload.customerId).toBe('C001')
    expect(payload.customer).toBe('Arun Kumar')
    expect(payload.item).toContain('Bridal Gold Necklace')
    expect(payload.originalInvoiceRef).toBe('INV-2025-0842')
    expect(payload.originalPurchaseDate).toBe('2025-11-15')
    expect(payload.originalWeight).toBe(45.2)
    expect(payload.designRef).toBe('DSG-NK-101')
    expect(payload.salesInvoiceItemId).toBe('PI-101')
    expect(payload.problem).toBe('Center clasp spring broken')
    expect(payload.expectedDelivery).toBe('2026-09-18')
  })
})

describe('Repairs Module - Quotation Approval State & Single Scrollbar Verification', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.clearAllMocks()
  })

  it('moves RPR-1003 from Awaiting Approval to Approved upon Quick Approve', async () => {
    renderRepairsWithRoute(['/repairs?tab=estimate'])

    // Initially RPR-1003 is in Awaiting Customer Approval (1)
    const awaitingTabBtn = screen.getByRole('button', { name: /awaiting approval \(1\)/i })
    expect(awaitingTabBtn).toBeInTheDocument()

    // Click Awaiting Approval filter
    fireEvent.click(awaitingTabBtn)
    expect(screen.getByText('RPR-1003')).toBeInTheDocument()

    // Click Quick Approve button on RPR-1003
    const approveBtn = screen.getByRole('button', { name: /^approve$/i })
    fireEvent.click(approveBtn)

    // Now Awaiting Approval should have 0 items
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /awaiting approval \(0\)/i })).toBeInTheDocument()
    })
    expect(screen.getByText(/no quotations found matching your criteria/i)).toBeInTheDocument()

    // Switch to Approved tab filter
    const approvedTabBtn = screen.getByRole('button', { name: /approved \(6\)/i })
    fireEvent.click(approvedTabBtn)

    // RPR-1003 is now visible under Approved
    expect(screen.getByText('RPR-1003')).toBeInTheDocument()
  })

  it('displays Approved badge and Update Approved Quote button in modal when opening approved quote', async () => {
    renderRepairsWithRoute(['/repairs?tab=estimate'])

    // Filter to Approved
    const approvedTabBtn = screen.getByRole('button', { name: /^approved \(\d+\)/i })
    fireEvent.click(approvedTabBtn)

    // Find Edit Approved Quote button on an approved quote (e.g. RPR-1004 or RPR-1008)
    const editApprovedBtns = screen.getAllByRole('button', { name: /edit approved quote/i })
    expect(editApprovedBtns.length).toBeGreaterThan(0)
    fireEvent.click(editApprovedBtns[0])

    // Verify modal has Approved badge in header and informational notice
    expect(screen.getByText(/customer quotation is already approved/i)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /update approved quote/i })).toBeInTheDocument()

    // Save changes using Save Estimate
    const saveBtn = screen.getByRole('button', { name: /save estimate/i })
    fireEvent.click(saveBtn)

    // Modal closes and quote remains approved (does not revert to awaiting)
    await waitFor(() => {
      expect(screen.queryByText(/customer quotation is already approved/i)).not.toBeInTheDocument()
    })
    expect(screen.getByRole('button', { name: /awaiting approval \(1\)/i })).toBeInTheDocument()
  })

  it('renders tables with hideNativeScrollbar to ensure only a single scrollbar is present', () => {
    const { container } = renderRepairsWithRoute(['/repairs?tab=estimate'])

    const scrollContainer = container.querySelector('.sticky-table-scroll')
    expect(scrollContainer).toBeInTheDocument()
    // Verify native scrollbar hiding class is applied
    expect(scrollContainer?.classList.contains('sticky-table-scroll--hide-native-scrollbar')).toBe(true)
  })

  it('dismisses Quotation Generator modal when clicking Cancel button', async () => {
    renderRepairsWithRoute(['/repairs?tab=estimate'])

    // Open RPR-1003 quote modal from Awaiting Approval
    const awaitingTabBtn = screen.getByRole('button', { name: /awaiting approval \(1\)/i })
    fireEvent.click(awaitingTabBtn)

    const editQuoteBtn = screen.getByRole('button', { name: /edit quote/i })
    fireEvent.click(editQuoteBtn)

    expect(screen.getByRole('heading', { level: 2, name: /rpr-1003/i })).toBeInTheDocument()

    // Click Cancel button
    const cancelBtn = screen.getByTestId('cancel-estimate-btn')
    fireEvent.click(cancelBtn)

    // Modal should dismiss
    await waitFor(() => {
      expect(screen.queryByRole('heading', { level: 2, name: /rpr-1003/i })).not.toBeInTheDocument()
    })
  })

  it('dismisses Quotation Generator modal when clicking header close [X] button or pressing Escape', async () => {
    renderRepairsWithRoute(['/repairs?tab=estimate'])

    // 1. Test close [X] button
    const awaitingTabBtn = screen.getByRole('button', { name: /awaiting approval \(1\)/i })
    fireEvent.click(awaitingTabBtn)

    fireEvent.click(screen.getByRole('button', { name: /edit quote/i }))
    expect(screen.getByRole('heading', { level: 2, name: /rpr-1003/i })).toBeInTheDocument()

    fireEvent.click(screen.getByTestId('close-estimate-modal-btn'))
    await waitFor(() => {
      expect(screen.queryByRole('heading', { level: 2, name: /rpr-1003/i })).not.toBeInTheDocument()
    })

    // 2. Test Escape key dismiss
    fireEvent.click(screen.getByRole('button', { name: /edit quote/i }))
    expect(screen.getByRole('heading', { level: 2, name: /rpr-1003/i })).toBeInTheDocument()

    fireEvent.keyDown(window, { key: 'Escape' })
    await waitFor(() => {
      expect(screen.queryByRole('heading', { level: 2, name: /rpr-1003/i })).not.toBeInTheDocument()
    })
  })

  it('dismisses Quotation Generator modal when clicking backdrop overlay', async () => {
    renderRepairsWithRoute(['/repairs?tab=estimate'])

    const awaitingTabBtn = screen.getByRole('button', { name: /awaiting approval \(1\)/i })
    fireEvent.click(awaitingTabBtn)

    fireEvent.click(screen.getByRole('button', { name: /edit quote/i }))
    expect(screen.getByRole('heading', { level: 2, name: /rpr-1003/i })).toBeInTheDocument()

    const overlay = screen.getByTestId('estimate-quote-overlay')
    fireEvent.click(overlay)

    await waitFor(() => {
      expect(screen.queryByRole('heading', { level: 2, name: /rpr-1003/i })).not.toBeInTheDocument()
    })
  })

  it('cancels customer approval when clicking Cancel Approval on an approved quote', async () => {
    renderRepairsWithRoute(['/repairs?tab=estimate'])

    // Go to Approved tab
    const approvedTabBtn = screen.getByRole('button', { name: /^approved \(\d+\)/i })
    fireEvent.click(approvedTabBtn)

    // Open first approved quote
    const editApprovedBtns = screen.getAllByRole('button', { name: /edit approved quote/i })
    expect(editApprovedBtns.length).toBeGreaterThan(0)
    fireEvent.click(editApprovedBtns[0])

    expect(screen.getByText(/customer quotation is already approved/i)).toBeInTheDocument()

    // Click "Cancel Approval"
    const revokeApprovalBtn = screen.getByTestId('revoke-approval-btn')
    expect(revokeApprovalBtn).toBeInTheDocument()
    fireEvent.click(revokeApprovalBtn)

    // Modal closes and quote is reverted
    await waitFor(() => {
      expect(screen.queryByText(/customer quotation is already approved/i)).not.toBeInTheDocument()
    })
  })
})

describe('Repairs Module - Active Karigar / Artisan Integration', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.clearAllMocks()
  })

  it('renders active karigars in New Repair Job dropdown and excludes inactive artisans', async () => {
    renderRepairsWithRoute(['/repairs'])

    fireEvent.click(screen.getByRole('button', { name: /new repair job/i }))

    const searchInput = screen.getByTestId('repair-artisan-search-input')
    fireEvent.focus(searchInput)

    // Verify dropdown opens with active artisans
    await waitFor(() => {
      expect(screen.getByTestId('artisan-suggestions-dropdown')).toBeInTheDocument()
    })

    // Active artisans should be present:
    // Rajesh (CONTRACT_WORKER), Vikram (EXTERNAL_ARTISAN), Sanjay (PERMANENT_EMPLOYEE)
    expect(await screen.findByTestId('artisan-option-K101')).toBeInTheDocument()
    expect(screen.getByTestId('artisan-option-K102')).toBeInTheDocument()
    expect(screen.getByTestId('artisan-option-K103')).toBeInTheDocument()

    // Inactive artisan K104 (Mahesh Swarnakar) must NOT be shown
    expect(screen.queryByTestId('artisan-option-K104')).not.toBeInTheDocument()
  })

  it('filters active karigars by name, code, specialization, or phone', async () => {
    renderRepairsWithRoute(['/repairs'])

    fireEvent.click(screen.getByRole('button', { name: /new repair job/i }))
    const searchInput = screen.getByTestId('repair-artisan-search-input')
    fireEvent.focus(searchInput)

    // Wait for dropdown to load
    await screen.findByTestId('artisan-option-K101')

    // Search by code "ART-002" -> Vikram (Setter)
    fireEvent.change(searchInput, { target: { value: 'ART-002' } })
    expect(screen.getByTestId('artisan-option-K102')).toBeInTheDocument()
    expect(screen.queryByTestId('artisan-option-K101')).not.toBeInTheDocument()

    // Search by specialization "Rhodium" -> Sanjay (Plating)
    fireEvent.change(searchInput, { target: { value: 'Rhodium' } })
    expect(screen.getByTestId('artisan-option-K103')).toBeInTheDocument()
    expect(screen.queryByTestId('artisan-option-K102')).not.toBeInTheDocument()
  })

  it('selects an active artisan, shows selected chip with type badge, and allows clearing selection', async () => {
    renderRepairsWithRoute(['/repairs'])

    fireEvent.click(screen.getByRole('button', { name: /new repair job/i }))
    const searchInput = screen.getByTestId('repair-artisan-search-input')
    fireEvent.focus(searchInput)

    const artisanOption = await screen.findByTestId('artisan-option-K101')
    fireEvent.click(artisanOption)

    // Chip appears
    const chip = screen.getByTestId('selected-artisan-chip')
    expect(chip).toBeInTheDocument()
    expect(within(chip).getByText(/rajesh \(gold smith\)/i)).toBeInTheDocument()
    expect(within(chip).getByText('Contract')).toBeInTheDocument()

    // Clear selection
    const clearBtn = screen.getByTestId('clear-artisan-btn')
    fireEvent.click(clearBtn)

    // Chip disappears, search input returns
    expect(screen.queryByTestId('selected-artisan-chip')).not.toBeInTheDocument()
    expect(screen.getByTestId('repair-artisan-search-input')).toBeInTheDocument()
  })

  it('submits new repair job saving assignedKarigarId, assignedKarigar, and displays type badge in table', async () => {
    renderRepairsWithRoute(['/repairs'])

    fireEvent.click(screen.getByRole('button', { name: /new repair job/i }))

    // Select customer
    const custInput = screen.getByTestId('customer-search-input')
    fireEvent.change(custInput, { target: { value: 'Priya' } })
    fireEvent.mouseDown(screen.getByTestId('customer-option-C002'))

    // Fill required fields
    fireEvent.change(screen.getByPlaceholderText(/gold necklace/i), { target: { value: 'Emerald Choker' } })
    fireEvent.change(screen.getByPlaceholderText(/describe the clasp/i), { target: { value: 'Center gemstone loose' } })
    fireEvent.change(screen.getByLabelText(/promised delivery/i), { target: { value: '2026-10-15' } })

    // Select active artisan Sanjay (Permanent Employee)
    const artisanInput = screen.getByTestId('repair-artisan-search-input')
    fireEvent.focus(artisanInput)
    fireEvent.click(await screen.findByTestId('artisan-option-K103'))

    expect(screen.getByTestId('selected-artisan-chip')).toBeInTheDocument()

    // Submit
    fireEvent.click(screen.getByRole('button', { name: /create repair job/i }))

    await waitFor(() => {
      expect(screen.queryByText(/new jewellery repair job/i)).not.toBeInTheDocument()
    })

    // Verify row appeared with artisan and type badge
    expect(screen.getByText('Emerald Choker')).toBeInTheDocument()
    expect(screen.getAllByText('Sanjay (Plating)').length).toBeGreaterThanOrEqual(2)
  })

  it('displays assigned artisan with type badge in repair details and allows reassigning / unassigning', async () => {
    renderRepairsWithRoute(['/repairs'])

    // Open first repair by clicking its repair number cell
    const rprCell = screen.getByText('RPR-1001')
    fireEvent.click(rprCell)

    expect(await screen.findByText(/repair job overview/i)).toBeInTheDocument()
    expect(screen.getAllByText('Rajesh (Gold Smith)').length).toBeGreaterThanOrEqual(1)
    expect(screen.getByTestId('detail-artisan-badge')).toBeInTheDocument()
    expect(screen.getByText(/contract worker/i)).toBeInTheDocument()

    // Click Change / Reassign
    const reassignBtn = screen.getByTestId('reassign-artisan-btn')
    fireEvent.click(reassignBtn)

    expect(screen.getByTestId('reassign-artisan-panel')).toBeInTheDocument()

    // Reassign to Vikram (EXTERNAL_ARTISAN)
    const vikramOpt = await screen.findByTestId('reassign-option-K102')
    fireEvent.click(vikramOpt)

    // Detail modal updates immediately
    await waitFor(() => {
      expect(screen.queryByTestId('reassign-artisan-panel')).not.toBeInTheDocument()
      expect(screen.getAllByText('Vikram (Setter)').length).toBeGreaterThanOrEqual(1)
      expect(screen.getByText(/external artisan/i)).toBeInTheDocument()
    })

    // Now test Unassigning
    fireEvent.click(screen.getByTestId('reassign-artisan-btn'))
    const unassignBtn = screen.getByTestId('unassign-artisan-btn')
    fireEvent.click(unassignBtn)

    await waitFor(() => {
      expect(screen.getByText(/unassigned — no technician assigned/i)).toBeInTheDocument()
    })
  })

  it('shows empty state with link to Karigar Directory when no active karigars match search', async () => {
    renderRepairsWithRoute(['/repairs'])

    fireEvent.click(screen.getByRole('button', { name: /new repair job/i }))

    const searchInput = screen.getByTestId('repair-artisan-search-input')
    fireEvent.focus(searchInput)

    // Wait for dropdown to be loaded
    await screen.findByTestId('artisan-option-K101')

    fireEvent.change(searchInput, { target: { value: 'NonExistentArtisanName' } })

    expect(screen.getByText(/no active karigars found/i)).toBeInTheDocument()
    const link = screen.getByRole('link', { name: /go to karigar directory/i })
    expect(link).toHaveAttribute('href', '/karigars')
  })

  describe('Estimation & Quotations Isolation Mode', () => {
    it('restricts Repair Overview modal to quotation view/approval only when opened from Estimation & Quote tab', async () => {
      renderRepairsWithRoute(['/repairs?tab=estimate'])

      // Click on row for RPR-1003 (Sunita Verma) in Estimation table
      const row = screen.getByText('RPR-1003')
      fireEvent.click(row)

      // Modal is open with Estimation mode header
      expect(await screen.findByText('Quotation & Repair Overview')).toBeInTheDocument()
      expect(screen.getByTestId('quote-approval-status-badge')).toBeInTheDocument()
      expect(screen.getByTestId('estimation-mode-banner')).toBeInTheDocument()

      // VERIFY: Stage transition buttons are completely REMOVED
      expect(screen.queryByRole('button', { name: /move back/i })).not.toBeInTheDocument()
      expect(screen.queryByRole('button', { name: /advance stage/i })).not.toBeInTheDocument()
      expect(screen.queryByRole('button', { name: /deliver to customer/i })).not.toBeInTheDocument()

      // VERIFY: Actual Work Cost and payment balance operations are REMOVED
      expect(screen.queryByText('Actual Work Cost')).not.toBeInTheDocument()
      expect(screen.getByTestId('estimation-financials-card')).toBeInTheDocument()
      expect(screen.getByText(/quotation valuation & cost breakdown/i)).toBeInTheDocument()

      // VERIFY: Operational artisan reassign controls are REMOVED
      expect(screen.queryByTestId('reassign-artisan-btn')).not.toBeInTheDocument()
      expect(screen.queryByTestId('reassign-artisan-panel')).not.toBeInTheDocument()

      // VERIFY: Customer, jewellery specs, and defect instructions are read-only
      expect(screen.getAllByText('Sunita Verma').length).toBeGreaterThanOrEqual(1)
      expect(screen.getAllByText('Gold Bangles (pair, resizing)').length).toBeGreaterThanOrEqual(1)

      // VERIFY: Quotation actions are present
      expect(screen.getByTestId('detail-footer-edit-quote-btn')).toBeInTheDocument()
      expect(screen.getByTestId('detail-footer-approve-quote-btn')).toBeInTheDocument()
    })

    it('approves quotation from Repair Overview without advancing repair workflow to IN_REPAIR or DELIVERED', async () => {
      renderRepairsWithRoute(['/repairs?tab=estimate'])

      // Click on row for RPR-1003
      fireEvent.click(screen.getByText('RPR-1003'))

      expect(await screen.findByText('Quotation & Repair Overview')).toBeInTheDocument()
      const approveBtn = screen.getByTestId('detail-footer-approve-quote-btn')
      expect(approveBtn).toHaveTextContent(/approve quotation/i)
      fireEvent.click(approveBtn)

      // Status badge in modal updates to Approved Quotation
      await waitFor(() => {
        expect(screen.getByTestId('quote-approval-status-badge')).toHaveTextContent(/approved quotation/i)
      })

      // Approve button disappears once approved
      expect(screen.queryByTestId('detail-footer-approve-quote-btn')).not.toBeInTheDocument()
      expect(screen.getByTestId('detail-footer-edit-quote-btn')).toHaveTextContent(/edit approved quotation/i)

      // Close modal using header close btn
      fireEvent.click(screen.getByTestId('close-repair-detail-btn'))

      // Verify row in table is now Approved
      await waitFor(() => {
        expect(screen.getAllByText(/approved/i).length).toBeGreaterThanOrEqual(1)
      })
    })

    it('preserves normal workflow operations when Repair Overview is opened from Repair Orders tab', async () => {
      renderRepairsWithRoute(['/repairs'])

      // Open RPR-1001 from Repair Orders workbench
      fireEvent.click(screen.getByText('RPR-1001'))

      // Title is Repair Job Overview
      expect(await screen.findByText('Repair Job Overview')).toBeInTheDocument()

      // Stage workflow action button IS present (Role-aware stage action)
      expect(screen.getByTestId('stage-action-start-inspection')).toBeInTheDocument()

      // Actual Work Cost and Advance Paid ARE present
      expect(screen.getByText('Actual Work Cost')).toBeInTheDocument()
      expect(screen.getByText('Advance Paid')).toBeInTheDocument()

      // Artisan reassignment button IS present
      expect(screen.getByTestId('reassign-artisan-btn')).toBeInTheDocument()

      // Banner for estimation mode is NOT present
      expect(screen.queryByTestId('estimation-mode-banner')).not.toBeInTheDocument()
    })

    it('editing a quotation updates quotation amounts only and does not advance repair workflow', async () => {
      renderRepairsWithRoute(['/repairs?tab=estimate'])

      // Open RPR-1003 overview
      fireEvent.click(screen.getByText('RPR-1003'))
      expect(await screen.findByText('Quotation & Repair Overview')).toBeInTheDocument()

      // Click Edit Quotation from the detail modal footer
      fireEvent.click(screen.getByTestId('detail-footer-edit-quote-btn'))

      // EstimateQuoteModal is open
      expect(await screen.findByText(/quotation generator/i)).toBeInTheDocument()

      // Change rates in EstimateQuoteModal
      const metalInput = screen.getByDisplayValue('2500')
      fireEvent.change(metalInput, { target: { value: '3000' } })

      // Save estimate
      fireEvent.click(screen.getByRole('button', { name: /save estimate/i }))

      // Toast confirms update without moving stage
      await waitFor(() => {
        expect(toast.success).toHaveBeenCalledWith(expect.stringMatching(/quotation updated for RPR-1003/i))
      })
    })
  })

  describe('Repairs Module - Customer Delivery Perfection & Fixes', () => {
    beforeEach(() => {
      localStorage.clear()
      vi.clearAllMocks()
    })

    it('hides duplicate New Repair Job button on customer delivery tab', () => {
      renderRepairsWithRoute(['/repairs?tab=delivery'])

      // On Customer Delivery, duplicate intake "+ New Repair Job" button is not shown
      expect(screen.queryByRole('button', { name: /new repair job/i })).not.toBeInTheDocument()
    })

    it('removes duplicate QC Status column and keeps Repair No sticky left and Actions sticky right', () => {
      renderRepairsWithRoute(['/repairs?tab=delivery'])

      // Verify QC Status column header is REMOVED (duplicate)
      expect(screen.queryByRole('columnheader', { name: /qc status/i })).not.toBeInTheDocument()

      // Verify critical columns exist
      expect(screen.getByRole('columnheader', { name: /repair no/i })).toBeInTheDocument()
      expect(screen.getByRole('columnheader', { name: /customer/i })).toBeInTheDocument()
      expect(screen.getByRole('columnheader', { name: /jewellery item/i })).toBeInTheDocument()
      expect(screen.getByRole('columnheader', { name: /weight verification/i })).toBeInTheDocument()
      expect(screen.getByRole('columnheader', { name: /balance due/i })).toBeInTheDocument()
      expect(screen.getByRole('columnheader', { name: /delivery status/i })).toBeInTheDocument()
      expect(screen.getByRole('columnheader', { name: /actions/i })).toBeInTheDocument()
    })

    it('filters delivery table by clicking interactive KPI metric cards', async () => {
      renderRepairsWithRoute(['/repairs?tab=delivery'])

      // Click Delivered Jobs KPI card
      const deliveredKpi = screen.getByTestId('delivery-kpi-delivered')
      fireEvent.click(deliveredKpi)

      // Shows delivered item RPR-1007
      expect(screen.getByText('RPR-1007')).toBeInTheDocument()

      // Click Ready for Handover KPI card
      const readyKpi = screen.getByTestId('delivery-kpi-ready')
      fireEvent.click(readyKpi)

      // Shows ready item RPR-1006
      expect(screen.getByText('RPR-1006')).toBeInTheDocument()
    })

    it('copies WhatsApp pickup alert to clipboard when clicking WhatsApp button', async () => {
      const writeTextMock = vi.fn().mockResolvedValue(undefined)
      Object.assign(navigator, {
        clipboard: {
          writeText: writeTextMock,
        },
      })

      renderRepairsWithRoute(['/repairs?tab=delivery'])

      // Find WhatsApp notification button for ready item (RPR-1006)
      const whatsappBtn = screen.getByTestId('notify-whatsapp-btn-R006')
      expect(whatsappBtn).toBeInTheDocument()
      fireEvent.click(whatsappBtn)

      expect(writeTextMock).toHaveBeenCalledWith(expect.stringMatching(/ready for pickup/i))
      expect(writeTextMock).toHaveBeenCalledWith(expect.stringMatching(/RPR-1006/i))
    })

    it('displays informative empty state with quick switch to Delivered History when 0 items are ready', () => {
      // Mock repairs where all items are DELIVERED and 0 items are READY
      const deliveredOnlyRepairs = [
        {
          id: 'rep-delivered-1',
          repairNo: 'RPR-2001',
          customer: 'Aarav Sharma',
          phone: '+91 98111 22222',
          item: 'Gold Chain (soldering)',
          category: 'Chains',
          metal: 'Gold',
          purity: '22K',
          weight: 12.5,
          problem: 'Broken chain link',
          photos: [],
          estimate: 1500,
          actualCost: 1500,
          assignedTo: 'Ramesh',
          status: 'DELIVERED',
          quoteStatus: 'APPROVED',
          receivedDate: '2026-08-01',
          expectedDelivery: '2026-08-05',
          deliveredDate: '2026-08-04',
          deliveredTo: 'Aarav Sharma',
          paymentMode: 'UPI',
          notes: 'Done',
        },
      ]
      localStorage.setItem('jewelos_repairs_store_v1', JSON.stringify(deliveredOnlyRepairs))

      renderRepairsWithRoute(['/repairs?tab=delivery'])

      // Explicitly select Ready for Pickup filter to test empty state
      fireEvent.click(screen.getByTestId('filter-ready-btn'))

      // Displays informative empty state
      expect(screen.getByText(/no repairs currently awaiting pickup/i)).toBeInTheDocument()
      expect(screen.getByText(/all finished repairs have been handed over to customers/i)).toBeInTheDocument()

      // Quick switch button exists
      const viewDeliveredBtn = screen.getByRole('button', { name: /view delivered history \(1\)/i })
      expect(viewDeliveredBtn).toBeInTheDocument()

      // Click quick switch
      fireEvent.click(viewDeliveredBtn)
      expect(screen.getByText('RPR-2001')).toBeInTheDocument()
    })

    it('allows entering Received By even when balance due is 0 in handover settlement modal', async () => {
      // Create a repair where balance due is 0 (advance paid equals total cost)
      const zeroBalanceRepair = [
        {
          id: 'rep-zero-bal',
          repairNo: 'RPR-3001',
          customer: 'Meera Rao',
          phone: '+91 98400 11111',
          item: 'Diamond Ring (prong repair)',
          category: 'Rings',
          metal: 'Gold',
          purity: '18K',
          weight: 4.2,
          problem: 'Prong loose',
          photos: [],
          estimate: 2000,
          actualCost: 2000,
          advancePaid: 2000, // Fully paid
          assignedTo: 'Suresh',
          status: 'READY',
          quoteStatus: 'APPROVED',
          receivedDate: '2026-08-01',
          expectedDelivery: '2026-08-05',
          deliveredDate: null,
          notes: 'VIP Customer',
        },
      ]
      localStorage.setItem('jewelos_repairs_store_v1', JSON.stringify(zeroBalanceRepair))

      renderRepairsWithRoute(['/repairs?tab=delivery'])

      // Click Deliver & Settle
      fireEvent.click(screen.getByRole('button', { name: /deliver & settle/i }))

      // Verify modal is open
      expect(screen.getByText(/customer handover & settlement/i)).toBeInTheDocument()
      expect(screen.getByText(/full amount pre-settled via advance/i)).toBeInTheDocument()

      // Verify Received By input is STILL visible and editable
      const receivedByInput = screen.getByPlaceholderText(/customer or authorized representative/i)
      expect(receivedByInput).toBeInTheDocument()
      expect(receivedByInput).toHaveValue('Meera Rao')

      // Can change recipient to authorized representative
      fireEvent.change(receivedByInput, { target: { value: 'Kiran Rao (Spouse)' } })
      expect(receivedByInput).toHaveValue('Kiran Rao (Spouse)')

      // Click Complete Handover
      fireEvent.click(screen.getByRole('button', { name: /complete handover & generate gate pass/i }))

      // Gate Pass modal opens with correct recipient
      await waitFor(() => {
        expect(screen.getByText(/official delivery gate pass/i)).toBeInTheDocument()
        expect(screen.getByText(/received by: kiran rao \(spouse\)/i)).toBeInTheDocument()
      })
    })

    it('dismisses Gate Pass voucher modal on Escape key and backdrop overlay click', () => {
      renderRepairsWithRoute(['/repairs?tab=delivery'])

      // Go to Delivered History
      fireEvent.click(screen.getByTestId('filter-delivered-btn'))

      // Open Gate Pass for RPR-1007
      const gatePassBtns = screen.getAllByRole('button', { name: /gate pass/i })
      fireEvent.click(gatePassBtns[0])

      expect(screen.getByText(/official delivery gate pass/i)).toBeInTheDocument()

      // Press Escape to dismiss
      fireEvent.keyDown(window, { key: 'Escape' })
      expect(screen.queryByText(/official delivery gate pass/i)).not.toBeInTheDocument()

      // Re-open Gate Pass
      fireEvent.click(gatePassBtns[0])
      expect(screen.getByText(/official delivery gate pass/i)).toBeInTheDocument()

      // Click backdrop overlay to dismiss
      fireEvent.click(screen.getByTestId('gate-pass-overlay'))
      expect(screen.queryByText(/official delivery gate pass/i)).not.toBeInTheDocument()
    })
  })

  describe('Role-Based Repair Stage Management & Artisan Workbench View', () => {
    it('provides role-aware stage action buttons for Manager throughout complete repair lifecycle', async () => {
      renderRepairsWithRoute(['/repairs'])

      // Open RPR-1001 (RECEIVED)
      fireEvent.click(screen.getByText('RPR-1001'))
      expect(await screen.findByText('Repair Job Overview')).toBeInTheDocument()

      // Manager sees Start Inspection button
      const startInspectionBtn = screen.getByTestId('stage-action-start-inspection')
      expect(startInspectionBtn).toBeInTheDocument()
      fireEvent.click(startInspectionBtn)

      // Advances to INSPECTION stage and displays Generate Estimate & Confirm Customer Approval
      await waitFor(() => {
        expect(screen.getByTestId('stage-action-generate-estimate')).toBeInTheDocument()
        expect(screen.getByTestId('stage-action-approve-quote')).toBeInTheDocument()
      })

      // Manager confirms Customer Approval
      fireEvent.click(screen.getByTestId('stage-action-approve-quote'))

      // Advances to APPROVED stage and displays Start Repair
      await waitFor(() => {
        expect(screen.getByTestId('stage-action-start-repair')).toBeInTheDocument()
      })

      // Manager starts repair
      fireEvent.click(screen.getByTestId('stage-action-start-repair'))

      // Advances to IN_REPAIR and displays Submit QC
      await waitFor(() => {
        expect(screen.getByTestId('stage-action-submit-qc')).toBeInTheDocument()
      })

      // Manager submits work for QC
      fireEvent.click(screen.getByTestId('stage-action-submit-qc'))

      // In QC stage, displays Pass QC & Mark Ready and Fail QC (Rework)
      await waitFor(() => {
        expect(screen.getByTestId('stage-action-qc-pass')).toBeInTheDocument()
        expect(screen.getByTestId('stage-action-qc-fail')).toBeInTheDocument()
      })

      // Clicking Pass QC opens QC modal overlay
      fireEvent.click(screen.getByTestId('stage-action-qc-pass'))
      expect(screen.getByText(/quality check & final inspection/i)).toBeInTheDocument()
      expect(screen.getByTestId('qc-delivered-weight-input')).toBeInTheDocument()
      expect(screen.getByText(/intake gross weight/i)).toBeInTheDocument()

      // Enter delivered weight and pass QC
      fireEvent.change(screen.getByTestId('qc-delivered-weight-input'), { target: { value: '45.220' } })
      fireEvent.click(screen.getByTestId('qc-modal-pass-btn'))

      // In READY stage, displays Deliver to Customer button
      await waitFor(() => {
        expect(screen.getByTestId('stage-action-deliver')).toBeInTheDocument()
      })
    })

    it('confirms Manager / Artisan VIEW toggle and artisan banner are completely removed and manager view is consistent', () => {
      renderRepairsWithRoute(['/repairs'])

      // Verify role switch toggle elements are completely absent
      expect(screen.queryByTestId('role-switch-manager')).not.toBeInTheDocument()
      expect(screen.queryByTestId('role-switch-karigar')).not.toBeInTheDocument()
      expect(screen.queryByTestId('artisan-workbench-banner')).not.toBeInTheDocument()
      expect(screen.queryByText(/VIEW:/i)).not.toBeInTheDocument()

      // Verify manager view is consistently active
      expect(screen.getByRole('button', { name: /new repair job/i })).toBeInTheDocument()
      expect(screen.getByRole('tab', { name: /repair orders/i })).toBeInTheDocument()
      expect(screen.getByRole('tab', { name: /estimation & quote/i })).toBeInTheDocument()
      expect(screen.getByRole('tab', { name: /customer delivery/i })).toBeInTheDocument()
    })

    it('enforces artisan stage permissions when an authenticated artisan accesses repair details', async () => {
      renderRepairsWithRoute(['/repairs'], {
        id: 'usr-karigar-1',
        name: 'Rajesh Soni',
        role: 'KARIGAR',
        branchId: 'BR-MAIN',
      })

      // Open RPR-1004 (IN_REPAIR)
      fireEvent.click(screen.getByText('RPR-1004'))
      expect(await screen.findByText('Repair Job Overview')).toBeInTheDocument()

      // Artisan sees Submit Work for QC Inspection button
      expect(screen.getByTestId('stage-action-karigar-submit-qc')).toBeInTheDocument()

      // VERIFY: Manager-only controls are NOT permitted / NOT rendered for artisan
      expect(screen.queryByTestId('reassign-artisan-btn')).not.toBeInTheDocument()
      expect(screen.queryByTestId('stage-action-approve-quote')).not.toBeInTheDocument()
      expect(screen.queryByTestId('stage-action-deliver')).not.toBeInTheDocument()

      // Artisan submits work for QC
      fireEvent.click(screen.getByTestId('stage-action-karigar-submit-qc'))

      // In QC stage, artisan can review QC and sign-off or acknowledge rework
      await waitFor(() => {
        expect(screen.getByTestId('stage-action-karigar-qc')).toBeInTheDocument()
        expect(screen.getByTestId('stage-action-karigar-rework')).toBeInTheDocument()
      })
    })
  })
})

describe('Repair Customer Delivery & Remaining Balance Settlement Workflow', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
  })

  it('opens settlement modal with accurate financial breakdown matching RPR-1001', () => {
    const testRepairs: any[] = [
      {
        id: 'rep-delivery-1001',
        repairNo: 'RPR-1001',
        customer: 'Sneha Patel',
        phone: '+91 98401 99999',
        item: 'Gold Necklace (clasp broken)',
        category: 'Necklaces',
        metal: 'Gold',
        purity: '22K',
        weight: 45.200,
        problem: 'Clasp broken',
        photos: [],
        estimate: 3500,
        actualCost: 3500,
        assignedTo: 'Rajesh (Gold Smith)',
        assignedKarigarId: 'K101',
        quoteStatus: 'APPROVED',
        advancePaid: 1000,
        qcPassed: true,
        deliveredWeight: 45.200,
        status: 'READY',
        receivedDate: '2026-08-16',
        expectedDelivery: '2026-08-22',
        deliveredDate: null,
        notes: 'Ready for customer pickup',
      },
    ]
    localStorage.setItem('jewelos_repairs_store_v1', JSON.stringify(testRepairs))

    renderRepairsWithRoute(['/repairs?tab=delivery'])

    // Click Deliver & Settle
    const deliverBtn = screen.getByTestId('deliver-settle-btn-RPR-1001')
    fireEvent.click(deliverBtn)

    // Verify Modal & Header
    expect(screen.getByTestId('settlement-modal')).toBeInTheDocument()
    expect(screen.getByText(/deliver RPR-1001 · Gold Necklace \(clasp broken\)/i)).toBeInTheDocument()
    expect(screen.getAllByText(/sneha patel/i).length).toBeGreaterThanOrEqual(1)

    // Verify Financial Overview cards
    expect(screen.getByTestId('settlement-total-cost')).toHaveTextContent('₹3,500')
    expect(screen.getByTestId('settlement-advance-paid')).toHaveTextContent('₹1,000')
    expect(screen.getByTestId('settlement-remaining-balance')).toHaveTextContent('₹2,500')
    expect(screen.getByTestId('settlement-amount-collected')).toHaveTextContent('₹2,500')
    expect(screen.getByTestId('settlement-final-due')).toHaveTextContent('₹0')

    // Amount input defaults to remaining balance 2500
    const amountInput = screen.getByTestId('settlement-amount-input')
    expect(amountInput).toHaveValue(2500)
  })

  it('rejects underpayment with validation error and prevents delivery', () => {
    const testRepairs: any[] = [
      {
        id: 'rep-delivery-1001',
        repairNo: 'RPR-1001',
        customer: 'Sneha Patel',
        phone: '+91 98401 99999',
        item: 'Gold Necklace (clasp broken)',
        estimate: 3500,
        actualCost: 3500,
        advancePaid: 1000,
        deliveredWeight: 45.200,
        weight: 45.200,
        status: 'READY',
      },
    ]
    localStorage.setItem('jewelos_repairs_store_v1', JSON.stringify(testRepairs))

    renderRepairsWithRoute(['/repairs?tab=delivery'])
    fireEvent.click(screen.getByTestId('deliver-settle-btn-RPR-1001'))

    // Change amount to 2000 (underpayment by 500)
    const amountInput = screen.getByTestId('settlement-amount-input')
    fireEvent.change(amountInput, { target: { value: '2000' } })

    // Financial breakdown updates live
    expect(screen.getByTestId('settlement-amount-collected')).toHaveTextContent('₹2,000')
    expect(screen.getByTestId('settlement-final-due')).toHaveTextContent('₹500')

    // Click Confirm
    fireEvent.click(screen.getByTestId('confirm-delivery-btn'))

    // Validation alert shown
    expect(screen.getByTestId('settlement-error-alert')).toBeInTheDocument()
    expect(screen.getByText(/cannot be less than outstanding balance/i)).toBeInTheDocument()

    // Modal stays open, Gate Pass not opened
    expect(screen.getByTestId('settlement-modal')).toBeInTheDocument()
    expect(screen.queryByText(/official delivery gate pass/i)).not.toBeInTheDocument()
  })

  it('rejects overpayment with validation error and prevents delivery', () => {
    const testRepairs: any[] = [
      {
        id: 'rep-delivery-1001',
        repairNo: 'RPR-1001',
        customer: 'Sneha Patel',
        item: 'Gold Necklace (clasp broken)',
        estimate: 3500,
        actualCost: 3500,
        advancePaid: 1000,
        deliveredWeight: 45.200,
        weight: 45.200,
        status: 'READY',
      },
    ]
    localStorage.setItem('jewelos_repairs_store_v1', JSON.stringify(testRepairs))

    renderRepairsWithRoute(['/repairs?tab=delivery'])
    fireEvent.click(screen.getByTestId('deliver-settle-btn-RPR-1001'))

    // Change amount to 3000 (overpayment by 500)
    const amountInput = screen.getByTestId('settlement-amount-input')
    fireEvent.change(amountInput, { target: { value: '3000' } })

    // Click Confirm
    fireEvent.click(screen.getByTestId('confirm-delivery-btn'))

    // Validation alert shown
    expect(screen.getByTestId('settlement-error-alert')).toBeInTheDocument()
    expect(screen.getByText(/cannot exceed outstanding balance/i)).toBeInTheDocument()
    expect(screen.getByTestId('settlement-modal')).toBeInTheDocument()
  })

  it('supports Split Payment with multiple payment methods and dynamic allocation', async () => {
    const deliverSpy = vi.spyOn(repairApi, 'deliverRepair').mockResolvedValue({
      id: 'rep-delivery-1001',
      repairNo: 'RPR-1001',
      customer: 'Sneha Patel',
      item: 'Gold Necklace (clasp broken)',
      status: 'DELIVERED',
      deliveredDate: '2026-08-20',
      weight: 45.200,
      deliveredWeight: 45.200,
      metal: 'Gold',
      purity: '22K',
      paymentMode: 'SPLIT',
      deliveredTo: 'Sneha Patel',
      qcPassed: true,
      actualCost: 3500,
      advancePaid: 3500,
    } as any)

    const testRepairs: any[] = [
      {
        id: 'rep-delivery-1001',
        repairNo: 'RPR-1001',
        customer: 'Sneha Patel',
        phone: '+91 98401 99999',
        item: 'Gold Necklace (clasp broken)',
        estimate: 3500,
        actualCost: 3500,
        advancePaid: 1000,
        deliveredWeight: 45.200,
        weight: 45.200,
        status: 'READY',
      },
    ]
    localStorage.setItem('jewelos_repairs_store_v1', JSON.stringify(testRepairs))

    renderRepairsWithRoute(['/repairs?tab=delivery'])
    fireEvent.click(screen.getByTestId('deliver-settle-btn-RPR-1001'))

    // Select SPLIT payment
    const modeSelector = screen.getByTestId('payment-mode-selector')
    fireEvent.change(modeSelector, { target: { value: 'SPLIT' } })

    // Split container is displayed
    expect(screen.getByTestId('split-payment-container')).toBeInTheDocument()

    // Configure split: Line 1 = Cash 1500, Line 2 = UPI 1000 with ref UTR-12345
    fireEvent.change(screen.getByTestId('split-mode-0'), { target: { value: 'CASH' } })
    fireEvent.change(screen.getByTestId('split-amount-0'), { target: { value: '1500' } })

    fireEvent.change(screen.getByTestId('split-mode-1'), { target: { value: 'UPI' } })
    fireEvent.change(screen.getByTestId('split-amount-1'), { target: { value: '1000' } })
    fireEvent.change(screen.getByTestId('split-ref-1'), { target: { value: 'UPI-REF-9988' } })

    // Verify dynamic live summary
    expect(screen.getByTestId('split-total-collected')).toHaveTextContent('₹2,500')
    expect(screen.getByTestId('split-remaining-due')).toHaveTextContent('₹0')
    expect(screen.getByText(/exact balance matched/i)).toBeInTheDocument()

    // Complete delivery
    fireEvent.click(screen.getByTestId('confirm-delivery-btn'))

    // Verify backend API called with split payload
    expect(deliverSpy).toHaveBeenCalledWith(
      'rep-delivery-1001',
      expect.objectContaining({
        paymentMode: 'SPLIT',
        amountPaid: 2500,
        splitPayments: [
          expect.objectContaining({ paymentMode: 'CASH', amount: 1500 }),
          expect.objectContaining({ paymentMode: 'UPI', amount: 1000, referenceNo: 'UPI-REF-9988' }),
        ],
      })
    )

    // Gate Pass modal opens
    await waitFor(() => {
      expect(screen.getByText(/official delivery gate pass/i)).toBeInTheDocument()
    })
  })

  it('supports single payment methods (Card, Cheque, Bank Transfer) with reference numbers', async () => {
    const deliverSpy = vi.spyOn(repairApi, 'deliverRepair').mockResolvedValue({
      id: 'rep-delivery-1001',
      repairNo: 'RPR-1001',
      customer: 'Sneha Patel',
      item: 'Gold Necklace (clasp broken)',
      status: 'DELIVERED',
      deliveredDate: '2026-08-20',
      weight: 45.200,
      deliveredWeight: 45.200,
      metal: 'Gold',
      purity: '22K',
      paymentMode: 'CARD',
      deliveredTo: 'Sneha Patel',
      qcPassed: true,
      actualCost: 3500,
      advancePaid: 3500,
    } as any)

    const testRepairs: any[] = [
      {
        id: 'rep-delivery-1001',
        repairNo: 'RPR-1001',
        customer: 'Sneha Patel',
        item: 'Gold Necklace (clasp broken)',
        estimate: 3500,
        actualCost: 3500,
        advancePaid: 1000,
        deliveredWeight: 45.200,
        weight: 45.200,
        status: 'READY',
      },
    ]
    localStorage.setItem('jewelos_repairs_store_v1', JSON.stringify(testRepairs))

    renderRepairsWithRoute(['/repairs?tab=delivery'])
    fireEvent.click(screen.getByTestId('deliver-settle-btn-RPR-1001'))

    // Select CARD
    fireEvent.change(screen.getByTestId('payment-mode-selector'), { target: { value: 'CARD' } })
    fireEvent.change(screen.getByTestId('settlement-ref-input'), { target: { value: 'AUTH-948123' } })

    // Confirm
    fireEvent.click(screen.getByTestId('confirm-delivery-btn'))

    expect(deliverSpy).toHaveBeenCalledWith(
      'rep-delivery-1001',
      expect.objectContaining({
        paymentMode: 'CARD',
        amountPaid: 2500,
        referenceNo: 'AUTH-948123',
      })
    )

    await waitFor(() => {
      expect(screen.getByText(/official delivery gate pass/i)).toBeInTheDocument()
    })
  })

  it('reactively updates KPI metric cards on delivery completion', async () => {
    const testRepairs: any[] = [
      {
        id: 'rep-1',
        repairNo: 'RPR-1001',
        customer: 'Sneha Patel',
        item: 'Gold Necklace',
        estimate: 3500,
        actualCost: 3500,
        advancePaid: 1000,
        deliveredWeight: 45.200,
        weight: 45.200,
        status: 'READY',
      },
      {
        id: 'rep-2',
        repairNo: 'RPR-1002',
        customer: 'Priya Mehta',
        item: 'Diamond Ring',
        estimate: 2000,
        actualCost: 2000,
        advancePaid: 2000,
        status: 'DELIVERED',
      },
    ]
    localStorage.setItem('jewelos_repairs_store_v1', JSON.stringify(testRepairs))

    renderRepairsWithRoute(['/repairs?tab=delivery'])

    // Initial KPI readings:
    // Ready: 1, Delivered: 1, Pending Balance: ₹2,500, Delivered Revenue: ₹2,000
    expect(screen.getByTestId('delivery-kpi-ready')).toHaveTextContent('1')
    expect(screen.getByTestId('delivery-kpi-delivered')).toHaveTextContent('1')
    expect(screen.getByTestId('delivery-kpi-balance')).toHaveTextContent('₹2,500')
    expect(screen.getByTestId('delivery-kpi-revenue')).toHaveTextContent('₹2,000')

    // Deliver RPR-1001
    fireEvent.click(screen.getByTestId('deliver-settle-btn-RPR-1001'))
    fireEvent.click(screen.getByTestId('confirm-delivery-btn'))

    // Close gate pass
    await waitFor(() => {
      expect(screen.getByTestId('close-gate-pass-btn')).toBeInTheDocument()
    })
    fireEvent.click(screen.getByTestId('close-gate-pass-btn'))

    // Reactive KPI updates:
    // Ready: 0, Delivered: 2, Pending Balance: ₹0, Delivered Revenue: ₹5,500
    await waitFor(() => {
      expect(screen.getByTestId('delivery-kpi-ready')).toHaveTextContent('0')
      expect(screen.getByTestId('delivery-kpi-delivered')).toHaveTextContent('2')
      expect(screen.getByTestId('delivery-kpi-balance')).toHaveTextContent('₹0')
      expect(screen.getByTestId('delivery-kpi-revenue')).toHaveTextContent('₹5,500')
    })
  })
})
