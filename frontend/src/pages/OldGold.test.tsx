import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { OldGold } from './OldGold'
import { MOCK_GOLD_RATES } from '@/api/goldRateApi'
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
    outstanding: 0,
    loyaltyPoints: 1200,
    lastPurchase: '2026-09-05T00:00:00.000Z',
    createdAt: '2026-02-01T00:00:00.000Z',
  },
]

const mockWarehouses = [
  { id: 'wh-main-1', code: 'MAIN-VLT', name: 'Main Vault', status: 'ACTIVE' },
  { id: 'wh-floor-2', code: 'FLR-VLT', name: 'Showroom Floor Vault', status: 'ACTIVE' },
]

const mockHistoricalReceipts = [
  {
    id: 'ogb-rec-1',
    buybackNumber: 'OGB-2026-0001',
    customerId: 'cust-1',
    itemDescription: 'Gold Necklace / Choker',
    grossWeight: '20.500',
    stoneWeight: '0.500',
    netWeight: '20.000',
    purity: '22K',
    fineWeight: '18.320',
    ratePerGram: '7250',
    assessedValue: '145000',
    meltingDeductionPercent: '2',
    meltingDeductionAmount: '2900',
    finalPayableValue: '142100',
    paymentStatus: 'BANK_TRANSFER',
    customer: mockExistingCustomers[0],
    createdAt: '2026-10-15T10:00:00.000Z',
  },
  {
    id: 'ogb-rec-2',
    buybackNumber: 'OGB-2026-0002',
    customerId: 'cust-2',
    itemDescription: 'Gold Bangle / Kada',
    grossWeight: '10.000',
    stoneWeight: '0.000',
    netWeight: '10.000',
    purity: '24K',
    fineWeight: '9.990',
    ratePerGram: '7870',
    assessedValue: '78700',
    meltingDeductionPercent: '0',
    meltingDeductionAmount: '0',
    finalPayableValue: '78700',
    paymentStatus: 'SETTLED_IN_EXCHANGE',
    customer: mockExistingCustomers[1],
    createdAt: '2026-10-16T12:00:00.000Z',
  },
]

describe('Old Gold Receipt Module Suite', () => {
  let queryClient: QueryClient

  beforeEach(() => {
    queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false },
        mutations: { retry: false },
      },
    })

    // Mock URL.createObjectURL and URL.revokeObjectURL for image preview
    if (!window.URL.createObjectURL) {
      window.URL.createObjectURL = vi.fn((file: any) => `blob:mock-url-${file.name}`)
    }
    window.scrollTo = vi.fn()
    window.print = vi.fn()

    const defaultFetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      if (url.includes('/gold-rates/current')) {
        return new Response(JSON.stringify(MOCK_GOLD_RATES), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        })
      }
      if (url.includes('/sales/old-gold') && init?.method === 'POST') {
        const body = JSON.parse(init.body as string)
        const chosenWh = mockWarehouses.find(w => w.id === body.warehouseId) || mockWarehouses[0]
        return new Response(JSON.stringify({
          data: {
            id: 'ogb-rec-101',
            buybackNumber: 'OGB-2026-9999',
            customerId: body.customerId,
            itemDescription: body.itemDescription,
            grossWeight: body.grossWeight,
            stoneWeight: body.stoneWeight,
            netWeight: body.netWeight,
            purity: body.purity,
            fineWeight: body.fineWeight,
            ratePerGram: body.ratePerGram,
            assessedValue: body.netWeight * body.ratePerGram,
            meltingDeductionPercent: 0,
            meltingDeductionAmount: 0,
            finalPayableValue: body.netWeight * body.ratePerGram,
            paymentStatus: body.paymentStatus,
            warehouseId: chosenWh.id,
            warehouseName: chosenWh.name,
            inventoryItemId: 'inv-scrap-101',
            scrapSku: 'OGB-SKU-000101',
            processingStatus: 'IN_STOCK',
            createdAt: new Date().toISOString(),
          }
        }), {
          status: 201,
          headers: { 'content-type': 'application/json' },
        })
      }
      if (url.includes('/sales/old-gold') && (!init || !init.method || init.method === 'GET')) {
        return new Response(JSON.stringify({ data: mockHistoricalReceipts }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        })
      }
      if (url.includes('/warehouses')) {
        return new Response(JSON.stringify({ success: true, data: mockWarehouses }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        })
      }
      if (url.includes('/customers') && init?.method === 'POST') {
        const body = JSON.parse(init.body as string)
        return new Response(JSON.stringify({
          id: 'cust-new-99',
          firstName: body.firstName,
          lastName: body.lastName || '',
          mobile: body.mobile,
          city: body.city || '',
          outstanding: 0,
        }), {
          status: 201,
          headers: { 'content-type': 'application/json' },
        })
      }
      if (url.includes('/customers')) {
        return new Response(JSON.stringify(mockExistingCustomers), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        })
      }
      return new Response(JSON.stringify([]), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      })
    })

    vi.stubGlobal('fetch', defaultFetch)
  })

  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
    vi.clearAllMocks()
  })

  function renderOldGold() {
    return render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={['/old-gold']}>
          <Routes>
            <Route path="/old-gold" element={<OldGold />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    )
  }

  it('renders Old Gold page with header, search input, gold valuation, and numeric inputs', () => {
    renderOldGold()

    expect(screen.getByText('Old Gold Receipt')).toBeTruthy()
    expect(screen.getByPlaceholderText(/search customer by full\/partial name or mobile/i)).toBeTruthy()
    expect(screen.getByText('2. Gold Assessment & Valuation')).toBeTruthy()
    expect(screen.getByTestId('gross-weight-input')).toBeTruthy()
    expect(screen.getByTestId('deduction-weight-input')).toBeTruthy()
    expect(screen.getByTestId('purity-select')).toBeTruthy()
    expect(screen.getByTestId('gold-rate-input')).toBeTruthy()
  })

  it('searches customer by partial name, displays dropdown suggestions, and allows selection', async () => {
    renderOldGold()

    const searchInput = screen.getByPlaceholderText(/search customer by full\/partial name or mobile/i)
    fireEvent.focus(searchInput)
    fireEvent.change(searchInput, { target: { value: 'Arun' } })

    // Suggestions dropdown appears
    await waitFor(() => {
      expect(screen.getByTestId('customer-suggestions-dropdown')).toBeTruthy()
    })

    expect(screen.getByText('Arun Kumar')).toBeTruthy()
    expect(screen.getByText('9876543210')).toBeTruthy()

    // Click on suggestion
    fireEvent.mouseDown(screen.getByText('Arun Kumar'))

    // Customer is selected and banner appears with ID
    await waitFor(() => {
      expect(screen.getByTestId('selected-customer-banner')).toBeTruthy()
      expect(screen.getByText(/cust-1/i)).toBeTruthy()
    })

    expect(toast.success).toHaveBeenCalledWith(expect.stringContaining('Arun Kumar'))
  })

  it('searches customer by phone number with formatting characters and normalizes digits', async () => {
    renderOldGold()

    const searchInput = screen.getByPlaceholderText(/search customer by full\/partial name or mobile/i)
    fireEvent.focus(searchInput)
    fireEvent.change(searchInput, { target: { value: '9845 12' } })

    await waitFor(() => {
      expect(screen.getByTestId('customer-suggestions-dropdown')).toBeTruthy()
    })

    expect(screen.getByText('Priya Mehta')).toBeTruthy()
    expect(screen.getByText('9845123456')).toBeTruthy()

    // Select Priya Mehta
    fireEvent.mouseDown(screen.getByText('Priya Mehta'))

    await waitFor(() => {
      expect(screen.getByTestId('selected-customer-banner')).toBeTruthy()
      expect(screen.getByText(/cust-2/i)).toBeTruthy()
    })
  })

  it('supports keyboard navigation (ArrowDown, Enter) to select customer', async () => {
    renderOldGold()

    const searchInput = screen.getByPlaceholderText(/search customer by full\/partial name or mobile/i)
    fireEvent.focus(searchInput)
    fireEvent.change(searchInput, { target: { value: 'Mehta' } })

    await waitFor(() => {
      expect(screen.getByTestId('customer-suggestions-dropdown')).toBeTruthy()
    })

    // Press ArrowDown to highlight and Enter to select
    fireEvent.keyDown(searchInput, { key: 'ArrowDown' })
    fireEvent.keyDown(searchInput, { key: 'Enter' })

    await waitFor(() => {
      expect(screen.getByTestId('selected-customer-banner')).toBeTruthy()
      expect(screen.getByText(/cust-2/i)).toBeTruthy()
    })
  })

  it('shows clear empty state when no customer matches query', async () => {
    renderOldGold()

    const searchInput = screen.getByPlaceholderText(/search customer by full\/partial name or mobile/i)
    fireEvent.focus(searchInput)
    fireEvent.change(searchInput, { target: { value: 'ZzzNonExistent' } })

    await waitFor(() => {
      expect(screen.getByTestId('no-customer-found')).toBeTruthy()
      expect(screen.getByTestId('no-customer-found').textContent).toContain('ZzzNonExistent')
    })
  })

  it('opens CustomerForm modal when "+ New Customer" is clicked and auto-selects newly created customer', async () => {
    renderOldGold()

    const addBtn = screen.getByTestId('add-customer-btn')
    fireEvent.click(addBtn)

    // Modal opens
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Add New Customer' })).toBeTruthy()
    })

    // Fill form using exact placeholders
    fireEvent.change(screen.getByPlaceholderText('e.g. Arun'), { target: { value: 'Kavita' } })
    fireEvent.change(screen.getByPlaceholderText('10-digit number'), { target: { value: '9811223344' } })

    // Submit
    fireEvent.click(screen.getByTestId('customer-form-submit-btn'))

    await waitFor(() => {
      expect(screen.getByTestId('selected-customer-banner')).toBeTruthy()
      expect(screen.getByText('Kavita')).toBeTruthy()
      expect(screen.getByText(/cust-new-99/i)).toBeTruthy()
    })
  })

  it('calculates net weight, fine weight, and payable value live when weight, deduction, or rate changes', async () => {
    renderOldGold()

    const grossInput = screen.getByTestId('gross-weight-input')
    const deductInput = screen.getByTestId('deduction-weight-input')
    const rateInput = screen.getByTestId('gold-rate-input')

    // Set Gross = 10.500g, Deduct = 0.500g -> Net = 10.000g
    fireEvent.change(grossInput, { target: { value: '10.500' } })
    fireEvent.change(deductInput, { target: { value: '0.500' } })
    fireEvent.change(rateInput, { target: { value: '7000' } })

    // Net weight = 10.000g, Rate = ₹7,000/g -> Payable Value = ₹70,000
    await waitFor(() => {
      expect(screen.getByTestId('calculated-net-weight').textContent).toContain('10.000 g')
      expect(screen.getByTestId('final-payable-value').textContent).toContain('70,000')
    })

    // Now test changing deduction value
    fireEvent.change(deductInput, { target: { value: '0.550' } })

    // Deduct becomes 0.550g -> Net becomes 9.950g -> Payable = 9.950 * 7000 = ₹69,650
    await waitFor(() => {
      expect(screen.getByTestId('calculated-net-weight').textContent).toContain('9.950 g')
      expect(screen.getByTestId('final-payable-value').textContent).toContain('69,650')
    })
  })

  it('updates gold rate when purity dropdown is changed', async () => {
    renderOldGold()

    const puritySelect = screen.getByTestId('purity-select') as HTMLSelectElement
    const rateInput = screen.getByTestId('gold-rate-input') as HTMLInputElement

    // Default is 22K (rate 7250)
    expect(puritySelect.value).toBe('22K')
    expect(rateInput.value).toBe('7250')

    // Change to 24K (should update to 24K rate 7870)
    fireEvent.change(puritySelect, { target: { value: '24K' } })

    await waitFor(() => {
      expect(rateInput.value).toBe('7870')
    })

    // Change to 18K (should update to 18K rate 5900)
    fireEvent.change(puritySelect, { target: { value: '18K' } })

    await waitFor(() => {
      expect(rateInput.value).toBe('5900')
    })
  })

  it('supports photo upload, displays preview, and allows removing photo', async () => {
    renderOldGold()

    const file = new File(['fake-image-bytes'], 'gold_ring.jpg', { type: 'image/jpeg' })
    const fileInputs = document.querySelectorAll('input[type="file"]')
    const fileInput = fileInputs[0] as HTMLInputElement

    fireEvent.change(fileInput, { target: { files: [file] } })

    await waitFor(() => {
      expect(screen.getByText('gold_ring.jpg')).toBeTruthy()
    })

    expect(toast.success).toHaveBeenCalledWith(expect.stringContaining('Attached 1 photo'))

    // Remove photo
    const removePhotoBtn = screen.getByTitle('Remove photo')
    fireEvent.click(removePhotoBtn)

    await waitFor(() => {
      expect(screen.queryByText('gold_ring.jpg')).toBeNull()
    })
  })

  it('saves old gold receipt and displays receipt confirmation card with buyback number and breakdown', async () => {
    renderOldGold()

    // 1. Select customer
    const searchInput = screen.getByPlaceholderText(/search customer by full\/partial name or mobile/i)
    fireEvent.focus(searchInput)
    fireEvent.change(searchInput, { target: { value: 'Arun' } })
    await waitFor(() => {
      expect(screen.getByText('Arun Kumar')).toBeTruthy()
    })
    fireEvent.mouseDown(screen.getByText('Arun Kumar'))

    // 2. Enter weights
    const grossInput = screen.getByTestId('gross-weight-input')
    fireEvent.change(grossInput, { target: { value: '15.000' } })

    // 3. Click Save Receipt (initially shows "Save Receipt", not "Save & Print Receipt")
    const saveBtn = screen.getByTestId('save-receipt-btn')
    expect(saveBtn).toHaveTextContent(/Save Receipt/i)
    fireEvent.click(saveBtn)

    // 4. Receipt confirmation appears and Print Receipt button is shown after save
    await waitFor(() => {
      expect(screen.getByTestId('receipt-confirmation-card')).toBeTruthy()
      expect(screen.getByText(/Receipt Generated: OGB-2026-9999/)).toBeTruthy()
      expect(screen.getByText(/Receipt OGB-2026-9999 successfully saved!/)).toBeTruthy()
      expect(screen.getByTestId('print-receipt-btn')).toBeTruthy()
    })

    expect(toast.success).toHaveBeenCalledWith(expect.stringContaining('OGB-2026-9999 saved successfully'))

    // 5. Clicking Print Receipt triggers window.print
    const printBtn = screen.getByTestId('print-receipt-btn')
    fireEvent.click(printBtn)
    expect(window.print).toHaveBeenCalled()
  })

  it('renders receipt history tab with string decimal values without crashing, filters by query, and displays details modal', async () => {
    renderOldGold()

    // 1. Switch to Receipt History tab
    const historyTabBtn = screen.getByRole('button', { name: /receipt history/i })
    expect(historyTabBtn).toBeTruthy()
    fireEvent.click(historyTabBtn)

    // 2. Receipts should be visible and rendered safely
    await waitFor(() => {
      expect(screen.getByText('OGB-2026-0001')).toBeTruthy()
      expect(screen.getByText('OGB-2026-0002')).toBeTruthy()
    })

    // Verify weights and payable amounts formatted correctly
    expect(screen.getByText('20.000g')).toBeTruthy()
    expect(screen.getAllByText('10.000g').length).toBeGreaterThanOrEqual(1)
    expect(screen.getByText('₹1,42,100')).toBeTruthy()

    // 3. Search / filter in history tab
    const searchInput = screen.getByPlaceholderText(/search receipt, customer, phone/i)
    fireEvent.change(searchInput, { target: { value: 'Bangle' } })

    await waitFor(() => {
      expect(screen.queryByText('OGB-2026-0001')).toBeNull()
      expect(screen.getByText('OGB-2026-0002')).toBeTruthy()
    })

    // 4. Click View to open details modal
    const viewButtons = screen.getAllByRole('button', { name: /^view$/i })
    fireEvent.click(viewButtons[0])

    await waitFor(() => {
      expect(screen.getByTestId('history-receipt-modal')).toBeTruthy()
    })
    const modal = screen.getByTestId('history-receipt-modal')
    expect(within(modal).getByText(/OGB-2026-0002/)).toBeTruthy()
    expect(within(modal).getByText('SETTLED IN EXCHANGE')).toBeTruthy()

    // 5. Close details modal
    const closeBtn = within(modal).getByRole('button', { name: /close/i })
    fireEvent.click(closeBtn)

    await waitFor(() => {
      expect(screen.queryByTestId('history-receipt-modal')).toBeNull()
    })
  })

  it('supports selecting destination warehouse vault and ingesting into physical inventory', async () => {
    renderOldGold()

    // 1. Warehouse dropdown should be rendered and populated
    await waitFor(() => {
      const select = screen.getByTestId('warehouse-select') as HTMLSelectElement
      expect(select.options.length).toBeGreaterThan(1)
      expect(select.value).toBe('wh-main-1')
    })

    const whSelect = screen.getByTestId('warehouse-select') as HTMLSelectElement

    // 2. Breakdown card reflects destination vault
    const breakdownVault = screen.getByTestId('breakdown-destination-vault')
    expect(breakdownVault.textContent).toContain('Main Vault')

    // 3. Switch warehouse to Showroom Floor Vault
    fireEvent.change(whSelect, { target: { value: 'wh-floor-2' } })
    expect(whSelect.value).toBe('wh-floor-2')
    expect(breakdownVault.textContent).toContain('Showroom Floor Vault')

    // 4. Select Customer
    const searchInput = screen.getByPlaceholderText(/search customer by full\/partial name/i)
    fireEvent.focus(searchInput)
    fireEvent.change(searchInput, { target: { value: 'Arun' } })

    await waitFor(() => {
      expect(screen.getByRole('listbox')).toBeTruthy()
    })
    const options = screen.getAllByRole('option')
    fireEvent.mouseDown(options[0])

    await waitFor(() => {
      expect(screen.getByTestId('selected-customer-banner')).toBeTruthy()
    })

    // 5. Enter Gross Weight
    const grossInput = screen.getByTestId('gross-weight-input')
    fireEvent.change(grossInput, { target: { value: '15.5' } })

    // 6. Submit receipt
    const saveBtn = screen.getByTestId('save-receipt-btn')
    fireEvent.click(saveBtn)

    // 7. Verify confirmation voucher displays destination warehouse and IN_STOCK status
    await waitFor(() => {
      expect(screen.getByTestId('receipt-confirmation-card')).toBeTruthy()
    })
    const voucher = screen.getByTestId('receipt-confirmation-card')
    expect(within(voucher).getByText(/Showroom Floor Vault/)).toBeTruthy()
    expect(within(voucher).getByText(/IN_STOCK/)).toBeTruthy()
    expect(within(voucher).getByText(/View in Inventory/)).toBeTruthy()
  })
})
