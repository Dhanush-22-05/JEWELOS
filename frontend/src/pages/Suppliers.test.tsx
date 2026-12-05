import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, fireEvent, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router-dom'
import { Suppliers } from './Suppliers'
import { supplierApi } from '@/api/supplierApi'

const { mockSuppliers, mockLedgerEntries, mockContracts, mockLedgerSummary } = vi.hoisted(() => {
  const suppliers = [
    {
      id: 's-1',
      name: 'Manoj Jewellers Ltd',
      businessName: 'Manoj Bullion Refinery',
      contactPerson: 'Manoj Sharma',
      phone: '+91 98765 11111',
      alternatePhone: '',
      email: 'manoj@example.com',
      city: 'Mumbai',
      state: 'Maharashtra',
      gstin: '27AAAAA0000A1Z5',
      panNo: 'ABCDE1234F',
      supplierType: 'BULLION_DEALER',
      status: 'ACTIVE' as const,
      paymentTerms: 'Net 15',
      creditLimit: 5000000,
      companyId: 'comp-1',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    },
    {
      id: 's-2',
      name: 'Kundan House',
      businessName: 'Kundan Gems',
      contactPerson: 'Suresh Kundan',
      phone: '+91 98765 22222',
      alternatePhone: '',
      email: 'kundan@example.com',
      city: 'Jaipur',
      state: 'Rajasthan',
      gstin: '08BBBBB1111B1Z2',
      panNo: 'XYZAB5678C',
      supplierType: 'DIAMOND_MERCHANT',
      status: 'ACTIVE' as const,
      paymentTerms: 'Net 30',
      creditLimit: 3000000,
      companyId: 'comp-1',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    },
  ]

  const ledgerEntries = [
    {
      id: 'led-1',
      transactionNumber: 'TXN-0001',
      companyId: 'comp-1',
      supplierId: 's-1',
      transactionDate: '2026-08-01T10:00:00.000Z',
      transactionType: 'PURCHASE_INVOICE' as const,
      referenceType: 'PURCHASE_INVOICE',
      referenceId: 'PI-1001',
      debitAmount: 0,
      creditAmount: 850000,
      balanceAmount: 850000,
      notes: '24K Gold Bar Bullion Supply 100g',
      createdAt: '2026-08-01T10:00:00.000Z',
      supplier: {
        id: 's-1',
        name: 'Manoj Jewellers Ltd',
        phone: '+91 98765 11111',
      },
    },
    {
      id: 'led-2',
      transactionNumber: 'TXN-0002',
      companyId: 'comp-1',
      supplierId: 's-1',
      transactionDate: '2026-08-05T14:30:00.000Z',
      transactionType: 'SUPPLIER_PAYMENT' as const,
      referenceType: 'SUPPLIER_PAYMENT',
      referenceId: 'PAY-2001',
      debitAmount: 500000,
      creditAmount: 0,
      balanceAmount: 350000,
      notes: 'RTGS Advance Clearance',
      createdAt: '2026-08-05T14:30:00.000Z',
      supplier: {
        id: 's-1',
        name: 'Manoj Jewellers Ltd',
        phone: '+91 98765 11111',
      },
    },
  ]

  const contracts = [
    {
      id: 'cnt-1',
      contractNumber: 'VRC-2026-0001',
      companyId: 'comp-1',
      supplierId: 's-1',
      title: 'Q4 2026 24K Bullion Fixing Agreement',
      metalType: 'GOLD' as const,
      purity: '24K (999)',
      rateType: 'PREMIUM_OVER_SPOT' as const,
      rateValue: 15,
      mcPerGram: 0,
      wastagePercent: 0,
      minOrderQty: 50,
      maxOrderQty: 1000,
      startDate: '2026-08-01T00:00:00.000Z',
      endDate: '2026-12-31T00:00:00.000Z',
      status: 'ACTIVE' as const,
      terms: 'Daily fixing at MCX 11:30 AM rate + ₹15/g premium',
      notes: 'Delivery within 24h to Main Branch Vault',
      createdAt: '2026-08-01T00:00:00.000Z',
      updatedAt: '2026-08-01T00:00:00.000Z',
      supplier: {
        id: 's-1',
        name: 'Manoj Jewellers Ltd',
        phone: '+91 98765 11111',
      },
    },
  ]

  const ledgerSummary = {
    suppliers: [
      { supplierId: 's-1', supplierName: 'Manoj Jewellers Ltd', currentBalance: 350000, totalDebit: 500000, totalCredit: 850000 },
    ],
    totalPayable: 350000,
    totalAdvance: 0,
    netBalance: 350000,
  }

  return { mockSuppliers: suppliers, mockLedgerEntries: ledgerEntries, mockContracts: contracts, mockLedgerSummary: ledgerSummary }
})

vi.mock('@/api/supplierApi', () => ({
  supplierApi: {
    list: vi.fn().mockResolvedValue(mockSuppliers),
    create: vi.fn().mockImplementation((data) => Promise.resolve({ id: 's-new', ...data })),
    update: vi.fn().mockImplementation((id, data) => Promise.resolve({ id, ...data })),
    toggleStatus: vi.fn().mockResolvedValue({ id: 's-1', status: 'INACTIVE' }),
    getLedger: vi.fn().mockResolvedValue(mockLedgerEntries),
    getLedgerSummary: vi.fn().mockResolvedValue(mockLedgerSummary),
    getPayableSummary: vi.fn().mockImplementation((supplierId: string) => {
      if (supplierId === 's-1') {
        return Promise.resolve({
          supplierId: 's-1',
          supplierName: 'Manoj Jewellers Ltd',
          totalInvoiced: 850000,
          totalPaid: 500000,
          outstandingBalance: 350000,
          existingSupplierCredit: 5000,
          availableAdvanceCredit: 2000,
          totalAdvance: 2000,
          totalReturned: 0,
          invoiceOutstanding: 350000,
          netPayableBalance: 350000,
          creditBalance: 7000,
          ledgerBalance: 343000,
          openInvoices: [{ id: 'pi-1', invoiceNumber: 'PI-1001', balanceAmount: 350000 }],
        })
      }
      if (supplierId === 's-error') {
        return Promise.reject(new Error('Network error: Failed to connect'))
      }
      return Promise.resolve({
        supplierId,
        supplierName: 'Kundan House',
        totalInvoiced: 0,
        totalPaid: 0,
        outstandingBalance: 0,
        existingSupplierCredit: 50000,
        availableAdvanceCredit: 0,
        totalAdvance: 0,
        totalReturned: 0,
        invoiceOutstanding: 0,
        netPayableBalance: 0,
        creditBalance: 50000,
        ledgerBalance: -50000,
        openInvoices: [],
      })
    }),
    recordPayment: vi.fn().mockResolvedValue({ success: true }),
    contracts: {
      list: vi.fn().mockResolvedValue(mockContracts),
      create: vi.fn().mockImplementation((data) => Promise.resolve({ id: 'cnt-new', ...data })),
      update: vi.fn().mockImplementation((id, data) => Promise.resolve({ id, ...data })),
      toggleStatus: vi.fn().mockResolvedValue({ id: 'cnt-1', status: 'EXPIRED' }),
    },
  },
  useSuppliers: () => ({ data: mockSuppliers, isLoading: false, refetch: vi.fn() }),
  useSupplierLedger: () => ({ data: mockLedgerEntries, isLoading: false, refetch: vi.fn() }),
  useSupplierLedgerSummary: () => ({
    data: mockLedgerSummary,
    refetch: vi.fn(),
  }),
  useVendorRateContracts: () => ({ data: mockContracts, isLoading: false, refetch: vi.fn() }),
}))

vi.mock('sonner', () => ({
  toast: Object.assign(vi.fn(), {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
  }),
}))

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

function renderSuppliers(initialEntries: string[] = ['/suppliers']) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={initialEntries}>
        <Suppliers />
      </MemoryRouter>
    </QueryClientProvider>
  )
}

describe('Suppliers Module — Directory, Ledger & Vendor Rate Contracts', () => {
  it('1. Renders Supplier Directory tab by default with table of suppliers', async () => {
    renderSuppliers(['/suppliers'])

    expect(screen.getByText('Suppliers & Vendors')).toBeInTheDocument()
    expect(screen.getByText('Supplier Directory')).toBeInTheDocument()
    expect(screen.getByText('Supplier Ledger')).toBeInTheDocument()
    expect(screen.getByText('Vendor Rate Contracts')).toBeInTheDocument()

    // Table rows
    expect(screen.getByText('Manoj Jewellers Ltd')).toBeInTheDocument()
    expect(screen.getByText('Kundan House')).toBeInTheDocument()
    expect(screen.getByText('+91 98765 11111')).toBeInTheDocument()
    expect(screen.getByText('Mumbai')).toBeInTheDocument()
  })

  it('2. Navigates to Vendor Rate Contracts when tab=contracts in URL', async () => {
    renderSuppliers(['/suppliers?tab=contracts'])

    expect(screen.getByText('Total Agreements')).toBeInTheDocument()
    expect(screen.getByText('Gold Bullion Contracts')).toBeInTheDocument()
    expect(screen.getByText('VRC-2026-0001')).toBeInTheDocument()
    expect(screen.getByText('Q4 2026 24K Bullion Fixing Agreement')).toBeInTheDocument()
    expect(screen.getByText('New Rate Contract')).toBeInTheDocument()
  })

  it('3. Navigates to Supplier Ledger when tab=ledger in URL', async () => {
    renderSuppliers(['/suppliers?tab=ledger'])

    expect(screen.getByText('Total Payable Liability')).toBeInTheDocument()
    expect(screen.getByText('Net Supplier Balance')).toBeInTheDocument()
    expect(screen.getByText('TXN-0001')).toBeInTheDocument()
    expect(screen.getByText('TXN-0002')).toBeInTheDocument()
    expect(screen.getByText('24K Gold Bar Bullion Supply 100g')).toBeInTheDocument()
  })

  it('4. Opens Add Supplier modal on button click', async () => {
    renderSuppliers(['/suppliers'])

    const addBtn = screen.getByRole('button', { name: /add supplier/i })
    fireEvent.click(addBtn)

    expect(screen.getByText('Register New Supplier')).toBeInTheDocument()
    expect(screen.getByPlaceholderText('e.g. Manoj Jewellers Ltd')).toBeInTheDocument()
  })

  it('5. Opens New Rate Contract modal on button click', async () => {
    renderSuppliers(['/suppliers?tab=contracts'])

    const newContractBtn = screen.getByRole('button', { name: /new rate contract/i })
    fireEvent.click(newContractBtn)

    expect(screen.getByText('New Vendor Rate Contract')).toBeInTheDocument()
    expect(screen.getByPlaceholderText('e.g. 24K Bullion Fixing Agreement')).toBeInTheDocument()
  })

  it('6. Opens Record Payment modal on button click', async () => {
    renderSuppliers(['/suppliers?tab=ledger'])

    const payBtn = screen.getByRole('button', { name: /record payment/i })
    fireEvent.click(payBtn)

    expect(screen.getByText('Record Supplier Payment')).toBeInTheDocument()
    expect(screen.getByText('Post Payment')).toBeInTheDocument()
  })

  it('7. Renders Supplier Directory search and filters in a single-row toolbar with supplier-filter-row class', async () => {
    renderSuppliers(['/suppliers'])

    const searchInput = screen.getByPlaceholderText('Search by name, business, phone, city, GSTIN...')
    const typeSelect = screen.getByDisplayValue('All Supplier Types')
    const statusSelect = screen.getByDisplayValue('All Status')

    expect(searchInput).toBeInTheDocument()
    expect(typeSelect).toBeInTheDocument()
    expect(statusSelect).toBeInTheDocument()

    // Verify all 3 elements share the same single-row toolbar parent container
    const toolbar = searchInput.closest('.supplier-filter-row')
    expect(toolbar).toBeInTheDocument()
    expect(toolbar).toContainElement(typeSelect)
    expect(toolbar).toContainElement(statusSelect)

    // Triggering a filter shows the Reset button inside the same toolbar
    fireEvent.change(typeSelect, { target: { value: 'BULLION_DEALER' } })
    const resetBtn = screen.getByRole('button', { name: /reset/i })
    expect(toolbar).toContainElement(resetBtn)

    // Clicking Reset clears filter and removes Reset button
    fireEvent.click(resetBtn)
    expect(screen.queryByRole('button', { name: /reset/i })).not.toBeInTheDocument()
    expect(typeSelect).toHaveValue('ALL')
  })

  it('8. Renders Vendor Rate Contracts search and filters in a single-row toolbar with supplier-filter-row class', async () => {
    renderSuppliers(['/suppliers?tab=contracts'])

    const searchInput = screen.getByPlaceholderText('Search by contract number, title, vendor...')
    const metalSelect = screen.getByDisplayValue('All Metals')
    const statusSelect = screen.getByDisplayValue('All Status')

    const toolbar = searchInput.closest('.supplier-filter-row')
    expect(toolbar).toBeInTheDocument()
    expect(toolbar).toContainElement(metalSelect)
    expect(toolbar).toContainElement(statusSelect)

    // Header has the single New Rate Contract action button
    const headerContractBtn = screen.getByRole('button', { name: /new rate contract/i })
    expect(headerContractBtn).toBeInTheDocument()
    expect(toolbar).not.toContainElement(headerContractBtn)
  })

  it('9. Record Payment modal displays supplier actual outstanding balance metrics from API', async () => {
    renderSuppliers(['/suppliers?tab=ledger'])

    const payBtn = screen.getByRole('button', { name: /record payment/i })
    fireEvent.click(payBtn)

    expect(screen.getByText('Record Supplier Payment')).toBeInTheDocument()

    // Balance card appears
    await waitFor(() => {
      expect(screen.getByTestId('supplier-balance-card')).toBeInTheDocument()
    })

    // Shows Total Invoiced, Total Paid, and Outstanding Balance
    expect(screen.getByTestId('supplier-total-invoiced')).toHaveTextContent('₹8,50,000')
    expect(screen.getByTestId('supplier-total-paid')).toHaveTextContent('₹5,00,000')
    expect(screen.getByTestId('supplier-outstanding-balance')).toHaveTextContent('₹3,50,000')
  })

  it('10. Automatically updates balance and handles zero-outstanding suppliers with banner and advance toggle', async () => {
    renderSuppliers(['/suppliers?tab=ledger'])

    const payBtn = screen.getByRole('button', { name: /record payment/i })
    fireEvent.click(payBtn)

    const supplierSelect = screen.getByTestId('supplier-select')
    fireEvent.change(supplierSelect, { target: { value: 's-2' } })

    await waitFor(() => {
      expect(screen.getByTestId('no-outstanding-balance-banner')).toBeInTheDocument()
    })

    expect(screen.getByTestId('supplier-outstanding-balance')).toHaveTextContent('₹0')
    expect(screen.getByTestId('supplier-credit-balance')).toBeInTheDocument()

    // Post payment button should be disabled for zero outstanding without advance
    const postBtn = screen.getByRole('button', { name: /post payment/i })
    expect(postBtn).toBeDisabled()

    // Checking advance payment enables submission
    const advanceCheckbox = screen.getByTestId('advance-payment-checkbox')
    fireEvent.click(advanceCheckbox)
    expect(postBtn).not.toBeDisabled()
  })

  it('11. Prevents payment exceeding outstanding balance unless Advance Payment is selected', async () => {
    renderSuppliers(['/suppliers?tab=ledger'])

    const payBtn = screen.getByRole('button', { name: /record payment/i })
    fireEvent.click(payBtn)

    await waitFor(() => {
      expect(screen.getByTestId('supplier-balance-card')).toBeInTheDocument()
    })

    const amountInput = screen.getByTestId('payment-amount-input')
    // Enter amount greater than outstanding ₹3,50,000
    fireEvent.change(amountInput, { target: { value: '400000' } })

    // Amount should be strictly restricted and clamped to outstanding balance (₹3,50,000)
    expect(amountInput).toHaveValue(350000)
    expect(screen.getByTestId('supplier-overpayment-warning')).toBeInTheDocument()
    const postBtn = screen.getByRole('button', { name: /post payment/i })
    expect(postBtn).toBeDisabled()

    // Clicking advance checkbox clears the block
    const advanceCheckbox = screen.getByTestId('advance-payment-checkbox')
    fireEvent.click(advanceCheckbox)
    expect(screen.queryByTestId('supplier-overpayment-warning')).not.toBeInTheDocument()
    expect(postBtn).not.toBeDisabled()
  })

  it('12. Pay Full button auto-fills the outstanding balance', async () => {
    renderSuppliers(['/suppliers?tab=ledger'])

    const payBtn = screen.getByRole('button', { name: /record payment/i })
    fireEvent.click(payBtn)

    await waitFor(() => {
      expect(screen.getByTestId('supplier-balance-card')).toBeInTheDocument()
    })

    const amountInput = screen.getByTestId('payment-amount-input')
    fireEvent.change(amountInput, { target: { value: '1000' } })

    const payFullBtn = screen.getByTestId('pay-full-balance-btn')
    fireEvent.click(payFullBtn)

    expect(amountInput).toHaveValue(350000)
  })

  it('13. Vendor Rate Contract modal dynamically updates Purity / Grade when Metal Type changes', async () => {
    renderSuppliers(['/suppliers?tab=contracts'])

    const newContractBtn = screen.getByRole('button', { name: /new rate contract/i })
    fireEvent.click(newContractBtn)

    expect(screen.getByText('New Vendor Rate Contract')).toBeInTheDocument()

    // Default metal is Gold, default purity is 24K (999)
    const metalSelect = screen.getByDisplayValue('Gold')
    const puritySelect = screen.getByDisplayValue('24K (999)')
    expect(puritySelect).toBeInTheDocument()

    // Change metal to Silver -> Purity should automatically change to Silver purity (999 (Fine Silver))
    fireEvent.change(metalSelect, { target: { value: 'SILVER' } })
    expect(screen.getByDisplayValue('999 (Fine Silver)')).toBeInTheDocument()
    expect(screen.getByText('925 (Sterling)')).toBeInTheDocument()

    // Change metal to Platinum -> Purity should automatically change to Platinum purity (950 Platinum)
    fireEvent.change(metalSelect, { target: { value: 'PLATINUM' } })
    expect(screen.getByDisplayValue('950 Platinum')).toBeInTheDocument()
    expect(screen.getByText('900 Platinum')).toBeInTheDocument()

    // Change metal to Diamond -> Purity should automatically change to Diamond grade (VVS-EF)
    fireEvent.change(metalSelect, { target: { value: 'DIAMOND' } })
    expect(screen.getByDisplayValue('VVS-EF')).toBeInTheDocument()
    expect(screen.getByText('VS-GH')).toBeInTheDocument()

    // Change metal back to Gold -> Purity should return to Gold purity (24K (999))
    fireEvent.change(metalSelect, { target: { value: 'GOLD' } })
    expect(screen.getByDisplayValue('24K (999)')).toBeInTheDocument()

    // Selecting 'Other / Custom Grade...' reveals custom input
    const purityControl = screen.getByDisplayValue('24K (999)')
    fireEvent.change(purityControl, { target: { value: '__CUSTOM__' } })
    const customInput = screen.getByPlaceholderText('e.g. 23K or Custom Grade')
    expect(customInput).toBeInTheDocument()
    fireEvent.change(customInput, { target: { value: '23K Dubai' } })
    expect(customInput).toHaveValue('23K Dubai')
  })

  it('14. Agreed Wastage (%) input restricts numbers >= 100 on entry and prevents invalid submission', async () => {
    renderSuppliers(['/suppliers?tab=contracts'])

    const newContractBtn = screen.getByRole('button', { name: /new rate contract/i })
    fireEvent.click(newContractBtn)

    const wastageInput = screen.getByPlaceholderText('e.g. 2.5')
    expect(wastageInput).toBeInTheDocument()

    // Valid wastage e.g. 2.5 is accepted
    fireEvent.change(wastageInput, { target: { value: '2.5' } })
    expect(wastageInput).toHaveValue(2.5)

    // Entering a number >= 100 (e.g. 100) must be restricted / clamped to < 100 (99.99)
    fireEvent.change(wastageInput, { target: { value: '100' } })
    expect(wastageInput).toHaveValue(99.99)

    // Entering 120 must also be restricted
    fireEvent.change(wastageInput, { target: { value: '120' } })
    expect(wastageInput).toHaveValue(99.99)

    // Negative numbers should reset to 0
    fireEvent.change(wastageInput, { target: { value: '-5' } })
    expect(wastageInput).toHaveValue(null) // 0 renders as ''
  })

  it('15. Restricts Amount Paid when supplier has ₹0 outstanding balance and prevents exceeding outstanding balance', async () => {
    renderSuppliers(['/suppliers?tab=ledger'])

    const payBtn = screen.getByRole('button', { name: /record payment/i })
    fireEvent.click(payBtn)

    // Select supplier s-2 which has ₹0 outstanding balance
    const supplierSelect = screen.getByTestId('supplier-select')
    fireEvent.change(supplierSelect, { target: { value: 's-2' } })

    await waitFor(() => {
      expect(screen.getByTestId('no-outstanding-balance-banner')).toBeInTheDocument()
    })

    const amountInput = screen.getByTestId('payment-amount-input')
    // Attempting to type 22222222.02 when outstanding balance is ₹0 must be restricted and clamped to 0
    fireEvent.change(amountInput, { target: { value: '22222222.02' } })
    expect(amountInput).toHaveValue(null) // clamped to 0 which renders as ''

    expect(screen.getByTestId('supplier-overpayment-warning')).toBeInTheDocument()
    const postBtn = screen.getByRole('button', { name: /post payment/i })
    expect(postBtn).toBeDisabled()

    // Switching to advance unlocks entering advance payment
    const advanceCheckbox = screen.getByTestId('advance-payment-checkbox')
    fireEvent.click(advanceCheckbox)

    fireEvent.change(amountInput, { target: { value: '50000' } })
    expect(amountInput).toHaveValue(50000)
    expect(postBtn).not.toBeDisabled()
  })

  it('16. Supplier selection displays all 5 metrics separately (Total Invoiced, Total Paid / Allocated, Outstanding Balance, Existing Supplier Credit, Available Advance Credit)', async () => {
    renderSuppliers(['/suppliers?tab=ledger'])

    const payBtn = screen.getByRole('button', { name: /record payment/i })
    fireEvent.click(payBtn)

    await waitFor(() => {
      expect(screen.getByTestId('supplier-balance-card')).toBeInTheDocument()
    })

    // Check all 5 metrics
    expect(screen.getByTestId('supplier-total-invoiced')).toHaveTextContent('₹8,50,000')
    expect(screen.getByTestId('supplier-total-paid')).toHaveTextContent('₹5,00,000')
    expect(screen.getByTestId('supplier-outstanding-balance')).toHaveTextContent('₹3,50,000')
    expect(screen.getByTestId('supplier-existing-credit')).toHaveTextContent('₹5,000')
    expect(screen.getByTestId('supplier-advance-credit')).toHaveTextContent('₹2,000')
  })

  it('17. Changing supplier immediately clears previous supplier balance and displays loading without showing stale data', async () => {
    renderSuppliers(['/suppliers?tab=ledger'])

    const payBtn = screen.getByRole('button', { name: /record payment/i })
    fireEvent.click(payBtn)

    await waitFor(() => {
      expect(screen.getByTestId('supplier-outstanding-balance')).toHaveTextContent('₹3,50,000')
    })

    // Change supplier to s-2
    const supplierSelect = screen.getByTestId('supplier-select')
    fireEvent.change(supplierSelect, { target: { value: 's-2' } })

    // Previous supplier's ₹3,50,000 balance must disappear immediately!
    expect(screen.getByTestId('supplier-outstanding-balance')).not.toHaveTextContent('₹3,50,000')

    await waitFor(() => {
      expect(screen.getByTestId('supplier-outstanding-balance')).toHaveTextContent('₹0')
    })
  })

  it('18. Handles API error state with error indicator and retry action', async () => {
    vi.mocked(supplierApi.getPayableSummary).mockRejectedValueOnce(new Error('Network error: Failed to connect'))

    renderSuppliers(['/suppliers?tab=ledger'])

    const payBtn = screen.getByRole('button', { name: /record payment/i })
    fireEvent.click(payBtn)

    await waitFor(() => {
      expect(screen.getByTestId('supplier-balance-error')).toBeInTheDocument()
    })

    expect(screen.getByText(/Failed to connect/i)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /retry/i })).toBeInTheDocument()
  })
})
