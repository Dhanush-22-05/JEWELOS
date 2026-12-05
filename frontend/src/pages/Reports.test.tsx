import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { Reports } from './Reports'
import { inventoryApi } from '@/api/inventoryApi'

const sampleItem = {
  id: 'inventory-1', sku: 'SKU-100', barcode: 'TAG-001', itemCode: 'ITM-001',
  name: 'Gold Ring', itemType: 'FINISHED_JEWELLERY', purity: '22K',
  grossWeight: '5', netWeight: '4.5', fineWeight: '4.125', stoneWeight: '0.5',
  costPrice: '25000', sellingPrice: '32000', status: 'IN_STOCK', createdAt: '2026-11-01T00:00:00.000Z',
  branch: { id: 'branch-1', name: 'Main Branch' },
  warehouse: { id: 'warehouse-1', name: 'Main Vault' },
  category: { id: 'category-1', name: 'Rings' },
  product: { id: 'product-1', name: 'Gold Ring', sku: 'SKU-100', metalType: 'Gold', purity: '22K' },
} as any

function renderReports(initialEntry = '/reports') {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
      },
    },
  })

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <Routes>
          <Route path="/reports" element={<Reports />} />
          <Route path="/sales-report" element={<div>Sales dashboard</div>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('Reports Centre', () => {
  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
  })

  it('keeps the Reports Centre focused on stock instead of duplicating Sales reports', () => {
    renderReports()

    expect(screen.getByRole('heading', { name: 'Stock Report' })).toBeInTheDocument()
    expect(screen.queryByText('Sales & Revenue Dashboard')).not.toBeInTheDocument()
    expect(screen.queryByText('Sales & Revenue Analysis')).not.toBeInTheDocument()
    expect(screen.queryByText('Profit & Margin Reports')).not.toBeInTheDocument()
    expect(screen.queryByText('Daily Sales')).not.toBeInTheDocument()
    expect(screen.queryByText('GST Sales (GSTR-1)')).not.toBeInTheDocument()
  })

  it('opens the stock report and renders live inventory data', async () => {
    vi.spyOn(inventoryApi, 'list').mockResolvedValue({
      items: [sampleItem],
      meta: { total: 1, page: 1, limit: 100, totalPages: 1 },
    })
    renderReports()

    expect(await screen.findByText('TAG-001')).toBeInTheDocument()
    expect(screen.getByText('Gold Ring')).toBeInTheDocument()
    expect(inventoryApi.list).toHaveBeenCalledWith(expect.objectContaining({ page: '1', limit: '100' }))
  })

  it('opens Stock & Metal Position directly from its URL', async () => {
    vi.spyOn(inventoryApi, 'list').mockResolvedValue({
      items: [sampleItem],
      meta: { total: 1, page: 1, limit: 100, totalPages: 1 },
    })
    renderReports('/reports?tab=stock')

    await waitFor(() => expect(screen.getByText('TAG-001')).toBeInTheDocument())
    expect(screen.getByRole('heading', { name: 'Stock Report' })).toBeInTheDocument()
  })

  it('searches using category values from live inventory data', async () => {
    const goldItem = {
      ...sampleItem,
      category: { id: 'category-gold', name: 'Gold Jewellery' },
    }
    const otherItem = {
      ...sampleItem,
      id: 'inventory-2',
      sku: 'SKU-200',
      barcode: 'TAG-002',
      name: 'Silver Necklace',
      category: { id: 'category-2', name: 'Silver Jewellery' },
      product: { id: 'product-2', name: 'Silver Necklace', sku: 'SKU-200', metalType: 'Silver', purity: '925' },
    }
    vi.spyOn(inventoryApi, 'list').mockResolvedValue({
      items: [goldItem, otherItem],
      meta: { total: 2, page: 1, limit: 100, totalPages: 1 },
    })
    renderReports()

    expect(await screen.findByText('TAG-002')).toBeInTheDocument()
    expect(await screen.findByRole('option', { name: 'Gold Jewellery' })).toBeInTheDocument()
    expect(await screen.findByRole('option', { name: 'Gold' })).toHaveValue('GOLD')
    expect(screen.queryByRole('option', { name: 'Jewellery' })).not.toBeInTheDocument()
    const categorySelect = screen.getByRole('combobox', { name: 'Category' })
    fireEvent.change(categorySelect, { target: { value: 'Gold Jewellery' } })
    expect(categorySelect).toHaveValue('Gold Jewellery')
    fireEvent.click(screen.getByRole('button', { name: 'Apply filters' }))

    await waitFor(() => {
      expect(screen.getByText('TAG-001')).toBeInTheDocument()
      expect(screen.queryByText('TAG-002')).not.toBeInTheDocument()
    })
  })

  it('searches live stock rows by tag, SKU, or product text', async () => {
    const otherItem = {
      ...sampleItem,
      id: 'inventory-2',
      sku: 'SKU-200',
      barcode: 'TAG-002',
      name: 'Silver Necklace',
      product: { id: 'product-2', name: 'Silver Necklace', sku: 'SKU-200', metalType: 'Silver', purity: '925' },
    }
    vi.spyOn(inventoryApi, 'list').mockResolvedValue({
      items: [sampleItem, otherItem],
      meta: { total: 2, page: 1, limit: 100, totalPages: 1 },
    })
    renderReports()

    expect(await screen.findByText('TAG-002')).toBeInTheDocument()
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search inventory' }), {
      target: { value: 'silver necklace' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Apply filters' }))

    await waitFor(() => {
      expect(screen.getByText('TAG-002')).toBeInTheDocument()
      expect(screen.queryByText('TAG-001')).not.toBeInTheDocument()
    })
  })

  it('renders Warehouse column and opens click-and-view details modal', async () => {
    vi.spyOn(inventoryApi, 'list').mockResolvedValue({
      items: [sampleItem],
      meta: { total: 1, page: 1, limit: 100, totalPages: 1 },
    })
    renderReports()

    // Verify column header exists
    expect(await screen.findByRole('columnheader', { name: 'Warehouse' })).toBeInTheDocument()

    // Verify the warehouse button in table row
    const warehouseButton = screen.getByTestId('warehouse-btn-inventory-1')
    expect(warehouseButton).toBeInTheDocument()
    expect(warehouseButton).toHaveTextContent('Main Vault')

    // Click the warehouse button to open quick view modal
    fireEvent.click(warehouseButton)

    // Verify modal dialog is opened
    const dialog = await screen.findByRole('dialog')
    expect(dialog).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Main Vault' })).toBeInTheDocument()
    expect(screen.getByText('Store & Vault Facility Profile')).toBeInTheDocument()

    // Close the modal
    const closeBtn = screen.getByTestId('warehouse-modal-close')
    fireEvent.click(closeBtn)

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })
  })

  it('filters stock report by warehouse dropdown and modal action', async () => {
    const vaultItem = {
      ...sampleItem,
      id: 'inv-vault',
      barcode: 'TAG-VAULT',
      warehouse: { id: 'w-vault', name: 'Main Vault' },
    }
    const safeItem = {
      ...sampleItem,
      id: 'inv-safe',
      sku: 'SKU-SAFE',
      barcode: 'TAG-SAFE',
      name: 'Diamond Studs',
      warehouse: { id: 'w-safe', name: 'Karigar Safe' },
      product: { id: 'product-safe', name: 'Diamond Studs', sku: 'SKU-SAFE', metalType: 'Gold', purity: '18K' },
    }

    vi.spyOn(inventoryApi, 'list').mockResolvedValue({
      items: [vaultItem, safeItem],
      meta: { total: 2, page: 1, limit: 100, totalPages: 1 },
    })
    renderReports()

    expect(await screen.findByText('TAG-VAULT')).toBeInTheDocument()
    expect(screen.getByText('TAG-SAFE')).toBeInTheDocument()

    // Filter by Warehouse select in FilterBar
    const warehouseSelect = screen.getByRole('combobox', { name: 'Warehouse' })
    expect(await screen.findByRole('option', { name: 'Karigar Safe' })).toBeInTheDocument()
    fireEvent.change(warehouseSelect, { target: { value: 'Karigar Safe' } })
    expect(warehouseSelect).toHaveValue('Karigar Safe')
    fireEvent.click(screen.getByRole('button', { name: 'Apply filters' }))

    await waitFor(() => {
      expect(screen.getByText('TAG-SAFE')).toBeInTheDocument()
      expect(screen.queryByText('TAG-VAULT')).not.toBeInTheDocument()
    })
  })

  it('renders bounded sticky table with pinned Tag column, synchronized horizontal scrollbar, and comma-formatted KPI weights', async () => {
    const heavyItem = {
      ...sampleItem,
      id: 'inv-heavy',
      barcode: 'TAG-HEAVY',
      grossWeight: '10113.981',
      netWeight: '9900.000',
      fineWeight: '9740.283',
    }
    vi.spyOn(inventoryApi, 'list').mockResolvedValue({
      items: [heavyItem],
      meta: { total: 1, page: 1, limit: 100, totalPages: 1 },
    })

    renderReports('/reports?tab=stock')

    const tableRegion = await screen.findByTestId('stock-report-table-region')
    expect(tableRegion).toHaveAttribute('role', 'region')
    expect(screen.getByRole('group', { name: 'Export actions' })).toBeInTheDocument()
    expect(screen.getAllByText('10,113.981g').length).toBeGreaterThanOrEqual(2)
    expect(screen.getAllByText('9,740.283g').length).toBeGreaterThanOrEqual(2)

    const tagHeader = screen.getByRole('columnheader', { name: 'Tag' })
    expect(tagHeader).toHaveStyle({ position: 'sticky', left: '0px', top: '0px' })

    const tableViewport = tableRegion.querySelector('.sticky-table-scroll') as HTMLDivElement
    expect(tableViewport).toBeInTheDocument()
    Object.defineProperties(tableViewport, {
      scrollWidth: { configurable: true, value: 1600 },
      clientWidth: { configurable: true, value: 900 },
    })
    fireEvent(window, new Event('resize'))

    const scrollbar = await screen.findByLabelText('Stock & Metal Position table horizontal scrollbar')
    expect(scrollbar).toHaveStyle({ position: 'sticky', bottom: '0' })
    scrollbar.scrollLeft = 240
    fireEvent.scroll(scrollbar)
    expect(tableViewport.scrollLeft).toBe(240)
  })
})
