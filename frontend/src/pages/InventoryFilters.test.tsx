import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router-dom'
import { Inventory } from '@/pages/Inventory'
import * as inventoryApiModule from '@/api/inventoryApi'
import * as warehouseApiModule from '@/api/warehouseApi'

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

const now = new Date()
const todayIso = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12, 0, 0).toISOString()
const tenDaysAgoIso = new Date(Date.now() - 10 * 24 * 60 * 60 * 1000).toISOString()
const fortyDaysAgoIso = new Date(Date.now() - 40 * 24 * 60 * 60 * 1000).toISOString()

const MOCK_FILTER_STOCK: inventoryApiModule.InventoryItem[] = [
  {
    id: 'item-gold-ring-today',
    sku: 'JWL-GLD-RNG-01',
    barcode: 'BC-GLD-01',
    itemCode: 'GRING-001',
    name: '22K Gold Traditional Ring',
    itemType: 'JEWELLERY',
    companyId: 'comp-1',
    purity: '22K',
    grossWeight: 5.5,
    netWeight: 5.0,
    fineWeight: 4.58,
    stoneWeight: 0.5,
    quantity: 1,
    unit: 'PIECE',
    costPrice: 35000,
    sellingPrice: 42000,
    status: 'IN_STOCK',
    createdAt: todayIso,
    updatedAt: todayIso,
    warehouse: { id: 'wh-main', name: 'Main Showroom Vault' },
    metadata: { metalType: 'GOLD', articleType: 'RING' },
  },
  {
    id: 'item-slv-chain-10d',
    sku: 'JWL-SLV-CHN-02',
    barcode: 'BC-SLV-02',
    itemCode: 'SCHAIN-002',
    name: '925 Sterling Silver Rope Chain',
    itemType: 'JEWELLERY',
    companyId: 'comp-1',
    purity: '925',
    grossWeight: 15.0,
    netWeight: 15.0,
    fineWeight: 13.875,
    stoneWeight: 0,
    quantity: 1,
    unit: 'PIECE',
    costPrice: 2500,
    sellingPrice: 3200,
    status: 'IN_STOCK',
    createdAt: tenDaysAgoIso,
    updatedAt: tenDaysAgoIso,
    warehouse: { id: 'wh-counter', name: 'Showroom Counter 1' },
    metadata: { metalType: 'SILVER', articleType: 'CHAIN' },
  },
  {
    id: 'item-plt-bangle-40d',
    sku: 'JWL-PLT-BNG-03',
    barcode: 'BC-PLT-03',
    itemCode: 'PBANGLE-003',
    name: '950 Platinum Classic Bangle',
    itemType: 'JEWELLERY',
    companyId: 'comp-1',
    purity: '950',
    grossWeight: 20.0,
    netWeight: 20.0,
    fineWeight: 19.0,
    stoneWeight: 0,
    quantity: 1,
    unit: 'PIECE',
    costPrice: 80000,
    sellingPrice: 95000,
    status: 'SOLD',
    createdAt: fortyDaysAgoIso,
    updatedAt: fortyDaysAgoIso,
    warehouse: { id: 'wh-main', name: 'Main Showroom Vault' },
    metadata: { metalType: 'PLATINUM', articleType: 'BANGLES' },
  },
  {
    id: 'item-loose-gold-bullion',
    sku: 'BUL-GLD-999-01',
    barcode: 'BC-BUL-01',
    itemCode: 'BUL-001',
    name: '24K 999 Fine Gold Bullion Ingot',
    itemType: 'GOLD_BULLION',
    companyId: 'comp-1',
    purity: '24K',
    grossWeight: 100.0,
    netWeight: 100.0,
    fineWeight: 100.0,
    quantity: 1,
    unit: 'GRAM',
    costPrice: 720000,
    status: 'IN_STOCK',
    createdAt: todayIso,
    updatedAt: todayIso,
    warehouse: { id: 'wh-main', name: 'Main Showroom Vault' },
    metadata: { metalType: 'GOLD' },
  },
]

function renderInventoryStockView() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={['/inventory/stock']}>
        <Inventory defaultTab="STOCK" />
      </MemoryRouter>
    </QueryClientProvider>
  )
}

describe('JewelOS — Inventory Hub Filter Toolbar & Date Sorting Tests', () => {
  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
  })

  it('renders all required controls in the compact Ready-Made Stock filter toolbar', async () => {
    vi.spyOn(inventoryApiModule.inventoryApi, 'list').mockResolvedValue({
      items: MOCK_FILTER_STOCK,
      meta: { total: 4, page: 1, limit: 100, totalPages: 1 },
    })
    vi.spyOn(warehouseApiModule.warehouseApi, 'list').mockResolvedValue([
      { id: 'wh-main', name: 'Main Showroom Vault', branchId: 'b-1' } as any,
      { id: 'wh-counter', name: 'Showroom Counter 1', branchId: 'b-1' } as any,
    ])

    renderInventoryStockView()

    // 1. Search input
    expect(await screen.findByPlaceholderText(/Search SKU, Barcode, Product Name, or Identifier/i)).toBeInTheDocument()

    // 2. Clear Filters button (disabled by default with 0 active filters)
    const clearBtn = screen.getByTestId('clear-ready-made-filters-btn')
    expect(clearBtn).toBeInTheDocument()
    expect(clearBtn).toBeDisabled()

    // 3. Dropdowns
    expect(screen.getByLabelText(/Metal filter/i)).toBeInTheDocument()
    expect(screen.getByLabelText(/Purity filter/i)).toBeInTheDocument()
    expect(screen.getByLabelText(/Article Type filter/i)).toBeInTheDocument()
    expect(screen.getByLabelText(/Warehouse filter/i)).toBeInTheDocument()
    expect(screen.getByLabelText(/Status filter/i)).toBeInTheDocument()
    expect(screen.getByLabelText(/Date Range filter/i)).toBeInTheDocument()
    expect(screen.getByLabelText(/Sort By/i)).toBeInTheDocument()

    // Default sorting is Recently Added (Newest First)
    expect((screen.getByLabelText(/Sort By/i) as HTMLSelectElement).value).toBe('CREATED_DESC')
    // Default date range is All Time
    expect((screen.getByLabelText(/Date Range filter/i) as HTMLSelectElement).value).toBe('ALL')
  })

  it('filters Ready-Made stock by metal and updates active filter badge count', async () => {
    vi.spyOn(inventoryApiModule.inventoryApi, 'list').mockResolvedValue({
      items: MOCK_FILTER_STOCK,
      meta: { total: 4, page: 1, limit: 100, totalPages: 1 },
    })
    vi.spyOn(warehouseApiModule.warehouseApi, 'list').mockResolvedValue([])

    renderInventoryStockView()

    expect(await screen.findByText('22K Gold Traditional Ring')).toBeInTheDocument()
    expect(screen.getByText('925 Sterling Silver Rope Chain')).toBeInTheDocument()
    expect(screen.getByText('950 Platinum Classic Bangle')).toBeInTheDocument()

    // Select Silver
    const metalSelect = screen.getByLabelText(/Metal filter/i)
    fireEvent.change(metalSelect, { target: { value: 'SILVER' } })

    // Active filter count becomes 1
    const clearBtn = screen.getByTestId('clear-ready-made-filters-btn')
    expect(clearBtn).not.toBeDisabled()
    expect(within(clearBtn).getByText('1')).toBeInTheDocument()

    // Table now only contains silver
    expect(screen.getByText('925 Sterling Silver Rope Chain')).toBeInTheDocument()
    expect(screen.queryByText('22K Gold Traditional Ring')).not.toBeInTheDocument()
    expect(screen.queryByText('950 Platinum Classic Bangle')).not.toBeInTheDocument()

    // Clicking Clear Filters resets metal and active count
    fireEvent.click(clearBtn)
    expect(clearBtn).toBeDisabled()
    expect(screen.getByText('22K Gold Traditional Ring')).toBeInTheDocument()
    expect(screen.getByText('925 Sterling Silver Rope Chain')).toBeInTheDocument()
  })

  it('filters by date range (Today vs All Time) accurately using createdAt timestamp', async () => {
    vi.spyOn(inventoryApiModule.inventoryApi, 'list').mockResolvedValue({
      items: MOCK_FILTER_STOCK,
      meta: { total: 4, page: 1, limit: 100, totalPages: 1 },
    })
    vi.spyOn(warehouseApiModule.warehouseApi, 'list').mockResolvedValue([])

    renderInventoryStockView()

    expect(await screen.findByText('22K Gold Traditional Ring')).toBeInTheDocument()
    expect(screen.getByText('925 Sterling Silver Rope Chain')).toBeInTheDocument()
    expect(screen.getByText('950 Platinum Classic Bangle')).toBeInTheDocument()

    // Select TODAY
    const dateRangeSelect = screen.getByLabelText(/Date Range filter/i)
    fireEvent.change(dateRangeSelect, { target: { value: 'TODAY' } })

    // Only the piece created today remains
    expect(screen.getByText('22K Gold Traditional Ring')).toBeInTheDocument()
    expect(screen.queryByText('925 Sterling Silver Rope Chain')).not.toBeInTheDocument()
    expect(screen.queryByText('950 Platinum Classic Bangle')).not.toBeInTheDocument()

    // Reset via Clear Filters
    const clearBtn = screen.getByTestId('clear-ready-made-filters-btn')
    fireEvent.click(clearBtn)

    expect(screen.getByText('22K Gold Traditional Ring')).toBeInTheDocument()
    expect(screen.getByText('925 Sterling Silver Rope Chain')).toBeInTheDocument()
    expect(screen.getByText('950 Platinum Classic Bangle')).toBeInTheDocument()
  })

  it('sorts stock by Recently Added (Newest First) by default and Oldest Added First on selection', async () => {
    vi.spyOn(inventoryApiModule.inventoryApi, 'list').mockResolvedValue({
      items: MOCK_FILTER_STOCK,
      meta: { total: 4, page: 1, limit: 100, totalPages: 1 },
    })
    vi.spyOn(warehouseApiModule.warehouseApi, 'list').mockResolvedValue([])

    renderInventoryStockView()

    expect(await screen.findByText('22K Gold Traditional Ring')).toBeInTheDocument()

    // Table rows
    const rows = screen.getAllByRole('row')
    // Data rows exclude header (index 0)
    // Row 1 should be Today's ring (newest)
    expect(rows[1]).toHaveTextContent('22K Gold Traditional Ring')
    // Row 3 should be 40 days ago bangle (oldest)
    expect(rows[3]).toHaveTextContent('950 Platinum Classic Bangle')

    // Change sort to Oldest Added First
    const sortSelect = screen.getByLabelText(/Sort By/i)
    fireEvent.change(sortSelect, { target: { value: 'CREATED_ASC' } })

    const reorderedRows = screen.getAllByRole('row')
    // Now row 1 should be the oldest piece
    expect(reorderedRows[1]).toHaveTextContent('950 Platinum Classic Bangle')
    // Row 3 should be the newest piece
    expect(reorderedRows[3]).toHaveTextContent('22K Gold Traditional Ring')
  })

  it('combines Search and dropdown filters with strict AND logic', async () => {
    vi.spyOn(inventoryApiModule.inventoryApi, 'list').mockResolvedValue({
      items: MOCK_FILTER_STOCK,
      meta: { total: 4, page: 1, limit: 100, totalPages: 1 },
    })
    vi.spyOn(warehouseApiModule.warehouseApi, 'list').mockResolvedValue([])

    renderInventoryStockView()

    expect(await screen.findByText('22K Gold Traditional Ring')).toBeInTheDocument()

    // Search for "Traditional"
    const searchInput = screen.getByPlaceholderText(/Search SKU, Barcode, Product Name, or Identifier/i)
    fireEvent.change(searchInput, { target: { value: 'Traditional' } })

    expect(await screen.findByText('22K Gold Traditional Ring')).toBeInTheDocument()
    expect(screen.queryByText('925 Sterling Silver Rope Chain')).not.toBeInTheDocument()

    // Add another filter that doesn't match: Metal = Silver
    const metalSelect = screen.getByLabelText(/Metal filter/i)
    fireEvent.change(metalSelect, { target: { value: 'SILVER' } })

    // No items match "Traditional" AND "Silver"
    expect(await screen.findByText('No Finished Jewellery Found')).toBeInTheDocument()
    expect(screen.getByText(/No ready-made jewellery matches your current filter settings/i)).toBeInTheDocument()

    // Empty state includes a Clear Filters button
    const resetEmptyBtn = screen.getByTestId('empty-state-clear-ready-made-filters-btn')
    fireEvent.click(resetEmptyBtn)

    // Back to all 3 ready-made items
    expect(await screen.findByText('22K Gold Traditional Ring')).toBeInTheDocument()
    expect(screen.getByText('925 Sterling Silver Rope Chain')).toBeInTheDocument()
    expect(screen.getByText('950 Platinum Classic Bangle')).toBeInTheDocument()
  })

  it('renders Loose Stock toolbar with category pills, date sorting, and strictly excludes article types', async () => {
    vi.spyOn(inventoryApiModule.inventoryApi, 'list').mockResolvedValue({
      items: MOCK_FILTER_STOCK,
      meta: { total: 4, page: 1, limit: 100, totalPages: 1 },
    })
    vi.spyOn(warehouseApiModule.warehouseApi, 'list').mockResolvedValue([])

    renderInventoryStockView()

    // Switch to Loose Stock
    const looseTabBtn = await screen.findByRole('button', { name: /Loose Stock/i })
    fireEvent.click(looseTabBtn)

    // Category pills present
    expect(screen.getByRole('button', { name: /All Loose Materials/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Loose Gold Bullion/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Loose Silver Bullion/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Loose Platinum Bullion/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Workshop Raw Materials/i })).toBeInTheDocument()

    // Purity, Warehouse, Status, Date Added, Sort By present
    expect(screen.getByLabelText(/Loose purity filter/i)).toBeInTheDocument()
    expect(screen.getByLabelText(/Loose warehouse filter/i)).toBeInTheDocument()
    expect(screen.getByLabelText(/Loose status filter/i)).toBeInTheDocument()
    expect(screen.getByLabelText(/Loose date filter/i)).toBeInTheDocument()
    expect(screen.getByLabelText(/Loose Sort By/i)).toBeInTheDocument()

    // STRICTLY NO jewellery article type filter in Loose Stock
    expect(screen.queryByLabelText(/Article Type filter/i)).not.toBeInTheDocument()

    // Clear Filters button present in Loose Stock
    const clearLooseBtn = screen.getByTestId('clear-loose-filters-btn')
    expect(clearLooseBtn).toBeDisabled()

    // Change purity filter to 24K
    const loosePuritySelect = screen.getByLabelText(/Loose purity filter/i)
    fireEvent.change(loosePuritySelect, { target: { value: '24K' } })

    expect(clearLooseBtn).not.toBeDisabled()
    expect(within(clearLooseBtn).getByText('1')).toBeInTheDocument()

    // Click Clear Filters
    fireEvent.click(clearLooseBtn)
    expect(clearLooseBtn).toBeDisabled()
  })
})
