import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, fireEvent } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { CustomerLedgerModal } from './CustomerLedgerModal'
import type { Customer } from '@/api/customerApi'
import * as csvExport from '@/utils/csvExport'

const mockLedgerEntries = [
  {
    id: 'led-1',
    transactionNumber: 'LED-INV-INV-2026-001',
    transactionDate: '2026-02-10T10:00:00.000Z',
    transactionType: 'SALES_INVOICE',
    referenceType: 'SALES_INVOICE',
    referenceId: 'INV-2026-001',
    debitAmount: 50000,
    creditAmount: 0,
    balanceAmount: 50000,
    notes: 'Gold necklace sale',
  },
  {
    id: 'led-2',
    transactionNumber: 'LED-PAY-PAY-001',
    transactionDate: '2026-02-12T14:30:00.000Z',
    transactionType: 'CUSTOMER_PAYMENT',
    referenceType: 'SALES_PAYMENT',
    referenceId: 'PAY-001',
    debitAmount: 0,
    creditAmount: 20000,
    balanceAmount: 30000,
    notes: 'UPI payment received',
  },
  {
    id: 'led-3',
    transactionNumber: 'LED-ADV-ADV-001',
    transactionDate: '2026-02-15T16:00:00.000Z',
    transactionType: 'ADVANCE_RECEIPT',
    referenceType: 'CUSTOMER_ADVANCE',
    referenceId: 'ADV-001',
    debitAmount: 0,
    creditAmount: 10000,
    balanceAmount: 20000,
    notes: 'Advance deposit for ring',
  },
]

vi.mock('@/api/salesApi', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/api/salesApi')>()
  return {
    ...actual,
    useCustomerLedger: vi.fn((customerId?: string) => {
      if (customerId === 'cust-empty') {
        return { data: [], isLoading: false, isError: false, refetch: vi.fn() }
      }
      return { data: mockLedgerEntries, isLoading: false, isError: false, refetch: vi.fn() }
    }),
  }
})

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

const mockCustomer: Customer = {
  id: 'cust-101',
  firstName: 'Ramesh',
  lastName: 'Verma',
  mobile: '9876543210',
  email: 'ramesh@example.com',
  city: 'Mumbai',
  state: 'Maharashtra',
  pincode: '400001',
  status: 'ACTIVE',
  outstanding: 20000,
  loyaltyPoints: 150,
  panNo: 'ABCDE1234F',
  createdAt: '2026-01-01T00:00:00.000Z',
}

function renderModal(props?: Partial<React.ComponentProps<typeof CustomerLedgerModal>>) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })

  return render(
    <QueryClientProvider client={queryClient}>
      <CustomerLedgerModal
        customer={mockCustomer}
        isOpen={true}
        onClose={vi.fn()}
        onNewSale={vi.fn()}
        {...props}
      />
    </QueryClientProvider>
  )
}

describe('CustomerLedgerModal', () => {
  it('renders customer information and title correctly', () => {
    renderModal()

    expect(screen.getByText('Customer Ledger Statement')).toBeInTheDocument()
    expect(screen.getByText('Ramesh Verma')).toBeInTheDocument()
    expect(screen.getByText('9876543210')).toBeInTheDocument()
    expect(screen.getByText(/ABCDE1234F/)).toBeInTheDocument()
    expect(screen.getByText(/Mumbai, Maharashtra/)).toBeInTheDocument()
  })

  it('calculates and displays summary KPI metrics correctly', () => {
    renderModal()

    // Total Debit: 50,000
    expect(screen.getByText('Total Invoiced / Billed')).toBeInTheDocument()
    expect(screen.getAllByText('₹50,000.00').length).toBeGreaterThanOrEqual(1)

    // Total Credit: 20,000 + 10,000 = 30,000
    expect(screen.getByText('Total Received / Paid')).toBeInTheDocument()
    expect(screen.getByText('₹30,000.00')).toBeInTheDocument()

    // Outstanding net balance: 20,000 Dr
    expect(screen.getAllByText(/₹20,000.00/i).length).toBeGreaterThanOrEqual(1)
    expect(screen.getAllByText(/Dr/i).length).toBeGreaterThanOrEqual(1)
  })

  it('renders transactions in table with badges, debit, credit and balance', () => {
    renderModal()

    expect(screen.getByText('LED-INV-INV-2026-001')).toBeInTheDocument()
    expect(screen.getByText('LED-PAY-PAY-001')).toBeInTheDocument()
    expect(screen.getByText('LED-ADV-ADV-001')).toBeInTheDocument()

    expect(screen.getByText('Sales Invoice')).toBeInTheDocument()
    expect(screen.getByText('Payment Received')).toBeInTheDocument()
    expect(screen.getByText('Advance Deposit')).toBeInTheDocument()

    expect(screen.getByText('Gold necklace sale')).toBeInTheDocument()
    expect(screen.getByText('UPI payment received')).toBeInTheDocument()
  })

  it('filters transactions when typing in search box', () => {
    renderModal()

    const searchInput = screen.getByPlaceholderText(/Search by transaction #/i)
    fireEvent.change(searchInput, { target: { value: 'necklace' } })

    expect(screen.getByText('LED-INV-INV-2026-001')).toBeInTheDocument()
    expect(screen.queryByText('LED-PAY-PAY-001')).not.toBeInTheDocument()
    expect(screen.queryByText('LED-ADV-ADV-001')).not.toBeInTheDocument()
  })

  it('filters transactions by type pills', () => {
    renderModal()

    const paymentsFilter = screen.getByRole('button', { name: /^Payments$/i })
    fireEvent.click(paymentsFilter)

    expect(screen.getByText('LED-PAY-PAY-001')).toBeInTheDocument()
    expect(screen.queryByText('LED-INV-INV-2026-001')).not.toBeInTheDocument()
    expect(screen.queryByText('LED-ADV-ADV-001')).not.toBeInTheDocument()
  })

  it('triggers CSV download with UTF-8 BOM on Export CSV click', () => {
    const downloadCSVSpy = vi.spyOn(csvExport, 'downloadCSV').mockImplementation(() => {})

    renderModal()

    const exportBtn = screen.getByRole('button', { name: /Export CSV/i })
    fireEvent.click(exportBtn)

    expect(downloadCSVSpy).toHaveBeenCalledTimes(1)
    const [csvContent, filename] = downloadCSVSpy.mock.calls[0]
    expect(filename).toContain('Customer_Ledger_Ramesh_Verma_')
    expect(csvContent).toContain('Transaction Number')
    expect(csvContent).toContain('LED-INV-INV-2026-001')
    expect(csvContent).toContain('50000.00')
  })

  it('triggers window.print on Print click', () => {
    const printSpy = vi.spyOn(window, 'print').mockImplementation(() => {})

    renderModal()

    const printBtn = screen.getByRole('button', { name: /Print/i })
    fireEvent.click(printBtn)

    expect(printSpy).toHaveBeenCalledTimes(1)
  })

  it('calls onClose when close icon is clicked', () => {
    const onClose = vi.fn()
    renderModal({ onClose })

    const closeBtn = screen.getByRole('button', { name: /Close ledger modal/i })
    fireEvent.click(closeBtn)

    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('calls onNewSale with customer when New Sale is clicked', () => {
    const onNewSale = vi.fn()
    renderModal({ onNewSale })

    const newSaleBtn = screen.getByRole('button', { name: /New Sale/i })
    fireEvent.click(newSaleBtn)

    expect(onNewSale).toHaveBeenCalledWith(mockCustomer)
  })

  it('displays empty state when customer has no ledger entries', () => {
    const emptyCustomer: Customer = {
      ...mockCustomer,
      id: 'cust-empty',
      outstanding: 0,
    }

    renderModal({ customer: emptyCustomer })

    expect(screen.getByText('No Ledger Transactions Found')).toBeInTheDocument()
  })
})
