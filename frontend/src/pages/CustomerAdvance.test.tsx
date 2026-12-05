import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router-dom'
import { CustomerAdvance } from './CustomerAdvance'
import { toast } from 'sonner'
import * as salesApiModule from '@/api/salesApi'
import * as customerApiModule from '@/api/customerApi'
import * as productApiModule from '@/api/productApi'
import * as csvExportModule from '@/utils/csvExport'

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

const MOCK_ADVANCES: salesApiModule.CustomerAdvance[] = [
  {
    id: 'adv-1',
    advanceNumber: 'ADV-TEST-001',
    companyId: 'comp-1',
    branchId: 'branch-1',
    customerId: 'cust-1',
    customer: { id: 'cust-1', firstName: 'Anita', lastName: 'Desai', mobile: '9876543210' },
    advanceDate: '2026-10-15T10:00:00Z',
    category: 'GOLD',
    productId: 'P002',
    product: { id: 'P002', sku: 'SKU-3892', name: '22K Gold Necklace Set', metalType: 'GOLD', purity: '22K' },
    itemDescription: '22K Gold Necklace Set for Wedding',
    amount: 50000,
    adjustedAmount: 0,
    paymentMode: 'CASH',
    referenceNo: 'CASH-RCPT-101',
    status: 'FULLY_PAID',
    notes: 'Advance for bridal choker',
    createdAt: '2026-10-15T10:00:00Z',
  },
  {
    id: 'adv-2',
    advanceNumber: 'ADV-TEST-002',
    companyId: 'comp-1',
    branchId: 'branch-1',
    customerId: 'cust-2',
    customer: { id: 'cust-2', firstName: 'Ravi', lastName: 'Teja', mobile: '9845123456' },
    advanceDate: '2026-10-16T14:30:00Z',
    category: 'DIAMOND',
    productId: 'P001',
    product: { id: 'P001', sku: 'SKU-4421', name: 'Diamond Solitaire Ring', metalType: 'DIAMOND', purity: '18K' },
    itemDescription: 'Engagement Diamond Ring',
    amount: 25000,
    adjustedAmount: 25000,
    paymentMode: 'UPI',
    referenceNo: 'UPI987234',
    status: 'CONVERTED',
    notes: 'Adjusted against invoice INV-104',
    invoiceId: 'inv-104',
    invoice: { id: 'inv-104', invoiceNumber: 'INV-104', invoiceDate: '2026-10-16', grandTotal: 65000, paidAmount: 25000, balanceAmount: 40000, status: 'PARTIALLY_PAID' },
    createdAt: '2026-10-16T14:30:00Z',
  },
  {
    id: 'adv-3',
    advanceNumber: 'ADV-TEST-003',
    companyId: 'comp-1',
    branchId: 'branch-1',
    customerId: 'cust-3',
    customer: { id: 'cust-3', firstName: 'Sunita', lastName: 'Verma', mobile: '9988776655' },
    advanceDate: '2026-10-17T09:00:00Z',
    category: 'PLATINUM',
    itemDescription: 'Platinum Couple Bands',
    amount: 10000,
    adjustedAmount: 0,
    paymentMode: 'CARD',
    referenceNo: 'POS-AUTH-441',
    status: 'REFUNDED',
    notes: 'Order cancelled, refunded to card',
    createdAt: '2026-10-17T09:00:00Z',
  },
  {
    id: 'adv-4',
    advanceNumber: 'ADV-TEST-004',
    companyId: 'comp-1',
    branchId: 'branch-1',
    customerId: 'cust-1',
    customer: { id: 'cust-1', firstName: 'Anita', lastName: 'Desai', mobile: '9876543210' },
    advanceDate: '2026-10-17T11:00:00Z',
    category: 'SILVER',
    itemDescription: '925 Silver Dinner Set',
    amount: 8000,
    adjustedAmount: 0,
    paymentMode: 'CASH',
    status: 'FULLY_PAID',
    createdAt: '2026-10-17T11:00:00Z',
  },
]

const MOCK_CUSTOMERS = [
  { id: 'cust-1', firstName: 'Anita', lastName: 'Desai', mobile: '9876543210', city: 'Mumbai', status: 'ACTIVE', outstanding: 0, loyaltyPoints: 300, createdAt: '2026-01-01', lastPurchase: null },
  { id: 'cust-2', firstName: 'Ravi', lastName: 'Teja', mobile: '9845123456', city: 'Bengaluru', status: 'ACTIVE', outstanding: 0, loyaltyPoints: 120, createdAt: '2026-01-01', lastPurchase: null },
]

const MOCK_PRODUCTS: productApiModule.Product[] = [
  { id: 'P001', sku: 'SKU-4421', name: 'Diamond Solitaire Ring', category: { id: 'cat-1', name: 'Rings' }, metalType: 'DIAMOND', productType: 'DIAMOND', purity: '18K', grossWeight: 4.5, netWeight: 4.2, status: 'ACTIVE' },
  { id: 'P002', sku: 'SKU-3892', name: '22K Gold Necklace Set', category: { id: 'cat-2', name: 'Necklaces' }, metalType: 'GOLD', productType: 'JEWELLERY', purity: '22K', grossWeight: 32.5, netWeight: 31.8, status: 'ACTIVE' },
  { id: 'P005', sku: 'SKU-6104', name: 'Platinum Chain', category: { id: 'cat-3', name: 'Chains' }, metalType: 'PLATINUM', productType: 'JEWELLERY', purity: '950', grossWeight: 18.0, netWeight: 18.0, status: 'ACTIVE' },
  { id: 'P007', sku: 'SKU-7712', name: '925 Sterling Silver Anklet', category: { id: 'cat-4', name: 'Anklets' }, metalType: 'SILVER', productType: 'JEWELLERY', purity: '925', grossWeight: 25.0, netWeight: 25.0, status: 'ACTIVE' },
  { id: 'P008', sku: 'SKU-8823', name: 'Navratna Gemstone Pendant', category: { id: 'cat-5', name: 'Others' }, metalType: 'OTHER', productType: 'GEMSTONE', purity: 'N/A', grossWeight: 8.0, netWeight: 6.5, status: 'ACTIVE' },
]

const MOCK_INVOICES: salesApiModule.SalesInvoice[] = [
  {
    id: 'inv-101',
    invoiceNumber: 'INV-101',
    customerId: 'cust-1',
    invoiceDate: '2026-10-17',
    status: 'POSTED',
    totalGrossWeight: 20,
    totalNetWeight: 18,
    grandTotal: 120000,
    paidAmount: 0,
    balanceAmount: 120000,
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

describe('CustomerAdvance Page Suite', () => {
  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
  })

  it('renders Customer Advances page with header, KPI cards, and advance ledger table with material badges', async () => {
    vi.spyOn(salesApiModule, 'useCustomerAdvances').mockReturnValue({
      data: MOCK_ADVANCES,
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as any)

    vi.spyOn(customerApiModule, 'useCustomers').mockReturnValue({
      data: MOCK_CUSTOMERS,
    } as any)

    vi.spyOn(productApiModule, 'useProducts').mockReturnValue({
      data: MOCK_PRODUCTS,
      isLoading: false,
    } as any)

    vi.spyOn(salesApiModule, 'useInvoices').mockReturnValue({
      data: MOCK_INVOICES,
      isLoading: false,
    } as any)

    renderWithClient(<CustomerAdvance />)

    expect(screen.getByRole('heading', { name: 'Customer Advances' })).toBeInTheDocument()
    expect(screen.getByText('Total Advances Received')).toBeInTheDocument()
    expect(screen.getAllByText('Active (Unadjusted)')[0]).toBeInTheDocument()
    expect(screen.getByText('Adjusted to Invoices')).toBeInTheDocument()

    // Table rows
    expect(screen.getByText('ADV-TEST-001')).toBeInTheDocument()
    expect(screen.getByText('ADV-TEST-002')).toBeInTheDocument()
    expect(screen.getByText('ADV-TEST-003')).toBeInTheDocument()
    expect(screen.getByText('ADV-TEST-004')).toBeInTheDocument()

    // Material badges rendered in table
    expect(screen.getAllByText('Gold').length).toBeGreaterThanOrEqual(1)
    expect(screen.getAllByText('Diamond').length).toBeGreaterThanOrEqual(1)
    expect(screen.getAllByText('Platinum').length).toBeGreaterThanOrEqual(1)
    expect(screen.getAllByText('Silver').length).toBeGreaterThanOrEqual(1)
  })

  it('filters advances by material category dropdown', async () => {
    vi.spyOn(salesApiModule, 'useCustomerAdvances').mockReturnValue({
      data: MOCK_ADVANCES,
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as any)

    vi.spyOn(customerApiModule, 'useCustomers').mockReturnValue({
      data: MOCK_CUSTOMERS,
    } as any)

    vi.spyOn(productApiModule, 'useProducts').mockReturnValue({
      data: MOCK_PRODUCTS,
      isLoading: false,
    } as any)

    vi.spyOn(salesApiModule, 'useInvoices').mockReturnValue({
      data: MOCK_INVOICES,
      isLoading: false,
    } as any)

    renderWithClient(<CustomerAdvance />)

    const categorySelect = screen.getByDisplayValue('All Materials')
    fireEvent.change(categorySelect, { target: { value: 'DIAMOND' } })

    // Only ADV-TEST-002 is DIAMOND
    expect(screen.getByText('ADV-TEST-002')).toBeInTheDocument()
    expect(screen.queryByText('ADV-TEST-001')).not.toBeInTheDocument()
    expect(screen.queryByText('ADV-TEST-003')).not.toBeInTheDocument()
    expect(screen.queryByText('ADV-TEST-004')).not.toBeInTheDocument()
  })

  it('opens Record Advance modal, selects customer, picks Diamond category and catalogue product, and records advance', async () => {
    vi.spyOn(salesApiModule, 'useCustomerAdvances').mockReturnValue({
      data: MOCK_ADVANCES,
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as any)

    vi.spyOn(customerApiModule, 'useCustomers').mockReturnValue({
      data: MOCK_CUSTOMERS,
    } as any)

    vi.spyOn(productApiModule, 'useProducts').mockReturnValue({
      data: MOCK_PRODUCTS,
      isLoading: false,
    } as any)

    vi.spyOn(salesApiModule, 'useInvoices').mockReturnValue({
      data: MOCK_INVOICES,
      isLoading: false,
    } as any)

    const mutateAsyncMock = vi.fn().mockResolvedValue({
      id: 'adv-new',
      advanceNumber: 'ADV-NEW-999',
      amount: 35000,
      category: 'DIAMOND',
      productId: 'P001',
      itemDescription: 'SKU-4421 - Diamond Solitaire Ring',
      paymentMode: 'UPI',
      customer: { firstName: 'Anita', lastName: 'Desai', mobile: '9876543210' },
      advanceDate: '2026-10-17T15:00:00Z',
    })

    vi.spyOn(salesApiModule, 'useCreateCustomerAdvance').mockReturnValue({
      mutateAsync: mutateAsyncMock,
      isPending: false,
    } as any)

    renderWithClient(<CustomerAdvance />)

    // Click Record Advance button
    const recordBtn = screen.getByRole('button', { name: /Record Advance/i })
    fireEvent.click(recordBtn)

    expect(screen.getByText('Record Customer Advance')).toBeInTheDocument()

    // Type customer in search and pick Anita
    const custInput = screen.getByPlaceholderText(/Type name or mobile/i)
    fireEvent.focus(custInput)
    fireEvent.change(custInput, { target: { value: 'Anita' } })

    const customerOptions = await screen.findAllByText('Anita Desai')
    fireEvent.click(customerOptions[customerOptions.length - 1])

    // Pick Diamond Material chip
    const diamondChip = screen.getByRole('button', { name: 'Diamond' })
    fireEvent.click(diamondChip)

    // Select Product from catalogue search
    const productInput = screen.getByPlaceholderText(/Search SKU or product name/i)
    fireEvent.focus(productInput)
    fireEvent.change(productInput, { target: { value: 'Solitaire' } })

    const productOptions = await screen.findAllByText(/Diamond Solitaire Ring/i)
    fireEvent.click(productOptions[productOptions.length - 1])

    // Enter Amount
    const amountInput = screen.getByPlaceholderText('e.g. 25000')
    fireEvent.change(amountInput, { target: { value: '35000' } })

    // Select UPI
    const upiBtn = screen.getByRole('button', { name: 'UPI' })
    fireEvent.click(upiBtn)

    // Save
    const saveBtn = screen.getByRole('button', { name: 'Save & Issue Receipt' })
    fireEvent.click(saveBtn)

    await waitFor(() => {
      expect(mutateAsyncMock).toHaveBeenCalledWith(expect.objectContaining({
        customerId: 'cust-1',
        amount: 35000,
        category: 'DIAMOND',
        productId: 'P001',
        paymentMode: 'UPI',
      }))
    })

    expect(toast.success).toHaveBeenCalledWith(expect.stringContaining('recorded successfully'))
  })

  it('opens Edit Intended Item modal and updates category and custom item description', async () => {
    vi.spyOn(salesApiModule, 'useCustomerAdvances').mockReturnValue({
      data: MOCK_ADVANCES,
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as any)

    vi.spyOn(customerApiModule, 'useCustomers').mockReturnValue({
      data: MOCK_CUSTOMERS,
    } as any)

    vi.spyOn(productApiModule, 'useProducts').mockReturnValue({
      data: MOCK_PRODUCTS,
      isLoading: false,
    } as any)

    vi.spyOn(salesApiModule, 'useInvoices').mockReturnValue({
      data: MOCK_INVOICES,
      isLoading: false,
    } as any)

    const updateMutateMock = vi.fn().mockResolvedValue({
      id: 'adv-1',
      category: 'PLATINUM',
      itemDescription: 'Swapped to Platinum bridal set',
    })

    vi.spyOn(salesApiModule, 'useUpdateCustomerAdvance').mockReturnValue({
      mutateAsync: updateMutateMock,
      isPending: false,
    } as any)

    renderWithClient(<CustomerAdvance />)

    // Click edit button on first row (ADV-TEST-001)
    const editBtns = screen.getAllByTitle(/Edit Intended/i)
    fireEvent.click(editBtns[0])

    expect(screen.getByText(/Update Intended Item & Material/i)).toBeInTheDocument()

    // Change material to Platinum
    const platChip = screen.getByRole('button', { name: 'Platinum' })
    fireEvent.click(platChip)

    // Update description
    const descInput = screen.getByPlaceholderText(/18K Diamond Solitaire Ring/i)
    fireEvent.change(descInput, { target: { value: 'Swapped to Platinum bridal set' } })

    // Save changes
    const saveBtn = screen.getByRole('button', { name: 'Save Changes' })
    fireEvent.click(saveBtn)

    await waitFor(() => {
      expect(updateMutateMock).toHaveBeenCalledWith({
        id: 'adv-1',
        data: expect.objectContaining({
          category: 'PLATINUM',
          itemDescription: 'Swapped to Platinum bridal set',
        }),
      })
    })

    expect(toast.success).toHaveBeenCalledWith(expect.stringContaining('updated successfully'))
  })

  it('opens Apply to Invoice modal and applies advance to eligible sales invoice', async () => {
    vi.spyOn(salesApiModule, 'useCustomerAdvances').mockReturnValue({
      data: MOCK_ADVANCES,
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as any)

    vi.spyOn(customerApiModule, 'useCustomers').mockReturnValue({
      data: MOCK_CUSTOMERS,
    } as any)

    vi.spyOn(productApiModule, 'useProducts').mockReturnValue({
      data: MOCK_PRODUCTS,
      isLoading: false,
    } as any)

    vi.spyOn(salesApiModule, 'useInvoices').mockReturnValue({
      data: MOCK_INVOICES,
      isLoading: false,
    } as any)

    const applyMutateMock = vi.fn().mockResolvedValue({
      advance: { id: 'adv-1', status: 'PARTIALLY_PAID' },
      appliedAmount: 50000,
      invoiceNumber: 'INV-101',
      invoiceBalanceRemaining: 70000,
    })

    vi.spyOn(salesApiModule, 'useApplyCustomerAdvance').mockReturnValue({
      mutateAsync: applyMutateMock,
      isPending: false,
    } as any)

    renderWithClient(<CustomerAdvance />)

    // Click Apply button on ADV-TEST-001
    const applyBtns = screen.getAllByRole('button', { name: /Apply/i })
    fireEvent.click(applyBtns[0])

    expect(screen.getByText(/Apply Advance to Sales Invoice/i)).toBeInTheDocument()
    expect(screen.getByText('INV-101')).toBeInTheDocument()

    // Click on invoice INV-101
    const invoiceCard = screen.getByText('INV-101')
    fireEvent.click(invoiceCard)

    // Confirm & Apply
    const confirmBtn = screen.getByRole('button', { name: /Confirm & Apply Adjustment/i })
    fireEvent.click(confirmBtn)

    await waitFor(() => {
      expect(applyMutateMock).toHaveBeenCalledWith({
        id: 'adv-1',
        data: expect.objectContaining({
          invoiceId: 'inv-101',
          amount: 50000,
        }),
      })
    })

    expect(toast.success).toHaveBeenCalledWith(expect.stringContaining('adjusted against Invoice INV-101'))
  })

  it('opens printable advance voucher modal showing intended material and product details', async () => {
    vi.spyOn(salesApiModule, 'useCustomerAdvances').mockReturnValue({
      data: MOCK_ADVANCES,
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as any)

    vi.spyOn(customerApiModule, 'useCustomers').mockReturnValue({
      data: MOCK_CUSTOMERS,
    } as any)

    vi.spyOn(productApiModule, 'useProducts').mockReturnValue({
      data: MOCK_PRODUCTS,
      isLoading: false,
    } as any)

    vi.spyOn(salesApiModule, 'useInvoices').mockReturnValue({
      data: MOCK_INVOICES,
      isLoading: false,
    } as any)

    renderWithClient(<CustomerAdvance />)

    const voucherButtons = screen.getAllByRole('button', { name: /Voucher/i })
    fireEvent.click(voucherButtons[0]) // ADV-TEST-001

    expect(screen.getByText('Customer Advance Receipt Voucher')).toBeInTheDocument()
    expect(screen.getByText('ADVANCE PAYMENT RECEIPT')).toBeInTheDocument()
    expect(screen.getByText('JEWELOS FINE JEWELLERY')).toBeInTheDocument()
    expect(screen.getByText('Intended Jewellery Material:')).toBeInTheDocument()
    expect(screen.getByText('Intended Item / Description:')).toBeInTheDocument()
    expect(screen.getByText('SKU-3892 - 22K Gold Necklace Set')).toBeInTheDocument()
    expect(screen.getByText(/Rupees Fifty Thousand Only/i)).toBeInTheDocument()
  })

  it('exports customer advances with material and product metadata to CSV', async () => {
    const downloadCSVSpy = vi.spyOn(csvExportModule, 'downloadCSV').mockImplementation(() => {})

    vi.spyOn(salesApiModule, 'useCustomerAdvances').mockReturnValue({
      data: MOCK_ADVANCES,
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as any)

    vi.spyOn(customerApiModule, 'useCustomers').mockReturnValue({
      data: MOCK_CUSTOMERS,
    } as any)

    vi.spyOn(productApiModule, 'useProducts').mockReturnValue({
      data: MOCK_PRODUCTS,
      isLoading: false,
    } as any)

    vi.spyOn(salesApiModule, 'useInvoices').mockReturnValue({
      data: MOCK_INVOICES,
      isLoading: false,
    } as any)

    renderWithClient(<CustomerAdvance />)

    const exportBtn = screen.getByRole('button', { name: /Export CSV/i })
    fireEvent.click(exportBtn)

    expect(downloadCSVSpy).toHaveBeenCalled()
    const [csvContent, filename] = downloadCSVSpy.mock.calls[0]
    expect(filename).toContain('JewelOS_Customer_Advances')
    expect(csvContent).toContain('Material / Category')
    expect(csvContent).toContain('Product SKU')
    expect(csvContent).toContain('Gold')
    expect(csvContent).toContain('SKU-3892')
    expect(toast.success).toHaveBeenCalledWith(expect.stringContaining('Exported 4 advance records to CSV'))
  })

  describe('Category-Based Product Filtering & Validation Suite', () => {
    it('1. Selecting Gold displays only Gold products in product selector', async () => {
      vi.spyOn(salesApiModule, 'useCustomerAdvances').mockReturnValue({ data: MOCK_ADVANCES, isLoading: false, isError: false, refetch: vi.fn() } as any)
      vi.spyOn(customerApiModule, 'useCustomers').mockReturnValue({ data: MOCK_CUSTOMERS } as any)
      vi.spyOn(productApiModule, 'useProducts').mockReturnValue({ data: MOCK_PRODUCTS, isLoading: false } as any)
      vi.spyOn(salesApiModule, 'useInvoices').mockReturnValue({ data: MOCK_INVOICES, isLoading: false } as any)

      renderWithClient(<CustomerAdvance />)

      // Open Record modal
      fireEvent.click(screen.getByRole('button', { name: /Record Advance/i }))

      // Select Gold category chip
      fireEvent.click(screen.getByRole('button', { name: 'Gold' }))

      // Focus product search input
      const productInput = screen.getByPlaceholderText(/Search SKU or product name from GOLD catalogue/i)
      fireEvent.focus(productInput)

      const dropdown = screen.getByTestId('form-product-dropdown')
      expect(within(dropdown).getByText('SKU-3892')).toBeInTheDocument()
      expect(within(dropdown).getByText('22K Gold Necklace Set')).toBeInTheDocument()

      // Diamond SKU-4421, Platinum SKU-6104, Silver SKU-7712, Other SKU-8823 must NOT be in Gold dropdown
      expect(within(dropdown).queryByText('SKU-4421')).not.toBeInTheDocument()
      expect(within(dropdown).queryByText('SKU-6104')).not.toBeInTheDocument()
      expect(within(dropdown).queryByText('SKU-7712')).not.toBeInTheDocument()
      expect(within(dropdown).queryByText('SKU-8823')).not.toBeInTheDocument()
    })

    it('2. Selecting Silver displays only Silver products in product selector', async () => {
      vi.spyOn(salesApiModule, 'useCustomerAdvances').mockReturnValue({ data: MOCK_ADVANCES, isLoading: false, isError: false, refetch: vi.fn() } as any)
      vi.spyOn(customerApiModule, 'useCustomers').mockReturnValue({ data: MOCK_CUSTOMERS } as any)
      vi.spyOn(productApiModule, 'useProducts').mockReturnValue({ data: MOCK_PRODUCTS, isLoading: false } as any)
      vi.spyOn(salesApiModule, 'useInvoices').mockReturnValue({ data: MOCK_INVOICES, isLoading: false } as any)

      renderWithClient(<CustomerAdvance />)

      fireEvent.click(screen.getByRole('button', { name: /Record Advance/i }))

      // Select Silver chip
      fireEvent.click(screen.getByRole('button', { name: 'Silver' }))

      const productInput = screen.getByPlaceholderText(/Search SKU or product name from SILVER catalogue/i)
      fireEvent.focus(productInput)

      const dropdown = screen.getByTestId('form-product-dropdown')
      expect(within(dropdown).getByText('SKU-7712')).toBeInTheDocument()
      expect(within(dropdown).getByText('925 Sterling Silver Anklet')).toBeInTheDocument()

      expect(within(dropdown).queryByText('SKU-4421')).not.toBeInTheDocument()
      expect(within(dropdown).queryByText('SKU-3892')).not.toBeInTheDocument()
      expect(within(dropdown).queryByText('SKU-6104')).not.toBeInTheDocument()
      expect(within(dropdown).queryByText('SKU-8823')).not.toBeInTheDocument()
    })

    it('3. Selecting Platinum displays only Platinum products in product selector', async () => {
      vi.spyOn(salesApiModule, 'useCustomerAdvances').mockReturnValue({ data: MOCK_ADVANCES, isLoading: false, isError: false, refetch: vi.fn() } as any)
      vi.spyOn(customerApiModule, 'useCustomers').mockReturnValue({ data: MOCK_CUSTOMERS } as any)
      vi.spyOn(productApiModule, 'useProducts').mockReturnValue({ data: MOCK_PRODUCTS, isLoading: false } as any)
      vi.spyOn(salesApiModule, 'useInvoices').mockReturnValue({ data: MOCK_INVOICES, isLoading: false } as any)

      renderWithClient(<CustomerAdvance />)

      fireEvent.click(screen.getByRole('button', { name: /Record Advance/i }))

      // Select Platinum chip
      fireEvent.click(screen.getByRole('button', { name: 'Platinum' }))

      const productInput = screen.getByPlaceholderText(/Search SKU or product name from PLATINUM catalogue/i)
      fireEvent.focus(productInput)

      const dropdown = screen.getByTestId('form-product-dropdown')
      expect(within(dropdown).getByText('SKU-6104')).toBeInTheDocument()
      expect(within(dropdown).getByText('Platinum Chain')).toBeInTheDocument()

      expect(within(dropdown).queryByText('SKU-4421')).not.toBeInTheDocument()
      expect(within(dropdown).queryByText('SKU-3892')).not.toBeInTheDocument()
      expect(within(dropdown).queryByText('SKU-7712')).not.toBeInTheDocument()
      expect(within(dropdown).queryByText('SKU-8823')).not.toBeInTheDocument()
    })

    it('4. Selecting Diamond displays only Diamond products in product selector', async () => {
      vi.spyOn(salesApiModule, 'useCustomerAdvances').mockReturnValue({ data: MOCK_ADVANCES, isLoading: false, isError: false, refetch: vi.fn() } as any)
      vi.spyOn(customerApiModule, 'useCustomers').mockReturnValue({ data: MOCK_CUSTOMERS } as any)
      vi.spyOn(productApiModule, 'useProducts').mockReturnValue({ data: MOCK_PRODUCTS, isLoading: false } as any)
      vi.spyOn(salesApiModule, 'useInvoices').mockReturnValue({ data: MOCK_INVOICES, isLoading: false } as any)

      renderWithClient(<CustomerAdvance />)

      fireEvent.click(screen.getByRole('button', { name: /Record Advance/i }))

      // Select Diamond chip
      fireEvent.click(screen.getByRole('button', { name: 'Diamond' }))

      const productInput = screen.getByPlaceholderText(/Search SKU or product name from DIAMOND catalogue/i)
      fireEvent.focus(productInput)

      const dropdown = screen.getByTestId('form-product-dropdown')
      expect(within(dropdown).getByText('SKU-4421')).toBeInTheDocument()
      expect(within(dropdown).getByText('Diamond Solitaire Ring')).toBeInTheDocument()

      expect(within(dropdown).queryByText('SKU-3892')).not.toBeInTheDocument()
      expect(within(dropdown).queryByText('SKU-6104')).not.toBeInTheDocument()
      expect(within(dropdown).queryByText('SKU-7712')).not.toBeInTheDocument()
      expect(within(dropdown).queryByText('SKU-8823')).not.toBeInTheDocument()
    })

    it('5. Changing category clears an incompatible selected product', async () => {
      vi.spyOn(salesApiModule, 'useCustomerAdvances').mockReturnValue({ data: MOCK_ADVANCES, isLoading: false, isError: false, refetch: vi.fn() } as any)
      vi.spyOn(customerApiModule, 'useCustomers').mockReturnValue({ data: MOCK_CUSTOMERS } as any)
      vi.spyOn(productApiModule, 'useProducts').mockReturnValue({ data: MOCK_PRODUCTS, isLoading: false } as any)
      vi.spyOn(salesApiModule, 'useInvoices').mockReturnValue({ data: MOCK_INVOICES, isLoading: false } as any)

      renderWithClient(<CustomerAdvance />)

      fireEvent.click(screen.getByRole('button', { name: /Record Advance/i }))

      // 1. Select Diamond
      fireEvent.click(screen.getByRole('button', { name: 'Diamond' }))

      // 2. Select Diamond Solitaire Ring
      const productInput = screen.getByPlaceholderText(/Search SKU or product name from DIAMOND catalogue/i)
      fireEvent.focus(productInput)
      const diamondDropdown = screen.getByTestId('form-product-dropdown')
      const diamondOption = within(diamondDropdown).getByText('Diamond Solitaire Ring')
      fireEvent.click(diamondOption)

      // Verified selected product card is visible in form
      expect(screen.getByPlaceholderText(/e\.g\. 22K Bridal Necklace/i)).toHaveValue('SKU-4421 - Diamond Solitaire Ring')

      // 3. Change category to Gold
      fireEvent.click(screen.getByRole('button', { name: 'Gold' }))

      // 4. Diamond Solitaire Ring must be cleared! Description reset
      expect(screen.getByPlaceholderText(/e\.g\. 22K Bridal Necklace/i)).toHaveValue('')

      // 5. Product input is restored and now searches Gold products
      const newProductInput = screen.getByPlaceholderText(/Search SKU or product name from GOLD catalogue/i)
      expect(newProductInput).toBeInTheDocument()
      fireEvent.focus(newProductInput)
      const goldDropdown = screen.getByTestId('form-product-dropdown')
      expect(within(goldDropdown).getByText('SKU-3892')).toBeInTheDocument()
      expect(within(goldDropdown).queryByText('SKU-4421')).not.toBeInTheDocument()
    })

    it('6. Product search never returns products from another category', async () => {
      vi.spyOn(salesApiModule, 'useCustomerAdvances').mockReturnValue({ data: MOCK_ADVANCES, isLoading: false, isError: false, refetch: vi.fn() } as any)
      vi.spyOn(customerApiModule, 'useCustomers').mockReturnValue({ data: MOCK_CUSTOMERS } as any)
      vi.spyOn(productApiModule, 'useProducts').mockReturnValue({ data: MOCK_PRODUCTS, isLoading: false } as any)
      vi.spyOn(salesApiModule, 'useInvoices').mockReturnValue({ data: MOCK_INVOICES, isLoading: false } as any)

      renderWithClient(<CustomerAdvance />)

      fireEvent.click(screen.getByRole('button', { name: /Record Advance/i }))

      // Select Gold
      fireEvent.click(screen.getByRole('button', { name: 'Gold' }))

      const productInput = screen.getByPlaceholderText(/Search SKU or product name from GOLD catalogue/i)
      fireEvent.focus(productInput)

      // Type "Ring" (which is in the Diamond Solitaire Ring name)
      fireEvent.change(productInput, { target: { value: 'Ring' } })

      // Should not return Diamond Solitaire Ring even though query matches its name
      const dropdown = screen.getByTestId('form-product-dropdown')
      expect(within(dropdown).queryByText('SKU-4421')).not.toBeInTheDocument()
      expect(within(dropdown).queryByText('Diamond Solitaire Ring')).not.toBeInTheDocument()
      expect(within(dropdown).getByText(/No GOLD catalogue products found matching "Ring"/i)).toBeInTheDocument()
    })

    it('7. A mismatched category/product combination cannot be saved and displays warning', async () => {
      // Historical advance with mismatch: category is GOLD but linked product is Diamond (P001)
      const mismatchedAdvance: salesApiModule.CustomerAdvance = {
        id: 'adv-mismatch',
        advanceNumber: 'ADV-MISMATCH-001',
        companyId: 'comp-1',
        customerId: 'cust-1',
        customer: { id: 'cust-1', firstName: 'Anita', lastName: 'Desai', mobile: '9876543210' },
        advanceDate: '2026-10-15T10:00:00Z',
        category: 'GOLD',
        productId: 'P001', // Diamond Solitaire Ring
        product: { id: 'P001', sku: 'SKU-4421', name: 'Diamond Solitaire Ring', metalType: 'DIAMOND', purity: '18K' },
        itemDescription: 'Diamond ring linked with Gold category',
        amount: 25000,
        adjustedAmount: 0,
        paymentMode: 'CASH',
        status: 'FULLY_PAID',
        notes: 'Legacy record',
        createdAt: '2026-10-15T10:00:00Z',
      }

      vi.spyOn(salesApiModule, 'useCustomerAdvances').mockReturnValue({
        data: [mismatchedAdvance],
        isLoading: false,
        isError: false,
        refetch: vi.fn(),
      } as any)
      vi.spyOn(customerApiModule, 'useCustomers').mockReturnValue({ data: MOCK_CUSTOMERS } as any)
      vi.spyOn(productApiModule, 'useProducts').mockReturnValue({ data: MOCK_PRODUCTS, isLoading: false } as any)
      vi.spyOn(salesApiModule, 'useInvoices').mockReturnValue({ data: MOCK_INVOICES, isLoading: false } as any)

      const updateMutateMock = vi.fn()
      vi.spyOn(salesApiModule, 'useUpdateCustomerAdvance').mockReturnValue({
        mutateAsync: updateMutateMock,
        isPending: false,
      } as any)

      renderWithClient(<CustomerAdvance />)

      // Open Edit Modal on the mismatched record
      const editBtn = screen.getByTitle(/Edit Intended/i)
      fireEvent.click(editBtn)

      // Warning banner must be visible
      expect(screen.getByTestId('edit-product-mismatch-warning')).toBeInTheDocument()
      expect(screen.getByText(/Category \/ Product Mismatch/i)).toBeInTheDocument()

      // Save button is disabled
      const saveBtn = screen.getByRole('button', { name: 'Save Changes' })
      expect(saveBtn).toBeDisabled()

      // Attempting to click Save does not invoke mutation
      fireEvent.click(saveBtn)
      expect(updateMutateMock).not.toHaveBeenCalled()
    })

    it('8. A productless advance can still be saved when valid', async () => {
      vi.spyOn(salesApiModule, 'useCustomerAdvances').mockReturnValue({ data: MOCK_ADVANCES, isLoading: false, isError: false, refetch: vi.fn() } as any)
      vi.spyOn(customerApiModule, 'useCustomers').mockReturnValue({ data: MOCK_CUSTOMERS } as any)
      vi.spyOn(productApiModule, 'useProducts').mockReturnValue({ data: MOCK_PRODUCTS, isLoading: false } as any)
      vi.spyOn(salesApiModule, 'useInvoices').mockReturnValue({ data: MOCK_INVOICES, isLoading: false } as any)

      const createMutateMock = vi.fn().mockResolvedValue({
        id: 'adv-productless',
        advanceNumber: 'ADV-PRODUCTLESS-1',
        amount: 20000,
        category: 'PLATINUM',
        productId: null,
        itemDescription: 'Custom platinum necklace by special design order',
        paymentMode: 'CASH',
      })
      vi.spyOn(salesApiModule, 'useCreateCustomerAdvance').mockReturnValue({
        mutateAsync: createMutateMock,
        isPending: false,
      } as any)

      renderWithClient(<CustomerAdvance />)

      fireEvent.click(screen.getByRole('button', { name: /Record Advance/i }))

      // Select customer
      const custInput = screen.getByPlaceholderText(/Type name or mobile/i)
      fireEvent.focus(custInput)
      fireEvent.change(custInput, { target: { value: 'Anita' } })
      const custOptions = await screen.findAllByText('Anita Desai')
      fireEvent.click(custOptions[custOptions.length - 1])

      // Select Platinum category without picking catalogue product
      fireEvent.click(screen.getByRole('button', { name: 'Platinum' }))

      // Custom description
      const descInput = screen.getByPlaceholderText(/e\.g\. 22K Bridal Necklace with ruby highlights/i)
      fireEvent.change(descInput, { target: { value: 'Custom platinum necklace by special design order' } })

      // Amount
      const amtInput = screen.getByPlaceholderText('e.g. 25000')
      fireEvent.change(amtInput, { target: { value: '20000' } })

      // Save
      const saveBtn = screen.getByRole('button', { name: 'Save & Issue Receipt' })
      fireEvent.click(saveBtn)

      await waitFor(() => {
        expect(createMutateMock).toHaveBeenCalledWith(expect.objectContaining({
          category: 'PLATINUM',
          productId: undefined,
          itemDescription: 'Custom platinum necklace by special design order',
          amount: 20000,
        }))
      })
    })

    it('9. Existing audit notes and authorization checks remain intact on update', async () => {
      vi.spyOn(salesApiModule, 'useCustomerAdvances').mockReturnValue({ data: MOCK_ADVANCES, isLoading: false, isError: false, refetch: vi.fn() } as any)
      vi.spyOn(customerApiModule, 'useCustomers').mockReturnValue({ data: MOCK_CUSTOMERS } as any)
      vi.spyOn(productApiModule, 'useProducts').mockReturnValue({ data: MOCK_PRODUCTS, isLoading: false } as any)
      vi.spyOn(salesApiModule, 'useInvoices').mockReturnValue({ data: MOCK_INVOICES, isLoading: false } as any)

      const updateMutateMock = vi.fn().mockResolvedValue({ id: 'adv-1', category: 'GOLD' })
      vi.spyOn(salesApiModule, 'useUpdateCustomerAdvance').mockReturnValue({
        mutateAsync: updateMutateMock,
        isPending: false,
      } as any)

      renderWithClient(<CustomerAdvance />)

      // Open Edit on ADV-TEST-001 (already Gold with SKU-3892)
      const editBtns = screen.getAllByTitle(/Edit Intended/i)
      fireEvent.click(editBtns[0])

      // Add audit reason notes
      const notesInput = screen.getByPlaceholderText(/Reason for changing intended product or material/i)
      fireEvent.change(notesInput, { target: { value: 'Customer requested 24K pure gold coin adjustment' } })

      const saveBtn = screen.getByRole('button', { name: 'Save Changes' })
      fireEvent.click(saveBtn)

      await waitFor(() => {
        expect(updateMutateMock).toHaveBeenCalledWith({
          id: 'adv-1',
          data: expect.objectContaining({
            category: 'GOLD',
            productId: 'P002',
            notes: 'Customer requested 24K pure gold coin adjustment',
          }),
        })
      })
    })

    it('10. Renders cleanly and filters catalogue products when useProducts returns paginated ProductsResponse ({ items, meta })', async () => {
      vi.spyOn(salesApiModule, 'useCustomerAdvances').mockReturnValue({
        data: MOCK_ADVANCES,
        isLoading: false,
        isError: false,
        refetch: vi.fn(),
      } as any)
      vi.spyOn(customerApiModule, 'useCustomers').mockReturnValue({ data: MOCK_CUSTOMERS } as any)
      vi.spyOn(productApiModule, 'useProducts').mockReturnValue({
        data: {
          items: MOCK_PRODUCTS,
          meta: { page: 1, limit: 500, total: MOCK_PRODUCTS.length, totalPages: 1 },
        },
      } as any)
      vi.spyOn(salesApiModule, 'useInvoices').mockReturnValue({ data: MOCK_INVOICES } as any)

      renderWithClient(<CustomerAdvance />)

      expect(screen.getByText('Customer Advances')).toBeInTheDocument()
      expect(screen.getByText('ADV-TEST-001')).toBeInTheDocument()

      fireEvent.click(screen.getByRole('button', { name: /Record Advance/i }))
      fireEvent.click(screen.getByRole('button', { name: 'Gold' }))

      const productInput = screen.getByPlaceholderText(/Search SKU or product name/i)
      fireEvent.focus(productInput)

      const dropdown = await screen.findByTestId('form-product-dropdown')
      expect(within(dropdown).getByText(/22K Gold Necklace Set/i)).toBeInTheDocument()
      expect(within(dropdown).queryByText(/Diamond Solitaire Ring/i)).not.toBeInTheDocument()
    })
  })
})
