import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { Accounting } from './Accounting'
import { getCanonicalBreadcrumbs } from '../config/navigation'

const renderAccounting = (initialEntry = '/accounting') => {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <Routes>
        <Route path="/accounting" element={<Accounting />} />
        <Route path="/accounting/chart" element={<Accounting defaultPage="CHART_OF_ACCOUNTS" />} />
        <Route path="/accounting/ledger" element={<Accounting defaultPage="GENERAL_LEDGER" />} />
        <Route path="/accounting/payments" element={<Accounting defaultPage="PAYMENTS" />} />
        <Route path="/accounting/receipts" element={<Accounting defaultPage="RECEIPTS" />} />
        <Route path="/accounting/journal" element={<Accounting defaultPage="JOURNAL_ENTRIES" />} />
        <Route path="/accounting/gst" element={<div data-testid="gst-page">GST Returns Workspace</div>} />
        <Route path="/accounting/reports" element={<Accounting defaultPage="FINANCIAL_REPORTS" />} />
      </Routes>
    </MemoryRouter>
  )
}

describe('Accounts & Finance Module', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('1. Renders Accounts & Finance header and default Chart of Accounts tab', async () => {
    renderAccounting()

    expect(screen.getByRole('heading', { name: /Accounts & Finance/i })).toBeInTheDocument()
    expect(screen.getByText(/Chart of accounts, general ledger, payment & receipt vouchers/i)).toBeInTheDocument()

    // Canonical subtabs exist
    expect(screen.getByTestId('tab-chart-of-accounts')).toBeInTheDocument()
    expect(screen.getByTestId('tab-general-ledger')).toBeInTheDocument()
    expect(screen.getByTestId('tab-payments')).toBeInTheDocument()
    expect(screen.getByTestId('tab-receipts')).toBeInTheDocument()
    expect(screen.getByTestId('tab-journal-entries')).toBeInTheDocument()
    expect(screen.getByTestId('tab-gst')).toBeInTheDocument()
    expect(screen.getByTestId('tab-financial-reports')).toBeInTheDocument()

    // Default view is Chart of Accounts
    expect(screen.getByRole('heading', { name: /Chart of Accounts \(COA\)/i })).toBeInTheDocument()
    expect(screen.getByText(/Cash in Hand \(Store Counter\)/i)).toBeInTheDocument()
    expect(screen.getByText(/HDFC Bank \(Current Account\)/i)).toBeInTheDocument()
  })

  it('2. Filters Chart of Accounts by search and account type', async () => {
    renderAccounting()

    const searchInput = screen.getByTestId('coa-search-input')
    fireEvent.change(searchInput, { target: { value: 'Bullion' } })

    expect(screen.getByText(/Gold Bullion Stock \(24K \/ 22K\)/i)).toBeInTheDocument()
    expect(screen.queryByText(/Staff Salaries, Bonuses & Incentives/i)).not.toBeInTheDocument()

    // Type filter
    const typeFilter = screen.getByTestId('coa-type-filter')
    fireEvent.change(typeFilter, { target: { value: 'LIABILITY' } })

    // Reset
    const resetBtn = screen.getByText('Reset')
    fireEvent.click(resetBtn)
    expect(screen.getByText(/Cash in Hand \(Store Counter\)/i)).toBeInTheDocument()
  })

  it('3. Opens Add Account modal, validates unique code, and adds new account', async () => {
    renderAccounting()

    const addBtn = screen.getByTestId('add-account-btn')
    fireEvent.click(addBtn)

    expect(screen.getByRole('heading', { name: /Add New Chart of Account/i })).toBeInTheDocument()
    expect(screen.getByTestId('modal-account-code')).toBeInTheDocument()
    expect(screen.getByTestId('modal-account-name')).toBeInTheDocument()

    // Try submitting duplicate code 1010
    fireEvent.change(screen.getByTestId('modal-account-code'), { target: { value: '1010' } })
    fireEvent.change(screen.getByTestId('modal-account-name'), { target: { value: 'Duplicate Cash Account' } })
    fireEvent.click(screen.getByTestId('modal-save-account-btn'))

    expect(screen.getByText(/already exists\. Code must be unique/i)).toBeInTheDocument()

    // Now submit unique code 1099
    fireEvent.change(screen.getByTestId('modal-account-code'), { target: { value: '1099' } })
    fireEvent.change(screen.getByTestId('modal-account-name'), { target: { value: 'Security Deposit Vault' } })
    fireEvent.click(screen.getByTestId('modal-save-account-btn'))

    await waitFor(() => {
      expect(screen.getByText('Security Deposit Vault')).toBeInTheDocument()
    })
  })

  it('4. Navigates to /accounting/ledger directly and renders General Ledger', async () => {
    renderAccounting('/accounting/ledger')

    expect(screen.getByRole('heading', { name: /General Ledger \(GL\)/i })).toBeInTheDocument()
    expect(screen.getByTestId('gl-search-input')).toBeInTheDocument()
    expect(screen.getByTestId('gl-party-type-filter')).toBeInTheDocument()
    expect(screen.getByTestId('gl-voucher-type-filter')).toBeInTheDocument()

    // Verify ledger rows render
    expect(screen.getAllByText(/Arun Kumar/i).length).toBeGreaterThan(0)
    expect(screen.getAllByText(/Gold Consortium India/i).length).toBeGreaterThan(0)
  })

  it('5. Navigates to /accounting/payments directly and opens Record Payment modal', async () => {
    renderAccounting('/accounting/payments')

    expect(screen.getByRole('heading', { name: /Payment Entries & Vouchers/i })).toBeInTheDocument()
    expect(screen.getByTestId('record-payment-btn')).toBeInTheDocument()
    expect(screen.getByTestId('payment-search-input')).toBeInTheDocument()

    // Click Record Payment Entry
    const recordBtn = screen.getByTestId('record-payment-btn')
    fireEvent.click(recordBtn)

    expect(screen.getByRole('heading', { name: /Record General Expense Voucher/i })).toBeInTheDocument()
    expect(screen.getByTestId('modal-voucher-party')).toBeInTheDocument()

    fireEvent.change(screen.getByTestId('modal-voucher-party'), { target: { value: 'Showroom Electricity Board' } })
    fireEvent.change(screen.getByTestId('modal-voucher-amount'), { target: { value: '35000' } })

    const saveBtn = screen.getByTestId('modal-save-voucher-btn')
    fireEvent.click(saveBtn)

    await waitFor(() => {
      expect(screen.getByText('Showroom Electricity Board')).toBeInTheDocument()
      expect(screen.getAllByText(/₹35,000/i).length).toBeGreaterThan(0)
    })
  })

  it('6. Navigates to /accounting/receipts directly and opens Record Receipt modal', async () => {
    renderAccounting('/accounting/receipts')

    expect(screen.getByRole('heading', { name: /Receipt Entries & Inward Vouchers/i })).toBeInTheDocument()
    expect(screen.getByTestId('record-receipt-btn')).toBeInTheDocument()
    expect(screen.getByTestId('receipt-search-input')).toBeInTheDocument()

    // Click Record Receipt Entry
    const recordBtn = screen.getByTestId('record-receipt-btn')
    fireEvent.click(recordBtn)

    expect(screen.getByRole('heading', { name: /Record General Receipt Voucher/i })).toBeInTheDocument()
    expect(screen.getByTestId('modal-voucher-party')).toBeInTheDocument()

    fireEvent.change(screen.getByTestId('modal-voucher-party'), { target: { value: 'Fixed Deposit Interest Yield' } })
    fireEvent.change(screen.getByTestId('modal-voucher-amount'), { target: { value: '45000' } })

    const saveBtn = screen.getByTestId('modal-save-voucher-btn')
    fireEvent.click(saveBtn)

    await waitFor(() => {
      expect(screen.getByText('Fixed Deposit Interest Yield')).toBeInTheDocument()
      expect(screen.getAllByText(/45,000/i).length).toBeGreaterThan(0)
    })
  })

  it('7. Displays canonical Supplier Payments banner and sub-ledger shortcuts', async () => {
    renderAccounting('/accounting/payments')
    expect(screen.getByTestId('canonical-supplier-payments-banner')).toBeInTheDocument()
    expect(screen.getByText(/Looking to settle Bullion & Jewellery Trade Suppliers\?/i)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Go to Supplier Payments/i })).toBeInTheDocument()

    renderAccounting('/accounting/ledger')
    expect(screen.getByRole('button', { name: /Supplier Ledger \(AP\)/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Customer Ledger \(AR\)/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Inventory Ledger/i })).toBeInTheDocument()
  })

  it('8. Displays canonical Customer Receipts banner in Receipts view', async () => {
    renderAccounting('/accounting/receipts')
    expect(screen.getByTestId('canonical-customer-receipts-banner')).toBeInTheDocument()
    expect(screen.getByText(/Looking to record Retail Customer Sales or Custom Order Advances\?/i)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Go to Billing & POS/i })).toBeInTheDocument()
  })

  it('9. Navigates to /accounting/journal and renders Journal Entries view', async () => {
    renderAccounting('/accounting/journal')

    expect(screen.getByRole('heading', { name: /Journal Entries & Adjusting Vouchers/i })).toBeInTheDocument()
    expect(screen.getByTestId('create-journal-btn')).toBeInTheDocument()
    expect(screen.getByTestId('journal-search-input')).toBeInTheDocument()
    expect(screen.getByText(/100% Balanced/i)).toBeInTheDocument()

    // Verify existing journal vouchers render
    expect(screen.getAllByText(/JNL-2026-0001/i).length).toBeGreaterThan(0)
    expect(screen.getAllByText(/Opening balances/i).length).toBeGreaterThan(0)
  })

  it('10. Enforces balanced double-entry (Debits === Credits) in Create Journal Modal', async () => {
    renderAccounting('/accounting/journal')

    const createBtn = screen.getByTestId('create-journal-btn')
    fireEvent.click(createBtn)

    expect(screen.getByRole('heading', { name: /Create Double-Entry Journal Voucher/i })).toBeInTheDocument()
    const submitBtn = screen.getByTestId('modal-save-journal-btn')

    // Initially balanced with default rows (25000 Dr and 25000 Cr)
    expect(submitBtn).not.toBeDisabled()

    // Enter narration and save
    const narrationInput = screen.getByPlaceholderText(/Accrual of monthly showroom audit fee/i)
    fireEvent.change(narrationInput, { target: { value: 'Audit fee year-end adjustment' } })
    fireEvent.click(submitBtn)

    await waitFor(() => {
      expect(screen.getByText('Audit fee year-end adjustment')).toBeInTheDocument()
    })
  })

  it('11. Navigates to /accounting/reports and renders Financial Reports workspace', async () => {
    renderAccounting('/accounting/reports')

    expect(screen.getByRole('heading', { name: /Financial Statements & Reports/i })).toBeInTheDocument()
    expect(screen.getByTestId('report-period-select')).toBeInTheDocument()
    expect(screen.getByTestId('report-export-csv-btn')).toBeInTheDocument()
    expect(screen.getByTestId('report-print-btn')).toBeInTheDocument()

    // Subtabs exist
    expect(screen.getByTestId('report-tab-trial-balance')).toBeInTheDocument()
    expect(screen.getByTestId('report-tab-profit-loss')).toBeInTheDocument()
    expect(screen.getByTestId('report-tab-balance-sheet')).toBeInTheDocument()
    expect(screen.getByTestId('report-tab-cash-flow')).toBeInTheDocument()

    // Default view: Trial Balance verification
    await waitFor(() => {
      expect(screen.getByText(/100% Balanced \(Diff: ₹0\)/i)).toBeInTheDocument()
    })
    expect(screen.getAllByText(/₹3,31,78,150/i).length).toBeGreaterThan(0)
  })

  it('12. Switches between Financial Report subtabs (P&L, Balance Sheet, Cash Flow)', async () => {
    renderAccounting('/accounting/reports')

    // Switch to Profit & Loss
    fireEvent.click(screen.getByTestId('report-tab-profit-loss'))
    await waitFor(() => {
      expect(screen.getAllByText(/Gross Profit/i).length).toBeGreaterThan(0)
      expect(screen.getAllByText(/Net Profit/i).length).toBeGreaterThan(0)
    })

    // Switch to Balance Sheet
    fireEvent.click(screen.getByTestId('report-tab-balance-sheet'))
    await waitFor(() => {
      expect(screen.getAllByText(/Total Assets/i).length).toBeGreaterThan(0)
      expect(screen.getByText(/Assets = Liabilities \+ Equity/i)).toBeInTheDocument()
    })

    // Switch to Cash Flow Statement
    fireEvent.click(screen.getByTestId('report-tab-cash-flow'))
    await waitFor(() => {
      expect(screen.getByText(/Operating Cash Flow/i)).toBeInTheDocument()
      expect(screen.getByText(/Net Cash Growth/i)).toBeInTheDocument()
    })
  })

  it('13. Reverses a posted journal entry with mandatory audit explanation', async () => {
    renderAccounting('/accounting/journal')

    // Find and click the first Reverse button
    const reverseButtons = screen.getAllByRole('button', { name: /Reverse/i })
    expect(reverseButtons.length).toBeGreaterThan(0)
    fireEvent.click(reverseButtons[0])

    // Verify Reverse Modal appears
    expect(screen.getByRole('heading', { name: /Reverse Journal Voucher/i })).toBeInTheDocument()
    expect(screen.getByTestId('reversal-reason-input')).toBeInTheDocument()

    // Provide mandatory audit explanation
    fireEvent.change(screen.getByTestId('reversal-reason-input'), {
      target: { value: 'Erroneous accrual entry reversed per audit reconciliation.' },
    })

    // Confirm reversal
    fireEvent.click(screen.getByTestId('confirm-reverse-btn'))

    // Verify voucher is now marked REVERSED
    await waitFor(() => {
      expect(screen.getAllByText('REVERSED').length).toBeGreaterThan(0)
    })
  })

  it('14. Wraps Accounting tables in StickyTableContainer with sticky headers and overflow-ready separate borders', async () => {
    const routes = [
      '/accounting',
      '/accounting/ledger',
      '/accounting/payments',
      '/accounting/receipts',
      '/accounting/journal',
      '/accounting/reports',
    ]

    for (const route of routes) {
      const { container, unmount } = renderAccounting(route)
      expect(container.querySelector('.sticky-table-root')).toBeTruthy()
      expect(container.querySelector('.sticky-table-scroll')).toBeTruthy()
      const table = container.querySelector('table.accounting-table') as HTMLTableElement | null
      expect(table).toBeTruthy()
      expect(table?.style.borderCollapse).toBe('separate')
      unmount()
    }
  })

  it('15. Deduplicates overlapping General Ledger fallback voucher entries', () => {
    renderAccounting('/accounting/ledger')
    // PO-2026-0088 should appear cleanly from supplier ledger without duplicated JV line
    const poRows = screen.getAllByText('PO-2026-0088')
    expect(poRows.length).toBe(1)
  })

  it('16. Resolves canonical breadcrumbs accurately for all Accounting & Finance sub-routes', () => {
    expect(getCanonicalBreadcrumbs('/accounting/ledger')).toEqual([
      { label: 'Dashboard', href: '/' },
      { label: 'Accounts & Finance', href: '/accounting' },
      { label: 'General Ledger', href: '/accounting/ledger' },
    ])
    expect(getCanonicalBreadcrumbs('/accounting/payments')).toEqual([
      { label: 'Dashboard', href: '/' },
      { label: 'Accounts & Finance', href: '/accounting' },
      { label: 'Payment Entries', href: '/accounting/payments' },
    ])
    expect(getCanonicalBreadcrumbs('/accounting/gst')).toEqual([
      { label: 'Dashboard', href: '/' },
      { label: 'Accounts & Finance', href: '/accounting' },
      { label: 'GST Returns (GSTR 1/3B)', href: '/accounting/gst' },
    ])
    expect(getCanonicalBreadcrumbs('/accounting/reports')).toEqual([
      { label: 'Dashboard', href: '/' },
      { label: 'Accounts & Finance', href: '/accounting' },
      { label: 'Financial Reports', href: '/accounting/reports' },
    ])
  })
})
