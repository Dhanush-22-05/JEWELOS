import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { Sales } from './Sales'
import * as salesApiModule from '@/api/salesApi'

// Mock sonner toast
vi.mock('sonner', () => ({
  toast: Object.assign(vi.fn(), {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
  }),
}))

describe('Sales Invoices Page & Advanced Filter Engine', () => {
  beforeEach(() => {
    vi.spyOn(salesApiModule, 'useSalesInvoices').mockReturnValue({
      data: [
        {
          id: 'inv-1',
          invoiceNumber: 'INV-2026-901',
          invoiceDate: '2026-10-15',
          status: 'PAID',
          totalGrossWeight: 14.5,
          totalNetWeight: 14.0,
          grandTotal: 145000,
          paidAmount: 145000,
          balanceAmount: 0,
          customer: { id: 'c-1', firstName: 'Aisha', lastName: 'Sharma', mobile: '9876543210' },
          items: [{ name: 'Gold Ring', metal: 'GOLD', purity: '22K', grossWeight: 14.5, totalAmount: 145000 }],
        },
        {
          id: 'inv-2',
          invoiceNumber: 'INV-2026-902',
          invoiceDate: '2026-10-14',
          status: 'PARTIALLY_PAID',
          totalGrossWeight: 8.2,
          totalNetWeight: 8.0,
          grandTotal: 85000,
          paidAmount: 40000,
          balanceAmount: 45000,
          customer: { id: 'c-2', firstName: 'Rahul', lastName: 'Verma', mobile: '9876543211' },
          items: [{ name: 'Silver Chain', metal: 'SILVER', purity: '925', grossWeight: 8.2, totalAmount: 85000 }],
        },
      ],
      isLoading: false,
      refetch: vi.fn(),
    } as any)
  })

  afterEach(() => {
    cleanup()
    vi.clearAllMocks()
  })

  function renderSales() {
    return render(
      <MemoryRouter initialEntries={['/sales']}>
        <Routes>
          <Route path="/sales" element={<Sales />} />
        </Routes>
      </MemoryRouter>
    )
  }

  it('renders Sales Invoices page with summary KPI cards and invoices table', () => {
    renderSales()

    expect(screen.getByText('Sales Invoices')).toBeTruthy()
    expect(screen.getByText('INV-2026-901')).toBeTruthy()
    expect(screen.getByText('Aisha Sharma')).toBeTruthy()
    expect(screen.getByText('INV-2026-902')).toBeTruthy()
    expect(screen.getByText('Rahul Verma')).toBeTruthy()
    expect(screen.getByText('Invoices in View')).toBeTruthy()
    expect(screen.getByText('Total Invoiced')).toBeTruthy()
  })

  it('toggles Advanced Filter panel and filters by status', () => {
    renderSales()

    const filterBtn = screen.getByTestId('sales-filter-btn')
    expect(filterBtn).toBeTruthy()

    // Panel not visible initially
    expect(screen.queryByTestId('sales-advanced-filters-panel')).toBeNull()

    // Click filter button to open
    fireEvent.click(filterBtn)
    expect(screen.getByTestId('sales-advanced-filters-panel')).toBeTruthy()
    expect(screen.getByText('Invoice Advanced Filters')).toBeTruthy()

    // Filter by PAID status
    const statusSelect = screen.getByDisplayValue('All Statuses')
    fireEvent.change(statusSelect, { target: { value: 'PAID' } })

    // Only PAID invoice should remain
    expect(screen.getByText('INV-2026-901')).toBeTruthy()
    expect(screen.queryByText('INV-2026-902')).toBeNull()

    // Filter badge should show 1 active filter
    expect(screen.getByTestId('sales-filter-badge').textContent).toBe('1')
  })

  it('searches invoices by customer name or invoice number in real time', () => {
    renderSales()

    const searchInput = screen.getByTestId('sales-search-input')
    fireEvent.change(searchInput, { target: { value: 'Rahul' } })

    expect(screen.queryByText('INV-2026-901')).toBeNull()
    expect(screen.getByText('INV-2026-902')).toBeTruthy()
  })

  it('resets filters when Reset All button is clicked', () => {
    renderSales()

    const filterBtn = screen.getByTestId('sales-filter-btn')
    fireEvent.click(filterBtn)

    const statusSelect = screen.getByDisplayValue('All Statuses')
    fireEvent.change(statusSelect, { target: { value: 'PAID' } })
    expect(screen.queryByText('INV-2026-902')).toBeNull()

    const resetBtn = screen.getByTestId('sales-reset-filters-btn')
    fireEvent.click(resetBtn)

    // Both invoices should now be visible again
    expect(screen.getByText('INV-2026-901')).toBeTruthy()
    expect(screen.getByText('INV-2026-902')).toBeTruthy()
  })

  it('opens and closes invoice details modal with financial breakdown', async () => {
    renderSales()

    const viewBtn = screen.getByTestId('view-invoice-INV-2026-901')
    fireEvent.click(viewBtn)

    await waitFor(() => {
      expect(screen.getByText('Invoice INV-2026-901')).toBeTruthy()
      expect(screen.getByText('Gold Ring')).toBeTruthy()
      expect(screen.getAllByText('14.500g').length).toBeGreaterThan(0)
    })

    const closeBtn = screen.getByText('Close')
    fireEvent.click(closeBtn)

    expect(screen.queryByText('Invoice INV-2026-901')).toBeNull()
  })

  it('triggers CSV export for filtered invoices', () => {
    renderSales()

    const createObjectURLSpy = vi.fn().mockReturnValue('blob:mock-url')
    const revokeObjectURLSpy = vi.fn()
    window.URL.createObjectURL = createObjectURLSpy
    window.URL.revokeObjectURL = revokeObjectURLSpy

    const exportBtn = screen.getByTestId('sales-export-csv-btn')
    fireEvent.click(exportBtn)

    expect(createObjectURLSpy).toHaveBeenCalled()
    expect(revokeObjectURLSpy).toHaveBeenCalled()
  })
})
