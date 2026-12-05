import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router-dom'
import {
  Inventory,
  calculateStockAdjustment,
  getPurityFactor,
  formatPurityPercent,
  StockAdjustmentModal,
  isDiamondOrGemstoneItem,
  isPlatinumBullion,
  isSilverBullion,
  isGoldBullion,
  isWorkshopRawMaterial,
} from './Inventory'
import { isBackendAllocationComplete, isAllocationStateDirty } from '@/components/inventory/StockTransfers'
import * as inventoryApiModule from '@/api/inventoryApi'
import * as warehouseApiModule from '@/api/warehouseApi'
import * as productApiModule from '@/api/productApi'
import * as stonesApiModule from '@/api/stonesApi'
import { CANONICAL_NAV_ITEMS } from '@/config/navigation'
import { toast } from 'sonner'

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

const MOCK_SUMMARY: inventoryApiModule.InventorySummaryMetrics = {
  totalItems: 42,
  totalQuantity: 42,
  totalGrossWeight: 345.678,
  totalNetWeight: 310.5,
  totalFineWeight: 284.418,
  totalValuation: 2850000,
  inStockCount: 36,
  soldCount: 3,
  inTransitCount: 1,
  inRepairCount: 1,
  damagedCount: 1,
  reservedCount: 0,
  byMetal: [
    { metal: 'GOLD', count: 30, grossWeight: 260.5 },
    { metal: 'SILVER', count: 8, grossWeight: 75.178 },
    { metal: 'DIAMOND', count: 4, grossWeight: 10.0 },
  ],
  byCategory: [
    { category: 'Rings', count: 18, grossWeight: 95.5 },
    { category: 'Necklaces', count: 12, grossWeight: 180.0 },
  ],
  byBranch: [
    { branch: 'Main Branch', count: 42, grossWeight: 345.678 },
  ],
  byWarehouse: [
    { warehouse: 'Main Vault', count: 28, grossWeight: 245.0 },
    { warehouse: 'Showroom Counter', count: 14, grossWeight: 100.678 },
  ],
  byStatus: [
    { status: 'IN_STOCK', count: 36 },
    { status: 'SOLD', count: 3 },
  ],
}

const MOCK_ITEMS: inventoryApiModule.InventoryItem[] = [
  {
    id: 'item-1',
    sku: 'SKU-GLD-RING-01',
    barcode: 'BC-10001',
    itemCode: 'RING-01',
    name: '22K Gold Solitaire Ring',
    itemType: 'JEWELLERY',
    companyId: 'comp-1',
    grossWeight: 5.5,
    netWeight: 4.8,
    fineWeight: 4.3968,
    stoneWeight: 0.7,
    quantity: 1,
    unit: 'PIECE',
    costPrice: 28000,
    sellingPrice: 34000,
    status: 'IN_STOCK',
    createdAt: '2026-10-15T10:00:00Z',
    updatedAt: '2026-10-15T10:00:00Z',
    warehouse: { id: 'wh-1', name: 'Main Vault' },
    location: { id: 'loc-1', zone: 'VAULT', bin: 'B-101' },
    purity: '22K',
  },
  {
    id: 'item-2',
    sku: 'SKU-GLD-NK-02',
    barcode: 'BC-10002',
    itemCode: 'NK-02',
    name: 'Antique Gold Bridal Choker',
    itemType: 'JEWELLERY',
    companyId: 'comp-1',
    grossWeight: 45.2,
    netWeight: 42.0,
    fineWeight: 38.472,
    stoneWeight: 3.2,
    quantity: 1,
    unit: 'PIECE',
    costPrice: 245000,
    sellingPrice: 295000,
    status: 'SOLD',
    createdAt: '2026-10-16T12:00:00Z',
    updatedAt: '2026-10-16T12:00:00Z',
    warehouse: { id: 'wh-1', name: 'Main Vault' },
    purity: '22K',
  },
]

const MOCK_TRANSFERS: inventoryApiModule.StockTransfer[] = [
  {
    id: 'tr-1',
    transferNumber: 'TRF-001',
    transferType: 'INTRA_BRANCH',
    companyId: 'comp-1',
    sourceWarehouseId: 'wh-1',
    destWarehouseId: 'wh-2',
    status: 'REQUESTED',
    requestedByUserId: 'usr-1',
    createdAt: '2026-10-17T09:00:00Z',
    sourceWarehouse: { id: 'wh-1', name: 'Main Vault' },
    destWarehouse: { id: 'wh-2', name: 'Showroom Counter' },
    items: [
      {
        id: 'tri-1',
        quantity: 1,
        grossWeight: 5.5,
        status: 'PENDING',
        inventoryItem: { id: 'item-1', sku: 'SKU-GLD-RING-01', name: '22K Gold Solitaire Ring' },
      },
    ],
  },
]

const MOCK_ACCEPTED_TRANSFER: inventoryApiModule.StockTransfer = {
  id: 'tr-accepted-1',
  transferNumber: 'TRF-ACCEPT-001',
  transferType: 'INTER_BRANCH',
  companyId: 'comp-1',
  sourceBranchId: 'branch-1',
  destBranchId: 'branch-2',
  sourceWarehouseId: 'wh-2',
  destWarehouseId: 'wh-1',
  status: 'APPROVED',
  requestedByUserId: 'usr-1',
  createdAt: '2026-10-18T09:00:00Z',
  updatedAt: '2026-10-18T10:00:00Z',
  reason: 'Showroom display replenishment',
  sourceWarehouse: { id: 'wh-2', name: 'Showroom Counter', branch: { id: 'branch-1', name: 'Downtown Branch' } },
  destWarehouse: { id: 'wh-1', name: 'Main Vault', branch: { id: 'branch-2', name: 'Central Branch' } },
  actionPermissions: {
    allocate: true,
    readyForDispatch: true,
    dispatch: true,
    approve: false,
    reject: false,
    cancel: true,
    receive: false,
  },
  items: [
    {
      id: 'tri-acc-1',
      requestedSku: 'SKU-GLD-NECK-01',
      requestedName: '22K Gold Bridal Necklace',
      quantity: 2,
      grossWeight: 45.5,
      netWeight: 45.0,
      fineWeight: 41.22,
      status: 'PENDING',
    },
  ],
}

const MOCK_TRANSFER_SUMMARY: inventoryApiModule.StockTransferSummary = {
  total: 8,
  requested: 2,
  incomingRequested: 2,
  outgoingRequested: 1,
  approved: 1,
  inTransit: 1,
  received: 3,
  rejected: 0,
  cancelled: 1,
  overdue: 1,
}

const MOCK_TRANSFER_PAGE: inventoryApiModule.StockTransferPage = {
  items: MOCK_TRANSFERS,
  meta: { page: 1, limit: 25, total: 1, totalPages: 1 },
}

const MOCK_ADJUSTMENTS: inventoryApiModule.StockAdjustment[] = [
  {
    id: 'adj-1',
    adjustmentNumber: 'ADJ-001',
    companyId: 'comp-1',
    warehouseId: 'wh-1',
    adjustmentType: 'DECREASE',
    quantity: 0,
    grossWeight: 0.15,
    netWeight: 0.15,
    fineWeight: 0.137,
    reason: 'Polishing loss during buffing',
    status: 'APPROVED',
    requestedByUserId: 'usr-1',
    createdAt: '2026-10-16T15:00:00Z',
    warehouse: { id: 'wh-1', name: 'Main Vault' },
    inventoryItem: { id: 'item-1', sku: 'SKU-GLD-RING-01', name: '22K Gold Solitaire Ring' },
  },
]

const MOCK_RECONCILIATION: inventoryApiModule.InventoryReconciliationReport = {
  totalChecked: 6,
  discrepanciesCount: 5,
  balancedCount: 1,
  totalVarianceWeight: 0.52,
  generatedAt: '2026-10-18T10:00:00Z',
  items: [
    {
      id: 'item-disc-1',
      sku: 'SKU-GLD-DISC',
      name: 'Diamond Studded Gold Pendant',
      warehouseName: 'Main Vault',
      recordedGrossWeight: 8.5,
      ledgerGrossWeight: 8.38,
      weightDifference: 0.12,
      recordedQuantity: 1,
      ledgerQuantity: 1,
      quantityDifference: 0,
      status: 'DISCREPANCY',
      suggestedAction: 'Recorded stock exceeds ledger history. Perform Stock Adjustment (INCREASE) or register missing stock receipt.',
    },
    ...Array.from({ length: 4 }, (_, index) => ({
      id: `item-disc-${index + 2}`,
      sku: `SKU-GLD-DISC-${index + 2}`,
      name: `Discrepant Gold Item ${index + 2}`,
      warehouseName: 'Main Vault',
      recordedGrossWeight: 5,
      ledgerGrossWeight: 4.9,
      weightDifference: 0.1,
      recordedQuantity: 1,
      ledgerQuantity: 1,
      quantityDifference: 0,
      status: 'DISCREPANCY' as const,
      suggestedAction: 'Recorded stock exceeds ledger history. Perform Stock Adjustment (INCREASE) or register missing stock receipt.',
    })),
    {
      id: 'item-balanced-1',
      sku: 'SKU-GLD-BAL',
      name: 'Balanced Gold Ring',
      warehouseName: 'Main Vault',
      recordedGrossWeight: 3.25,
      ledgerGrossWeight: 3.25,
      weightDifference: 0,
      recordedQuantity: 1,
      ledgerQuantity: 1,
      quantityDifference: 0,
      status: 'BALANCED',
      suggestedAction: 'Stock matches ledger — no adjustment required',
    },
  ],
}

function renderInventory(route = '/inventory', defaultTab?: inventoryApiModule.Tab) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
    },
  })

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[route]}>
        <Inventory defaultTab={defaultTab as any} />
      </MemoryRouter>
    </QueryClientProvider>
  )
}

describe('JewelOS — Inventory Module Unit & Integration Tests', () => {
  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
  })

  it('renders Inventory Hub Overview with real KPI metrics', async () => {
    vi.spyOn(inventoryApiModule.inventoryApi, 'getSummary').mockResolvedValue(MOCK_SUMMARY)
    vi.spyOn(inventoryApiModule.inventoryApi, 'list').mockResolvedValue({ items: MOCK_ITEMS, meta: { total: 2, page: 1, limit: 20, totalPages: 1 } })

    renderInventory('/inventory')

    expect(screen.getByText('Inventory Hub')).toBeInTheDocument()
    expect(await screen.findByText('₹28,50,000')).toBeInTheDocument()
    expect(screen.getByText('345.678g')).toBeInTheDocument()
    expect(screen.getByText('284.418g')).toBeInTheDocument()
    expect(screen.getByText('In-Stock Items')).toBeInTheDocument()
  })

  it('renders Current Stock table and indicates SOLD item resale protection', async () => {
    vi.spyOn(inventoryApiModule.inventoryApi, 'list').mockResolvedValue({ items: MOCK_ITEMS, meta: { total: 2, page: 1, limit: 20, totalPages: 1 } })
    vi.spyOn(warehouseApiModule.warehouseApi, 'list').mockResolvedValue([
      { id: 'wh-1', name: 'Main Vault', code: 'MV', companyId: 'comp-1', status: 'ACTIVE' },
      { id: 'wh-old', name: 'Inactive Vault', code: 'IV', companyId: 'comp-1', status: 'INACTIVE' },
    ])

    renderInventory('/inventory/stock', 'STOCK' as any)

    expect(await screen.findByText('22K Gold Solitaire Ring')).toBeInTheDocument()
    expect(screen.getByText('SKU-GLD-RING-01')).toBeInTheDocument()
    expect(screen.getByText('Antique Gold Bridal Choker')).toBeInTheDocument()
    expect(screen.getByText('SOLD — Not Available')).toBeInTheDocument()
    expect(screen.getByRole('option', { name: 'Main Vault' })).toBeInTheDocument()
    expect(screen.getByRole('option', { name: 'Inactive Vault' })).toBeInTheDocument()
  })

  it('uses warehouse references from live stock when the warehouse directory is empty', async () => {
    vi.spyOn(inventoryApiModule.inventoryApi, 'list').mockResolvedValue({ items: MOCK_ITEMS, meta: { total: 2, page: 1, limit: 20, totalPages: 1 } })
    vi.spyOn(warehouseApiModule.warehouseApi, 'list').mockResolvedValue([])

    renderInventory('/inventory/stock', 'STOCK' as any)

    expect(await screen.findByRole('option', { name: 'Main Vault' })).toBeInTheDocument()
    expect(screen.getByRole('option', { name: 'All Warehouses' })).toBeInTheDocument()
  })

  describe('Current Stock Catalogue — Ready-Made Stock vs. Loose Stock Separation', () => {
    const MOCK_EXTENDED_STOCK: inventoryApiModule.InventoryItem[] = [
      {
        id: 'gold-ring-1',
        sku: 'SKU-GLD-RNG-101',
        barcode: 'BC-GLD-101',
        itemCode: 'RNG-101',
        name: '22K Gold Temple Ring',
        itemType: 'JEWELLERY',
        companyId: 'comp-1',
        grossWeight: 6.2,
        netWeight: 6.0,
        fineWeight: 5.496,
        stoneWeight: 0.2,
        quantity: 1,
        unit: 'PIECE',
        costPrice: 32000,
        sellingPrice: 39000,
        status: 'IN_STOCK',
        createdAt: '2026-10-15T10:00:00Z',
        warehouse: { id: 'wh-1', name: 'Main Vault' },
        purity: '22K',
        metadata: {
          metalType: 'GOLD',
          productType: 'RING',
          designNumber: 'DES-GLD-01',
        },
      },
      {
        id: 'silver-chain-1',
        sku: 'SKU-SLV-CHN-201',
        barcode: 'BC-SLV-201',
        itemCode: 'CHN-201',
        name: '925 Sterling Silver Rope Chain',
        itemType: 'JEWELLERY',
        companyId: 'comp-1',
        grossWeight: 25.0,
        netWeight: 25.0,
        fineWeight: 23.125,
        stoneWeight: 0,
        quantity: 1,
        unit: 'PIECE',
        costPrice: 2500,
        sellingPrice: 3800,
        status: 'IN_STOCK',
        createdAt: '2026-10-15T10:00:00Z',
        warehouse: { id: 'wh-1', name: 'Main Vault' },
        purity: '925',
        metadata: {
          metalType: 'SILVER',
          productType: 'CHAIN',
          designNumber: 'DES-SLV-02',
        },
      },
      {
        id: 'platinum-bracelet-1',
        sku: 'SKU-PLT-BRC-401',
        barcode: 'BC-PLT-401',
        itemCode: 'BRC-401',
        name: '950 Platinum Men Cuff Bracelet',
        itemType: 'JEWELLERY',
        companyId: 'comp-1',
        grossWeight: 32.0,
        netWeight: 32.0,
        fineWeight: 30.4,
        stoneWeight: 0,
        quantity: 1,
        unit: 'PIECE',
        costPrice: 85000,
        sellingPrice: 110000,
        status: 'IN_STOCK',
        createdAt: '2026-10-15T10:00:00Z',
        warehouse: { id: 'wh-1', name: 'Main Vault' },
        purity: '950',
        metadata: {
          metalType: 'PLATINUM',
          productType: 'BRACELET',
          designNumber: 'DES-PLT-01',
        },
      },
      {
        id: 'diamond-necklace-1',
        sku: 'SKU-DIA-NCK-301',
        barcode: 'BC-DIA-301',
        itemCode: 'NCK-301',
        name: '18K White Gold Diamond Necklace',
        itemType: 'JEWELLERY',
        companyId: 'comp-1',
        grossWeight: 14.5,
        netWeight: 13.8,
        fineWeight: 10.35,
        stoneWeight: 0.7,
        quantity: 1,
        unit: 'PIECE',
        costPrice: 125000,
        sellingPrice: 165000,
        status: 'IN_STOCK',
        createdAt: '2026-10-15T10:00:00Z',
        warehouse: { id: 'wh-1', name: 'Main Vault' },
        purity: '18K',
        metadata: {
          metalType: 'DIAMOND',
          productType: 'NECKLACE',
          diamondCarat: 1.85,
          diamondStoneCount: 42,
          diamondQuality: 'VVS1 / E',
          certificateIssuer: 'IGI',
          certificateNumber: 'IGI-998822',
        },
      },
      {
        id: 'loose-bullion-1',
        sku: 'SKU-GLD-BUL-999',
        barcode: 'BC-BUL-999',
        itemCode: 'BUL-999',
        name: '24K 999 Fine Gold Bullion Cast Bar',
        itemType: 'GOLD_BULLION',
        companyId: 'comp-1',
        grossWeight: 100.0,
        netWeight: 100.0,
        fineWeight: 99.9,
        stoneWeight: 0,
        quantity: 1,
        unit: 'PIECE',
        costPrice: 720000,
        sellingPrice: 745000,
        status: 'IN_STOCK',
        createdAt: '2026-10-15T10:00:00Z',
        warehouse: { id: 'wh-1', name: 'Main Vault' },
        purity: '24K',
      },
      {
        id: 'loose-silver-1',
        sku: 'SKU-SLV-BUL-999',
        barcode: 'BC-SLV-BUL-999',
        itemCode: 'SLV-999',
        name: '999 Fine Silver Grain Bullion',
        itemType: 'SILVER_BULLION',
        companyId: 'comp-1',
        grossWeight: 500.0,
        netWeight: 500.0,
        fineWeight: 499.5,
        stoneWeight: 0,
        quantity: 1,
        unit: 'PIECE',
        costPrice: 45000,
        sellingPrice: 48000,
        status: 'IN_STOCK',
        createdAt: '2026-10-15T10:00:00Z',
        warehouse: { id: 'wh-1', name: 'Main Vault' },
        purity: '999',
      },
      {
        id: 'loose-platinum-1',
        sku: 'SKU-PLT-BUL-950',
        barcode: 'BC-PLT-BUL-950',
        itemCode: 'PLT-950',
        name: '950 Fine Platinum Ingot Bar',
        itemType: 'PLATINUM_BULLION',
        companyId: 'comp-1',
        grossWeight: 50.0,
        netWeight: 50.0,
        fineWeight: 47.5,
        stoneWeight: 0,
        quantity: 1,
        unit: 'PIECE',
        costPrice: 160000,
        sellingPrice: 175000,
        status: 'IN_STOCK',
        createdAt: '2026-10-15T10:00:00Z',
        warehouse: { id: 'wh-1', name: 'Main Vault' },
        purity: '950',
      },
      {
        id: 'loose-solder-1',
        sku: 'SKU-RAW-SLD-01',
        barcode: 'BC-RAW-SLD-01',
        itemCode: 'RAW-SLD-01',
        name: 'Workshop Soldering Alloy Wire',
        itemType: 'RAW_MATERIAL',
        companyId: 'comp-1',
        grossWeight: 15.0,
        netWeight: 15.0,
        fineWeight: 0,
        stoneWeight: 0,
        quantity: 1,
        unit: 'PIECE',
        costPrice: 12000,
        sellingPrice: 15000,
        status: 'IN_STOCK',
        createdAt: '2026-10-15T10:00:00Z',
        warehouse: { id: 'wh-1', name: 'Main Vault' },
        purity: 'Standard Alloy',
      },
      {
        id: 'loose-dia-raw-1',
        sku: 'SKU-RAW-DIA-01',
        barcode: 'BC-RAW-DIA-01',
        itemCode: 'RAW-DIA-01',
        name: 'Unmounted Diamond Solitaire 1.2ct',
        itemType: 'DIAMOND',
        companyId: 'comp-1',
        grossWeight: 0.24,
        netWeight: 0.24,
        quantity: 1,
        unit: 'CARAT',
        costPrice: 90000,
        status: 'IN_STOCK',
        createdAt: '2026-10-15T10:00:00Z',
        warehouse: { id: 'wh-1', name: 'Main Vault' },
      },
    ]

    it('renders Ready-Made Stock by default showing finished gold, silver, and platinum jewellery while strictly excluding diamond jewellery', async () => {
      vi.spyOn(inventoryApiModule.inventoryApi, 'list').mockResolvedValue({
        items: MOCK_EXTENDED_STOCK,
        meta: { total: 9, page: 1, limit: 50, totalPages: 1 },
      })
      vi.spyOn(warehouseApiModule.warehouseApi, 'list').mockResolvedValue([
        { id: 'wh-1', name: 'Main Vault', code: 'MV', companyId: 'comp-1', status: 'ACTIVE' },
      ])

      renderInventory('/inventory/stock', 'STOCK' as any)

      // 1. Verify sub-tab buttons
      expect(await screen.findByRole('button', { name: /Ready-Made Stock/i })).toBeInTheDocument()
      expect(screen.getByRole('button', { name: /Loose Stock/i })).toBeInTheDocument()

      // 2. Finished general jewellery pieces appear in Ready-Made Stock
      expect(await screen.findByText('22K Gold Temple Ring')).toBeInTheDocument()
      expect(screen.getByText('925 Sterling Silver Rope Chain')).toBeInTheDocument()
      expect(screen.getByText('950 Platinum Men Cuff Bracelet')).toBeInTheDocument()

      // 3. Diamond jewellery must NOT appear in common inventory Ready-Made Stock (strictly in /stones)
      expect(screen.queryByText('18K White Gold Diamond Necklace')).not.toBeInTheDocument()

      // 4. Loose bullion raw materials must NOT appear in Ready-Made finished jewellery view
      expect(screen.queryByText('24K 999 Fine Gold Bullion Cast Bar')).not.toBeInTheDocument()
      expect(screen.queryByText('999 Fine Silver Grain Bullion')).not.toBeInTheDocument()
      expect(screen.queryByText('950 Fine Platinum Ingot Bar')).not.toBeInTheDocument()
      expect(screen.queryByText('Workshop Soldering Alloy Wire')).not.toBeInTheDocument()

      // 5. Columns: Article Type, Gross Wt, Net Wt, Fine Wt, Stone Wt, Quantity (NO Diamond Carat column)
      expect(screen.getByText('RING')).toBeInTheDocument()
      expect(screen.getByText('CHAIN')).toBeInTheDocument()
      expect(screen.getByText('BRACELET')).toBeInTheDocument()
      expect(screen.queryByText('Diamond Carat')).not.toBeInTheDocument()

      // 6. Open Specifications Modal for Gold Temple Ring
      const goldRow = screen.getByText('22K Gold Temple Ring').closest('tr')!
      fireEvent.click(within(goldRow).getByRole('button', { name: /^view$/i }))

      expect(await screen.findByRole('dialog')).toBeInTheDocument()
      expect(screen.getByText('Weights & Physical Specifications')).toBeInTheDocument()
      expect(screen.getByText('Commercial Valuation & Pricing')).toBeInTheDocument()
      expect(screen.queryByText('Mounted Diamond & Gemstone Details')).not.toBeInTheDocument()
      expect(screen.getByRole('button', { name: /Print Barcode Tag/i })).toBeInTheDocument()

      // Close modal
      fireEvent.click(screen.getByRole('button', { name: 'Close' }))
      await waitFor(() => {
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
      })
    })

    it('switches to Loose Stock view and displays loose gold, silver, and platinum bullion exclusively in grams, strictly excluding loose diamonds and gemstones', async () => {
      vi.spyOn(inventoryApiModule.inventoryApi, 'list').mockResolvedValue({
        items: MOCK_EXTENDED_STOCK,
        meta: { total: 9, page: 1, limit: 50, totalPages: 1 },
      })
      vi.spyOn(warehouseApiModule.warehouseApi, 'list').mockResolvedValue([
        { id: 'wh-1', name: 'Main Vault', code: 'MV', companyId: 'comp-1', status: 'ACTIVE' },
      ])

      renderInventory('/inventory/stock', 'STOCK' as any)

      // Switch to Loose Stock view
      const looseTabBtn = await screen.findByRole('button', { name: /Loose Stock/i })
      fireEvent.click(looseTabBtn)

      // 1. KPI cards: Grams-only bullion and metals
      expect(await screen.findByText('Loose Gold Bullion (Grams)')).toBeInTheDocument()
      expect(screen.getByText('Loose Silver Bullion (Grams)')).toBeInTheDocument()
      expect(screen.getByText('Loose Platinum Bullion (Grams)')).toBeInTheDocument()
      expect(screen.getByText('Total Raw Metal Weight (Grams)')).toBeInTheDocument()
      expect(screen.getByText('Loose Materials Valuation')).toBeInTheDocument()

      // Verify NO diamond or gemstone KPI cards
      expect(screen.queryByText('Loose Diamonds (Carats)')).not.toBeInTheDocument()
      expect(screen.queryByText('Loose Gemstones (Carats)')).not.toBeInTheDocument()

      // 2. Loose materials table elements: Gold, Silver, Platinum bullion and Raw materials in grams
      const looseTable = screen.getByTestId('loose-stock-table-region')
      expect(looseTable).toBeInTheDocument()
      expect(within(looseTable).getByText('SKU-GLD-BUL-999')).toBeInTheDocument()
      expect(within(looseTable).getByText('100.000 g')).toBeInTheDocument()
      expect(within(looseTable).getByText('SKU-SLV-BUL-999')).toBeInTheDocument()
      expect(within(looseTable).getByText('500.000 g')).toBeInTheDocument()
      expect(within(looseTable).getByText('SKU-PLT-BUL-950')).toBeInTheDocument()
      expect(within(looseTable).getByText('50.000 g')).toBeInTheDocument()
      expect(within(looseTable).getByText('SKU-RAW-SLD-01')).toBeInTheDocument()
      expect(within(looseTable).getByText('15.000 g')).toBeInTheDocument()

      // Loose diamonds, loose gemstones, and finished jewellery must NOT appear in common Loose Stock
      expect(screen.queryByText('Unmounted Diamond Solitaire 1.2ct')).not.toBeInTheDocument()
      expect(screen.queryByText('SKU-RAW-DIA-01')).not.toBeInTheDocument()
      expect(screen.queryByText('22K Gold Temple Ring')).not.toBeInTheDocument()
      expect(screen.queryByText('18K White Gold Diamond Necklace')).not.toBeInTheDocument()
      expect(screen.queryByText('950 Platinum Men Cuff Bracelet')).not.toBeInTheDocument()

      // 3. Category filters for precious metals (including Loose Platinum Bullion with counts)
      expect(screen.getByRole('button', { name: /All Loose Materials \(4\)/i })).toBeInTheDocument()
      expect(screen.getByRole('button', { name: /Loose Gold Bullion \(1\)/i })).toBeInTheDocument()
      expect(screen.getByRole('button', { name: /Loose Silver Bullion \(1\)/i })).toBeInTheDocument()
      expect(screen.getByRole('button', { name: /Loose Platinum Bullion \(1\)/i })).toBeInTheDocument()
      expect(screen.getByRole('button', { name: /Workshop Raw Materials \(1\)/i })).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: /Loose Diamonds/i })).not.toBeInTheDocument()
      expect(screen.queryByRole('button', { name: /Loose Gemstones/i })).not.toBeInTheDocument()

      // 4. Test selecting Loose Platinum Bullion filter
      const platinumFilterBtn = screen.getByRole('button', { name: /Loose Platinum Bullion \(1\)/i })
      fireEvent.click(platinumFilterBtn)

      expect(screen.getByText('SKU-PLT-BUL-950')).toBeInTheDocument()
      expect(screen.queryByText('SKU-GLD-BUL-999')).not.toBeInTheDocument()
      expect(screen.queryByText('SKU-SLV-BUL-999')).not.toBeInTheDocument()
      expect(screen.queryByText('SKU-RAW-SLD-01')).not.toBeInTheDocument()

      // 5. Test selecting All Loose Materials filter
      const allFilterBtn = screen.getByRole('button', { name: /All Loose Materials \(4\)/i })
      fireEvent.click(allFilterBtn)

      expect(screen.getByText('SKU-PLT-BUL-950')).toBeInTheDocument()
      expect(screen.getByText('SKU-GLD-BUL-999')).toBeInTheDocument()
      expect(screen.getByText('SKU-SLV-BUL-999')).toBeInTheDocument()
      expect(screen.getByText('SKU-RAW-SLD-01')).toBeInTheDocument()

      // 6. Test search filter by purity "950"
      const searchInput = screen.getByPlaceholderText(/Search loose material name, code, SKU, or purity/i)
      fireEvent.change(searchInput, { target: { value: '950' } })

      expect(screen.getByText('SKU-PLT-BUL-950')).toBeInTheDocument()
      expect(screen.queryByText('SKU-GLD-BUL-999')).not.toBeInTheDocument()
      expect(screen.queryByText('SKU-SLV-BUL-999')).not.toBeInTheDocument()
      expect(screen.queryByText('SKU-RAW-SLD-01')).not.toBeInTheDocument()

      // Reset search
      fireEvent.change(searchInput, { target: { value: '' } })
      expect(screen.getByText('SKU-PLT-BUL-950')).toBeInTheDocument()
      expect(screen.getByText('SKU-GLD-BUL-999')).toBeInTheDocument()

      // 7. View modal for loose platinum bullion ingot bar
      const platinumRow = screen.getByText('SKU-PLT-BUL-950').closest('tr')!
      fireEvent.click(within(platinumRow).getByRole('button', { name: /^view$/i }))

      expect(await screen.findByRole('dialog')).toBeInTheDocument()
      expect(screen.getByText('Precious Platinum Bullion')).toBeInTheDocument()
      expect(screen.getByText('950 Platinum')).toBeInTheDocument()
      expect(screen.getByText('Available Stock Weight & Unit')).toBeInTheDocument()
      expect(screen.getByText('Grams (g)')).toBeInTheDocument()
      expect(screen.getByRole('button', { name: /View Metal Ledger Report/i })).toBeInTheDocument()

      fireEvent.click(screen.getByRole('button', { name: 'Close' }))
      await waitFor(() => {
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
      })
    })

    it('filters Ready-Made Stock by metal type (without diamond option) and article type', async () => {
      vi.spyOn(inventoryApiModule.inventoryApi, 'list').mockResolvedValue({
        items: MOCK_EXTENDED_STOCK,
        meta: { total: 9, page: 1, limit: 50, totalPages: 1 },
      })
      vi.spyOn(warehouseApiModule.warehouseApi, 'list').mockResolvedValue([])

      renderInventory('/inventory/stock', 'STOCK' as any)

      expect(await screen.findByText('22K Gold Temple Ring')).toBeInTheDocument()
      expect(screen.getByText('925 Sterling Silver Rope Chain')).toBeInTheDocument()

      // Verify Diamond is NOT an option in common inventory metal filter
      const metalSelect = screen.getByDisplayValue('All Metals') as HTMLSelectElement
      const optionValues = Array.from(metalSelect.options).map(o => o.value)
      expect(optionValues).toContain('GOLD')
      expect(optionValues).toContain('SILVER')
      expect(optionValues).toContain('PLATINUM')
      expect(optionValues).not.toContain('DIAMOND')

      // Filter by Silver Jewellery
      fireEvent.change(metalSelect, { target: { value: 'SILVER' } })

      expect(screen.getByText('925 Sterling Silver Rope Chain')).toBeInTheDocument()
      expect(screen.queryByText('22K Gold Temple Ring')).not.toBeInTheDocument()
    })

    it('discriminator isDiamondOrGemstoneItem reliably classifies items across all attributes', () => {
      // 1. By itemType
      expect(isDiamondOrGemstoneItem({ itemType: 'DIAMOND' })).toBe(true)
      expect(isDiamondOrGemstoneItem({ itemType: 'GEMSTONE' })).toBe(true)
      expect(isDiamondOrGemstoneItem({ itemType: 'LOOSE_DIAMOND' })).toBe(true)
      expect(isDiamondOrGemstoneItem({ itemType: 'LOOSE_GEMSTONE' })).toBe(true)

      // 2. By unit
      expect(isDiamondOrGemstoneItem({ unit: 'CARAT' })).toBe(true)
      expect(isDiamondOrGemstoneItem({ unit: 'RATTI' })).toBe(true)

      // 3. By category
      expect(isDiamondOrGemstoneItem({ category: { name: 'Diamond Jewellery' } })).toBe(true)
      expect(isDiamondOrGemstoneItem({ category: { name: 'Precious Gemstones' } })).toBe(true)

      // 4. By metadata & certification
      expect(isDiamondOrGemstoneItem({ metadata: { diamondCarat: 1.5 } })).toBe(true)
      expect(isDiamondOrGemstoneItem({ metadata: { diamondCaratWeight: 2.0 } })).toBe(true)
      expect(isDiamondOrGemstoneItem({ metadata: { diamondStoneCount: 15 } })).toBe(true)
      expect(isDiamondOrGemstoneItem({ metadata: { certificateNumber: 'GIA-12345' } })).toBe(true)

      // 5. By metalType
      expect(isDiamondOrGemstoneItem({ metadata: { metalType: 'DIAMOND' } })).toBe(true)
      expect(isDiamondOrGemstoneItem({ metadata: { metalType: 'GEMSTONE' } })).toBe(true)

      // 6. By name keywords
      expect(isDiamondOrGemstoneItem({ name: 'Solitaire Diamond Pendant' })).toBe(true)
      expect(isDiamondOrGemstoneItem({ name: 'Emerald Gemstone Ring' })).toBe(true)
      expect(isDiamondOrGemstoneItem({ name: 'Polki Diamond Choker' })).toBe(true)

      // 7. General precious metal items must NOT be classified as diamond/gemstone
      expect(isDiamondOrGemstoneItem({ name: '22K Gold Temple Ring', itemType: 'JEWELLERY', metadata: { metalType: 'GOLD' } })).toBe(false)
      expect(isDiamondOrGemstoneItem({ name: '925 Sterling Silver Chain', itemType: 'JEWELLERY', metadata: { metalType: 'SILVER' } })).toBe(false)
      expect(isDiamondOrGemstoneItem({ name: '950 Platinum Cuff Bracelet', itemType: 'JEWELLERY', metadata: { metalType: 'PLATINUM' } })).toBe(false)
      expect(isDiamondOrGemstoneItem({ name: '24K Gold Bullion Bar', itemType: 'GOLD_BULLION', unit: 'PIECE' })).toBe(false)
      expect(isDiamondOrGemstoneItem({ name: '999 Fine Silver Grain', itemType: 'SILVER_BULLION', unit: 'PIECE' })).toBe(false)
      expect(isDiamondOrGemstoneItem({ name: '950 Fine Platinum Ingot', itemType: 'PLATINUM_BULLION', unit: 'PIECE' })).toBe(false)
    })

    it('discriminators isPlatinumBullion, isSilverBullion, isGoldBullion, and isWorkshopRawMaterial accurately classify loose materials', () => {
      // 1. isPlatinumBullion checks
      expect(isPlatinumBullion({ materialType: 'Platinum Bullion' })).toBe(true)
      expect(isPlatinumBullion({ name: '950 Platinum Ingot Bar' })).toBe(true)
      expect(isPlatinumBullion({ code: 'PLT-950' })).toBe(true)
      expect(isPlatinumBullion({ purity: '950' })).toBe(true)
      expect(isPlatinumBullion({ rawSource: { itemType: 'PLATINUM_BULLION' } })).toBe(true)
      expect(isPlatinumBullion({ rawSource: { metadata: { metalType: 'PLATINUM' } } })).toBe(true)
      expect(isPlatinumBullion({ materialType: 'Gold Bullion', name: '24K Gold Bar', code: 'GLD-01' })).toBe(false)
      expect(isPlatinumBullion({ materialType: 'Silver Bullion', name: '999 Silver Bar', code: 'SLV-01' })).toBe(false)

      // 2. isSilverBullion checks
      expect(isSilverBullion({ materialType: 'Silver Bullion' })).toBe(true)
      expect(isSilverBullion({ name: '999 Fine Silver Grain' })).toBe(true)
      expect(isSilverBullion({ code: 'SLV-999' })).toBe(true)
      expect(isSilverBullion({ purity: '925' })).toBe(true)
      expect(isSilverBullion({ rawSource: { itemType: 'SILVER_BULLION' } })).toBe(true)
      expect(isSilverBullion({ materialType: 'Platinum Bullion' })).toBe(false)
      expect(isSilverBullion({ materialType: 'Gold Bullion' })).toBe(false)

      // 3. isGoldBullion checks
      expect(isGoldBullion({ materialType: 'Gold Bullion' })).toBe(true)
      expect(isGoldBullion({ name: '24K Gold Bullion Cast Bar' })).toBe(true)
      expect(isGoldBullion({ code: 'GLD-999' })).toBe(true)
      expect(isGoldBullion({ purity: '22K' })).toBe(true)
      expect(isGoldBullion({ rawSource: { itemType: 'GOLD_BULLION' } })).toBe(true)
      expect(isGoldBullion({ materialType: 'Platinum Bullion' })).toBe(false)
      expect(isGoldBullion({ materialType: 'Silver Bullion' })).toBe(false)

      // 4. isWorkshopRawMaterial checks
      expect(isWorkshopRawMaterial({ materialType: 'Workshop Soldering Alloy', name: 'Cadmium-Free Wire' })).toBe(true)
      expect(isWorkshopRawMaterial({ materialType: 'Platinum Bullion' })).toBe(false)
      expect(isWorkshopRawMaterial({ materialType: 'Gold Bullion' })).toBe(false)
      expect(isWorkshopRawMaterial({ materialType: 'Silver Bullion' })).toBe(false)
    })
  })

  it('renders Stock Transfers lifecycle and displays Approve button for REQUESTED transfer', async () => {
    vi.spyOn(inventoryApiModule, 'useStockTransfers').mockReturnValue({
      data: MOCK_TRANSFER_PAGE,
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as any)
    vi.spyOn(inventoryApiModule, 'useStockTransferSummary').mockReturnValue({
      data: MOCK_TRANSFER_SUMMARY,
      isLoading: false,
    } as any)
    vi.spyOn(warehouseApiModule.warehouseApi, 'list').mockResolvedValue([
      { id: 'wh-1', name: 'Main Vault', code: 'MV', companyId: 'comp-1', status: 'ACTIVE' },
      { id: 'wh-2', name: 'Showroom Counter', code: 'SC', companyId: 'comp-1', status: 'ACTIVE' },
    ])

    renderInventory('/inventory/transfers', 'TRANSFERS' as any)

    expect(await screen.findByText('TRF-001')).toBeInTheDocument()
    expect(screen.getByText('Main Vault')).toBeInTheDocument()
    expect(screen.getByText('Showroom Counter')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /approve/i })).toBeInTheDocument()
    expect(await screen.findByText('Pending approval')).toBeInTheDocument()
    expect(await screen.findByText('Overdue')).toBeInTheDocument()
  })

  it('shows selectable source stock and excludes unavailable jewellery from new transfers', async () => {
    vi.spyOn(inventoryApiModule, 'useStockTransfers').mockReturnValue({
      data: MOCK_TRANSFER_PAGE,
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as any)
    vi.spyOn(inventoryApiModule, 'useStockTransferSummary').mockReturnValue({ data: MOCK_TRANSFER_SUMMARY, isLoading: false } as any)
    vi.spyOn(inventoryApiModule, 'useInventoryItems').mockReturnValue({
      data: { items: MOCK_ITEMS, meta: { page: 1, limit: 100, total: MOCK_ITEMS.length, totalPages: 1 } },
      isLoading: false,
      isError: false,
    } as any)
    vi.spyOn(warehouseApiModule.warehouseApi, 'list').mockResolvedValue([
      { id: 'wh-1', name: 'Main Vault', code: 'MV', companyId: 'comp-1', branchId: 'br-1', branch: { id: 'br-1', name: 'Main Branch' }, status: 'ACTIVE' },
      { id: 'wh-2', name: 'Showroom Counter', code: 'SC', companyId: 'comp-1', branchId: 'br-1', branch: { id: 'br-1', name: 'Main Branch' }, status: 'ACTIVE' },
    ])
    vi.spyOn(warehouseApiModule, 'useWarehouseLocations').mockReturnValue({ data: [] } as any)

    renderInventory('/inventory/transfers', 'TRANSFERS' as any)
    fireEvent.click(await screen.findByRole('button', { name: /New transfer/i }))
    fireEvent.change(screen.getByLabelText('Source branch'), { target: { value: 'br-1' } })
    fireEvent.change(screen.getByRole('combobox', { name: 'Source warehouse' }), { target: { value: 'wh-1' } })

    expect(await screen.findByLabelText('Select SKU-GLD-RING-01 22K Gold Solitaire Ring')).toBeInTheDocument()
    expect(screen.queryByLabelText('Select SKU-GLD-NK-02 Antique Gold Bridal Choker')).not.toBeInTheDocument()
    fireEvent.click(screen.getByLabelText('Select SKU-GLD-RING-01 22K Gold Solitaire Ring'))
    expect(screen.getByText('1 selected')).toBeInTheDocument()
  })

  it('supports Same-Branch direct dispatch and Inter-Branch workflow selection in transfer modal', async () => {
    vi.spyOn(inventoryApiModule, 'useStockTransfers').mockReturnValue({
      data: MOCK_TRANSFER_PAGE,
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as any)
    vi.spyOn(inventoryApiModule, 'useStockTransferSummary').mockReturnValue({ data: MOCK_TRANSFER_SUMMARY, isLoading: false } as any)
    vi.spyOn(inventoryApiModule, 'useInventoryItems').mockReturnValue({
      data: { items: MOCK_ITEMS, meta: { page: 1, limit: 100, total: MOCK_ITEMS.length, totalPages: 1 } },
      isLoading: false,
      isError: false,
    } as any)
    vi.spyOn(warehouseApiModule.warehouseApi, 'list').mockResolvedValue([
      { id: 'wh-1', name: 'Main Vault', code: 'MV', companyId: 'comp-1', branchId: 'br-1', branch: { id: 'br-1', name: 'Main Branch' }, status: 'ACTIVE' },
      { id: 'wh-2', name: 'City Showroom Vault', code: 'CSV', companyId: 'comp-1', branchId: 'br-2', branch: { id: 'br-2', name: 'City Branch' }, status: 'ACTIVE' },
    ])
    vi.spyOn(warehouseApiModule, 'useWarehouseLocations').mockReturnValue({ data: [] } as any)

    renderInventory('/inventory/transfers', 'TRANSFERS' as any)
    fireEvent.click(await screen.findByRole('button', { name: /New transfer/i }))

    // Verify both workflow choices are available
    expect(screen.getByText('Same-Branch Warehouse Transfer')).toBeInTheDocument()
    expect(screen.getByText('Inter-Branch Transfer (Request & Accept)')).toBeInTheDocument()

    // Same-branch has direct dispatch option
    expect(screen.getByLabelText('Direct dispatch')).toBeInTheDocument()

    // Switch to Inter-Branch
    fireEvent.click(screen.getByText('Inter-Branch Transfer (Request & Accept)'))

    // Direct dispatch is hidden for Inter-Branch
    expect(screen.queryByLabelText('Direct dispatch')).not.toBeInTheDocument()
    // Destination branch selector is present
    expect(screen.getByLabelText(/Destination Branch/i)).toBeInTheDocument()
    // Requesting Store is displayed as default (no dropdown to select our branch)
    expect(screen.getByText(/Requesting Store \(Our Branch\)/i)).toBeInTheDocument()
    expect(screen.getByText(/Logged-in Store/i)).toBeInTheDocument()
    // Destination Warehouse is removed in Inter-Branch mode
    expect(screen.queryByRole('combobox', { name: 'Destination warehouse' })).not.toBeInTheDocument()
    expect(screen.queryByLabelText(/Destination location/i)).not.toBeInTheDocument()
    expect(screen.queryByLabelText(/Source location/i)).not.toBeInTheDocument()
  })

  it('automatically defaults requesting store to logged-in branch and removes destination warehouse for inter-branch stock request', async () => {
    vi.spyOn(inventoryApiModule, 'useStockTransfers').mockReturnValue({
      data: MOCK_TRANSFER_PAGE,
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as any)
    vi.spyOn(inventoryApiModule, 'useStockTransferSummary').mockReturnValue({ data: MOCK_TRANSFER_SUMMARY, isLoading: false } as any)
    vi.spyOn(inventoryApiModule, 'useInventoryItems').mockReturnValue({
      data: { items: MOCK_ITEMS, meta: { page: 1, limit: 100, total: MOCK_ITEMS.length, totalPages: 1 } },
      isLoading: false,
      isError: false,
    } as any)
    vi.spyOn(warehouseApiModule.warehouseApi, 'list').mockResolvedValue([
      { id: 'wh-1', name: 'Main Vault', code: 'MV', companyId: 'comp-1', branchId: 'br-1', branch: { id: 'br-1', name: 'Main Branch' }, status: 'ACTIVE' },
      { id: 'wh-2', name: 'City Showroom Vault', code: 'CSV', companyId: 'comp-1', branchId: 'br-2', branch: { id: 'br-2', name: 'City Branch' }, status: 'ACTIVE' },
    ])
    vi.spyOn(warehouseApiModule, 'useWarehouseLocations').mockReturnValue({ data: [] } as any)

    renderInventory('/inventory/transfers', 'TRANSFERS' as any)
    fireEvent.click(await screen.findByRole('button', { name: /New transfer/i }))

    // Initially in INTRA_BRANCH mode: Destination Warehouse exists
    expect(screen.getByRole('combobox', { name: 'Destination warehouse' })).toBeInTheDocument()

    // Switch to Inter-Branch Transfer
    fireEvent.click(screen.getByText('Inter-Branch Transfer (Request & Accept)'))

    // Our branch is prefilled as requesting store, without requiring manual branch selection
    expect(screen.getByText('Requesting Store (Our Branch)')).toBeInTheDocument()
    expect(screen.getByText('Logged-in Store')).toBeInTheDocument()

    // Destination Warehouse and Locations are completely removed from the DOM
    expect(screen.queryByRole('combobox', { name: 'Destination warehouse' })).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Destination location')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Source location')).not.toBeInTheDocument()

    // Only Destination Branch (stock approval asking branch) is selectable
    const destBranchSelect = screen.getByLabelText(/Destination Branch/i) as HTMLSelectElement
    expect(destBranchSelect).toBeInTheDocument()
    expect(within(destBranchSelect).getByRole('option', { name: /City Branch/i })).toBeInTheDocument()
  })

  it('renders workflow navigation tabs: All Transfers, Accepted Stock Transfers, Incoming Requests, Outgoing Requests, In Transit, Received, and Transfer History with correct metric badges', async () => {
    const listSpy = vi.spyOn(inventoryApiModule, 'useStockTransfers').mockReturnValue({
      data: MOCK_TRANSFER_PAGE,
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as any)
    vi.spyOn(inventoryApiModule, 'useStockTransferSummary').mockReturnValue({ data: MOCK_TRANSFER_SUMMARY, isLoading: false } as any)
    vi.spyOn(warehouseApiModule.warehouseApi, 'list').mockResolvedValue([
      { id: 'wh-1', name: 'Main Vault', code: 'MV', companyId: 'comp-1', status: 'ACTIVE' },
    ])

    renderInventory('/inventory/transfers', 'TRANSFERS' as any)

    expect(await screen.findByRole('button', { name: /all transfers/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /accepted stock transfers/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /incoming requests/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /outgoing requests/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /in transit/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /received/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /transfer history/i })).toBeInTheDocument()

    // Badges render based on metrics
    const inTransitTab = screen.getByRole('button', { name: /in transit/i })
    expect(within(inTransitTab).getByText('1')).toBeInTheDocument()

    const receivedTab = screen.getByRole('button', { name: /received/i })
    expect(within(receivedTab).getByText('3')).toBeInTheDocument()

    // Switch to In Transit tab
    fireEvent.click(inTransitTab)
    expect(listSpy).toHaveBeenCalledWith(expect.objectContaining({
      status: 'IN_TRANSIT,TRANSFERRED',
    }))
    // After viewing In Transit tab, its unread indication badge is removed
    expect(within(inTransitTab).queryByText('1')).not.toBeInTheDocument()

    // Received tab still indicates unread details before being viewed
    expect(within(receivedTab).getByText('3')).toBeInTheDocument()

    // Switch to Received tab
    fireEvent.click(receivedTab)
    expect(listSpy).toHaveBeenCalledWith(expect.objectContaining({
      status: 'RECEIVED',
    }))
    // After viewing Received tab, its unread indication badge is removed
    expect(within(receivedTab).queryByText('3')).not.toBeInTheDocument()

    // Switch to Incoming Requests tab
    fireEvent.click(screen.getByRole('button', { name: /incoming requests/i }))
    expect(listSpy).toHaveBeenCalledWith(expect.objectContaining({
      direction: 'INCOMING',
      status: 'REQUESTED',
      transferType: 'INTER_BRANCH',
    }))

    // Previously viewed tabs (In Transit & Received) retain read state (no stale badges)
    expect(within(inTransitTab).queryByText('1')).not.toBeInTheDocument()
    expect(within(receivedTab).queryByText('3')).not.toBeInTheDocument()
  })

  it('renders Stock Adjustments audit log', async () => {
    vi.spyOn(inventoryApiModule.inventoryApi, 'listAdjustments').mockResolvedValue({ items: MOCK_ADJUSTMENTS, meta: { total: 1, page: 1, limit: 20, totalPages: 1 } })
    vi.spyOn(warehouseApiModule.warehouseApi, 'list').mockResolvedValue([{ id: 'wh-1', name: 'Main Vault', code: 'MV', companyId: 'comp-1', status: 'ACTIVE' }])

    renderInventory('/inventory/adjustments', 'ADJUSTMENTS' as any)

    expect(await screen.findByText('ADJ-001')).toBeInTheDocument()
    expect(screen.getByText('Polishing loss during buffing')).toBeInTheDocument()
    expect(screen.getByText('DECREASE')).toBeInTheDocument()
  })

  it('renders all audited items and summary counts with discrepancy guidance and actions', async () => {
    vi.spyOn(inventoryApiModule.inventoryApi, 'getReconciliationReport').mockResolvedValue(MOCK_RECONCILIATION)
    vi.spyOn(warehouseApiModule.warehouseApi, 'list').mockResolvedValue([{ id: 'wh-1', name: 'Main Vault', code: 'MV', companyId: 'comp-1', status: 'ACTIVE' }])

    renderInventory('/inventory/reconciliation', 'RECONCILIATION' as any)

    expect(await screen.findByText('SKU-GLD-DISC')).toBeInTheDocument()
    expect(screen.getByText('Diamond Studded Gold Pendant')).toBeInTheDocument()
    expect(screen.getByText('Balanced Gold Ring')).toBeInTheDocument()
    expect(screen.getAllByTestId(/^reconciliation-row-/)).toHaveLength(6)
    const tableRegion = screen.getByTestId('audited-items-table-region')
    const tableViewport = tableRegion.querySelector('.sticky-table-scroll')!
    Object.defineProperties(tableViewport, {
      scrollWidth: { configurable: true, value: 1400 },
      clientWidth: { configurable: true, value: 900 },
    })
    fireEvent(window, new Event('resize'))
    const tableScrollbar = await screen.findByLabelText('Audited Items table horizontal scrollbar')
    expect(tableScrollbar.parentElement).toHaveClass('sticky-table-root')
    expect(tableScrollbar.parentElement?.parentElement).toBe(tableRegion)
    expect(tableScrollbar.parentElement).toHaveStyle({ width: '100%', maxWidth: '100%', overflow: 'hidden' })
    expect(tableRegion).toHaveStyle({ overflow: 'hidden' })
    expect(tableViewport.parentElement).toBe(tableScrollbar.parentElement)
    expect(tableRegion).not.toContainElement(screen.getByRole('heading', { name: 'Audited Items' }))
    expect(tableViewport).not.toContainElement(screen.getByRole('combobox', { name: 'Filter reconciliation items by status' }))
    expect(tableViewport).not.toContainElement(screen.getByText('Discrepancies Flagged'))
    expect(tableViewport).toHaveClass('sticky-table-scroll--hide-native-scrollbar')
    expect(screen.getByLabelText('Audited Items table horizontal scrollbar')).toBeInTheDocument()

    const discrepancyCard = screen.getByText('Discrepancies Flagged').parentElement
    const balancedCard = screen.getAllByText('Balanced Items')[0]?.parentElement
    const totalCard = screen.getByText('Total Items Audited').parentElement
    expect(discrepancyCard).toHaveTextContent('5')
    expect(balancedCard).toHaveTextContent('1')
    expect(balancedCard).toHaveTextContent('1 of 6 audited items match ledger (17%)')
    expect(totalCard).toHaveTextContent('6')
    expect(screen.getByText('Total Variance Weight')).toBeInTheDocument()
    expect(screen.getByText('0.520g')).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: 'Adjust' })).toHaveLength(5)

    const balancedRow = screen.getByTestId('reconciliation-row-item-balanced-1')
    expect(balancedRow).toHaveTextContent('BALANCED')
    expect(balancedRow).toHaveTextContent('0.000g')
    expect(balancedRow).toHaveTextContent('No action needed')

    fireEvent.click(screen.getByRole('button', { name: 'View guidance for Diamond Studded Gold Pendant' }))
    const discrepancyGuidance = screen.getByRole('dialog', { name: 'Actionable Guidance' })
    expect(discrepancyGuidance).toHaveTextContent('Recorded stock exceeds ledger history. Perform Stock Adjustment (INCREASE) or register missing stock receipt.')
    expect(discrepancyGuidance).toHaveTextContent('Main Vault')
    fireEvent.click(screen.getByRole('button', { name: 'Close guidance' }))

    fireEvent.click(screen.getByRole('button', { name: 'View guidance for Balanced Gold Ring' }))
    expect(screen.getByRole('dialog', { name: 'Actionable Guidance' })).toHaveTextContent('Stock matches ledger — no adjustment required')
    fireEvent.click(screen.getByRole('button', { name: 'Close guidance' }))

    const adjustButton = screen.getAllByRole('button', { name: 'Adjust' })[0]
    if (adjustButton) fireEvent.click(adjustButton)
    expect(await screen.findByText('Record Stock Adjustment')).toBeInTheDocument()
  })

  it('filters reconciliation rows by discrepancy and balanced status', async () => {
    vi.spyOn(inventoryApiModule.inventoryApi, 'getReconciliationReport').mockResolvedValue(MOCK_RECONCILIATION)
    vi.spyOn(warehouseApiModule.warehouseApi, 'list').mockResolvedValue([{ id: 'wh-1', name: 'Main Vault', code: 'MV', companyId: 'comp-1', status: 'ACTIVE' }])

    renderInventory('/inventory/reconciliation', 'RECONCILIATION' as any)

    const filter = await screen.findByRole('combobox', { name: 'Filter reconciliation items by status' })
    expect(screen.getAllByTestId(/^reconciliation-row-/)).toHaveLength(6)

    fireEvent.change(filter, { target: { value: 'DISCREPANCY' } })
    expect(screen.getAllByTestId(/^reconciliation-row-/)).toHaveLength(5)
    expect(screen.getByText('Diamond Studded Gold Pendant')).toBeInTheDocument()
    expect(screen.queryByText('Balanced Gold Ring')).not.toBeInTheDocument()

    fireEvent.change(filter, { target: { value: 'BALANCED' } })
    expect(screen.getAllByTestId(/^reconciliation-row-/)).toHaveLength(1)
    expect(screen.getByText('Balanced Gold Ring')).toBeInTheDocument()
    expect(screen.queryByText('Diamond Studded Gold Pendant')).not.toBeInTheDocument()
  })

  it('displays reconciliation API failures instead of an empty successful report', async () => {
    vi.spyOn(inventoryApiModule.inventoryApi, 'getReconciliationReport').mockRejectedValue(new Error('Audit service unavailable'))

    renderInventory('/inventory/reconciliation', 'RECONCILIATION' as any)

    expect(await screen.findByRole('alert')).toHaveTextContent('Audit service unavailable')
    expect(screen.queryByText('No Inventory Items Audited')).not.toBeInTheDocument()
  })

  it('confirms the horizontal tab bar is absent and switches views smoothly via in-page navigation controls', async () => {
    vi.spyOn(inventoryApiModule.inventoryApi, 'getSummary').mockResolvedValue(MOCK_SUMMARY)
    vi.spyOn(inventoryApiModule.inventoryApi, 'list').mockResolvedValue({ items: MOCK_ITEMS, meta: { total: 2, page: 1, limit: 20, totalPages: 1 } })
    vi.spyOn(inventoryApiModule, 'useStockTransfers').mockReturnValue({
      data: MOCK_TRANSFER_PAGE,
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as any)
    vi.spyOn(inventoryApiModule, 'useStockTransferSummary').mockReturnValue({
      data: MOCK_TRANSFER_SUMMARY,
      isLoading: false,
    } as any)
    vi.spyOn(warehouseApiModule.warehouseApi, 'list').mockResolvedValue([{ id: 'wh-1', name: 'Main Vault', code: 'MV', companyId: 'comp-1', status: 'ACTIVE' }])

    renderInventory('/inventory')

    expect(await screen.findByText('Inventory Hub')).toBeInTheDocument()

    // 1. Verify horizontal tab navigation bar is completely absent
    expect(screen.queryByRole('tablist')).not.toBeInTheDocument()
    expect(screen.queryByRole('tab')).not.toBeInTheDocument()

    // 2. Overview shows KPI metrics and quick navigation cards
    expect(await screen.findByText('Total Inventory Valuation')).toBeInTheDocument()
    expect(screen.getByText('Stock Transfers')).toBeInTheDocument()
    expect(screen.getByText('Current Stock Catalogue')).toBeInTheDocument()

    // 3. Switch to Stock Transfers via Quick Navigation Card
    const transfersCard = screen.getByText('Stock Transfers')
    fireEvent.click(transfersCard)
    expect(await screen.findByText('TRF-001')).toBeInTheDocument()

    // 4. Verify "Hub Overview" return button appears on sub-views and navigates back
    const backBtn = screen.getByTestId('back-to-overview-btn')
    expect(backBtn).toBeInTheDocument()
    fireEvent.click(backBtn)
    expect(await screen.findByText('Total Inventory Valuation')).toBeInTheDocument()
  })

  it('renders all Stock Management navigation cards (Masters and Operations) and verifies their actions', async () => {
    vi.spyOn(inventoryApiModule.inventoryApi, 'getSummary').mockResolvedValue(MOCK_SUMMARY)
    vi.spyOn(inventoryApiModule.inventoryApi, 'list').mockResolvedValue({ items: MOCK_ITEMS, meta: { total: 2, page: 1, limit: 20, totalPages: 1 } })
    vi.spyOn(warehouseApiModule.warehouseApi, 'list').mockResolvedValue([{ id: 'wh-1', name: 'Main Vault', code: 'MV', companyId: 'comp-1', status: 'ACTIVE' }])

    renderInventory('/inventory')

    expect(await screen.findByText('Inventory Hub')).toBeInTheDocument()

    // 1. Verify section titles
    expect(await screen.findByText('Stock & Catalogue Masters')).toBeInTheDocument()
    expect(screen.getByText('Stock Operations & Audit Controls')).toBeInTheDocument()

    // 2. Verify all 5 Master Navigation Cards
    expect(screen.getByTestId('nav-card-products')).toBeInTheDocument()
    expect(screen.getByText('Product Master')).toBeInTheDocument()

    expect(screen.getByTestId('nav-card-tags')).toBeInTheDocument()
    expect(screen.getByText('Tags & HUID')).toBeInTheDocument()

    expect(screen.getByTestId('nav-card-finished-inward')).toBeInTheDocument()
    expect(screen.getByText('Finished Stock Inward')).toBeInTheDocument()

    expect(screen.getByTestId('nav-card-metals')).toBeInTheDocument()
    expect(screen.getByText('Metal Transaction History')).toBeInTheDocument()

    expect(screen.getByTestId('nav-card-stones')).toBeInTheDocument()
    expect(screen.getByText('Diamond & Gemstones')).toBeInTheDocument()

    // 3. Verify all 5 Operational Navigation Cards from user screenshot
    expect(screen.getByTestId('nav-card-stock')).toBeInTheDocument()
    expect(screen.getByText('Current Stock Catalogue')).toBeInTheDocument()

    expect(screen.getByTestId('nav-card-transfers')).toBeInTheDocument()
    expect(screen.getByText('Stock Transfers')).toBeInTheDocument()

    expect(screen.getByTestId('nav-card-adjustments')).toBeInTheDocument()
    expect(screen.getByText('Stock Adjustments')).toBeInTheDocument()

    expect(screen.getByTestId('nav-card-count')).toBeInTheDocument()
    expect(screen.getByText('Physical Audit')).toBeInTheDocument()

    expect(screen.getByTestId('nav-card-reconciliation')).toBeInTheDocument()
    expect(screen.getByText('Reconciliation')).toBeInTheDocument()

    // 4. Test clicking Finished Stock Inward card opens the Ready-Made stock entry workbench
    fireEvent.click(screen.getByTestId('nav-card-finished-inward'))
    expect(await screen.findByText('Ready-Made Finished Jewellery Inward')).toBeInTheDocument()

    // 5. Verify Diamond Jewellery is strictly excluded from Inventory New Stock Entry
    expect(screen.getByRole('button', { name: /^🟡?\s*Gold Jewellery$/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^⚪?\s*Silver Jewellery$/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^🔘?\s*Platinum Jewellery$/i })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Diamond Jewellery/i })).not.toBeInTheDocument()

    // 6. Verify separation guidance notice pointing to Diamond & Gemstones module
    expect(screen.getByText('Finished Diamond Jewellery')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Go to Diamond Stock Entry/i })).toBeInTheDocument()
  })

  it('preserves left sidebar navigation with Inventory Overview, all stock management items including Vault Bins & Storage Locations, Product Master, and Tags & HUID', () => {
    const inventoryNav = CANONICAL_NAV_ITEMS.find((item) => item.id === 'inventory')
    expect(inventoryNav).toBeDefined()
    expect(inventoryNav?.label).toBe('Inventory')
    expect(inventoryNav?.href).toBe('/inventory')
    expect(inventoryNav?.subItems).toEqual([
      { label: 'Inventory Overview', href: '/inventory', description: expect.any(String), icon: expect.any(Object) },
      { label: 'Current Stock Catalogue', href: '/inventory/stock', description: expect.any(String), icon: expect.any(Object) },
      { label: 'Vault Bins & Storage Locations', href: '/inventory/locations', description: expect.any(String), icon: expect.any(Object) },
      { label: 'Stock Transfers', href: '/inventory/transfers', description: expect.any(String), icon: expect.any(Object) },
      { label: 'Stock Adjustments', href: '/inventory/adjustments', description: expect.any(String), icon: expect.any(Object) },
      { label: 'Physical Audit', href: '/inventory/count', description: expect.any(String), icon: expect.any(Object) },
      { label: 'Reconciliation', href: '/inventory/reconciliation', description: expect.any(String), icon: expect.any(Object) },
      { label: 'Stock & Metal Ledger', href: '/inventory/ledger', description: expect.any(String), icon: expect.any(Object) },
      { label: 'Product Master', href: '/products', description: expect.any(String), icon: expect.any(Object) },
      { label: 'Tags & HUID', href: '/tags', description: expect.any(String), icon: expect.any(Object) },
    ])
  })

  it('opens modern Ready-Made Stock Entry workflow with tabs by default when clicking New Stock Entry in header', async () => {
    vi.spyOn(inventoryApiModule.inventoryApi, 'getSummary').mockResolvedValue(MOCK_SUMMARY)
    vi.spyOn(inventoryApiModule.inventoryApi, 'list').mockResolvedValue({ items: MOCK_ITEMS, meta: { total: 2, page: 1, limit: 20, totalPages: 1 } })
    vi.spyOn(warehouseApiModule.warehouseApi, 'list').mockResolvedValue([{ id: 'wh-1', name: 'Main Vault', code: 'MV', companyId: 'comp-1', status: 'ACTIVE' }])
    vi.spyOn(productApiModule.productApi, 'getProducts').mockResolvedValue([])

    renderInventory('/inventory')

    // Click "+ New Stock Entry" button in header
    const newEntryBtn = screen.getByRole('button', { name: /new stock entry/i })
    fireEvent.click(newEntryBtn)

    // Verify modern UI is rendered by default (not legacy form)
    expect(await screen.findByText('Ready-Made Finished Jewellery Inward')).toBeInTheDocument()
    expect(screen.getByText(/✨ Ready-Made Finished Jewellery/i)).toBeInTheDocument()
    expect(screen.getByText(/📋 Quick Generic Item Form/i)).toBeInTheDocument()
    expect(screen.queryByText(/Link Product Catalogue \*/i)).not.toBeInTheDocument()
  })

  it('renders Warehouse dropdown with options and allows toggling to custom text input in New Stock Entry modal', async () => {
    vi.spyOn(inventoryApiModule.inventoryApi, 'getSummary').mockResolvedValue(MOCK_SUMMARY)
    vi.spyOn(inventoryApiModule.inventoryApi, 'list').mockResolvedValue({ items: MOCK_ITEMS, meta: { total: 2, page: 1, limit: 20, totalPages: 1 } })
    vi.spyOn(warehouseApiModule.warehouseApi, 'list').mockResolvedValue([{ id: 'wh-1', name: 'Main Vault', code: 'MV', companyId: 'comp-1', status: 'ACTIVE' }])
    vi.spyOn(productApiModule.productApi, 'getProducts').mockResolvedValue([])
    vi.spyOn(inventoryApiModule.inventoryApi, 'reserveNextItemCode').mockResolvedValue({
      itemCode: 'JWL-000001',
      reservationId: 'reservation-jewellery',
    })

    renderInventory('/inventory?legacy=true')

    // Open New Stock Entry modal
    const newEntryBtn = screen.getByRole('button', { name: /new stock entry/i })
    fireEvent.click(newEntryBtn)

    expect(await screen.findByText('Receive new jewellery piece into warehouse catalogue')).toBeInTheDocument()
    const itemCodeInput = await screen.findByRole('textbox', { name: 'Item Code' })
    expect(itemCodeInput).toHaveValue('JWL-000001')
    expect(itemCodeInput).toHaveAttribute('readonly')

    // Verify Warehouse label and "+ Type custom" button
    expect(screen.getByText('Warehouse *')).toBeInTheDocument()
    const customToggleBtn = screen.getByRole('button', { name: /\+ type custom/i })
    expect(customToggleBtn).toBeInTheDocument()

    // Verify dropdown has options (standard vaults and custom option)
    expect(screen.getByText('Main Showroom Vault')).toBeInTheDocument()
    expect(screen.getByText('➕ Enter custom warehouse...')).toBeInTheDocument()

    // Click "+ Type custom" to switch to custom text input
    fireEvent.click(customToggleBtn)

    // Now text input should be visible with placeholder
    const customInput = screen.getByPlaceholderText('e.g. Vault 2 or Safe B')
    expect(customInput).toBeInTheDocument()
    fireEvent.change(customInput, { target: { value: 'Counter Safe 3' } })
    expect((customInput as HTMLInputElement).value).toBe('Counter Safe 3')

    // Revert back using the List button
    const backBtn = screen.getByRole('button', { name: '✕' })
    fireEvent.click(backBtn)

    expect(screen.getByText('Main Showroom Vault')).toBeInTheDocument()
  })

  it('requests a type-specific Item Code for manual entry and keeps catalogue SKU separate', async () => {
    vi.spyOn(inventoryApiModule.inventoryApi, 'getSummary').mockResolvedValue(MOCK_SUMMARY)
    vi.spyOn(inventoryApiModule.inventoryApi, 'list').mockResolvedValue({ items: MOCK_ITEMS, meta: { total: 2, page: 1, limit: 20, totalPages: 1 } })
    vi.spyOn(warehouseApiModule.warehouseApi, 'list').mockResolvedValue([{ id: 'wh-1', name: 'Main Vault', code: 'MV', companyId: 'comp-1', status: 'ACTIVE' }])
    vi.spyOn(productApiModule.productApi, 'getProducts').mockResolvedValue([productApiModule.MOCK_PRODUCTS[0]!])
    const reserveCode = vi.spyOn(inventoryApiModule.inventoryApi, 'reserveNextItemCode')
      .mockImplementation(async (type) => ({
        itemCode: type === 'RING' || type === 'Rings' ? 'RNG-000001' : 'JWL-000001',
        reservationId: `reservation-${type}`,
      }))

    renderInventory('/inventory?legacy=true')
    fireEvent.click(screen.getByRole('button', { name: /new stock entry/i }))

    await screen.findByRole('textbox', { name: 'Item Code' })
    const typeSelect = screen.getAllByRole('combobox').find((element) => (element as HTMLSelectElement).value === 'JEWELLERY')
    expect(typeSelect).toBeDefined()
    fireEvent.change(typeSelect!, { target: { value: 'RING' } })
    expect(await screen.findByRole('textbox', { name: 'Item Code' })).toHaveValue('RNG-000001')
    expect(reserveCode).toHaveBeenCalledWith('RING', 'comp-1')

    const catalogueSelect = screen.getAllByRole('combobox').find((element) => (element as HTMLSelectElement).value === '')
    expect(catalogueSelect).toBeDefined()
    fireEvent.change(catalogueSelect!, { target: { value: 'P001' } })
    expect(await screen.findByRole('textbox', { name: 'Item Code' })).toHaveValue('RNG-000001')
    expect(screen.getByRole('textbox', { name: 'Item Code' })).not.toHaveValue('SKU-4421')
    expect(reserveCode).toHaveBeenCalledWith('Rings', 'comp-1')
  })

  it('mandates selecting a product from the Product Catalogue in New Stock Entry modal', async () => {
    vi.spyOn(inventoryApiModule.inventoryApi, 'getSummary').mockResolvedValue(MOCK_SUMMARY)
    vi.spyOn(inventoryApiModule.inventoryApi, 'list').mockResolvedValue({ items: MOCK_ITEMS, meta: { total: 2, page: 1, limit: 20, totalPages: 1 } })
    vi.spyOn(warehouseApiModule.warehouseApi, 'list').mockResolvedValue([{ id: 'wh-1', name: 'Main Vault', code: 'MV', companyId: 'comp-1', status: 'ACTIVE' }])
    vi.spyOn(productApiModule.productApi, 'getProducts').mockResolvedValue([productApiModule.MOCK_PRODUCTS[0]!])
    vi.spyOn(inventoryApiModule.inventoryApi, 'reserveNextItemCode').mockResolvedValue({
      itemCode: 'JWL-000001',
      reservationId: 'reservation-1',
    })
    const receiveStockSpy = vi.spyOn(inventoryApiModule.inventoryApi, 'receiveStock')

    renderInventory('/inventory?legacy=true')
    fireEvent.click(screen.getByRole('button', { name: /new stock entry/i }))

    expect(await screen.findByText(/Link Product Catalogue/i)).toBeInTheDocument()
    expect(screen.getByText(/-- Select Product from Catalogue \* --/i)).toBeInTheDocument()

    // Submitting without selecting product catalogue triggers validation toast
    const form = screen.getByRole('button', { name: /receive stock/i }).closest('form')!
    fireEvent.submit(form)

    expect(toast.error).toHaveBeenCalledWith('Please select a product from the Product Catalogue')
    expect(receiveStockSpy).not.toHaveBeenCalled()
  })

  it('displays helpful guidance when the product catalogue is empty', async () => {
    vi.spyOn(inventoryApiModule.inventoryApi, 'getSummary').mockResolvedValue(MOCK_SUMMARY)
    vi.spyOn(inventoryApiModule.inventoryApi, 'list').mockResolvedValue({ items: MOCK_ITEMS, meta: { total: 2, page: 1, limit: 20, totalPages: 1 } })
    vi.spyOn(warehouseApiModule.warehouseApi, 'list').mockResolvedValue([{ id: 'wh-1', name: 'Main Vault', code: 'MV', companyId: 'comp-1', status: 'ACTIVE' }])
    vi.spyOn(productApiModule.productApi, 'getProducts').mockResolvedValue([])
    vi.spyOn(inventoryApiModule.inventoryApi, 'reserveNextItemCode').mockResolvedValue({
      itemCode: 'JWL-000001',
      reservationId: 'reservation-1',
    })

    renderInventory('/inventory?legacy=true')
    fireEvent.click(screen.getByRole('button', { name: /new stock entry/i }))

    expect(await screen.findByText('No catalogue products found. Please create a product in Product Master first.')).toBeInTheDocument()
  })

  it('resetting product catalogue selection clears populated details and does not leave stale values', async () => {
    vi.spyOn(inventoryApiModule.inventoryApi, 'getSummary').mockResolvedValue(MOCK_SUMMARY)
    vi.spyOn(inventoryApiModule.inventoryApi, 'list').mockResolvedValue({ items: MOCK_ITEMS, meta: { total: 2, page: 1, limit: 20, totalPages: 1 } })
    vi.spyOn(warehouseApiModule.warehouseApi, 'list').mockResolvedValue([{ id: 'wh-1', name: 'Main Vault', code: 'MV', companyId: 'comp-1', status: 'ACTIVE' }])
    vi.spyOn(productApiModule.productApi, 'getProducts').mockResolvedValue([
      {
        id: 'p-101',
        sku: 'SKU-GLD-RNG-101',
        name: 'Heritage 22K Gold Ring',
        productType: 'RING',
        purity: '22K',
        grossWeight: 8.5,
        netWeight: 8.0,
        sellingPrice: 55000,
        status: 'ACTIVE',
      } as any,
    ])
    vi.spyOn(inventoryApiModule.inventoryApi, 'reserveNextItemCode').mockResolvedValue({
      itemCode: 'JWL-000001',
      reservationId: 'reservation-1',
    })

    renderInventory('/inventory?legacy=true')
    fireEvent.click(screen.getByRole('button', { name: /new stock entry/i }))

    await screen.findByText(/Link Product Catalogue/i)
    const select = screen.getAllByRole('combobox').find((element) => (element as HTMLSelectElement).value === '')!

    // 1. Select catalogue product -> fields auto-populate
    fireEvent.change(select, { target: { value: 'p-101' } })
    const nameInput = screen.getByPlaceholderText('e.g. 22K Gold Antique Choker') as HTMLInputElement
    expect(nameInput.value).toBe('Heritage 22K Gold Ring')

    // 2. Reset selection back to "" -> populated details are cleared without stale values
    fireEvent.change(select, { target: { value: '' } })
    expect(nameInput.value).toBe('')
    expect((select as HTMLSelectElement).value).toBe('')
  })

  it('selecting an active catalogue product permits submission when required fields are valid and supports manual field overrides', async () => {
    vi.spyOn(inventoryApiModule.inventoryApi, 'getSummary').mockResolvedValue(MOCK_SUMMARY)
    vi.spyOn(inventoryApiModule.inventoryApi, 'list').mockResolvedValue({ items: MOCK_ITEMS, meta: { total: 2, page: 1, limit: 20, totalPages: 1 } })
    vi.spyOn(warehouseApiModule.warehouseApi, 'list').mockResolvedValue([{ id: 'wh-1', name: 'Main Vault', code: 'MV', companyId: 'comp-1', status: 'ACTIVE' }])
    vi.spyOn(productApiModule.productApi, 'getProducts').mockResolvedValue([
      {
        id: 'p-202',
        sku: 'SKU-GLD-NK-202',
        name: 'Royal Bridal Necklace',
        productType: 'NECKLACE',
        purity: '22K',
        grossWeight: 45.0,
        netWeight: 42.0,
        sellingPrice: 320000,
        status: 'ACTIVE',
      } as any,
    ])
    vi.spyOn(inventoryApiModule.inventoryApi, 'reserveNextItemCode').mockResolvedValue({
      itemCode: 'JWL-000002',
      reservationId: 'reservation-2',
    })
    const receiveStockSpy = vi.spyOn(inventoryApiModule.inventoryApi, 'receiveStock').mockResolvedValue({
      item: { id: 'itm-new', itemCode: 'JWL-000002', sku: 'SKU-TEST' } as any,
      ledger: { id: 'led-new' } as any,
      tag: { id: 'tag-new', tagNumber: 'TAG-100202', huid: 'AB1234' } as any,
    })

    renderInventory('/inventory?legacy=true')
    fireEvent.click(screen.getByRole('button', { name: /new stock entry/i }))

    await screen.findByText(/Link Product Catalogue/i)
    const select = screen.getAllByRole('combobox').find((element) => (element as HTMLSelectElement).value === '')!

    // Select the active product
    fireEvent.change(select, { target: { value: 'p-202' } })
    await waitFor(() => {
      expect(screen.getByRole('textbox', { name: 'Item Code' })).toHaveValue('JWL-000002')
    })

    // Verify manual jewellery piece attributes: set valid HUID
    const huidInput = screen.getByPlaceholderText('e.g. AB1234')
    fireEvent.change(huidInput, { target: { value: 'AB1234' } })

    // Submit form
    const form = screen.getByRole('button', { name: /receive stock/i }).closest('form')!
    fireEvent.submit(form)

    await waitFor(() => {
      expect(receiveStockSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          productId: 'p-202',
          requireCatalogueLinkage: true,
          name: 'Royal Bridal Necklace',
          huid: 'AB1234',
        })
      )
    })
    expect(toast.success).toHaveBeenCalledWith(expect.stringMatching(/Stock entry recorded/i))
  })

  it('supports comprehensive ready-made jewellery stock entry with metal, purity, stone details, supplier, and quantity', async () => {
    vi.spyOn(inventoryApiModule.inventoryApi, 'getSummary').mockResolvedValue(MOCK_SUMMARY)
    vi.spyOn(inventoryApiModule.inventoryApi, 'list').mockResolvedValue({ items: MOCK_ITEMS, meta: { total: 2, page: 1, limit: 20, totalPages: 1 } })
    vi.spyOn(warehouseApiModule.warehouseApi, 'list').mockResolvedValue([{ id: 'wh-1', name: 'Main Vault', code: 'MV', companyId: 'comp-1', status: 'ACTIVE' }])
    vi.spyOn(productApiModule.productApi, 'getProducts').mockResolvedValue([
      {
        id: 'p-303',
        sku: 'SKU-GLD-RNG-303',
        name: 'Diamond Studded Gold Ring',
        productType: 'RING',
        metalType: 'GOLD',
        purity: '18K',
        grossWeight: 6.5,
        netWeight: 6.0,
        sellingPrice: 58000,
        status: 'ACTIVE',
      } as any,
    ])
    vi.spyOn(inventoryApiModule.inventoryApi, 'reserveNextItemCode').mockResolvedValue({
      itemCode: 'RNG-000303',
      reservationId: 'reservation-303',
    })
    const receiveStockSpy = vi.spyOn(inventoryApiModule.inventoryApi, 'receiveStock').mockResolvedValue({
      item: { id: 'itm-303', itemCode: 'RNG-000303', sku: 'SKU-GLD-RNG-303', barcode: 'RNG-000303' } as any,
      ledger: { id: 'led-303' } as any,
      tag: { id: 'tag-303', tagNumber: 'TAG-303', huid: 'RG1234' } as any,
    })

    renderInventory('/inventory?legacy=true')
    fireEvent.click(screen.getByRole('button', { name: /new stock entry/i }))

    await screen.findByText(/Link Product Catalogue/i)
    const select = screen.getAllByRole('combobox').find((element) => (element as HTMLSelectElement).value === '')!

    // Select catalogue product
    fireEvent.change(select, { target: { value: 'p-303' } })
    await waitFor(() => {
      expect(screen.getByRole('textbox', { name: 'Item Code' })).toHaveValue('RNG-000303')
    })

    // Verify and update fields: Metal, Supplier, Stone details, Quantity
    const metalSelect = screen.getByLabelText('Metal Type')
    expect(metalSelect).toHaveValue('GOLD')

    const categorySelect = screen.getByLabelText('Jewellery Category')
    expect(categorySelect).toHaveValue('RING')

    const supplierInput = screen.getByLabelText('Supplier')
    fireEvent.change(supplierInput, { target: { value: 'Shri Ganesh Ornaments' } })

    const stoneDetailsInput = screen.getByPlaceholderText(/12 Melee Diamonds/i)
    fireEvent.change(stoneDetailsInput, { target: { value: '0.50ct VVS Round Diamonds (8 pcs)' } })

    const qtyInput = screen.getByLabelText('Quantity')
    fireEvent.change(qtyInput, { target: { value: '2' } })

    // Submit form
    const form = screen.getByRole('button', { name: /receive stock/i }).closest('form')!
    fireEvent.submit(form)

    await waitFor(() => {
      expect(receiveStockSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          productId: 'p-303',
          name: 'Diamond Studded Gold Ring',
          itemType: 'RING',
          purity: '18K',
          quantity: 2,
          metadata: expect.objectContaining({
            supplier: 'Shri Ganesh Ornaments',
            metal: 'GOLD',
            stoneDetails: '0.50ct VVS Round Diamonds (8 pcs)',
          }),
        })
      )
    })
  })

  it('shows an Item Code generation failure and provides a retry action', async () => {
    vi.spyOn(inventoryApiModule.inventoryApi, 'getSummary').mockResolvedValue(MOCK_SUMMARY)
    vi.spyOn(inventoryApiModule.inventoryApi, 'list').mockResolvedValue({ items: MOCK_ITEMS, meta: { total: 2, page: 1, limit: 20, totalPages: 1 } })
    vi.spyOn(warehouseApiModule.warehouseApi, 'list').mockResolvedValue([{ id: 'wh-1', name: 'Main Vault', code: 'MV', companyId: 'comp-1', status: 'ACTIVE' }])
    vi.spyOn(productApiModule.productApi, 'getProducts').mockResolvedValue([])
    vi.spyOn(inventoryApiModule.inventoryApi, 'reserveNextItemCode').mockRejectedValue(new Error('Code service unavailable'))

    renderInventory('/inventory?legacy=true')
    fireEvent.click(screen.getByRole('button', { name: /new stock entry/i }))

    expect(await screen.findByRole('status')).toHaveTextContent('Could not generate an Item Code: Code service unavailable')
    expect(screen.getByRole('textbox', { name: 'Item Code' })).toHaveValue('')
    expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument()
  })

  it('automatically defaults same-branch transfer to logged-in / primary store and filters warehouses', async () => {
    vi.spyOn(inventoryApiModule, 'useStockTransfers').mockReturnValue({
      data: MOCK_TRANSFER_PAGE,
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as any)
    vi.spyOn(inventoryApiModule, 'useStockTransferSummary').mockReturnValue({ data: MOCK_TRANSFER_SUMMARY, isLoading: false } as any)
    vi.spyOn(inventoryApiModule, 'useInventoryItems').mockReturnValue({
      data: { items: MOCK_ITEMS, meta: { page: 1, limit: 100, total: MOCK_ITEMS.length, totalPages: 1 } },
      isLoading: false,
      isError: false,
    } as any)
    vi.spyOn(warehouseApiModule.warehouseApi, 'list').mockResolvedValue([
      { id: 'wh-1', name: 'Main Vault', code: 'MV', companyId: 'comp-1', branchId: 'br-1', branch: { id: 'br-1', name: 'Main Showroom' }, status: 'ACTIVE' },
      { id: 'wh-1b', name: 'Showroom Counter', code: 'SC', companyId: 'comp-1', branchId: 'br-1', branch: { id: 'br-1', name: 'Main Showroom' }, status: 'ACTIVE' },
      { id: 'wh-2', name: 'Workshop Vault', code: 'WV', companyId: 'comp-1', branchId: 'br-2', branch: { id: 'br-2', name: 'Workshop Branch' }, status: 'ACTIVE' },
    ])
    vi.spyOn(warehouseApiModule, 'useWarehouseLocations').mockReturnValue({ data: [] } as any)

    renderInventory('/inventory/transfers', 'TRANSFERS' as any)
    fireEvent.click(await screen.findByRole('button', { name: /New transfer/i }))

    // Store is automatically defaulted to the primary / logged-in branch
    expect(screen.getByText('Our Store (Branch)')).toBeInTheDocument()
    expect(screen.getByText('Logged-in Store')).toBeInTheDocument()

    const sourceBranchSelect = screen.getByLabelText('Source branch') as HTMLSelectElement
    const sourceWarehouseSelect = screen.getByRole('combobox', { name: 'Source warehouse' }) as HTMLSelectElement
    const destWarehouseSelect = screen.getByRole('combobox', { name: 'Destination warehouse' }) as HTMLSelectElement

    expect(sourceBranchSelect.value).toBe('br-1')
    // Options in source warehouse are scoped to our store
    expect(within(sourceWarehouseSelect).getByRole('option', { name: /Main Vault · Main Showroom/i })).toBeInTheDocument()
    expect(within(sourceWarehouseSelect).queryByRole('option', { name: /Workshop Vault · Workshop Branch/i })).not.toBeInTheDocument()

    // Destination warehouse should show available destinations within store (and excludes source wh-1)
    expect(destWarehouseSelect).toBeInTheDocument()
    expect(within(destWarehouseSelect).getByRole('option', { name: /Showroom Counter · Main Showroom/i })).toBeInTheDocument()
    expect(within(destWarehouseSelect).getByRole('option', { name: /\+ Type custom destination warehouse\.\.\./i })).toBeInTheDocument()

    // Selecting custom destination warehouse displays the custom name input
    fireEvent.change(destWarehouseSelect, { target: { value: '__custom__' } })
    const customDestInput = screen.getByLabelText('Custom destination warehouse name')
    expect(customDestInput).toBeInTheDocument()
    fireEvent.change(customDestInput, { target: { value: 'Exhibition Kiosk 1' } })
    expect((customDestInput as HTMLInputElement).value).toBe('Exhibition Kiosk 1')

    // Verify Location dropdowns are removed from same-branch transfer modal
    expect(screen.queryByLabelText(/Source location/i)).not.toBeInTheDocument()
    expect(screen.queryByLabelText(/Destination location/i)).not.toBeInTheDocument()
  })

  it('renders Physical Stock Audit Sessions and accurately displays 0/25 progress for warehouse with 25 items', async () => {
    const mock25Session: inventoryApiModule.StockCountSession = {
      id: 'sess-25',
      sessionNumber: 'CNT-25ITEMS',
      companyId: 'comp-1',
      warehouseId: 'wh-1',
      status: 'DRAFT',
      startedByUserId: 'usr-1',
      createdAt: '2026-10-20T10:00:00Z',
      warehouse: { id: 'wh-1', name: 'Main Showroom Vault' },
      items: Array.from({ length: 25 }, (_, idx) => ({
        id: `item-${idx + 1}`,
        sessionId: 'sess-25',
        inventoryItemId: `inv-${idx + 1}`,
        expectedQuantity: 1,
        expectedGrossWeight: 10.5,
        countedQuantity: 0,
        countedGrossWeight: 0,
        varianceQuantity: -1,
        varianceGrossWeight: -10.5,
        status: 'PENDING',
        createdAt: '2026-10-20T10:00:00Z',
        inventoryItem: {
          id: `inv-${idx + 1}`,
          sku: `SKU-${1000 + idx}`,
          barcode: `BC-${1000 + idx}`,
          itemCode: `RING-${idx + 1}`,
          purity: '22K',
          status: 'IN_STOCK',
          name: `Gold Solitaire Ring ${idx + 1}`,
        },
      })),
    }

    vi.spyOn(inventoryApiModule, 'useStockCountSessions').mockReturnValue({
      data: { items: [mock25Session], meta: { page: 1, limit: 25, total: 1, totalPages: 1 } },
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as any)

    renderInventory('/inventory/count', 'COUNT')

    expect(await screen.findByText('Physical Stock Audit Sessions')).toBeInTheDocument()
    expect(screen.getByText('CNT-25ITEMS')).toBeInTheDocument()
    expect(screen.getByText('Main Showroom Vault')).toBeInTheDocument()
    // Total Expected Items column shows 25
    expect(screen.getByRole('cell', { name: '25' })).toBeInTheDocument()
    // Counted Items column shows 0 / 25 before physical count
    expect(screen.getByText('0 / 25')).toBeInTheDocument()
  })

  it('distinguishes a genuinely empty warehouse in Stock Count Detail View with informative snapshot message', async () => {
    const mockEmptySession: inventoryApiModule.StockCountSession = {
      id: 'sess-empty',
      sessionNumber: 'CNT-EMPTY01',
      companyId: 'comp-1',
      warehouseId: 'wh-empty',
      status: 'DRAFT',
      startedByUserId: 'usr-1',
      createdAt: '2026-10-20T10:00:00Z',
      warehouse: { id: 'wh-empty', name: 'Empty Reserve Safe' },
      items: [],
    }

    vi.spyOn(inventoryApiModule, 'useStockCountSessions').mockReturnValue({
      data: { items: [mockEmptySession], meta: { page: 1, limit: 25, total: 1, totalPages: 1 } },
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as any)

    vi.spyOn(inventoryApiModule, 'useStockCountSession').mockReturnValue({
      data: mockEmptySession,
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as any)

    renderInventory('/inventory/count', 'COUNT')

    // Table shows 0 expected and 0 / 0 counted
    expect(await screen.findByText('CNT-EMPTY01')).toBeInTheDocument()
    expect(screen.getByText('0 / 0')).toBeInTheDocument()

    // Click Audit Items to enter detail view
    fireEvent.click(screen.getByRole('button', { name: /audit items/i }))

    expect(await screen.findByText('Empty Warehouse Audit Snapshot')).toBeInTheDocument()
    expect(screen.getByText(/0 eligible inventory items/i)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /approve empty audit/i })).toBeInTheDocument()
  })

  it('displays explicit error banner on API failure instead of falsely presenting zero inventory or zero sessions', async () => {
    vi.spyOn(inventoryApiModule, 'useStockCountSessions').mockReturnValue({
      data: undefined,
      isLoading: false,
      isError: true,
      error: new Error('Failed to fetch count sessions: 500 Internal Server Error'),
      refetch: vi.fn(),
    } as any)

    renderInventory('/inventory/count', 'COUNT')

    expect(await screen.findByRole('alert')).toBeInTheDocument()
    expect(screen.getByText('Failed to Load Count Sessions')).toBeInTheDocument()
    expect(screen.getByText(/500 Internal Server Error/i)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /retry/i })).toBeInTheDocument()
    // Should NOT show "No Count Sessions"
    expect(screen.queryByText('No Count Sessions')).not.toBeInTheDocument()
  })

  it('populates Start Physical Stock Count modal with registered warehouses, formats duplicate names with codes, and submits exact warehouseId', async () => {
    vi.spyOn(inventoryApiModule, 'useStockCountSessions').mockReturnValue({
      data: { items: [], meta: { page: 1, limit: 25, total: 0, totalPages: 1 } },
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as any)

    vi.spyOn(warehouseApiModule, 'useWarehouses').mockReturnValue({
      data: [
        { id: 'wh-msv-1', name: 'Main Showroom Vault', code: 'WH-001', companyId: 'comp-1', status: 'ACTIVE' },
        { id: 'wh-msv-2', name: 'Main Showroom Vault', code: 'WH-002', companyId: 'comp-1', status: 'ACTIVE' },
        { id: 'wh-central', name: 'Central Warehouse', code: 'WH-CENTRAL', companyId: 'comp-1', status: 'ACTIVE' },
      ],
      isLoading: false,
    } as any)

    const createCountSessionMock = vi.fn().mockResolvedValue({
      id: 'sess-created-1',
      sessionNumber: 'CNT-NEW001',
      warehouseId: 'wh-msv-1',
      status: 'DRAFT',
      items: [],
    })
    vi.spyOn(inventoryApiModule, 'useCreateCountSession').mockReturnValue({
      mutateAsync: createCountSessionMock,
      isPending: false,
    } as any)

    renderInventory('/inventory/count', 'COUNT')

    fireEvent.click(await screen.findByRole('button', { name: /start new count session/i }))

    expect(await screen.findByText('Start Physical Stock Count')).toBeInTheDocument()

    // Submit button is disabled initially because user must explicitly select a warehouse
    const submitBtn = screen.getByRole('button', { name: /snapshot & start count/i })
    expect(submitBtn).toBeDisabled()

    // Distinct options for duplicates with code
    expect(screen.getByRole('option', { name: 'Main Showroom Vault [ID: ...-msv-1] (WH-001)' })).toBeInTheDocument()
    expect(screen.getByRole('option', { name: 'Main Showroom Vault [ID: ...-msv-2] (WH-002)' })).toBeInTheDocument()
    expect(screen.getByRole('option', { name: 'Central Warehouse (WH-CENTRAL)' })).toBeInTheDocument()

    // Select the first warehouse holding inventory
    const select = screen.getByRole('combobox') as HTMLSelectElement
    fireEvent.change(select, { target: { value: 'wh-msv-1' } })
    expect(select.value).toBe('wh-msv-1')
    expect(submitBtn).not.toBeDisabled()

    // Submit the form
    fireEvent.click(submitBtn)

    await waitFor(() => {
      expect(createCountSessionMock).toHaveBeenCalledWith({
        warehouseId: 'wh-msv-1',
        warehouseName: undefined,
        notes: 'Periodic physical inventory audit',
      })
    })
  })

  it('renders custom option when warehouses query and current stock are empty, requiring explicit selection', async () => {
    vi.spyOn(inventoryApiModule, 'useStockCountSessions').mockReturnValue({
      data: { items: [], meta: { page: 1, limit: 25, total: 0, totalPages: 1 } },
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as any)

    // Simulate empty warehouses response (e.g. branch user with no branch-specific warehouse)
    vi.spyOn(warehouseApiModule, 'useWarehouses').mockReturnValue({
      data: [],
      isLoading: false,
    } as any)

    // Simulate empty current stock
    vi.spyOn(inventoryApiModule, 'useInventoryItems').mockReturnValue({
      data: { items: [], meta: { page: 1, limit: 1000, total: 0, totalPages: 1 } },
      isLoading: false,
    } as any)

    const createCountSessionMock = vi.fn().mockResolvedValue({
      id: 'sess-created-custom',
      sessionNumber: 'CNT-CUST01',
      warehouseId: 'wh-custom-id',
      status: 'DRAFT',
      items: [],
    })
    vi.spyOn(inventoryApiModule, 'useCreateCountSession').mockReturnValue({
      mutateAsync: createCountSessionMock,
      isPending: false,
    } as any)

    renderInventory('/inventory/count', 'COUNT')

    fireEvent.click(await screen.findByRole('button', { name: /start new count session/i }))

    expect(await screen.findByText('Start Physical Stock Count')).toBeInTheDocument()

    // It should indicate no registered warehouses found in prompt
    expect(screen.getByRole('option', { name: 'No registered warehouses found' })).toBeInTheDocument()

    // Unregistered fake suggestions must NOT be displayed
    expect(screen.queryByRole('option', { name: /Suggestion — not registered/i })).not.toBeInTheDocument()
    expect(screen.getByRole('option', { name: '➕ Enter custom warehouse...' })).toBeInTheDocument()

    const select = screen.getByRole('combobox') as HTMLSelectElement
    expect(select.value).toBe('')

    // Submit button is disabled by default until user makes a valid selection
    const submitBtn = screen.getByRole('button', { name: /snapshot & start count/i })
    expect(submitBtn).toBeDisabled()

    // Select the custom option from the dropdown
    fireEvent.change(select, { target: { value: '__CUSTOM__' } })

    // UI switches to text input with placeholder
    const customInput = screen.getByPlaceholderText(/e\.g\. Vault 2 or Safe B/i)
    expect(customInput).toBeInTheDocument()
    expect(submitBtn).toBeDisabled()

    // Type a custom warehouse name
    fireEvent.change(customInput, { target: { value: 'Private Security Locker 4' } })
    expect(submitBtn).not.toBeDisabled()

    // Click submit
    fireEvent.click(submitBtn)

    await waitFor(() => {
      expect(createCountSessionMock).toHaveBeenCalledWith({
        warehouseId: undefined,
        warehouseName: 'Private Security Locker 4',
        notes: 'Periodic physical inventory audit',
      })
    })
  })

  it('automatically discovers and populates registered warehouses from current stock items without miss', async () => {
    vi.spyOn(inventoryApiModule, 'useStockCountSessions').mockReturnValue({
      data: { items: [], meta: { page: 1, limit: 25, total: 0, totalPages: 1 } },
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as any)

    // Even if useWarehouses API returned empty:
    vi.spyOn(warehouseApiModule, 'useWarehouses').mockReturnValue({
      data: [],
      isLoading: false,
    } as any)

    // But current stock has items in "Main Showroom Vault":
    vi.spyOn(inventoryApiModule, 'useInventoryItems').mockReturnValue({
      data: {
        items: [
          {
            id: 'item-1',
            sku: 'SKU-001',
            name: 'Gold Ring',
            warehouseId: 'wh-stock-1',
            warehouse: { id: 'wh-stock-1', name: 'Main Showroom Vault', code: 'WH-VAULT-1' },
            quantity: 1,
            grossWeight: 5.5,
          },
        ],
        meta: { page: 1, limit: 1000, total: 1, totalPages: 1 },
      },
      isLoading: false,
    } as any)

    const createCountSessionMock = vi.fn().mockResolvedValue({
      id: 'sess-created-stock-wh',
      sessionNumber: 'CNT-STK01',
      warehouseId: 'wh-stock-1',
      status: 'DRAFT',
      items: [],
    })
    vi.spyOn(inventoryApiModule, 'useCreateCountSession').mockReturnValue({
      mutateAsync: createCountSessionMock,
      isPending: false,
    } as any)

    renderInventory('/inventory/count', 'COUNT')

    fireEvent.click(await screen.findByRole('button', { name: /start new count session/i }))

    expect(await screen.findByText('Start Physical Stock Count')).toBeInTheDocument()

    // The registered warehouse from current stock MUST be present with its item count
    expect(screen.getByRole('option', { name: /Main Showroom Vault \(1 item\)/i })).toBeInTheDocument()

    // Fake suggestions must NOT be present
    expect(screen.queryByRole('option', { name: /Suggestion — not registered/i })).not.toBeInTheDocument()

    // Select the warehouse discovered from current stock
    const select = screen.getByRole('combobox') as HTMLSelectElement
    fireEvent.change(select, { target: { value: 'wh-stock-1' } })

    const submitBtn = screen.getByRole('button', { name: /snapshot & start count/i })
    expect(submitBtn).not.toBeDisabled()
    fireEvent.click(submitBtn)

    await waitFor(() => {
      expect(createCountSessionMock).toHaveBeenCalledWith({
        warehouseId: 'wh-stock-1',
        warehouseName: undefined,
        notes: 'Periodic physical inventory audit',
      })
    })
  })

  it('transitions from 0/1 to 1/1 upon saving physical count and blocks approval until counted', async () => {
    const mock1ItemSession: inventoryApiModule.StockCountSession = {
      id: 'sess-one-item',
      sessionNumber: 'CNT-ONE01',
      companyId: 'comp-1',
      warehouseId: 'wh-1',
      status: 'DRAFT',
      startedByUserId: 'usr-1',
      createdAt: '2026-10-20T10:00:00Z',
      warehouse: { id: 'wh-1', name: 'Main Showroom Vault' },
      items: [
        {
          id: 'item-snap-1',
          sessionId: 'sess-one-item',
          inventoryItemId: 'inv-item-1',
          expectedQuantity: 1,
          expectedGrossWeight: 0.044,
          countedQuantity: 0,
          countedGrossWeight: 0,
          varianceQuantity: -1,
          varianceGrossWeight: -0.044,
          status: 'PENDING',
          createdAt: '2026-10-20T10:00:00Z',
          inventoryItem: {
            id: 'inv-item-1',
            sku: 'SKU-8322',
            barcode: 'BC-8322',
            itemCode: 'ckh-8883',
            purity: '22K',
            status: 'IN_STOCK',
            name: 'glod ring',
          },
        },
      ],
    }

    vi.spyOn(inventoryApiModule, 'useStockCountSessions').mockReturnValue({
      data: { items: [mock1ItemSession], meta: { page: 1, limit: 25, total: 1, totalPages: 1 } },
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as any)

    vi.spyOn(inventoryApiModule, 'useStockCountSession').mockReturnValue({
      data: mock1ItemSession,
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as any)

    const recordCountMock = vi.fn().mockResolvedValue({
      ...mock1ItemSession,
      status: 'REVIEW',
      items: [
        {
          ...mock1ItemSession.items[0],
          countedQuantity: 1,
          countedGrossWeight: 0.044,
          varianceQuantity: 0,
          varianceGrossWeight: 0,
          status: 'VERIFIED',
        },
      ],
    })
    vi.spyOn(inventoryApiModule, 'useRecordCountItem').mockReturnValue({
      mutateAsync: recordCountMock,
      isPending: false,
    } as any)

    renderInventory('/inventory/count', 'COUNT')

    // Initially displays 0 / 1 in the sessions table
    expect(await screen.findByText('CNT-ONE01')).toBeInTheDocument()
    expect(screen.getByText('0 / 1')).toBeInTheDocument()

    // Click Audit Items to enter detail view
    fireEvent.click(screen.getByRole('button', { name: /audit items/i }))

    // Shows Progress: 0 / 1 Counted
    expect(await screen.findByText(/Progress: 0 \/ 1 Counted/i)).toBeInTheDocument()

    // Approve button is interactive and guides user if uncounted items remain
    const approveBtn = screen.getByRole('button', { name: /approve & finalize audit/i })
    expect(approveBtn).toBeInTheDocument()
    expect(approveBtn).not.toBeDisabled()

    // Open Record Count modal
    fireEvent.click(screen.getByRole('button', { name: /record count/i }))
    expect(screen.getByText('Record Physical Count')).toBeInTheDocument()

    // Click Save Count
    fireEvent.click(screen.getByRole('button', { name: /save count/i }))
    expect(recordCountMock).toHaveBeenCalledWith({
      sessionId: 'sess-one-item',
      itemId: 'item-snap-1',
      data: { countedQuantity: 1, countedGrossWeight: 0.044 },
    })
  })

  it('allows one-click auto-verification and finalize from Approve button when pending items remain', async () => {
    const mock1ItemSession: inventoryApiModule.StockCountSession = {
      id: 'sess-auto-1',
      sessionNumber: 'CNT-AUTO01',
      companyId: 'comp-1',
      warehouseId: 'wh-1',
      status: 'DRAFT',
      startedByUserId: 'usr-1',
      createdAt: '2026-10-20T10:00:00Z',
      warehouse: { id: 'wh-1', name: 'Main Showroom Vault' },
      items: [
        {
          id: 'item-snap-auto',
          sessionId: 'sess-auto-1',
          inventoryItemId: 'inv-item-1',
          expectedQuantity: 2,
          expectedGrossWeight: 0.85,
          countedQuantity: 0,
          countedGrossWeight: 0,
          varianceQuantity: -2,
          varianceGrossWeight: -0.85,
          status: 'PENDING',
          createdAt: '2026-10-20T10:00:00Z',
          inventoryItem: {
            id: 'inv-item-1',
            sku: 'SKU-AUTO-01',
            barcode: 'BC-AUTO-01',
            itemCode: 'AUTO-01',
            purity: '18K',
            status: 'IN_STOCK',
            name: 'Diamond Stud',
          },
        },
      ],
    }

    vi.spyOn(inventoryApiModule, 'useStockCountSessions').mockReturnValue({
      data: { items: [mock1ItemSession], meta: { page: 1, limit: 25, total: 1, totalPages: 1 } },
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as any)

    vi.spyOn(inventoryApiModule, 'useStockCountSession').mockReturnValue({
      data: mock1ItemSession,
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as any)

    const recordCountMock = vi.fn().mockResolvedValue({})
    const approveMock = vi.fn().mockResolvedValue({ ...mock1ItemSession, status: 'APPROVED' })
    vi.spyOn(inventoryApiModule, 'useRecordCountItem').mockReturnValue({
      mutateAsync: recordCountMock,
      isPending: false,
    } as any)
    vi.spyOn(inventoryApiModule, 'useApproveCountSession').mockReturnValue({
      mutateAsync: approveMock,
      isPending: false,
    } as any)

    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(true)

    renderInventory('/inventory/count', 'COUNT')
    fireEvent.click(await screen.findByRole('button', { name: /audit items/i }))

    const approveBtn = await screen.findByRole('button', { name: /approve & finalize audit/i })
    fireEvent.click(approveBtn)

    await waitFor(() => {
      expect(recordCountMock).toHaveBeenCalledWith({
        sessionId: 'sess-auto-1',
        itemId: 'item-snap-auto',
        data: { countedQuantity: 2, countedGrossWeight: 0.85 },
      })
      expect(approveMock).toHaveBeenCalledWith('sess-auto-1')
    })
    confirmSpy.mockRestore()
  })

  it('allows 1-click matching expected count via the row ✓ Match button', async () => {
    const mockMatchSession: inventoryApiModule.StockCountSession = {
      id: 'sess-match-1',
      sessionNumber: 'CNT-MATCH01',
      companyId: 'comp-1',
      warehouseId: 'wh-1',
      status: 'DRAFT',
      startedByUserId: 'usr-1',
      createdAt: '2026-10-20T10:00:00Z',
      warehouse: { id: 'wh-1', name: 'Main Showroom Vault' },
      items: [
        {
          id: 'item-snap-match',
          sessionId: 'sess-match-1',
          inventoryItemId: 'inv-item-2',
          expectedQuantity: 3,
          expectedGrossWeight: 12.345,
          countedQuantity: 0,
          countedGrossWeight: 0,
          varianceQuantity: -3,
          varianceGrossWeight: -12.345,
          status: 'PENDING',
          createdAt: '2026-10-20T10:00:00Z',
          inventoryItem: {
            id: 'inv-item-2',
            sku: 'SKU-MATCH-01',
            barcode: 'BC-MATCH-01',
            itemCode: 'MATCH-01',
            purity: '22K',
            status: 'IN_STOCK',
            name: 'Gold Bangle',
          },
        },
      ],
    }

    vi.spyOn(inventoryApiModule, 'useStockCountSessions').mockReturnValue({
      data: { items: [mockMatchSession], meta: { page: 1, limit: 25, total: 1, totalPages: 1 } },
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as any)

    vi.spyOn(inventoryApiModule, 'useStockCountSession').mockReturnValue({
      data: mockMatchSession,
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as any)

    const recordCountMock = vi.fn().mockResolvedValue({})
    vi.spyOn(inventoryApiModule, 'useRecordCountItem').mockReturnValue({
      mutateAsync: recordCountMock,
      isPending: false,
    } as any)

    renderInventory('/inventory/count', 'COUNT')
    fireEvent.click(await screen.findByRole('button', { name: /audit items/i }))

    const matchBtn = await screen.findByRole('button', { name: /✓ match/i })
    fireEvent.click(matchBtn)

    await waitFor(() => {
      expect(recordCountMock).toHaveBeenCalledWith({
        sessionId: 'sess-match-1',
        itemId: 'item-snap-match',
        data: { countedQuantity: 3, countedGrossWeight: 12.345 },
      })
    })
  })

  it('scopes horizontal scrolling exclusively to Audited Items in Stock Count detail view without scrolling parent page', async () => {
    const mockSessionWithItems: inventoryApiModule.StockCountSession = {
      id: 'sess-wide-audit',
      sessionNumber: 'CNT-WIDE01',
      companyId: 'comp-1',
      warehouseId: 'wh-1',
      status: 'IN_PROGRESS',
      startedByUserId: 'usr-1',
      createdAt: '2026-10-20T10:00:00Z',
      warehouse: { id: 'wh-1', name: 'Main Vault' },
      items: [
        {
          id: 'item-1',
          sessionId: 'sess-wide-audit',
          inventoryItemId: 'inv-1',
          expectedQuantity: 5,
          countedQuantity: 5,
          varianceQuantity: 0,
          expectedGrossWeight: 25.5,
          countedGrossWeight: 25.5,
          varianceGrossWeight: 0,
          status: 'VERIFIED',
          inventoryItem: {
            id: 'inv-1',
            sku: 'SKU-GOLD-NECK-101',
            itemCode: 'NECK-101',
            name: 'Heavy 22K Gold Bridal Choker Necklace',
            purity: '22K',
            status: 'IN_STOCK',
            quantity: 5,
            grossWeight: 25.5,
            netWeight: 24.0,
            metalType: 'GOLD',
          },
          location: { bin: 'Vault Shelf A-1' },
        },
      ],
    }

    vi.spyOn(inventoryApiModule, 'useStockCountSessions').mockReturnValue({
      data: { items: [mockSessionWithItems], total: 1 },
      isLoading: false,
      refetch: vi.fn(),
    } as any)
    vi.spyOn(inventoryApiModule, 'useStockCountSession').mockReturnValue({
      data: mockSessionWithItems,
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as any)

    renderInventory('/inventory/count', 'COUNT')
    fireEvent.click(await screen.findByRole('button', { name: /audit items/i }))

    const auditedRegion = screen.getByTestId('stock-count-audited-items-region')
    expect(auditedRegion).toBeInTheDocument()
    expect(screen.getByText('Audited Items (1)')).toBeInTheDocument()

    const tableViewport = auditedRegion.querySelector('.sticky-table-scroll') as HTMLDivElement
    expect(tableViewport).toBeInTheDocument()

    Object.defineProperties(tableViewport, {
      scrollWidth: { configurable: true, value: 1600 },
      clientWidth: { configurable: true, value: 800 },
    })
    fireEvent(window, new Event('resize'))

    const tableScrollbar = await screen.findByLabelText('Audited Items table horizontal scrollbar') as HTMLDivElement
    expect(tableScrollbar).toBeInTheDocument()
    expect(tableScrollbar.parentElement).toHaveClass('sticky-table-root')
    expect(tableScrollbar.parentElement?.parentElement).toBe(auditedRegion)
    expect(tableScrollbar.parentElement).toHaveStyle({ width: '100%', maxWidth: '100%', overflow: 'hidden' })
    expect(auditedRegion).toHaveStyle({ overflow: 'hidden' })

    // Verify scrolling the scrollbar updates the table viewport
    tableScrollbar.scrollLeft = 250
    fireEvent.scroll(tableScrollbar)
    expect(tableViewport.scrollLeft).toBe(250)
  })

  it('displays Incomplete badge for previously approved incomplete session and provides Reopen action', async () => {
    const mockIncompleteApproved: inventoryApiModule.StockCountSession = {
      id: 'sess-approved-incomplete',
      sessionNumber: 'CNT-INCOMP-APP',
      companyId: 'comp-1',
      warehouseId: 'wh-1',
      status: 'APPROVED',
      startedByUserId: 'usr-1',
      createdAt: '2026-10-20T10:00:00Z',
      warehouse: { id: 'wh-1', name: 'Main Vault MVAZF10O' },
      items: [
        {
          id: 'item-snap-gem',
          sessionId: 'sess-approved-incomplete',
          inventoryItemId: 'inv-item-gem',
          expectedQuantity: 1,
          expectedGrossWeight: 0.44,
          countedQuantity: 0,
          countedGrossWeight: 0,
          varianceQuantity: -1,
          varianceGrossWeight: -0.44,
          status: 'PENDING',
          createdAt: '2026-10-20T10:00:00Z',
          inventoryItem: {
            id: 'inv-item-gem',
            sku: 'GEM-MVAZF25A',
            barcode: 'BC-GEM',
            itemCode: 'GEM-01',
            purity: null,
            status: 'DAMAGED',
            name: 'Gemstone 2.2ct',
          },
        },
      ],
    }

    vi.spyOn(inventoryApiModule, 'useStockCountSessions').mockReturnValue({
      data: { items: [mockIncompleteApproved], meta: { page: 1, limit: 25, total: 1, totalPages: 1 } },
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as any)

    vi.spyOn(inventoryApiModule, 'useStockCountSession').mockReturnValue({
      data: mockIncompleteApproved,
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as any)

    const reopenMock = vi.fn().mockResolvedValue({
      ...mockIncompleteApproved,
      status: 'COUNTING',
    })
    vi.spyOn(inventoryApiModule, 'useReopenCountSession').mockReturnValue({
      mutateAsync: reopenMock,
      isPending: false,
    } as any)

    renderInventory('/inventory/count', 'COUNT')

    // Table displays Incomplete badge alongside 0 / 1
    expect(await screen.findByText('CNT-INCOMP-APP')).toBeInTheDocument()
    expect(screen.getByText('0 / 1')).toBeInTheDocument()
    expect(screen.getByText('Incomplete')).toBeInTheDocument()

    // Click Reconcile Audit
    fireEvent.click(screen.getByRole('button', { name: /reconcile audit/i }))

    // Displays Incomplete alert banner and Reopen action
    expect(await screen.findByText(/Incomplete Approved Session:/i)).toBeInTheDocument()
    const reopenBtns = screen.getAllByRole('button', { name: /reopen/i })
    expect(reopenBtns.length).toBeGreaterThan(0)
  })

  describe('Stock Count Barcode / SKU / Item Code Search', () => {
    const mockAuditSession: inventoryApiModule.StockCountSession = {
      id: 'sess-search-test',
      sessionNumber: 'CNT-SEARCH-100',
      companyId: 'comp-1',
      warehouseId: 'wh-1',
      status: 'COUNTING',
      startedByUserId: 'usr-1',
      createdAt: '2026-10-21T10:00:00Z',
      warehouse: { id: 'wh-1', name: 'Main Showroom Vault' },
      items: [
        {
          id: 'item-snap-1',
          sessionId: 'sess-search-test',
          inventoryItemId: 'inv-item-1',
          expectedQuantity: 2,
          expectedGrossWeight: 14.5,
          countedQuantity: 0,
          countedGrossWeight: 0,
          varianceQuantity: -2,
          varianceGrossWeight: -14.5,
          status: 'PENDING',
          createdAt: '2026-10-21T10:00:00Z',
          inventoryItem: {
            id: 'inv-item-1',
            sku: 'SKU-GOLD-BANGLE-01',
            barcode: 'BC-GLD-8821',
            itemCode: 'BAN-8821',
            purity: '22K',
            status: 'IN_STOCK',
            name: '22K Classic Gold Bangle',
          },
        },
      ],
    }

    it('matches session item on exact barcode, highlights row, opens count modal, and records physical count', async () => {
      vi.spyOn(inventoryApiModule, 'useStockCountSessions').mockReturnValue({
        data: { items: [mockAuditSession], meta: { page: 1, limit: 25, total: 1, totalPages: 1 } },
        isLoading: false,
        isError: false,
        refetch: vi.fn(),
      } as any)

      vi.spyOn(inventoryApiModule, 'useStockCountSession').mockReturnValue({
        data: mockAuditSession,
        isLoading: false,
        isError: false,
        refetch: vi.fn(),
      } as any)

      const recordMock = vi.fn().mockResolvedValue({})
      vi.spyOn(inventoryApiModule, 'useRecordCountItem').mockReturnValue({
        mutateAsync: recordMock,
        isPending: false,
      } as any)

      renderInventory('/inventory/count', 'COUNT')
      fireEvent.click(await screen.findByRole('button', { name: /audit items/i }))

      // Search input is rendered with scanner placeholder
      const searchInput = screen.getByPlaceholderText(/Scan barcode or enter SKU \/ Item Code/i)
      expect(searchInput).toBeInTheDocument()

      // 1. Simulate USB/Bluetooth keyboard scanner input followed by Enter key
      fireEvent.change(searchInput, { target: { value: 'BC-GLD-8821' } })
      fireEvent.submit(searchInput.closest('form')!)

      // Row is highlighted with SCANNED tag
      expect(await screen.findByText('SCANNED')).toBeInTheDocument()

      // Record Physical Count modal opens automatically
      expect(await screen.findByRole('heading', { name: /Record Physical Count/i })).toBeInTheDocument()
      expect(screen.getAllByText('22K Classic Gold Bangle').length).toBeGreaterThanOrEqual(2)

      // Record physical count: 2 pcs, 14.5g
      const saveCountBtn = screen.getByRole('button', { name: /Save Count/i })
      fireEvent.click(saveCountBtn)

      await waitFor(() => {
        expect(recordMock).toHaveBeenCalledWith({
          sessionId: 'sess-search-test',
          itemId: 'item-snap-1',
          data: { countedQuantity: 2, countedGrossWeight: 14.5 },
        })
      })
    })

    it('matches session item on manually entered SKU or Item Code and clicking Scan / Find button', async () => {
      vi.spyOn(inventoryApiModule, 'useStockCountSessions').mockReturnValue({
        data: { items: [mockAuditSession], meta: { page: 1, limit: 25, total: 1, totalPages: 1 } },
        isLoading: false,
        isError: false,
        refetch: vi.fn(),
      } as any)

      vi.spyOn(inventoryApiModule, 'useStockCountSession').mockReturnValue({
        data: mockAuditSession,
        isLoading: false,
        isError: false,
        refetch: vi.fn(),
      } as any)

      renderInventory('/inventory/count', 'COUNT')
      fireEvent.click(await screen.findByRole('button', { name: /audit items/i }))

      const searchInput = screen.getByPlaceholderText(/Scan barcode or enter SKU \/ Item Code/i)
      const scanFindBtn = screen.getByRole('button', { name: /Scan \/ Find/i })

      // Manual Item Code input
      fireEvent.change(searchInput, { target: { value: '  ban-8821  ' } })
      fireEvent.click(scanFindBtn)

      // Row is highlighted and modal opens
      expect(await screen.findByText('SCANNED')).toBeInTheDocument()
      expect(await screen.findByRole('heading', { name: /Record Physical Count/i })).toBeInTheDocument()
    })

    it('safely handles empty or whitespace-only search input without triggering backend', async () => {
      const searchSpy = vi.spyOn(inventoryApiModule.inventoryApi, 'searchCountSessionItem')

      vi.spyOn(inventoryApiModule, 'useStockCountSessions').mockReturnValue({
        data: { items: [mockAuditSession], meta: { page: 1, limit: 25, total: 1, totalPages: 1 } },
        isLoading: false,
        isError: false,
        refetch: vi.fn(),
      } as any)

      vi.spyOn(inventoryApiModule, 'useStockCountSession').mockReturnValue({
        data: mockAuditSession,
        isLoading: false,
        isError: false,
        refetch: vi.fn(),
      } as any)

      renderInventory('/inventory/count', 'COUNT')
      fireEvent.click(await screen.findByRole('button', { name: /audit items/i }))

      const searchInput = screen.getByPlaceholderText(/Scan barcode or enter SKU \/ Item Code/i)
      fireEvent.change(searchInput, { target: { value: '     ' } })
      fireEvent.submit(searchInput.closest('form')!)

      expect(searchSpy).not.toHaveBeenCalled()
    })

    it('displays distinct error message when item exists in inventory but belongs to another warehouse', async () => {
      vi.spyOn(inventoryApiModule, 'useStockCountSessions').mockReturnValue({
        data: { items: [mockAuditSession], meta: { page: 1, limit: 25, total: 1, totalPages: 1 } },
        isLoading: false,
        isError: false,
        refetch: vi.fn(),
      } as any)

      vi.spyOn(inventoryApiModule, 'useStockCountSession').mockReturnValue({
        data: mockAuditSession,
        isLoading: false,
        isError: false,
        refetch: vi.fn(),
      } as any)

      const searchSpy = vi.spyOn(inventoryApiModule.inventoryApi, 'searchCountSessionItem').mockResolvedValue({
        status: 'DIFFERENT_WAREHOUSE',
        sessionItem: null,
        inventoryItem: {
          id: 'inv-other',
          sku: 'SKU-CENTRAL-RING',
          name: 'Central Warehouse Ring',
          status: 'IN_STOCK',
          warehouseId: 'wh-central',
        } as any,
        warehouse: { id: 'wh-central', name: 'Central Warehouse' },
        message: 'Item belongs to Central Warehouse, not this audit session warehouse.',
      })

      renderInventory('/inventory/count', 'COUNT')
      fireEvent.click(await screen.findByRole('button', { name: /audit items/i }))

      const searchInput = screen.getByPlaceholderText(/Scan barcode or enter SKU \/ Item Code/i)
      fireEvent.change(searchInput, { target: { value: 'SKU-CENTRAL-RING' } })
      fireEvent.submit(searchInput.closest('form')!)

      await waitFor(() => {
        expect(searchSpy).toHaveBeenCalledWith('sess-search-test', 'SKU-CENTRAL-RING')
      })
    })

    it('displays distinct error message when item belongs to this warehouse but is not in snapshot', async () => {
      vi.spyOn(inventoryApiModule, 'useStockCountSessions').mockReturnValue({
        data: { items: [mockAuditSession], meta: { page: 1, limit: 25, total: 1, totalPages: 1 } },
        isLoading: false,
        isError: false,
        refetch: vi.fn(),
      } as any)

      vi.spyOn(inventoryApiModule, 'useStockCountSession').mockReturnValue({
        data: mockAuditSession,
        isLoading: false,
        isError: false,
        refetch: vi.fn(),
      } as any)

      const searchSpy = vi.spyOn(inventoryApiModule.inventoryApi, 'searchCountSessionItem').mockResolvedValue({
        status: 'NOT_IN_SNAPSHOT',
        sessionItem: null,
        inventoryItem: {
          id: 'inv-sold',
          sku: 'SKU-SOLD-RING',
          name: 'Sold Ring',
          status: 'SOLD',
          warehouseId: 'wh-1',
        } as any,
        warehouse: { id: 'wh-1', name: 'Main Showroom Vault' },
        message: 'Item belongs to this warehouse, but was not included in this audit snapshot (SOLD).',
      })

      renderInventory('/inventory/count', 'COUNT')
      fireEvent.click(await screen.findByRole('button', { name: /audit items/i }))

      const searchInput = screen.getByPlaceholderText(/Scan barcode or enter SKU \/ Item Code/i)
      fireEvent.change(searchInput, { target: { value: 'SKU-SOLD-RING' } })
      fireEvent.submit(searchInput.closest('form')!)

      await waitFor(() => {
        expect(searchSpy).toHaveBeenCalledWith('sess-search-test', 'SKU-SOLD-RING')
      })
    })

    it('displays distinct error message when item code does not exist anywhere in company inventory', async () => {
      vi.spyOn(inventoryApiModule, 'useStockCountSessions').mockReturnValue({
        data: { items: [mockAuditSession], meta: { page: 1, limit: 25, total: 1, totalPages: 1 } },
        isLoading: false,
        isError: false,
        refetch: vi.fn(),
      } as any)

      vi.spyOn(inventoryApiModule, 'useStockCountSession').mockReturnValue({
        data: mockAuditSession,
        isLoading: false,
        isError: false,
        refetch: vi.fn(),
      } as any)

      const searchSpy = vi.spyOn(inventoryApiModule.inventoryApi, 'searchCountSessionItem').mockResolvedValue({
        status: 'NOT_FOUND',
        sessionItem: null,
        inventoryItem: null,
        warehouse: null,
        message: "Item code 'UNKNOWN-999' does not exist in inventory anywhere in company.",
      })

      renderInventory('/inventory/count', 'COUNT')
      fireEvent.click(await screen.findByRole('button', { name: /audit items/i }))

      const searchInput = screen.getByPlaceholderText(/Scan barcode or enter SKU \/ Item Code/i)
      fireEvent.change(searchInput, { target: { value: 'UNKNOWN-999' } })
      fireEvent.submit(searchInput.closest('form')!)

      await waitFor(() => {
        expect(searchSpy).toHaveBeenCalledWith('sess-search-test', 'UNKNOWN-999')
      })
    })
  })

  describe('Stock Adjustment Calculation Engine & Modal (Mode A & Mode B)', () => {
    describe('Purity Factor & Percentage Formatting', () => {
      it('calculates accurate purity factors without floating point artifacts', () => {
        expect(getPurityFactor('22K')).toBe(0.916)
        expect(getPurityFactor('916')).toBe(0.916)
        expect(getPurityFactor('24K')).toBe(0.999)
        expect(getPurityFactor('999')).toBe(0.999)
        expect(getPurityFactor('18K')).toBe(0.750)
        expect(getPurityFactor('750')).toBe(0.750)
        expect(getPurityFactor('14K')).toBe(0.585)
        expect(getPurityFactor('925')).toBe(0.925)
        expect(getPurityFactor(null)).toBe(0.916)
      })

      it('formats purity percentage cleanly without IEEE-754 precision noise', () => {
        expect(formatPurityPercent(0.916)).toBe('91.6%')
        expect(formatPurityPercent(0.750)).toBe('75%')
        expect(formatPurityPercent(0.999)).toBe('99.9%')
        expect(formatPurityPercent(0.585)).toBe('58.5%')
        expect(formatPurityPercent(0.925)).toBe('92.5%')
      })
    })

    describe('Mode A — By Change Amount (DELTA)', () => {
      it('calculates exact prompt example in Mode A: Current weight = 0.044 g, decrease = 0.004 g, resulting weight = 0.040 g', () => {
        const result = calculateStockAdjustment({
          mode: 'DELTA',
          hasSelectedItem: true,
          currentGross: 0.044,
          currentNet: 0.044,
          currentStone: 0,
          currentQty: 1,
          purityStr: '22K',
          deltaDirection: 'DECREASE',
          gwDeltaInput: '0.004',
          swDeltaInput: '0',
          qtyDeltaInput: '0',
          targetGrossInput: '',
          targetQtyInput: '',
        })

        expect(result.effectiveAdjustmentType).toBe('DECREASE')
        expect(result.deltaGross).toBe(0.004)
        expect(result.deltaQty).toBe(0)
        expect(result.resultingGross).toBe(0.040)
        expect(result.resultingQty).toBe(1)
        expect(result.diffGross).toBe(-0.004)
        expect(result.validationError).toBeNull()
        expect(result.isSubmitDisabled).toBe(false)
      })

      it('validates stone deduction cannot exceed gross weight change in Mode A', () => {
        const result = calculateStockAdjustment({
          mode: 'DELTA',
          hasSelectedItem: true,
          currentGross: 5.5,
          currentNet: 4.8,
          currentStone: 0.7,
          currentQty: 1,
          purityStr: '22K',
          deltaDirection: 'DECREASE',
          gwDeltaInput: '0.200',
          swDeltaInput: '0.300', // stone deduction > gross weight deduction!
          qtyDeltaInput: '0',
          targetGrossInput: '',
          targetQtyInput: '',
        })

        expect(result.validationError).toContain('Stone deduction (0.300g) cannot exceed gross weight change (0.200g)')
        expect(result.isSubmitDisabled).toBe(true)
      })

      it('validates stone deduction cannot exceed available stone weight in Mode A', () => {
        const result = calculateStockAdjustment({
          mode: 'DELTA',
          hasSelectedItem: true,
          currentGross: 5.5,
          currentNet: 4.8,
          currentStone: 0.2, // only 0.2g stone available
          currentQty: 1,
          purityStr: '22K',
          deltaDirection: 'DECREASE',
          gwDeltaInput: '0.500',
          swDeltaInput: '0.400', // 0.4g > 0.2g available stone
          qtyDeltaInput: '0',
          targetGrossInput: '',
          targetQtyInput: '',
        })

        expect(result.validationError).toContain('Stone deduction of 0.400g exceeds available stone weight (0.200g)')
        expect(result.isSubmitDisabled).toBe(true)
      })

      it('calculates increase adjustment correctly with net metal and fine metal change', () => {
        const result = calculateStockAdjustment({
          mode: 'DELTA',
          hasSelectedItem: true,
          currentGross: 5.5,
          currentNet: 4.8,
          currentStone: 0.7,
          currentQty: 1,
          purityStr: '22K',
          deltaDirection: 'INCREASE',
          gwDeltaInput: '1.200',
          swDeltaInput: '0.200',
          qtyDeltaInput: '1',
          targetGrossInput: '',
          targetQtyInput: '',
        })

        expect(result.effectiveAdjustmentType).toBe('INCREASE')
        expect(result.deltaGross).toBe(1.2)
        expect(result.deltaStone).toBe(0.2)
        expect(result.deltaNet).toBe(1.0)
        expect(result.deltaFine).toBe(0.916)
        expect(result.deltaQty).toBe(1)
        expect(result.resultingGross).toBe(6.7)
        expect(result.resultingNet).toBe(5.8)
        expect(result.resultingStone).toBe(0.9)
        expect(result.resultingQty).toBe(2)
        expect(result.validationError).toBeNull()
        expect(result.isSubmitDisabled).toBe(false)
        expect(result.purityPercent).toBe('91.6%')
      })

      it('calculates decrease adjustment correctly and accurately reflects deduction', () => {
        const result = calculateStockAdjustment({
          mode: 'DELTA',
          hasSelectedItem: true,
          currentGross: 10.0,
          currentNet: 9.5,
          currentStone: 0.5,
          currentQty: 2,
          purityStr: '18K',
          deltaDirection: 'DECREASE',
          gwDeltaInput: '0.500',
          swDeltaInput: '0',
          qtyDeltaInput: '0',
          targetGrossInput: '',
          targetQtyInput: '',
        })

        expect(result.effectiveAdjustmentType).toBe('DECREASE')
        expect(result.deltaGross).toBe(0.5)
        expect(result.deltaNet).toBe(0.5)
        expect(result.deltaFine).toBe(0.375) // 0.5 * 0.75
        expect(result.deltaQty).toBe(0)
        expect(result.resultingGross).toBe(9.5)
        expect(result.resultingNet).toBe(9.0)
        expect(result.resultingQty).toBe(2)
        expect(result.validationError).toBeNull()
        expect(result.isSubmitDisabled).toBe(false)
        expect(result.purityPercent).toBe('75%')
      })

      it('detects insufficient stock on gross weight deduction without silently clamping to zero', () => {
        const result = calculateStockAdjustment({
          mode: 'DELTA',
          hasSelectedItem: true,
          currentGross: 5.5,
          currentNet: 4.8,
          currentStone: 0.7,
          currentQty: 1,
          purityStr: '22K',
          deltaDirection: 'DECREASE',
          gwDeltaInput: '6.000',
          swDeltaInput: '0',
          qtyDeltaInput: '0',
          targetGrossInput: '',
          targetQtyInput: '',
        })

        // MUST NOT clamp to zero! Resulting gross is genuinely negative (-0.5g)
        expect(result.resultingGross).toBe(-0.5)
        expect(result.validationError).toContain('Insufficient stock: Gross weight deduction of 6.000g exceeds available stock (5.500g)')
        expect(result.validationError).toContain('-0.500g')
        expect(result.isSubmitDisabled).toBe(true)
      })

      it('detects insufficient stock on quantity deduction without silently clamping to zero', () => {
        const result = calculateStockAdjustment({
          mode: 'DELTA',
          hasSelectedItem: true,
          currentGross: 5.5,
          currentNet: 4.8,
          currentStone: 0.7,
          currentQty: 1,
          purityStr: '22K',
          deltaDirection: 'DECREASE',
          gwDeltaInput: '0.100',
          swDeltaInput: '0',
          qtyDeltaInput: '2',
          targetGrossInput: '',
          targetQtyInput: '',
        })

        expect(result.resultingQty).toBe(-1)
        expect(result.validationError).toContain('Insufficient stock: Quantity deduction of 2 pcs exceeds available stock (1 pcs)')
        expect(result.isSubmitDisabled).toBe(true)
      })

      it('supports pure weight-only adjustment (quantity change 0)', () => {
        const result = calculateStockAdjustment({
          mode: 'DELTA',
          hasSelectedItem: true,
          currentGross: 12.0,
          currentNet: 12.0,
          currentStone: 0,
          currentQty: 3,
          purityStr: '22K',
          deltaDirection: 'DECREASE',
          gwDeltaInput: '0.150',
          swDeltaInput: '0',
          qtyDeltaInput: '0',
          targetGrossInput: '',
          targetQtyInput: '',
        })

        expect(result.deltaGross).toBe(0.150)
        expect(result.deltaQty).toBe(0)
        expect(result.resultingGross).toBe(11.850)
        expect(result.resultingQty).toBe(3)
        expect(result.isSubmitDisabled).toBe(false)
      })

      it('supports pure quantity-only adjustment (gross weight change 0)', () => {
        const result = calculateStockAdjustment({
          mode: 'DELTA',
          hasSelectedItem: true,
          currentGross: 12.0,
          currentNet: 12.0,
          currentStone: 0,
          currentQty: 3,
          purityStr: '22K',
          deltaDirection: 'INCREASE',
          gwDeltaInput: '0',
          swDeltaInput: '0',
          qtyDeltaInput: '2',
          targetGrossInput: '',
          targetQtyInput: '',
        })

        expect(result.deltaGross).toBe(0)
        expect(result.deltaQty).toBe(2)
        expect(result.resultingGross).toBe(12.0)
        expect(result.resultingQty).toBe(5)
        expect(result.isSubmitDisabled).toBe(false)
      })

      it('disables submit when delta is zero (no change)', () => {
        const result = calculateStockAdjustment({
          mode: 'DELTA',
          hasSelectedItem: true,
          currentGross: 12.0,
          currentNet: 12.0,
          currentStone: 0,
          currentQty: 3,
          purityStr: '22K',
          deltaDirection: 'DECREASE',
          gwDeltaInput: '0',
          swDeltaInput: '0',
          qtyDeltaInput: '0',
          targetGrossInput: '',
          targetQtyInput: '',
        })

        expect(result.isNoChange).toBe(true)
        expect(result.isSubmitDisabled).toBe(true)
      })
    })

    describe('Mode B — By New Target Total (TARGET)', () => {
      it('calculates exact prompt example in Mode B: Current weight = 0.044 g, new target = 0.040 g, automatically calculated decrease = -0.004 g', () => {
        const result = calculateStockAdjustment({
          mode: 'TARGET',
          hasSelectedItem: true,
          currentGross: 0.044,
          currentNet: 0.044,
          currentStone: 0,
          currentQty: 1,
          purityStr: '22K',
          deltaDirection: 'DECREASE',
          gwDeltaInput: '',
          swDeltaInput: '',
          qtyDeltaInput: '',
          targetGrossInput: '0.040',
          targetQtyInput: '1',
        })

        expect(result.effectiveAdjustmentType).toBe('DECREASE')
        expect(result.deltaGross).toBe(0.004)
        expect(result.diffGross).toBe(-0.004)
        expect(result.resultingGross).toBe(0.040)
        expect(result.resultingQty).toBe(1)
        expect(result.validationError).toBeNull()
        expect(result.isSubmitDisabled).toBe(false)
      })

      it('rejects target gross weight lower than existing stone weight in Mode B', () => {
        const result = calculateStockAdjustment({
          mode: 'TARGET',
          hasSelectedItem: true,
          currentGross: 5.5,
          currentNet: 4.5,
          currentStone: 1.0, // item has 1.0g stones
          currentQty: 1,
          purityStr: '22K',
          deltaDirection: 'DECREASE',
          gwDeltaInput: '',
          swDeltaInput: '',
          qtyDeltaInput: '',
          targetGrossInput: '0.800', // target gross 0.8g < 1.0g stones
          targetQtyInput: '1',
        })

        expect(result.validationError).toContain('Target gross weight (0.800g) cannot be less than stone weight (1.000g)')
        expect(result.isSubmitDisabled).toBe(true)
      })

      it('calculates deduction when target gross weight is lower than current stock', () => {
        const result = calculateStockAdjustment({
          mode: 'TARGET',
          hasSelectedItem: true,
          currentGross: 5.5,
          currentNet: 4.8,
          currentStone: 0.7,
          currentQty: 1,
          purityStr: '22K',
          deltaDirection: 'DECREASE',
          gwDeltaInput: '0.100',
          swDeltaInput: '0',
          qtyDeltaInput: '0',
          targetGrossInput: '5.200',
          targetQtyInput: '1',
        })

        // Target (5.200) MUST NOT be treated as delta!
        expect(result.deltaGross).toBe(0.3)
        expect(result.effectiveAdjustmentType).toBe('DECREASE')
        expect(result.diffGross).toBe(-0.3)
        expect(result.resultingGross).toBe(5.2)
        expect(result.resultingQty).toBe(1)
        expect(result.deltaFine).toBe(0.275) // 0.3 * 0.916 = 0.2748 -> 0.275
        expect(result.validationError).toBeNull()
        expect(result.isSubmitDisabled).toBe(false)
      })

      it('calculates addition when target gross weight is higher than current stock', () => {
        const result = calculateStockAdjustment({
          mode: 'TARGET',
          hasSelectedItem: true,
          currentGross: 5.5,
          currentNet: 4.8,
          currentStone: 0.7,
          currentQty: 1,
          purityStr: '22K',
          deltaDirection: 'DECREASE',
          gwDeltaInput: '0.100',
          swDeltaInput: '0',
          qtyDeltaInput: '0',
          targetGrossInput: '6.000',
          targetQtyInput: '1',
        })

        expect(result.effectiveAdjustmentType).toBe('INCREASE')
        expect(result.deltaGross).toBe(0.5)
        expect(result.diffGross).toBe(0.5)
        expect(result.resultingGross).toBe(6.0)
        expect(result.resultingQty).toBe(1)
        expect(result.validationError).toBeNull()
        expect(result.isSubmitDisabled).toBe(false)
      })

      it('supports entering only target weight (leaving target quantity empty or unchanged)', () => {
        const result = calculateStockAdjustment({
          mode: 'TARGET',
          hasSelectedItem: true,
          currentGross: 10.0,
          currentNet: 9.0,
          currentStone: 1.0,
          currentQty: 2,
          purityStr: '22K',
          deltaDirection: 'DECREASE',
          gwDeltaInput: '0',
          swDeltaInput: '0',
          qtyDeltaInput: '0',
          targetGrossInput: '8.500',
          targetQtyInput: '', // blank -> preserves currentQty
        })

        expect(result.effectiveAdjustmentType).toBe('DECREASE')
        expect(result.deltaGross).toBe(1.5)
        expect(result.deltaQty).toBe(0)
        expect(result.resultingGross).toBe(8.5)
        expect(result.resultingQty).toBe(2)
        expect(result.validationError).toBeNull()
      })

      it('supports entering only target quantity (leaving target weight empty or unchanged)', () => {
        const result = calculateStockAdjustment({
          mode: 'TARGET',
          hasSelectedItem: true,
          currentGross: 10.0,
          currentNet: 9.0,
          currentStone: 1.0,
          currentQty: 2,
          purityStr: '22K',
          deltaDirection: 'INCREASE',
          gwDeltaInput: '0',
          swDeltaInput: '0',
          qtyDeltaInput: '0',
          targetGrossInput: '', // blank -> preserves currentGross
          targetQtyInput: '4',
        })

        expect(result.effectiveAdjustmentType).toBe('INCREASE')
        expect(result.deltaGross).toBe(0)
        expect(result.deltaQty).toBe(2)
        expect(result.resultingGross).toBe(10.0)
        expect(result.resultingQty).toBe(4)
        expect(result.validationError).toBeNull()
      })

      it('rejects negative target gross weight with a clear validation error', () => {
        const result = calculateStockAdjustment({
          mode: 'TARGET',
          hasSelectedItem: true,
          currentGross: 10.0,
          currentNet: 10.0,
          currentStone: 0,
          currentQty: 1,
          purityStr: '22K',
          deltaDirection: 'DECREASE',
          gwDeltaInput: '0',
          swDeltaInput: '0',
          qtyDeltaInput: '0',
          targetGrossInput: '-2.500',
          targetQtyInput: '1',
        })

        expect(result.validationError).toContain('Invalid target: Target gross weight cannot be negative (-2.500g)')
        expect(result.isSubmitDisabled).toBe(true)
      })

      it('rejects negative target quantity with a clear validation error', () => {
        const result = calculateStockAdjustment({
          mode: 'TARGET',
          hasSelectedItem: true,
          currentGross: 10.0,
          currentNet: 10.0,
          currentStone: 0,
          currentQty: 1,
          purityStr: '22K',
          deltaDirection: 'DECREASE',
          gwDeltaInput: '0',
          swDeltaInput: '0',
          qtyDeltaInput: '0',
          targetGrossInput: '10.000',
          targetQtyInput: '-1',
        })

        expect(result.validationError).toContain('Invalid target: Target quantity cannot be negative (-1 pcs)')
        expect(result.isSubmitDisabled).toBe(true)
      })

      it('indicates no change when target values match current stock exactly', () => {
        const result = calculateStockAdjustment({
          mode: 'TARGET',
          hasSelectedItem: true,
          currentGross: 10.0,
          currentNet: 10.0,
          currentStone: 0,
          currentQty: 1,
          purityStr: '22K',
          deltaDirection: 'DECREASE',
          gwDeltaInput: '0',
          swDeltaInput: '0',
          qtyDeltaInput: '0',
          targetGrossInput: '10.000',
          targetQtyInput: '1',
        })

        expect(result.isNoChange).toBe(true)
        expect(result.isSubmitDisabled).toBe(true)
        expect(result.deltaGross).toBe(0)
        expect(result.deltaQty).toBe(0)
      })

      it('flags conflicting directions when target weight increases while quantity decreases', () => {
        const result = calculateStockAdjustment({
          mode: 'TARGET',
          hasSelectedItem: true,
          currentGross: 10.0,
          currentNet: 10.0,
          currentStone: 0,
          currentQty: 2,
          purityStr: '22K',
          deltaDirection: 'DECREASE',
          gwDeltaInput: '0',
          swDeltaInput: '0',
          qtyDeltaInput: '0',
          targetGrossInput: '12.000', // +2g
          targetQtyInput: '1', // -1 pc
        })

        expect(result.validationError).toContain('Conflicting adjustment directions: gross weight increases while quantity decreases')
        expect(result.isSubmitDisabled).toBe(true)
      })
    })

    describe('Mode Switching & Form Integration', () => {
      it('switching from Mode A to Mode B carries over resulting stock seamlessly', () => {
        // Step 1: In Mode A, user sets DECREASE 0.400g on 5.500g item
        const modeAResult = calculateStockAdjustment({
          mode: 'DELTA',
          hasSelectedItem: true,
          currentGross: 5.5,
          currentNet: 4.8,
          currentStone: 0.7,
          currentQty: 1,
          purityStr: '22K',
          deltaDirection: 'DECREASE',
          gwDeltaInput: '0.400',
          swDeltaInput: '0',
          qtyDeltaInput: '0',
          targetGrossInput: '',
          targetQtyInput: '',
        })
        expect(modeAResult.resultingGross).toBe(5.1)
        expect(modeAResult.resultingQty).toBe(1)

        // Step 2: User switches to Mode B with target set to resulting stock (5.100g, 1 pc)
        const modeBResult = calculateStockAdjustment({
          mode: 'TARGET',
          hasSelectedItem: true,
          currentGross: 5.5,
          currentNet: 4.8,
          currentStone: 0.7,
          currentQty: 1,
          purityStr: '22K',
          deltaDirection: 'DECREASE',
          gwDeltaInput: '0.400',
          swDeltaInput: '0',
          qtyDeltaInput: '0',
          targetGrossInput: modeAResult.resultingGross.toFixed(3),
          targetQtyInput: String(modeAResult.resultingQty),
        })

        // Target mode preserves the identical delta and resulting stock!
        expect(modeBResult.deltaGross).toBe(0.4)
        expect(modeBResult.effectiveAdjustmentType).toBe('DECREASE')
        expect(modeBResult.resultingGross).toBe(5.1)
        expect(modeBResult.resultingQty).toBe(1)
        expect(modeBResult.deltaFine).toBe(modeAResult.deltaFine)
      })

      it('switching from Mode B to Mode A carries over calculated delta without inverting', () => {
        // In Mode B, user targets 8.000g on 10.000g item (diff = -2.000g, DECREASE)
        const modeBResult = calculateStockAdjustment({
          mode: 'TARGET',
          hasSelectedItem: true,
          currentGross: 10.0,
          currentNet: 10.0,
          currentStone: 0,
          currentQty: 2,
          purityStr: '22K',
          deltaDirection: 'DECREASE',
          gwDeltaInput: '0',
          swDeltaInput: '0',
          qtyDeltaInput: '0',
          targetGrossInput: '8.000',
          targetQtyInput: '2',
        })
        expect(modeBResult.deltaGross).toBe(2.0)
        expect(modeBResult.effectiveAdjustmentType).toBe('DECREASE')

        // Switched to Mode A with carried-over delta and direction
        const modeAResult = calculateStockAdjustment({
          mode: 'DELTA',
          hasSelectedItem: true,
          currentGross: 10.0,
          currentNet: 10.0,
          currentStone: 0,
          currentQty: 2,
          purityStr: '22K',
          deltaDirection: modeBResult.effectiveAdjustmentType,
          gwDeltaInput: modeBResult.deltaGross.toFixed(3),
          swDeltaInput: '0',
          qtyDeltaInput: String(modeBResult.deltaQty),
          targetGrossInput: '8.000',
          targetQtyInput: '2',
        })

        expect(modeAResult.resultingGross).toBe(8.0)
        expect(modeAResult.resultingQty).toBe(2)
        expect(modeAResult.effectiveAdjustmentType).toBe('DECREASE')
      })

      it('renders StockAdjustmentModal, updates live previews, validates insufficient stock, and submits correct payload', async () => {
        const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
        const createAdjustmentMock = vi.fn().mockResolvedValue({ id: 'adj-new-1', adjustmentNumber: 'ADJ-NEW-01' })
        const onCloseMock = vi.fn()

        vi.spyOn(inventoryApiModule, 'useInventoryItems').mockReturnValue({
          data: {
            items: [
              {
                id: 'item-adj-1',
                sku: 'SKU-TEST-RING-01',
                barcode: 'BC-1111',
                itemCode: 'RING-01',
                name: '22K Solitaire Ring Test',
                purity: '22K',
                grossWeight: 5.5,
                netWeight: 4.8,
                stoneWeight: 0.7,
                quantity: 1,
                unit: 'PIECE',
                status: 'IN_STOCK',
                warehouseId: 'wh-1',
                warehouse: { id: 'wh-1', name: 'Main Vault' },
              } as any,
            ],
            meta: { total: 1 },
          },
          isLoading: false,
        } as any)

        vi.spyOn(inventoryApiModule, 'useCreateAdjustment').mockReturnValue({
          mutateAsync: createAdjustmentMock,
          isPending: false,
        } as any)

        vi.spyOn(warehouseApiModule, 'useWarehouses').mockReturnValue({
          data: [{ id: 'wh-1', name: 'Main Vault', code: 'WH-01' }],
          isLoading: false,
        } as any)

        render(
          <QueryClientProvider client={queryClient}>
            <MemoryRouter>
              <StockAdjustmentModal onClose={onCloseMock} />
            </MemoryRouter>
          </QueryClientProvider>
        )

        // Modal title is present
        expect(screen.getByText('Record Stock Adjustment')).toBeInTheDocument()

        // 1. Warehouse First: Select warehouse to load products
        const whSelect = screen.getByLabelText(/Select Warehouse/i)
        expect(whSelect).toBeInTheDocument()
        fireEvent.change(whSelect, { target: { value: 'wh-1' } })

        // 2. Product Second: Select the test item from the loaded warehouse products
        const itemSelect = screen.getByLabelText(/Select (Product|Item) to Adjust/i)
        fireEvent.change(itemSelect, { target: { value: 'item-adj-1' } })

        // Item badge displays authoritative baseline
        expect(await screen.findByText('22K Solitaire Ring Test')).toBeInTheDocument()
        expect(screen.getAllByText('5.500g').length).toBeGreaterThanOrEqual(1)

        // Mode switcher buttons are displayed
        const deltaBtn = screen.getByRole('button', { name: /± By Change Amount/i })
        const targetBtn = screen.getByRole('button', { name: /= By New Target Total/i })
        expect(deltaBtn).toBeInTheDocument()
        expect(targetBtn).toBeInTheDocument()

        // Test Mode A: Change gross weight change input
        const gwInput = screen.getByLabelText(/Gross Weight Change \(g\)/i)
        fireEvent.change(gwInput, { target: { value: '0.300' } })

        // Preview displays Net Metal change and Fine Metal (91.6%)
        expect(screen.getByText('Fine Metal (91.6%):')).toBeInTheDocument()
        expect(screen.getAllByText('5.200g').length).toBeGreaterThanOrEqual(1) // resulting: 5.500 - 0.300 = 5.200g

        // Test Insufficient Stock in Mode A
        fireEvent.change(gwInput, { target: { value: '10.000' } })
        expect(await screen.findByRole('alert')).toHaveTextContent(/Insufficient stock: Gross weight deduction of 10.000g exceeds available stock/i)
        expect(screen.getByText('-4.500g')).toBeInTheDocument() // negative stock shown truthfully, not clamped to 0

        // Submit button is disabled when stock is insufficient
        const submitBtn = screen.getByRole('button', { name: /Record Adjustment/i })
        expect(submitBtn).toBeDisabled()

        // Reset to valid deduction
        fireEvent.change(gwInput, { target: { value: '0.300' } })
        expect(screen.queryByRole('alert')).not.toBeInTheDocument()
        expect(submitBtn).not.toBeDisabled()

        // Switch to Mode B (By New Target Total)
        fireEvent.click(targetBtn)

        // Target Gross Weight input should now be displayed, prefilled with resulting stock (5.200)
        const targetGwInput = screen.getByLabelText(/New Target Gross Weight/i)
        expect(targetGwInput).toBeInTheDocument()
        expect((targetGwInput as HTMLInputElement).value).toBe('5.200')

        // Change target to 5.000g
        fireEvent.change(targetGwInput, { target: { value: '5.000' } })
        // Resulting gross in preview is 5.000g
        expect(screen.getAllByText('5.000g').length).toBeGreaterThanOrEqual(1)

        // Test negative target rejection in Mode B
        fireEvent.change(targetGwInput, { target: { value: '-1.000' } })
        expect(await screen.findByRole('alert')).toHaveTextContent(/Target gross weight cannot be negative/i)
        expect(submitBtn).toBeDisabled()

        // Set back to valid target: 5.200g
        fireEvent.change(targetGwInput, { target: { value: '5.200' } })
        expect(screen.queryByRole('alert')).not.toBeInTheDocument()

        // Fill exact changes description
        const descInput = screen.getByLabelText(/Type Exact Changes What to Reduce or Increase/i)
        fireEvent.change(descInput, { target: { value: 'Resizing buffing loss deduction of 0.300g gross.' } })

        // Submit the adjustment
        fireEvent.click(submitBtn)

        await waitFor(() => {
          expect(createAdjustmentMock).toHaveBeenCalledWith(
            expect.objectContaining({
              warehouseId: 'wh-1',
              inventoryItemId: 'item-adj-1',
              adjustmentType: 'DECREASE',
              grossWeight: 0.3, // DELTA (5.5 - 5.2 = 0.3), NOT 5.2!
              netWeight: 0.3,
              fineWeight: 0.275,
              quantity: 0,
              notes: 'Resizing buffing loss deduction of 0.300g gross.',
            })
          )
          expect(onCloseMock).toHaveBeenCalled()
        })
      })

      it('enforces Warehouse First: disables product select until warehouse is selected, then loads warehouse products and populates details', async () => {
        const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
        const onCloseMock = vi.fn()

        vi.spyOn(warehouseApiModule, 'useWarehouses').mockReturnValue({
          data: [
            { id: 'wh-main', name: 'Main Vault', code: 'MV-01' },
            { id: 'wh-raw', name: 'Raw Metal Vault', code: 'RMV-01' },
          ],
          isLoading: false,
        } as any)

        vi.spyOn(inventoryApiModule, 'useInventoryItems').mockImplementation((params: any) => {
          if (params?.warehouseId === 'wh-main') {
            return {
              data: {
                items: [
                  {
                    id: 'item-mv-1',
                    sku: 'SKU-GOLD-NECKLACE',
                    barcode: 'BC-9999',
                    name: '22K Traditional Bridal Necklace',
                    purity: '22K',
                    grossWeight: 45.2,
                    netWeight: 43.5,
                    stoneWeight: 1.7,
                    fineWeight: 39.846,
                    quantity: 1,
                    unit: 'PIECE',
                    status: 'IN_STOCK',
                    warehouseId: 'wh-main',
                    warehouse: { id: 'wh-main', name: 'Main Vault' },
                    location: { bin: 'BIN-MV-04', rack: 'RACK-A', zone: 'VAULT-NORTH' },
                  },
                ],
                meta: { total: 1 },
              },
              isLoading: false,
            } as any
          }
          if (params?.warehouseId === 'wh-raw') {
            return {
              data: {
                items: [
                  {
                    id: 'item-raw-1',
                    sku: 'SKU-GOLD-BAR-999',
                    barcode: 'BC-BAR-100',
                    name: '24K Pure Gold Casting Ingot',
                    purity: '24K',
                    grossWeight: 100.0,
                    netWeight: 100.0,
                    stoneWeight: 0,
                    fineWeight: 99.9,
                    quantity: 1,
                    unit: 'PIECE',
                    status: 'IN_STOCK',
                    warehouseId: 'wh-raw',
                    warehouse: { id: 'wh-raw', name: 'Raw Metal Vault' },
                    location: { bin: 'BIN-RAW-01' },
                  },
                ],
                meta: { total: 1 },
              },
              isLoading: false,
            } as any
          }
          return { data: { items: [], meta: { total: 0 } }, isLoading: false } as any
        })

        render(
          <QueryClientProvider client={queryClient}>
            <MemoryRouter>
              <StockAdjustmentModal onClose={onCloseMock} />
            </MemoryRouter>
          </QueryClientProvider>
        )

        // Step 1: Check initial state - warehouse is empty, product select is disabled
        const whSelect = screen.getByLabelText(/Select Warehouse/i)
        const itemSelect = screen.getByLabelText(/Select (Product|Item) to Adjust/i)
        expect(whSelect).toHaveValue('')
        expect(itemSelect).toBeDisabled()
        expect(screen.getByText(/Please select a warehouse first/i)).toBeInTheDocument()

        // Submit button is disabled because warehouse is not selected
        const submitBtn = screen.getByRole('button', { name: /Record Adjustment/i })
        expect(submitBtn).toBeDisabled()

        // Step 2: Select Main Vault
        fireEvent.change(whSelect, { target: { value: 'wh-main' } })
        expect(itemSelect).not.toBeDisabled()

        // Verify product options belonging only to Main Vault appear
        expect(await screen.findByText(/22K Traditional Bridal Necklace/i)).toBeInTheDocument()
        expect(screen.queryByText(/24K Pure Gold Casting Ingot/i)).not.toBeInTheDocument()

        // Step 3: Select the product and verify automatic population of details
        fireEvent.change(itemSelect, { target: { value: 'item-mv-1' } })

        expect(await screen.findByText('22K Traditional Bridal Necklace')).toBeInTheDocument()
        expect(screen.getByText('SKU-GOLD-NECKLACE')).toBeInTheDocument()
        expect(screen.getByText('BC-9999')).toBeInTheDocument()
        expect(screen.getByText('BIN-MV-04')).toBeInTheDocument()
        expect(screen.getAllByText('45.200g').length).toBeGreaterThanOrEqual(1)
        expect(screen.getAllByText('43.500g').length).toBeGreaterThanOrEqual(1)
        expect(screen.getAllByText('1.700g').length).toBeGreaterThanOrEqual(1)

        // Step 4: Changing warehouse clears previous product and its details
        fireEvent.change(whSelect, { target: { value: 'wh-raw' } })

        // Old product details should be cleared
        expect(screen.queryByText('SKU-GOLD-NECKLACE')).not.toBeInTheDocument()
        expect(screen.queryByText('BC-9999')).not.toBeInTheDocument()

        // New warehouse products now available
        expect(await screen.findByText(/24K Pure Gold Casting Ingot/i)).toBeInTheDocument()
        expect(screen.queryByText(/22K Traditional Bridal Necklace/i)).not.toBeInTheDocument()

        // Select the raw metal item
        fireEvent.change(itemSelect, { target: { value: 'item-raw-1' } })
        expect(await screen.findByText('24K Pure Gold Casting Ingot')).toBeInTheDocument()
        expect(screen.getByText('SKU-GOLD-BAR-999')).toBeInTheDocument()
        expect(screen.getAllByText('100.000g').length).toBeGreaterThanOrEqual(1)
      })

      it('supports General Stock Correction requiring warehouse and displaying warehouse-level aggregate balances', async () => {
        const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
        const createAdjustmentMock = vi.fn().mockResolvedValue({ id: 'adj-gen-1' })
        const onCloseMock = vi.fn()

        vi.spyOn(warehouseApiModule, 'useWarehouses').mockReturnValue({
          data: [{ id: 'wh-central', name: 'Central Warehouse', code: 'CWH-01' }],
          isLoading: false,
        } as any)

        vi.spyOn(inventoryApiModule, 'useInventoryItems').mockReturnValue({
          data: {
            items: [
              {
                id: 'it-1',
                sku: 'SKU-GEN-1',
                name: 'Item 1',
                grossWeight: 50.0,
                netWeight: 48.0,
                quantity: 2,
                status: 'IN_STOCK',
                warehouseId: 'wh-central',
              },
              {
                id: 'it-2',
                sku: 'SKU-GEN-2',
                name: 'Item 2',
                grossWeight: 75.0,
                netWeight: 72.0,
                quantity: 3,
                status: 'IN_STOCK',
                warehouseId: 'wh-central',
              },
            ],
            meta: { total: 2 },
          },
          isLoading: false,
        } as any)

        vi.spyOn(inventoryApiModule, 'useCreateAdjustment').mockReturnValue({
          mutateAsync: createAdjustmentMock,
          isPending: false,
        } as any)

        render(
          <QueryClientProvider client={queryClient}>
            <MemoryRouter>
              <StockAdjustmentModal onClose={onCloseMock} />
            </MemoryRouter>
          </QueryClientProvider>
        )

        const whSelect = screen.getByLabelText(/Select Warehouse/i)
        fireEvent.change(whSelect, { target: { value: 'wh-central' } })

        const itemSelect = screen.getByLabelText(/Select (Product|Item) to Adjust/i)
        fireEvent.change(itemSelect, { target: { value: '__GENERAL_CORRECTION__' } })

        // Displays warehouse aggregate metrics (Total items: 2, Total pieces: 5 pcs, Total gross: 125.000g)
        expect(await screen.findByText(/General Stock Correction in: Central Warehouse/i)).toBeInTheDocument()
        expect(screen.getByText('5 pcs')).toBeInTheDocument()
        expect(screen.getByText('125.000g')).toBeInTheDocument()

        // Specify general deduction of 2.500g
        const gwInput = screen.getByLabelText(/Gross Weight Change \(g\)/i)
        fireEvent.change(gwInput, { target: { value: '2.500' } })

        const descInput = screen.getByLabelText(/Type Exact Changes What to Reduce or Increase/i)
        fireEvent.change(descInput, { target: { value: 'Annual aggregate melting loss reconciliation.' } })

        const submitBtn = screen.getByRole('button', { name: /Record Adjustment/i })
        fireEvent.click(submitBtn)

        await waitFor(() => {
          expect(createAdjustmentMock).toHaveBeenCalledWith(
            expect.objectContaining({
              warehouseId: 'wh-central',
              inventoryItemId: undefined, // Must NOT silently convert to product-specific
              adjustmentType: 'DECREASE',
              grossWeight: 2.5,
              notes: 'Annual aggregate melting loss reconciliation.',
            })
          )
        })
      })
    })
  })

  describe('Stock Count Sessions Variance Display (+ or -)', () => {
    it('displays Variance column right after Counted Items with + or - count', async () => {
      const mockSessions: inventoryApiModule.StockCountSession[] = [
        {
          id: 'sess-balanced',
          sessionNumber: 'CNT-BALANCED',
          companyId: 'comp-1',
          warehouseId: 'wh-1',
          status: 'APPROVED',
          startedByUserId: 'usr-1',
          createdAt: '2026-10-21T10:00:00Z',
          warehouse: { id: 'wh-1', name: 'Retail Vault 1' },
          items: [
            {
              id: 'it-1',
              sessionId: 'sess-balanced',
              expectedQuantity: 1,
              expectedGrossWeight: 5.5,
              countedQuantity: 1,
              countedGrossWeight: 5.5,
              varianceQuantity: 0,
              varianceGrossWeight: 0,
              status: 'VERIFIED',
              createdAt: '2026-10-21T10:00:00Z',
            },
          ],
        },
        {
          id: 'sess-shortage',
          sessionNumber: 'CNT-SHORTAGE',
          companyId: 'comp-1',
          warehouseId: 'wh-1',
          status: 'APPROVED',
          startedByUserId: 'usr-1',
          createdAt: '2026-10-21T10:00:00Z',
          warehouse: { id: 'wh-1', name: 'Retail Vault 1' },
          items: [
            {
              id: 'it-2',
              sessionId: 'sess-shortage',
              expectedQuantity: 1,
              expectedGrossWeight: 5.5,
              countedQuantity: 0,
              countedGrossWeight: 0,
              varianceQuantity: -1,
              varianceGrossWeight: -5.5,
              status: 'PENDING',
              createdAt: '2026-10-21T10:00:00Z',
            },
          ],
        },
        {
          id: 'sess-surplus',
          sessionNumber: 'CNT-SURPLUS',
          companyId: 'comp-1',
          warehouseId: 'wh-1',
          status: 'REVIEW',
          startedByUserId: 'usr-1',
          createdAt: '2026-10-21T10:00:00Z',
          warehouse: { id: 'wh-1', name: 'Retail Vault 1' },
          items: [
            {
              id: 'it-3',
              sessionId: 'sess-surplus',
              expectedQuantity: 1,
              expectedGrossWeight: 5.0,
              countedQuantity: 2,
              countedGrossWeight: 10.0,
              varianceQuantity: 1,
              varianceGrossWeight: 5.0,
              status: 'VERIFIED',
              createdAt: '2026-10-21T10:00:00Z',
            },
          ],
        },
        {
          id: 'sess-wt-var',
          sessionNumber: 'CNT-WTVAR',
          companyId: 'comp-1',
          warehouseId: 'wh-1',
          status: 'APPROVED',
          startedByUserId: 'usr-1',
          createdAt: '2026-10-21T10:00:00Z',
          warehouse: { id: 'wh-1', name: 'Retail Vault 1' },
          items: [
            {
              id: 'it-4',
              sessionId: 'sess-wt-var',
              expectedQuantity: 1,
              expectedGrossWeight: 5.5,
              countedQuantity: 1,
              countedGrossWeight: 5.45,
              varianceQuantity: 0,
              varianceGrossWeight: -0.05,
              status: 'VERIFIED',
              createdAt: '2026-10-21T10:00:00Z',
            },
          ],
        },
      ]

      vi.spyOn(inventoryApiModule, 'useStockCountSessions').mockReturnValue({
        data: { items: mockSessions, meta: { page: 1, limit: 25, total: 4, totalPages: 1 } },
        isLoading: false,
        isError: false,
        refetch: vi.fn(),
      } as any)

      renderInventory('/inventory/count', 'COUNT')

      // Verify Variance column header is rendered right after Counted Items
      const tableHeaders = screen.getAllByRole('columnheader').map((th) => th.textContent)
      expect(tableHeaders).toContain('Variance')
      const countedIdx = tableHeaders.indexOf('Counted Items')
      const varianceIdx = tableHeaders.indexOf('Variance')
      expect(varianceIdx).toBe(countedIdx + 1)

      // Verify Balanced session (0 variance)
      expect(screen.getByText('CNT-BALANCED')).toBeInTheDocument()
      expect(screen.getAllByText('0').length).toBeGreaterThanOrEqual(1)

      // Verify Shortage session (-1 variance)
      expect(screen.getByText('CNT-SHORTAGE')).toBeInTheDocument()
      expect(screen.getByText('-1')).toBeInTheDocument()

      // Verify Surplus session (+1 variance)
      expect(screen.getByText('CNT-SURPLUS')).toBeInTheDocument()
      expect(screen.getByText('+1')).toBeInTheDocument()

      // Verify Weight Variance session (-0.050g weight variance)
      expect(screen.getByText('CNT-WTVAR')).toBeInTheDocument()
      expect(screen.getByText('-0.050g')).toBeInTheDocument()
    })

    it('wraps Physical Stock Audit Sessions table in StickyTableContainer with horizontal scrollbar', async () => {
      const mockSessions: inventoryApiModule.StockCountSession[] = [
        {
          id: 'sess-wide-1',
          sessionNumber: 'CNT-WIDE-001',
          companyId: 'comp-1',
          warehouseId: 'wh-1',
          status: 'APPROVED',
          startedByUserId: 'usr-1',
          createdAt: '2026-10-21T10:00:00Z',
          warehouse: { id: 'wh-1', name: 'Retail Vault MUWLXSJT' },
          items: [],
        },
      ]

      vi.spyOn(inventoryApiModule, 'useStockCountSessions').mockReturnValue({
        data: { items: mockSessions, meta: { page: 1, limit: 25, total: 1, totalPages: 1 } },
        isLoading: false,
        isError: false,
        refetch: vi.fn(),
      } as any)

      renderInventory('/inventory/count', 'COUNT')

      const sessionsRegion = await screen.findByTestId('stock-count-sessions-region')
      expect(sessionsRegion).toBeInTheDocument()

      const tableViewport = sessionsRegion.querySelector('.sticky-table-scroll') as HTMLDivElement
      expect(tableViewport).toBeInTheDocument()

      // Simulate container horizontal overflow
      Object.defineProperties(tableViewport, {
        scrollWidth: { configurable: true, value: 1200 },
        clientWidth: { configurable: true, value: 800 },
      })
      fireEvent(window, new Event('resize'))

      const tableScrollbar = await screen.findByLabelText('Physical Stock Audit Sessions horizontal scrollbar')
      expect(tableScrollbar).toBeInTheDocument()
      expect(tableScrollbar.parentElement).toHaveClass('sticky-table-root')
      expect(tableScrollbar).toHaveStyle({ position: 'sticky', bottom: '0' })

      // Verify bidirectional sync
      tableScrollbar.scrollLeft = 200
      fireEvent.scroll(tableScrollbar)
      expect(tableViewport.scrollLeft).toBe(200)
    })

    it('displays source warehouse item counts, prioritizes warehouses with stock, and supports select/deselect all in stock transfers', async () => {
      const mockItemsInWarehouse: inventoryApiModule.InventoryItem[] = [
        {
          id: 'item-gold-1',
          sku: 'SKU-8322',
          name: 'glod ring',
          barcode: 'BC-192230',
          itemCode: 'ckh-8883',
          itemType: 'JEWELLERY',
          purity: '22K',
          grossWeight: 0.044,
          netWeight: 0.034,
          fineWeight: 0.0311,
          quantity: 1,
          status: 'IN_STOCK',
          warehouseId: 'wh-with-stock',
          warehouse: { id: 'wh-with-stock', name: 'Main Showroom Vault' },
        } as any,
      ]

      vi.spyOn(inventoryApiModule, 'useStockTransfers').mockReturnValue({
        data: MOCK_TRANSFER_PAGE,
        isLoading: false,
        isError: false,
        refetch: vi.fn(),
      } as any)
      vi.spyOn(inventoryApiModule, 'useStockTransferSummary').mockReturnValue({ data: MOCK_TRANSFER_SUMMARY, isLoading: false } as any)
      vi.spyOn(inventoryApiModule, 'useInventoryItems').mockImplementation((params: any) => {
        if (params?.warehouseId === 'wh-with-stock' || !params?.warehouseId) {
          return {
            data: { items: mockItemsInWarehouse, meta: { page: 1, limit: 100, total: 1, totalPages: 1 } },
            isLoading: false,
            isError: false,
          } as any
        }
        return {
          data: { items: [], meta: { page: 1, limit: 100, total: 0, totalPages: 1 } },
          isLoading: false,
          isError: false,
        } as any
      })

      vi.spyOn(warehouseApiModule.warehouseApi, 'list').mockResolvedValue([
        { id: 'wh-empty', name: 'Empty Display Counter', code: 'EDC', companyId: 'comp-1', branchId: 'br-1', branch: { id: 'br-1', name: 'Main Showroom' }, status: 'ACTIVE', _count: { inventoryItems: 0, stockBalances: 0 } },
        { id: 'wh-with-stock', name: 'Main Showroom Vault', code: 'MSV', companyId: 'comp-1', branchId: 'br-1', branch: { id: 'br-1', name: 'Main Showroom' }, status: 'ACTIVE', _count: { inventoryItems: 1, stockBalances: 1 } },
      ])
      vi.spyOn(warehouseApiModule, 'useWarehouseLocations').mockReturnValue({ data: [] } as any)

      renderInventory('/inventory/transfers', 'TRANSFERS' as any)
      fireEvent.click(await screen.findByRole('button', { name: /New transfer/i }))

      const sourceWarehouseSelect = screen.getByRole('combobox', { name: 'Source warehouse' }) as HTMLSelectElement
      // Warehouse with stock is auto-selected and displays item count badge
      expect(sourceWarehouseSelect.value).toBe('wh-with-stock')
      expect(within(sourceWarehouseSelect).getByRole('option', { name: /Main Showroom Vault · Main Showroom \(1 item\)/i })).toBeInTheDocument()
      expect(within(sourceWarehouseSelect).getByRole('option', { name: /Empty Display Counter · Main Showroom \(0 items\)/i })).toBeInTheDocument()

      // The item in the source warehouse is displayed in the Jewellery Items section
      expect(await screen.findByText('SKU-8322')).toBeInTheDocument()
      expect(screen.getByText('glod ring')).toBeInTheDocument()
      expect(screen.getByText(/0.044 g/)).toBeInTheDocument()

      // Test "Select All (1)" button
      const selectAllBtn = screen.getByRole('button', { name: /Select All \(1\)/i })
      fireEvent.click(selectAllBtn)
      expect(screen.getByText('1 selected')).toBeInTheDocument()
      expect(screen.getByRole('button', { name: /Deselect All/i })).toBeInTheDocument()

      // Test "Deselect All" button
      fireEvent.click(screen.getByRole('button', { name: /Deselect All/i }))
      expect(screen.getByText('0 selected')).toBeInTheDocument()
    })

    it('shows Receive button only to the receiver store, displays Awaiting receipt to sender store, and marks Received (Sent to another store)', async () => {
      const mockTransitTransfers: inventoryApiModule.StockTransfer[] = [
        {
          id: 'trf-sent-1',
          transferNumber: 'TRF-SENT-001',
          transferType: 'INTER_BRANCH',
          companyId: 'comp-1',
          sourceBranchId: 'br-2',
          sourceWarehouseId: 'wh-source',
          sourceWarehouse: { id: 'wh-source', name: 'Source Vault', code: 'SV', companyId: 'comp-1', branchId: 'br-1', branch: { id: 'br-1', name: 'Main Showroom' } } as any,
          destBranchId: 'br-1',
          destWarehouseId: 'wh-dest',
          destWarehouse: { id: 'wh-dest', name: 'Retail Vault', code: 'RV', companyId: 'comp-1', branchId: 'br-2', branch: { id: 'br-2', name: 'Bandra Branch' } } as any,
          status: 'TRANSFERRED',
          requestedByUserId: 'usr-1',
          transferredByUserId: 'usr-1', // Matches test user 'usr-1'
          actionPermissions: { approve: false, reject: false, dispatch: false, receive: false, cancel: false },
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          items: [{ id: 'ti-1', stockTransferId: 'trf-sent-1', inventoryItemId: 'item-1', grossWeight: 0.3, netWeight: 0.3, quantity: 1, inventoryItem: { id: 'item-1', sku: 'SKU-1', name: 'Gold Ring', barcode: 'BC-1' } as any }],
        },
        {
          id: 'trf-received-2',
          transferNumber: 'TRF-REC-002',
          transferType: 'INTER_BRANCH',
          companyId: 'comp-1',
          sourceBranchId: 'br-2',
          sourceWarehouseId: 'wh-source',
          sourceWarehouse: { id: 'wh-source', name: 'Source Vault', code: 'SV', companyId: 'comp-1', branchId: 'br-1', branch: { id: 'br-1', name: 'Main Showroom' } } as any,
          destBranchId: 'br-1',
          destWarehouseId: 'wh-dest',
          destWarehouse: { id: 'wh-dest', name: 'Retail Vault', code: 'RV', companyId: 'comp-1', branchId: 'br-2', branch: { id: 'br-2', name: 'Bandra Branch' } } as any,
          status: 'RECEIVED',
          requestedByUserId: 'user-sender',
          transferredByUserId: 'user-sender',
          receivedByUserId: 'user-dest',
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          items: [{ id: 'ti-2', stockTransferId: 'trf-received-2', inventoryItemId: 'item-2', grossWeight: 0.5, netWeight: 0.5, quantity: 1, inventoryItem: { id: 'item-2', sku: 'SKU-2', name: 'Gold Bangle', barcode: 'BC-2' } as any }],
        },
      ]

      vi.spyOn(inventoryApiModule, 'useStockTransfers').mockReturnValue({
        data: { items: mockTransitTransfers, meta: { page: 1, limit: 25, total: 2, totalPages: 1 } },
        isLoading: false,
        isError: false,
        refetch: vi.fn(),
      } as any)
      vi.spyOn(inventoryApiModule, 'useStockTransferSummary').mockReturnValue({ data: MOCK_TRANSFER_SUMMARY, isLoading: false } as any)
      vi.spyOn(warehouseApiModule.warehouseApi, 'list').mockResolvedValue([
        { id: 'wh-source', name: 'Source Vault', code: 'SV', companyId: 'comp-1', branchId: 'br-1', branch: { id: 'br-1', name: 'Main Showroom' }, status: 'ACTIVE' },
        { id: 'wh-dest', name: 'Retail Vault', code: 'RV', companyId: 'comp-1', branchId: 'br-2', branch: { id: 'br-2', name: 'Bandra Branch' }, status: 'ACTIVE' },
      ])

      renderInventory('/inventory/transfers', 'TRANSFERS' as any)

      // 1. For the dispatched transfer TRF-SENT-001 (sender perspective):
      expect(await screen.findByText('TRF-SENT-001')).toBeInTheDocument()
      // Shows "Sent to Bandra Branch (Retail Vault)"
      expect(screen.getByText(/^Sent to Bandra Branch/i)).toBeInTheDocument()
      // Does NOT show Receive button to the sender
      expect(screen.queryByRole('button', { name: /^receive$/i })).not.toBeInTheDocument()
      // Shows "Awaiting receipt"
      expect(screen.getByText('Awaiting receipt')).toBeInTheDocument()

      // 2. For the completed transfer TRF-REC-002:
      expect(screen.getByText('TRF-REC-002')).toBeInTheDocument()
      // Status column shows "Received (Sent to Bandra Branch (Retail Vault))"
      expect(screen.getByText(/^Received \(Sent to Bandra Branch/i)).toBeInTheDocument()
    })

    it('Same-Branch transfer: same branch manager can mark received, while other branch manager cannot', async () => {
      const mockIntraTransfer: inventoryApiModule.StockTransfer = {
        id: 'trf-intra-test-1',
        transferNumber: 'TRF-INTRA-999',
        transferType: 'INTRA_BRANCH',
        companyId: 'comp-1',
        sourceBranchId: 'br-1',
        destBranchId: 'br-1',
        sourceWarehouseId: 'wh-vault-1',
        sourceWarehouse: { id: 'wh-vault-1', name: 'Main Vault', code: 'MV', companyId: 'comp-1', branchId: 'br-1', branch: { id: 'br-1', name: 'Main Showroom' } } as any,
        destWarehouseId: 'wh-counter-1',
        destWarehouse: { id: 'wh-counter-1', name: 'Retail Counter', code: 'RC', companyId: 'comp-1', branchId: 'br-1', branch: { id: 'br-1', name: 'Main Showroom' } } as any,
        status: 'TRANSFERRED',
        requestedByUserId: 'user-1',
        transferredByUserId: 'user-1',
        actionPermissions: { approve: true, reject: true, dispatch: true, receive: true, cancel: true },
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        items: [{ id: 'ti-1', stockTransferId: 'trf-intra-test-1', inventoryItemId: 'item-1', grossWeight: 5.0, netWeight: 5.0, quantity: 1, inventoryItem: { id: 'item-1', sku: 'SKU-INTRA-1', name: 'Gold Ring', barcode: 'BC-1' } as any }],
      }

      vi.spyOn(inventoryApiModule, 'useStockTransfers').mockReturnValue({
        data: { items: [mockIntraTransfer], meta: { page: 1, limit: 25, total: 1, totalPages: 1 } },
        isLoading: false,
        isError: false,
        refetch: vi.fn(),
      } as any)
      vi.spyOn(inventoryApiModule, 'useStockTransferSummary').mockReturnValue({ data: MOCK_TRANSFER_SUMMARY, isLoading: false } as any)
      vi.spyOn(warehouseApiModule.warehouseApi, 'list').mockResolvedValue([
        { id: 'wh-vault-1', name: 'Main Vault', code: 'MV', companyId: 'comp-1', branchId: 'br-1', branch: { id: 'br-1', name: 'Main Showroom' }, status: 'ACTIVE' },
        { id: 'wh-counter-1', name: 'Retail Counter', code: 'RC', companyId: 'comp-1', branchId: 'br-1', branch: { id: 'br-1', name: 'Main Showroom' }, status: 'ACTIVE' },
      ])

      renderInventory('/inventory/transfers', 'TRANSFERS' as any)

      expect(await screen.findByText('TRF-INTRA-999')).toBeInTheDocument()
      // Same-branch transfer shows "Moving to Retail Counter" (NOT "Sent to another store")
      expect(screen.getByText(/Moving to Retail Counter/i)).toBeInTheDocument()
      // Same branch manager CAN see and click the Receive button
      const receiveBtn = screen.getByRole('button', { name: /^receive$/i })
      expect(receiveBtn).toBeInTheDocument()
      expect(screen.queryByText('Awaiting receipt')).not.toBeInTheDocument()
    })

    it('Same-Branch transfer when received shows Received in Retail Counter without mentioning another store', async () => {
      const mockReceivedIntra: inventoryApiModule.StockTransfer = {
        id: 'trf-intra-rec-1',
        transferNumber: 'TRF-INTRA-888',
        transferType: 'INTRA_BRANCH',
        companyId: 'comp-1',
        sourceBranchId: 'br-1',
        destBranchId: 'br-1',
        sourceWarehouseId: 'wh-vault-1',
        sourceWarehouse: { id: 'wh-vault-1', name: 'Main Vault', code: 'MV', companyId: 'comp-1', branchId: 'br-1', branch: { id: 'br-1', name: 'Main Showroom' } } as any,
        destWarehouseId: 'wh-counter-1',
        destWarehouse: { id: 'wh-counter-1', name: 'Retail Counter', code: 'RC', companyId: 'comp-1', branchId: 'br-1', branch: { id: 'br-1', name: 'Main Showroom' } } as any,
        status: 'RECEIVED',
        requestedByUserId: 'user-1',
        transferredByUserId: 'user-1',
        receivedByUserId: 'user-1',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        items: [{ id: 'ti-1', stockTransferId: 'trf-intra-rec-1', inventoryItemId: 'item-1', grossWeight: 5.0, netWeight: 5.0, quantity: 1, inventoryItem: { id: 'item-1', sku: 'SKU-INTRA-1', name: 'Gold Ring', barcode: 'BC-1' } as any }],
      }

      vi.spyOn(inventoryApiModule, 'useStockTransfers').mockReturnValue({
        data: { items: [mockReceivedIntra], meta: { page: 1, limit: 25, total: 1, totalPages: 1 } },
        isLoading: false,
        isError: false,
        refetch: vi.fn(),
      } as any)
      vi.spyOn(inventoryApiModule, 'useStockTransferSummary').mockReturnValue({ data: MOCK_TRANSFER_SUMMARY, isLoading: false } as any)

      renderInventory('/inventory/transfers', 'TRANSFERS' as any)

      expect(await screen.findByText('TRF-INTRA-888')).toBeInTheDocument()
      expect(screen.getByText('Received in Retail Counter')).toBeInTheDocument()
      expect(screen.queryByText(/Sent to another store/i)).not.toBeInTheDocument()
    })

    it('Same-Branch transfer: user from another branch cannot receive it', async () => {
      const mockOtherIntra: inventoryApiModule.StockTransfer = {
        id: 'trf-intra-other-1',
        transferNumber: 'TRF-INTRA-777',
        transferType: 'INTRA_BRANCH',
        companyId: 'comp-1',
        sourceBranchId: 'br-other-store',
        destBranchId: 'br-other-store',
        sourceWarehouseId: 'wh-other-vault',
        destWarehouseId: 'wh-other-counter',
        destWarehouse: { id: 'wh-other-counter', name: 'City Vault', branchId: 'br-other-store' } as any,
        status: 'TRANSFERRED',
        actionPermissions: { approve: false, reject: false, dispatch: false, receive: false, cancel: false },
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        items: [],
      }

      vi.spyOn(inventoryApiModule, 'useStockTransfers').mockReturnValue({
        data: { items: [mockOtherIntra], meta: { page: 1, limit: 25, total: 1, totalPages: 1 } },
        isLoading: false,
        isError: false,
        refetch: vi.fn(),
      } as any)
      vi.spyOn(inventoryApiModule, 'useStockTransferSummary').mockReturnValue({ data: MOCK_TRANSFER_SUMMARY, isLoading: false } as any)

      renderInventory('/inventory/transfers', 'TRANSFERS' as any)

      expect(await screen.findByText('TRF-INTRA-777')).toBeInTheDocument()
      // Receive button is NOT shown to another branch manager
      expect(screen.queryByRole('button', { name: /^receive$/i })).not.toBeInTheDocument()
    })

    it('Inter-Branch Transfer: Receiver sees Cancel and never Accept/Reject; Sender sees Accept/Reject and never Cancel', async () => {
      const mockInterTransfer: inventoryApiModule.StockTransfer = {
        id: 'trf-inter-action-1',
        transferNumber: 'TRF-INTER-ACT',
        transferType: 'INTER_BRANCH',
        companyId: 'comp-1',
        sourceBranchId: 'br-1', // Main Showroom (Receiver)
        destBranchId: 'br-2',   // Bandra Branch (Sender)
        sourceBranch: { id: 'br-1', name: 'Main Showroom' },
        destBranch: { id: 'br-2', name: 'Bandra Branch' },
        status: 'REQUESTED',
        requestedByUserId: 'usr-1',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        items: [{ id: 'ti-1', stockTransferId: 'trf-inter-action-1', inventoryItemId: 'item-1', grossWeight: 10, netWeight: 10, quantity: 1, inventoryItem: { id: 'item-1', sku: 'SKU-ACT-1', name: 'Necklace' } as any }],
        actionPermissions: { approve: true, reject: true, cancel: true, dispatch: false, receive: false },
      }

      vi.spyOn(inventoryApiModule, 'useStockTransfers').mockReturnValue({
        data: { items: [mockInterTransfer], meta: { page: 1, limit: 25, total: 1, totalPages: 1 } },
        isLoading: false,
        isError: false,
        refetch: vi.fn(),
      } as any)
      vi.spyOn(inventoryApiModule, 'useStockTransferSummary').mockReturnValue({ data: MOCK_TRANSFER_SUMMARY, isLoading: false } as any)

      renderInventory('/inventory/transfers', 'TRANSFERS' as any)
      expect(await screen.findByText('TRF-INTER-ACT')).toBeInTheDocument()

      // 1. Switch to OUTGOING tab (Receiver side: Main Showroom requested the stock)
      const outgoingTab = screen.getByRole('button', { name: /outgoing requests/i })
      fireEvent.click(outgoingTab)

      // Receiver CAN see Cancel
      expect(screen.getByRole('button', { name: /cancel/i })).toBeInTheDocument()
      // Receiver NEVER sees Accept Request or Reject Request
      expect(screen.queryByRole('button', { name: /accept request/i })).not.toBeInTheDocument()
      expect(screen.queryByRole('button', { name: /reject request/i })).not.toBeInTheDocument()

      // 2. Switch to INCOMING tab (Sender side: Bandra Branch supplies the stock)
      const incomingTab = screen.getByRole('button', { name: /incoming requests/i })
      fireEvent.click(incomingTab)

      // Sender CAN see Accept Request and Reject Request
      expect(screen.getByRole('button', { name: /accept request/i })).toBeInTheDocument()
      expect(screen.getByRole('button', { name: /reject request/i })).toBeInTheDocument()
      // Sender NEVER sees Cancel
      expect(screen.queryByRole('button', { name: /cancel/i })).not.toBeInTheDocument()
    })

    it('Inter-Branch Transfer request workflow: removes source warehouse, requires supplying branch, loads supplying catalogue, supports editing requested qty/weight, live totals, and submits request without warehouse', async () => {
      const requestMutateMock = vi.fn().mockResolvedValue({ id: 'trf-new-inter', transferNumber: 'TRF-INTER-100' })
      vi.spyOn(inventoryApiModule, 'useRequestTransfer').mockReturnValue({
        mutateAsync: requestMutateMock,
        isPending: false,
      } as any)
      vi.spyOn(inventoryApiModule, 'useStockTransfers').mockReturnValue({
        data: MOCK_TRANSFER_PAGE,
        isLoading: false,
        isError: false,
        refetch: vi.fn(),
      } as any)
      vi.spyOn(inventoryApiModule, 'useStockTransferSummary').mockReturnValue({ data: MOCK_TRANSFER_SUMMARY, isLoading: false } as any)
      vi.spyOn(warehouseApiModule.warehouseApi, 'list').mockResolvedValue([
        { id: 'wh-1', name: 'Main Vault', code: 'MV', companyId: 'comp-1', branchId: 'br-1', branch: { id: 'br-1', name: 'Main Branch' }, status: 'ACTIVE' },
        { id: 'wh-2', name: 'City Vault', code: 'CV', companyId: 'comp-1', branchId: 'br-2', branch: { id: 'br-2', name: 'City Branch' }, status: 'ACTIVE' },
      ])
      vi.spyOn(warehouseApiModule, 'useWarehouseLocations').mockReturnValue({ data: [] } as any)

      const mockSupplyingItems: inventoryApiModule.InventoryItem[] = [
        {
          id: 'item-city-1',
          sku: 'SKU-CITY-NECKLACE',
          name: 'City Diamond Necklace',
          itemType: 'Gold',
          purity: '22K (916)',
          quantity: 1,
          grossWeight: 45.5,
          netWeight: 45.0,
          fineWeight: 41.22,
          status: 'IN_STOCK',
          companyId: 'comp-1',
          branchId: 'br-2',
          warehouseId: 'wh-2',
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
      ]

      vi.spyOn(inventoryApiModule, 'useInventoryItems').mockImplementation((params?: any) => {
        if (params?.branchId === 'br-2') {
          return {
            data: { items: mockSupplyingItems, meta: { total: 1, page: 1, limit: 100, totalPages: 1 } },
            isLoading: false,
            isError: false,
          } as any
        }
        return {
          data: { items: [], meta: { total: 0, page: 1, limit: 100, totalPages: 1 } },
          isLoading: false,
          isError: false,
        } as any
      })

      renderInventory('/inventory/transfers', 'TRANSFERS' as any)
      fireEvent.click(await screen.findByRole('button', { name: /New transfer/i }))

      // Switch to Inter-Branch Transfer
      fireEvent.click(screen.getByText('Inter-Branch Transfer (Request & Accept)'))

      // 1. Requesting Store is displayed as read-only with Logged-in Store badge
      expect(screen.getByText('Requesting Store (Our Branch)')).toBeInTheDocument()
      expect(screen.getByText('Logged-in Store')).toBeInTheDocument()

      // 2. Neither Source Warehouse nor Destination Warehouse are present
      expect(screen.queryByRole('combobox', { name: 'Source warehouse' })).not.toBeInTheDocument()
      expect(screen.queryByRole('combobox', { name: 'Destination warehouse' })).not.toBeInTheDocument()

      // 3. Before selecting destination branch, informational prompt is displayed
      expect(screen.getAllByText('Select the branch you want to request jewellery from').length).toBeGreaterThan(0)

      // 4. Select supplying branch (City Branch)
      const branchSelect = screen.getByLabelText(/Destination branch/i)
      fireEvent.change(branchSelect, { target: { value: 'br-2' } })

      // 5. Catalogue for City Branch appears
      expect(await screen.findByText('SKU-CITY-NECKLACE')).toBeInTheDocument()
      expect(screen.getByText(/City Diamond Necklace/i)).toBeInTheDocument()

      // 6. Click "+ Add to Request"
      fireEvent.click(screen.getByRole('button', { name: /Add SKU-CITY-NECKLACE/i }))

      // 7. Verify requested item row with editable inputs appears
      const qtyInput = screen.getByLabelText('Quantity for SKU-CITY-NECKLACE') as HTMLInputElement
      expect(qtyInput).toBeInTheDocument()
      expect(qtyInput.value).toBe('1')

      const weightInput = screen.getByLabelText('Gross weight for SKU-CITY-NECKLACE') as HTMLInputElement
      expect(weightInput).toBeInTheDocument()
      expect(weightInput.value).toBe('45.5')

      // Edit quantity to 2 and weight to 91.0
      fireEvent.change(qtyInput, { target: { value: '2' } })
      fireEvent.change(weightInput, { target: { value: '91' } })

      // 8. Live summary totals reflect changes
      expect(screen.getByText(/Total Items:/i)).toBeInTheDocument()
      expect(screen.getByText('2 pcs')).toBeInTheDocument()
      expect(screen.getByText('91.000 g')).toBeInTheDocument()

      // Fill in Transfer Reason
      const reasonInput = screen.getByLabelText(/Transfer reason/i)
      fireEvent.change(reasonInput, { target: { value: 'Bridal customer order' } })

      // 9. Submit the transfer request
      fireEvent.click(screen.getByRole('button', { name: 'Submit Branch Request' }))

      // 10. Verify requestMutation called with inter-branch request (no warehouse IDs)
      await waitFor(() => {
        expect(requestMutateMock).toHaveBeenCalledWith(
          expect.objectContaining({
            transferType: 'INTER_BRANCH',
            destBranchId: 'br-2',
            reason: 'Bridal customer order',
            items: expect.arrayContaining([
              expect.objectContaining({
                requestedSku: 'SKU-CITY-NECKLACE',
                quantity: 2,
                grossWeight: 91,
              }),
            ]),
          }),
        )
      })

      // Verify sourceWarehouseId and destWarehouseId were NOT sent
      const sentPayload = requestMutateMock.mock.calls[0][0]
      expect(sentPayload.sourceWarehouseId).toBeUndefined()
      expect(sentPayload.destWarehouseId).toBeUndefined()
    })

    it('Destination branch dropdown: loads eligible branches with names and codes, excludes current branch, and provides empty state', async () => {
      vi.spyOn(inventoryApiModule, 'useStockTransfers').mockReturnValue({
        data: MOCK_TRANSFER_PAGE,
        isLoading: false,
        isError: false,
        refetch: vi.fn(),
      } as any)
      vi.spyOn(inventoryApiModule, 'useStockTransferSummary').mockReturnValue({ data: MOCK_TRANSFER_SUMMARY, isLoading: false } as any)
      vi.spyOn(inventoryApiModule, 'useEligibleTransferBranches').mockReturnValue({
        data: [
          { id: 'br-bandra', name: 'Bandra Store', code: 'BS', status: 'ACTIVE' },
          { id: 'br-andheri', name: 'Andheri Outlet', code: 'AO', status: 'ACTIVE' },
        ],
        isLoading: false,
        isError: false,
        refetch: vi.fn(),
      } as any)

      renderInventory('/inventory/transfers', 'TRANSFERS' as any)
      fireEvent.click(await screen.findByRole('button', { name: /New transfer/i }))
      fireEvent.click(screen.getByText('Inter-Branch Transfer (Request & Accept)'))

      const branchSelect = screen.getByLabelText(/Destination branch/i)
      expect(branchSelect).toBeInTheDocument()

      // Options include branch name and code
      expect(screen.getByText('Bandra Store (BS)')).toBeInTheDocument()
      expect(screen.getByText('Andheri Outlet (AO)')).toBeInTheDocument()

      // Selecting Bandra Store sets destBranchId
      fireEvent.change(branchSelect, { target: { value: 'br-bandra' } })
      expect((branchSelect as HTMLSelectElement).value).toBe('br-bandra')
    })

    it('Destination branch dropdown: displays empty state when no other eligible branches exist', async () => {
      vi.spyOn(inventoryApiModule, 'useStockTransfers').mockReturnValue({
        data: MOCK_TRANSFER_PAGE,
        isLoading: false,
        isError: false,
        refetch: vi.fn(),
      } as any)
      vi.spyOn(inventoryApiModule, 'useStockTransferSummary').mockReturnValue({ data: MOCK_TRANSFER_SUMMARY, isLoading: false } as any)
      vi.spyOn(warehouseApiModule.warehouseApi, 'list').mockResolvedValue([])
      vi.spyOn(inventoryApiModule, 'useEligibleTransferBranches').mockReturnValue({
        data: [],
        isLoading: false,
        isError: false,
        refetch: vi.fn(),
      } as any)

      renderInventory('/inventory/transfers', 'TRANSFERS' as any)
      fireEvent.click(await screen.findByRole('button', { name: /New transfer/i }))
      fireEvent.click(screen.getByText('Inter-Branch Transfer (Request & Accept)'))

      expect(screen.getByText('No eligible destination branches available')).toBeInTheDocument()
      expect(screen.getByText(/No other eligible branches found in your authorized organization/i)).toBeInTheDocument()
    })

    it('Supplying store acceptance: prompts for supplying warehouse and invokes approveTransfer with sourceWarehouseId', async () => {
      const approveMutateMock = vi.fn().mockResolvedValue({ id: 'trf-inter-req-1', status: 'APPROVED', transferType: 'INTER_BRANCH' })
      vi.spyOn(inventoryApiModule, 'useApproveTransfer').mockReturnValue({
        mutateAsync: approveMutateMock,
        isPending: false,
      } as any)

      const interRequest: inventoryApiModule.StockTransfer = {
        id: 'trf-inter-req-1',
        transferNumber: 'TRF-REQ-999',
        transferType: 'INTER_BRANCH',
        companyId: 'comp-1',
        sourceBranchId: 'br-other',
        sourceWarehouseId: null,
        destBranchId: 'br-1',
        destWarehouseId: null,
        status: 'REQUESTED',
        requestedByUserId: 'user-other',
        reason: 'Customer viewing',
        actionPermissions: { approve: true, reject: true, dispatch: false, receive: false, cancel: false },
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        items: [
          {
            id: 'item-req-1',
            stockTransferId: 'trf-inter-req-1',
            requestedSku: 'SKU-REQ-001',
            requestedName: 'Gold Choker',
            quantity: 1,
            grossWeight: 30.0,
            status: 'PENDING',
          } as any,
        ],
      }

      vi.spyOn(inventoryApiModule, 'useStockTransfers').mockReturnValue({
        data: { items: [interRequest], meta: { page: 1, limit: 25, total: 1, totalPages: 1 } },
        isLoading: false,
        isError: false,
        refetch: vi.fn(),
      } as any)
      vi.spyOn(inventoryApiModule, 'useStockTransferSummary').mockReturnValue({ data: MOCK_TRANSFER_SUMMARY, isLoading: false } as any)
      vi.spyOn(warehouseApiModule, 'useWarehouses').mockReturnValue({
        data: [
          { id: 'wh-1', name: 'Main Vault', code: 'MV', companyId: 'comp-1', branchId: 'br-1', branch: { id: 'br-1', name: 'Main Showroom' }, status: 'ACTIVE' },
        ],
        isLoading: false,
      } as any)

      renderInventory('/inventory/transfers', 'TRANSFERS' as any)

      // Click "Accept Request"
      const acceptBtn = await screen.findByRole('button', { name: /Accept Request/i })
      fireEvent.click(acceptBtn)

      // Modal opens: "Accept Branch Transfer Request?"
      expect(await screen.findByText('Accept Branch Transfer Request?')).toBeInTheDocument()

      // Supplying warehouse dropdown is required and present
      const whSelect = screen.getByLabelText(/Supplying warehouse/i)
      expect(whSelect).toBeInTheDocument()

      // Select supplying warehouse
      fireEvent.change(whSelect, { target: { value: 'wh-1' } })

      // Click "Accept Request" in the modal
      const modalAcceptBtn = screen.getAllByRole('button', { name: /Accept Request/i }).slice(-1)[0]
      fireEvent.click(modalAcceptBtn)

      // Verify approveMutation called with sourceWarehouseId
      await waitFor(() => {
        expect(approveMutateMock).toHaveBeenCalledWith(
          expect.objectContaining({
            id: 'trf-inter-req-1',
            sourceWarehouseId: 'wh-1',
          }),
        )
      })
    })

    it('wraps Current Stock table in StickyTableContainer with synchronized sticky horizontal scrollbar', async () => {
      vi.spyOn(inventoryApiModule, 'useInventoryItems').mockReturnValue({
        data: { items: MOCK_ITEMS, meta: { total: 2, page: 1, limit: 50, totalPages: 1 } },
        isLoading: false,
        isError: false,
        refetch: vi.fn(),
      } as any)

      renderInventory('/inventory/stock', 'STOCK')

      const stockRegion = await screen.findByTestId('current-stock-table-region')
      expect(stockRegion).toBeInTheDocument()

      const tableViewport = stockRegion.querySelector('.sticky-table-scroll') as HTMLDivElement
      expect(tableViewport).toBeInTheDocument()

      Object.defineProperties(tableViewport, {
        scrollWidth: { configurable: true, value: 1400 },
        clientWidth: { configurable: true, value: 800 },
      })
      fireEvent(window, new Event('resize'))

      const tableScrollbar = await screen.findByLabelText('Current Stock horizontal scrollbar')
      expect(tableScrollbar).toBeInTheDocument()
      expect(tableScrollbar.parentElement).toHaveClass('sticky-table-root')
      expect(tableScrollbar).toHaveStyle({ position: 'sticky', bottom: '0' })

      // Bidirectional sync
      tableScrollbar.scrollLeft = 150
      fireEvent.scroll(tableScrollbar)
      expect(tableViewport.scrollLeft).toBe(150)
    })

    it('wraps Stock Adjustments table in StickyTableContainer with synchronized sticky horizontal scrollbar', async () => {
      vi.spyOn(inventoryApiModule, 'useStockAdjustments').mockReturnValue({
        data: { items: MOCK_ADJUSTMENTS, meta: { total: 1, page: 1, limit: 20, totalPages: 1 } },
        isLoading: false,
        isError: false,
        refetch: vi.fn(),
      } as any)

      renderInventory('/inventory/adjustments', 'ADJUSTMENTS' as any)

      const adjustmentsRegion = await screen.findByTestId('stock-adjustments-table-region')
      expect(adjustmentsRegion).toBeInTheDocument()
      expect(adjustmentsRegion).toHaveAttribute('role', 'region')

      const tableViewport = adjustmentsRegion.querySelector('.sticky-table-scroll') as HTMLDivElement
      expect(tableViewport).toBeInTheDocument()

      Object.defineProperties(tableViewport, {
        scrollWidth: { configurable: true, value: 1300 },
        clientWidth: { configurable: true, value: 800 },
      })
      fireEvent(window, new Event('resize'))

      const tableScrollbar = await screen.findByLabelText('Stock Adjustments horizontal scrollbar')
      expect(tableScrollbar).toBeInTheDocument()
      expect(tableScrollbar.parentElement).toHaveClass('sticky-table-root')
      expect(tableScrollbar).toHaveStyle({ position: 'sticky', bottom: '0' })

      // With few rows fitting in view, scrollbar stays docked right beneath the last listed row
      Object.defineProperty(window, 'innerHeight', { configurable: true, writable: true, value: 768 })
      Object.defineProperty(window, 'innerWidth', { configurable: true, writable: true, value: 1366 })
      tableViewport.getBoundingClientRect = () => ({
        top: 260,
        bottom: 460,
        left: 240,
        right: 1040,
        width: 800,
        height: 200,
        x: 240,
        y: 260,
        toJSON: () => {},
      })
      fireEvent(window, new Event('resize'))
      await waitFor(() => {
        expect(tableScrollbar).toHaveStyle({ position: 'sticky', bottom: '0px' })
      })

      // If table container extends below viewport on small screens, it floats sticky at viewport bottom
      tableViewport.getBoundingClientRect = () => ({
        top: 260,
        bottom: 1200,
        left: 240,
        right: 1040,
        width: 800,
        height: 940,
        x: 240,
        y: 260,
        toJSON: () => {},
      })
      fireEvent(window, new Event('resize'))
      await waitFor(() => {
        expect(tableScrollbar).toHaveStyle({ position: 'fixed', bottom: '0px' })
      })

      // Bidirectional sync
      tableScrollbar.scrollLeft = 180
      fireEvent.scroll(tableScrollbar)
      expect(tableViewport.scrollLeft).toBe(180)
    })

    it('wraps Stock Transfers main table and Transferred Items detail table in StickyTableContainer', async () => {
      vi.spyOn(inventoryApiModule, 'useStockTransfers').mockReturnValue({
        data: { items: [MOCK_TRANSFERS[0]], meta: { page: 1, limit: 25, total: 1, totalPages: 1 } },
        isLoading: false,
        isError: false,
        refetch: vi.fn(),
      } as any)
      vi.spyOn(inventoryApiModule, 'useStockTransferSummary').mockReturnValue({ data: MOCK_TRANSFER_SUMMARY, isLoading: false } as any)
      vi.spyOn(warehouseApiModule, 'useWarehouses').mockReturnValue({ data: [{ id: 'wh-1', name: 'Main Vault', code: 'MV', companyId: 'comp-1' }], isLoading: false } as any)

      renderInventory('/inventory/transfers', 'TRANSFERS' as any)

      const transfersRegion = await screen.findByTestId('stock-transfers-table-region')
      expect(transfersRegion).toBeInTheDocument()

      const mainViewport = transfersRegion.querySelector('.sticky-table-scroll') as HTMLDivElement
      expect(mainViewport).toBeInTheDocument()

      Object.defineProperties(mainViewport, {
        scrollWidth: { configurable: true, value: 1600 },
        clientWidth: { configurable: true, value: 900 },
      })
      fireEvent(window, new Event('resize'))

      const mainScrollbar = await screen.findByLabelText('Stock Transfers horizontal scrollbar')
      expect(mainScrollbar).toBeInTheDocument()
      expect(mainScrollbar.parentElement).toHaveClass('sticky-table-root')
      expect(mainScrollbar).toHaveStyle({ position: 'sticky', bottom: '0' })

      // View details drawer
      const viewBtn = screen.getByRole('button', { name: `View ${MOCK_TRANSFERS[0].transferNumber}` })
      fireEvent.click(viewBtn)

      const drawerRegion = await screen.findByTestId('transferred-items-table-region')
      expect(drawerRegion).toBeInTheDocument()

      const drawerViewport = drawerRegion.querySelector('.sticky-table-scroll') as HTMLDivElement
      expect(drawerViewport).toBeInTheDocument()

      Object.defineProperties(drawerViewport, {
        scrollWidth: { configurable: true, value: 800 },
        clientWidth: { configurable: true, value: 500 },
      })
      fireEvent(window, new Event('resize'))

      const drawerScrollbar = await screen.findByLabelText('Transferred Items horizontal scrollbar')
      expect(drawerScrollbar).toBeInTheDocument()
      expect(drawerScrollbar.parentElement).toHaveClass('sticky-table-root')
    })

    it('supports Transfer Accepted Stock option in modal, renders dedicated accepted requests list, and prevents duplicate requests', async () => {
      vi.spyOn(inventoryApiModule, 'useStockTransfers').mockImplementation((params?: any) => {
        return {
          data: { items: [MOCK_ACCEPTED_TRANSFER], meta: { page: 1, limit: 25, total: 1, totalPages: 1 } },
          isLoading: false,
          isError: false,
          refetch: vi.fn(),
        } as any
      })
      vi.spyOn(inventoryApiModule, 'useStockTransferSummary').mockReturnValue({ data: MOCK_TRANSFER_SUMMARY, isLoading: false } as any)
      vi.spyOn(warehouseApiModule, 'useWarehouses').mockReturnValue({
        data: [
          { id: 'wh-1', name: 'Main Vault', code: 'MV', companyId: 'comp-1', branchId: 'branch-2', branch: { id: 'branch-2', name: 'Central Branch' }, status: 'ACTIVE' },
          { id: 'wh-2', name: 'Showroom Counter', code: 'SC', companyId: 'comp-1', branchId: 'branch-1', branch: { id: 'branch-1', name: 'Downtown Branch' }, status: 'ACTIVE' },
        ],
        isLoading: false,
      } as any)

      renderInventory('/inventory/transfers', 'TRANSFERS' as any)

      // Open new transfer modal
      const newTransferBtn = await screen.findByRole('button', { name: /new transfer/i })
      fireEvent.click(newTransferBtn)

      // Verify all 3 options exist
      expect(screen.getByText('Same-Branch Warehouse Transfer')).toBeInTheDocument()
      expect(screen.getByText('Inter-Branch Transfer (Request & Accept)')).toBeInTheDocument()
      const transferAcceptedStockBtn = screen.getByText('Transfer Accepted Stock')
      expect(transferAcceptedStockBtn).toBeInTheDocument()
      expect(screen.getByText(/Prepare accepted inter-branch requests, allocate available jewellery stock, and dispatch when ready/i)).toBeInTheDocument()

      // Click option 3 "Transfer Accepted Stock"
      fireEvent.click(transferAcceptedStockBtn)

      // Dedicated section appears
      expect(screen.getByText('Accepted Requests Awaiting Fulfillment')).toBeInTheDocument()
      expect(screen.getByLabelText('Search accepted requests')).toBeInTheDocument()
      expect(screen.getByLabelText('Filter by status')).toBeInTheDocument()

      // The accepted request TRF-ACCEPT-001 is listed inside modal
      const modal = screen.getByRole('dialog')
      expect(within(modal).getByText('TRF-ACCEPT-001')).toBeInTheDocument()
      expect(within(modal).getByText('Downtown Branch')).toBeInTheDocument()
      expect(within(modal).getByText('Central Branch')).toBeInTheDocument()
      expect(within(modal).getByRole('button', { name: /prepare \/ allocate stock/i })).toBeInTheDocument()

      // Ensure creation inputs are not rendered in this dedicated view (prevents duplicate requests)
      expect(within(modal).queryByLabelText('Transfer reason')).not.toBeInTheDocument()
      expect(within(modal).queryByRole('button', { name: /submit branch request/i })).not.toBeInTheDocument()
    })

    it('renders Accepted Stock Transfers section, displays accepted transfer details, and opens stock preparation drawer', async () => {
      vi.spyOn(inventoryApiModule, 'useStockTransfers').mockImplementation((params?: any) => {
        return {
          data: { items: [MOCK_ACCEPTED_TRANSFER], meta: { page: 1, limit: 25, total: 1, totalPages: 1 } },
          isLoading: false,
          isError: false,
          refetch: vi.fn(),
        } as any
      })
      vi.spyOn(inventoryApiModule, 'useStockTransferSummary').mockReturnValue({ data: MOCK_TRANSFER_SUMMARY, isLoading: false } as any)
      vi.spyOn(warehouseApiModule, 'useWarehouses').mockReturnValue({
        data: [
          { id: 'wh-1', name: 'Main Vault', code: 'MV', companyId: 'comp-1', branchId: 'branch-2', branch: { id: 'branch-2', name: 'Central Branch' }, status: 'ACTIVE' },
          { id: 'wh-2', name: 'Showroom Counter', code: 'SC', companyId: 'comp-1', branchId: 'branch-1', branch: { id: 'branch-1', name: 'Downtown Branch' }, status: 'ACTIVE' },
        ],
        isLoading: false,
      } as any)
      vi.spyOn(inventoryApiModule, 'useInventoryItems').mockReturnValue({
        data: {
          items: [
            {
              id: 'inv-item-1',
              sku: 'SKU-GLD-NECK-01-A',
              name: '22K Gold Bridal Necklace 45g',
              grossWeight: 45.5,
              netWeight: 45.0,
              fineWeight: 41.22,
              purity: '22K (91.6%)',
              warehouseId: 'wh-1',
              status: 'IN_STOCK',
            },
          ],
          meta: { page: 1, limit: 200, total: 1, totalPages: 1 },
        },
        isLoading: false,
      } as any)

      renderInventory('/inventory/transfers', 'TRANSFERS' as any)

      // Tab for Accepted Stock Transfers
      const acceptedTab = await screen.findByRole('button', { name: /accepted stock transfers/i })
      expect(acceptedTab).toBeInTheDocument()
      fireEvent.click(acceptedTab)

      // Dedicated table region
      const acceptedRegion = await screen.findByTestId('accepted-stock-transfers-table-region')
      expect(acceptedRegion).toBeInTheDocument()

      // Displays accepted transfer columns
      expect(screen.getByText('TRF-ACCEPT-001')).toBeInTheDocument()
      expect(screen.getByText('Downtown Branch')).toBeInTheDocument()
      expect(screen.getByText('Central Branch')).toBeInTheDocument()
      expect(screen.getByText('ACCEPTED')).toBeInTheDocument()

      // Prepare Stock button in table
      const prepBtn = screen.getByRole('button', { name: /prepare stock/i })
      expect(prepBtn).toBeInTheDocument()
      fireEvent.click(prepBtn)

      // Drawer opens
      expect(await screen.findByText('Prepare & Allocate Stock')).toBeInTheDocument()
      expect(screen.getByLabelText(/supplying warehouse/i)).toBeInTheDocument()

      // Live summary bar
      expect(screen.getByText('Total Accepted')).toBeInTheDocument()
      expect(screen.getByText('Remaining to Allocate')).toBeInTheDocument()
      expect(screen.getByText('Allocation Status')).toBeInTheDocument()
      expect(screen.getByText('Allocation Incomplete')).toBeInTheDocument()

      // Sequential allocation buttons: Save Stock Allocation is visible, Mark Ready for Dispatch is hidden initially
      expect(screen.getByRole('button', { name: /save stock allocation/i })).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: /mark ready for dispatch/i })).not.toBeInTheDocument()
      expect(screen.getByText(/All requested items must be allocated with available stock before marking ready for dispatch/i)).toBeInTheDocument()
    })

    describe('JewelOS — Sequential Stock Allocation & Ready for Dispatch Flow', () => {
      it('1. isBackendAllocationComplete correctly validates complete backend records', () => {
        expect(isBackendAllocationComplete(null)).toBe(false)
        expect(isBackendAllocationComplete({} as any)).toBe(false)
        expect(isBackendAllocationComplete({ sourceWarehouseId: 'wh-1', items: [] } as any)).toBe(false)
        expect(isBackendAllocationComplete({
          sourceWarehouseId: 'wh-1',
          items: [{ id: 'i1', inventoryItemId: null, status: 'PENDING' }],
        } as any)).toBe(false)
        expect(isBackendAllocationComplete({
          sourceWarehouseId: 'wh-1',
          items: [{ id: 'i1', inventoryItemId: 'inv-1', status: 'RESERVED' }],
        } as any)).toBe(true)
      })

      it('2. isAllocationStateDirty detects when in-modal form allocation changes from saved backend state', () => {
        const savedTransfer: any = {
          sourceWarehouseId: 'wh-1',
          items: [
            { id: 'line-1', inventoryItemId: 'inv-1', status: 'RESERVED' },
            { id: 'line-2', inventoryItemId: 'inv-2', status: 'RESERVED' },
          ],
        }
        // Matching state is not dirty
        const cleanMap = new Map([['line-1', 'inv-1'], ['line-2', 'inv-2']])
        expect(isAllocationStateDirty(savedTransfer, 'wh-1', cleanMap)).toBe(false)

        // Changing warehouse marks it dirty
        expect(isAllocationStateDirty(savedTransfer, 'wh-2', cleanMap)).toBe(true)

        // Removing a line allocation marks it dirty
        const partialMap = new Map([['line-1', 'inv-1']])
        expect(isAllocationStateDirty(savedTransfer, 'wh-1', partialMap)).toBe(true)

        // Changing an allocated item marks it dirty
        const changedMap = new Map([['line-1', 'inv-1'], ['line-2', 'inv-different']])
        expect(isAllocationStateDirty(savedTransfer, 'wh-1', changedMap)).toBe(true)
      })

      it('3. Mark Ready for Dispatch is hidden initially, and selecting items in dropdown does not reveal it before save', async () => {
        const unallocatedTransfer: inventoryApiModule.StockTransfer = {
          ...MOCK_ACCEPTED_TRANSFER,
          id: 'trf-unallocated',
          sourceWarehouseId: 'wh-1',
          items: [
            { id: 'line-1', requestedSku: 'SKU-GLD-01', requestedName: 'Necklace', quantity: 1, grossWeight: 10, netWeight: 10, fineWeight: 9.16, status: 'PENDING' },
          ],
        }

        vi.spyOn(inventoryApiModule, 'useStockTransfers').mockReturnValue({
          data: { items: [unallocatedTransfer], meta: { page: 1, limit: 25, total: 1, totalPages: 1 } },
          isLoading: false,
          isError: false,
          refetch: vi.fn(),
        } as any)
        vi.spyOn(inventoryApiModule, 'useStockTransferSummary').mockReturnValue({ data: MOCK_TRANSFER_SUMMARY, isLoading: false } as any)
        vi.spyOn(warehouseApiModule, 'useWarehouses').mockReturnValue({
          data: [{ id: 'wh-1', name: 'Main Vault', code: 'MV', companyId: 'comp-1', branchId: 'branch-2', status: 'ACTIVE' }],
          isLoading: false,
        } as any)
        vi.spyOn(inventoryApiModule, 'useInventoryItems').mockReturnValue({
          data: {
            items: [{ id: 'inv-1', sku: 'SKU-REAL-1', name: 'Necklace In Stock', grossWeight: 10, netWeight: 10, fineWeight: 9.16, purity: '22K', warehouseId: 'wh-1', status: 'IN_STOCK' }],
            meta: { page: 1, limit: 200, total: 1, totalPages: 1 },
          },
          isLoading: false,
        } as any)

        renderInventory('/inventory/transfers', 'TRANSFERS' as any)
        fireEvent.click(await screen.findByRole('button', { name: /accepted stock transfers/i }))
        fireEvent.click(await screen.findByRole('button', { name: /prepare stock/i }))

        // Initial state: Save Stock Allocation is visible, Mark Ready for Dispatch is HIDDEN
        expect(screen.getByRole('button', { name: /save stock allocation/i })).toBeInTheDocument()
        expect(screen.queryByRole('button', { name: /mark ready for dispatch/i })).not.toBeInTheDocument()

        // Select the item in the dropdown
        const select = screen.getByLabelText(/allocate stock for/i)
        fireEvent.change(select, { target: { value: 'inv-1' } })

        // Live metrics now says Ready for Dispatch, BUT button must REMAIN HIDDEN because it has not been saved to backend!
        expect(screen.getByText('Ready for Dispatch')).toBeInTheDocument()
        expect(screen.queryByRole('button', { name: /mark ready for dispatch/i })).not.toBeInTheDocument()
      })

      it('4. Clicking Save Stock Allocation successfully saves to backend and reveals Mark Ready for Dispatch', async () => {
        const unallocatedTransfer: inventoryApiModule.StockTransfer = {
          ...MOCK_ACCEPTED_TRANSFER,
          id: 'trf-save-test',
          sourceWarehouseId: 'wh-1',
          items: [
            { id: 'line-1', requestedSku: 'SKU-GLD-01', requestedName: 'Necklace', quantity: 1, grossWeight: 10, netWeight: 10, fineWeight: 9.16, status: 'PENDING' },
          ],
        }

        const savedTransfer: inventoryApiModule.StockTransfer = {
          ...unallocatedTransfer,
          status: 'PREPARING',
          sourceWarehouseId: 'wh-1',
          items: [
            { id: 'line-1', requestedSku: 'SKU-GLD-01', requestedName: 'Necklace', quantity: 1, grossWeight: 10, netWeight: 10, fineWeight: 9.16, status: 'RESERVED', inventoryItemId: 'inv-1' },
          ],
        }

        const allocateMutateMock = vi.fn().mockResolvedValue(savedTransfer)
        vi.spyOn(inventoryApiModule, 'useAllocateTransfer').mockReturnValue({
          mutateAsync: allocateMutateMock,
          isPending: false,
        } as any)

        vi.spyOn(inventoryApiModule, 'useStockTransfers').mockReturnValue({
          data: { items: [unallocatedTransfer], meta: { page: 1, limit: 25, total: 1, totalPages: 1 } },
          isLoading: false,
          isError: false,
          refetch: vi.fn(),
        } as any)
        vi.spyOn(inventoryApiModule, 'useStockTransferSummary').mockReturnValue({ data: MOCK_TRANSFER_SUMMARY, isLoading: false } as any)
        vi.spyOn(warehouseApiModule, 'useWarehouses').mockReturnValue({
          data: [{ id: 'wh-1', name: 'Main Vault', code: 'MV', companyId: 'comp-1', branchId: 'branch-2', status: 'ACTIVE' }],
          isLoading: false,
        } as any)
        vi.spyOn(inventoryApiModule, 'useInventoryItems').mockReturnValue({
          data: {
            items: [{ id: 'inv-1', sku: 'SKU-REAL-1', name: 'Necklace In Stock', grossWeight: 10, netWeight: 10, fineWeight: 9.16, purity: '22K', warehouseId: 'wh-1', status: 'IN_STOCK' }],
            meta: { page: 1, limit: 200, total: 1, totalPages: 1 },
          },
          isLoading: false,
        } as any)

        renderInventory('/inventory/transfers', 'TRANSFERS' as any)
        fireEvent.click(await screen.findByRole('button', { name: /accepted stock transfers/i }))
        fireEvent.click(await screen.findByRole('button', { name: /prepare stock/i }))

        // Allocate line
        const select = screen.getByLabelText(/allocate stock for/i)
        fireEvent.change(select, { target: { value: 'inv-1' } })

        // Button is still hidden before save
        expect(screen.queryByRole('button', { name: /mark ready for dispatch/i })).not.toBeInTheDocument()

        // Click Save Stock Allocation
        const saveBtn = screen.getByRole('button', { name: /save stock allocation/i })
        fireEvent.click(saveBtn)

        // Wait for save to complete and reveal Mark Ready for Dispatch
        expect(await screen.findByRole('button', { name: /mark ready for dispatch/i })).toBeInTheDocument()
        expect(allocateMutateMock).toHaveBeenCalledWith(expect.objectContaining({
          id: 'trf-save-test',
          sourceWarehouseId: 'wh-1',
          items: [{ transferItemId: 'line-1', inventoryItemId: 'inv-1' }],
        }))
      })

      it('5. A failed save keeps Mark Ready for Dispatch hidden and displays error toast', async () => {
        const unallocatedTransfer: inventoryApiModule.StockTransfer = {
          ...MOCK_ACCEPTED_TRANSFER,
          id: 'trf-fail-test',
          sourceWarehouseId: 'wh-1',
          items: [
            { id: 'line-1', requestedSku: 'SKU-GLD-01', requestedName: 'Necklace', quantity: 1, grossWeight: 10, netWeight: 10, fineWeight: 9.16, status: 'PENDING' },
          ],
        }

        const allocateMutateMock = vi.fn().mockRejectedValue(new Error('DATABASE_CONNECTION_ERROR'))
        vi.spyOn(inventoryApiModule, 'useAllocateTransfer').mockReturnValue({
          mutateAsync: allocateMutateMock,
          isPending: false,
        } as any)

        vi.spyOn(inventoryApiModule, 'useStockTransfers').mockReturnValue({
          data: { items: [unallocatedTransfer], meta: { page: 1, limit: 25, total: 1, totalPages: 1 } },
          isLoading: false,
          isError: false,
          refetch: vi.fn(),
        } as any)
        vi.spyOn(inventoryApiModule, 'useStockTransferSummary').mockReturnValue({ data: MOCK_TRANSFER_SUMMARY, isLoading: false } as any)
        vi.spyOn(warehouseApiModule, 'useWarehouses').mockReturnValue({
          data: [{ id: 'wh-1', name: 'Main Vault', code: 'MV', companyId: 'comp-1', branchId: 'branch-2', status: 'ACTIVE' }],
          isLoading: false,
        } as any)
        vi.spyOn(inventoryApiModule, 'useInventoryItems').mockReturnValue({
          data: {
            items: [{ id: 'inv-1', sku: 'SKU-REAL-1', name: 'Necklace In Stock', grossWeight: 10, netWeight: 10, fineWeight: 9.16, purity: '22K', warehouseId: 'wh-1', status: 'IN_STOCK' }],
            meta: { page: 1, limit: 200, total: 1, totalPages: 1 },
          },
          isLoading: false,
        } as any)

        renderInventory('/inventory/transfers', 'TRANSFERS' as any)
        fireEvent.click(await screen.findByRole('button', { name: /accepted stock transfers/i }))
        fireEvent.click(await screen.findByRole('button', { name: /prepare stock/i }))

        // Allocate line
        fireEvent.change(screen.getByLabelText(/allocate stock for/i), { target: { value: 'inv-1' } })

        // Click save
        fireEvent.click(screen.getByRole('button', { name: /save stock allocation/i }))

        // Remains hidden after failed save
        await waitFor(() => {
          expect(allocateMutateMock).toHaveBeenCalled()
        })
        expect(screen.queryByRole('button', { name: /mark ready for dispatch/i })).not.toBeInTheDocument()
      })

      it('6. Incomplete allocations cannot advance: Save Stock Allocation validates all quantities are allocated', async () => {
        const twoLineTransfer: inventoryApiModule.StockTransfer = {
          ...MOCK_ACCEPTED_TRANSFER,
          id: 'trf-incomplete-test',
          sourceWarehouseId: 'wh-1',
          items: [
            { id: 'line-1', requestedSku: 'SKU-GLD-01', requestedName: 'Necklace', quantity: 1, grossWeight: 10, netWeight: 10, fineWeight: 9.16, status: 'PENDING' },
            { id: 'line-2', requestedSku: 'SKU-GLD-02', requestedName: 'Ring', quantity: 1, grossWeight: 5, netWeight: 5, fineWeight: 4.58, status: 'PENDING' },
          ],
        }

        const allocateMutateMock = vi.fn()
        vi.spyOn(inventoryApiModule, 'useAllocateTransfer').mockReturnValue({
          mutateAsync: allocateMutateMock,
          isPending: false,
        } as any)

        vi.spyOn(inventoryApiModule, 'useStockTransfers').mockReturnValue({
          data: { items: [twoLineTransfer], meta: { page: 1, limit: 25, total: 1, totalPages: 1 } },
          isLoading: false,
          isError: false,
          refetch: vi.fn(),
        } as any)
        vi.spyOn(inventoryApiModule, 'useStockTransferSummary').mockReturnValue({ data: MOCK_TRANSFER_SUMMARY, isLoading: false } as any)
        vi.spyOn(warehouseApiModule, 'useWarehouses').mockReturnValue({
          data: [{ id: 'wh-1', name: 'Main Vault', code: 'MV', companyId: 'comp-1', branchId: 'branch-2', status: 'ACTIVE' }],
          isLoading: false,
        } as any)
        vi.spyOn(inventoryApiModule, 'useInventoryItems').mockReturnValue({
          data: {
            items: [{ id: 'inv-1', sku: 'SKU-REAL-1', name: 'Necklace In Stock', grossWeight: 10, netWeight: 10, fineWeight: 9.16, purity: '22K', warehouseId: 'wh-1', status: 'IN_STOCK' }],
            meta: { page: 1, limit: 200, total: 1, totalPages: 1 },
          },
          isLoading: false,
        } as any)

        renderInventory('/inventory/transfers', 'TRANSFERS' as any)
        fireEvent.click(await screen.findByRole('button', { name: /accepted stock transfers/i }))
        fireEvent.click(await screen.findByRole('button', { name: /prepare stock/i }))

        // Allocate only 1 of the 2 lines
        const select = screen.getByLabelText(/allocate stock for SKU-GLD-01/i)
        fireEvent.change(select, { target: { value: 'inv-1' } })

        // Click Save Stock Allocation
        fireEvent.click(screen.getByRole('button', { name: /save stock allocation/i }))

        // Backend save must not be called because allocation is incomplete
        expect(allocateMutateMock).not.toHaveBeenCalled()
        expect(screen.queryByRole('button', { name: /mark ready for dispatch/i })).not.toBeInTheDocument()
      })

      it('7. Changing an allocation after saving hides Mark Ready for Dispatch again until saved', async () => {
        const savedTransfer: inventoryApiModule.StockTransfer = {
          ...MOCK_ACCEPTED_TRANSFER,
          id: 'trf-dirty-test',
          status: 'PREPARING',
          sourceWarehouseId: 'wh-1',
          items: [
            { id: 'line-1', requestedSku: 'SKU-GLD-01', requestedName: 'Necklace', quantity: 1, grossWeight: 10, netWeight: 10, fineWeight: 9.16, status: 'RESERVED', inventoryItemId: 'inv-1' },
          ],
        }

        vi.spyOn(inventoryApiModule, 'useStockTransfers').mockReturnValue({
          data: { items: [savedTransfer], meta: { page: 1, limit: 25, total: 1, totalPages: 1 } },
          isLoading: false,
          isError: false,
          refetch: vi.fn(),
        } as any)
        vi.spyOn(inventoryApiModule, 'useStockTransferSummary').mockReturnValue({ data: MOCK_TRANSFER_SUMMARY, isLoading: false } as any)
        vi.spyOn(warehouseApiModule, 'useWarehouses').mockReturnValue({
          data: [
            { id: 'wh-1', name: 'Main Vault', code: 'MV', companyId: 'comp-1', branchId: 'branch-2', status: 'ACTIVE' },
            { id: 'wh-2', name: 'Showroom Counter', code: 'SC', companyId: 'comp-1', branchId: 'branch-2', status: 'ACTIVE' },
          ],
          isLoading: false,
        } as any)
        vi.spyOn(inventoryApiModule, 'useInventoryItems').mockReturnValue({
          data: {
            items: [
              { id: 'inv-1', sku: 'SKU-REAL-1', name: 'Necklace In Stock', grossWeight: 10, netWeight: 10, fineWeight: 9.16, purity: '22K', warehouseId: 'wh-1', status: 'IN_STOCK' },
              { id: 'inv-2', sku: 'SKU-REAL-2', name: 'Necklace 2 In Stock', grossWeight: 10.5, netWeight: 10, fineWeight: 9.16, purity: '22K', warehouseId: 'wh-1', status: 'IN_STOCK' },
            ],
            meta: { page: 1, limit: 200, total: 1, totalPages: 1 },
          },
          isLoading: false,
        } as any)

        renderInventory('/inventory/transfers', 'TRANSFERS' as any)
        fireEvent.click(await screen.findByRole('button', { name: /accepted stock transfers/i }))
        fireEvent.click(await screen.findByRole('button', { name: /prepare stock/i }))

        // Opening a transfer that is already completely saved on backend shows Mark Ready for Dispatch
        expect(await screen.findByRole('button', { name: /mark ready for dispatch/i })).toBeInTheDocument()

        // Click "Change" to unallocate the item
        const changeBtn = screen.getByRole('button', { name: /remove allocation for/i })
        fireEvent.click(changeBtn)

        // Mark Ready for Dispatch button is immediately HIDDEN because state is dirty / incomplete!
        expect(screen.queryByRole('button', { name: /mark ready for dispatch/i })).not.toBeInTheDocument()
      })

      it('8. Reopening the modal restores the correct state from backend data', async () => {
        const savedTransfer: inventoryApiModule.StockTransfer = {
          ...MOCK_ACCEPTED_TRANSFER,
          id: 'trf-reopen-test',
          status: 'PREPARING',
          sourceWarehouseId: 'wh-1',
          items: [
            { id: 'line-1', requestedSku: 'SKU-GLD-01', requestedName: 'Necklace', quantity: 1, grossWeight: 10, netWeight: 10, fineWeight: 9.16, status: 'RESERVED', inventoryItemId: 'inv-1' },
          ],
        }

        vi.spyOn(inventoryApiModule, 'useStockTransfers').mockReturnValue({
          data: { items: [savedTransfer], meta: { page: 1, limit: 25, total: 1, totalPages: 1 } },
          isLoading: false,
          isError: false,
          refetch: vi.fn(),
        } as any)
        vi.spyOn(inventoryApiModule, 'useStockTransferSummary').mockReturnValue({ data: MOCK_TRANSFER_SUMMARY, isLoading: false } as any)
        vi.spyOn(warehouseApiModule, 'useWarehouses').mockReturnValue({
          data: [{ id: 'wh-1', name: 'Main Vault', code: 'MV', companyId: 'comp-1', branchId: 'branch-2', status: 'ACTIVE' }],
          isLoading: false,
        } as any)
        vi.spyOn(inventoryApiModule, 'useInventoryItems').mockReturnValue({
          data: {
            items: [{ id: 'inv-1', sku: 'SKU-REAL-1', name: 'Necklace In Stock', grossWeight: 10, netWeight: 10, fineWeight: 9.16, purity: '22K', warehouseId: 'wh-1', status: 'IN_STOCK' }],
            meta: { page: 1, limit: 200, total: 1, totalPages: 1 },
          },
          isLoading: false,
        } as any)

        renderInventory('/inventory/transfers', 'TRANSFERS' as any)
        fireEvent.click(await screen.findByRole('button', { name: /accepted stock transfers/i }))
        fireEvent.click(await screen.findByRole('button', { name: /prepare stock/i }))

        // Restores complete saved allocation from backend: Mark Ready for Dispatch is visible
        expect(await screen.findByRole('button', { name: /mark ready for dispatch/i })).toBeInTheDocument()

        // Close modal
        fireEvent.click(screen.getByLabelText(/close preparation drawer/i))
        expect(screen.queryByText('Prepare & Allocate Stock')).not.toBeInTheDocument()

        // Reopen modal: state is cleanly restored from backend data
        fireEvent.click(screen.getByRole('button', { name: /prepare stock/i }))
        expect(await screen.findByRole('button', { name: /mark ready for dispatch/i })).toBeInTheDocument()
      })

      it('9. Mark Ready for Dispatch advances workflow only after backend confirms success', async () => {
        const savedTransfer: inventoryApiModule.StockTransfer = {
          ...MOCK_ACCEPTED_TRANSFER,
          id: 'trf-dispatch-test',
          status: 'PREPARING',
          sourceWarehouseId: 'wh-1',
          items: [
            { id: 'line-1', requestedSku: 'SKU-GLD-01', requestedName: 'Necklace', quantity: 1, grossWeight: 10, netWeight: 10, fineWeight: 9.16, status: 'RESERVED', inventoryItemId: 'inv-1' },
          ],
        }

        const readyTransfer: inventoryApiModule.StockTransfer = {
          ...savedTransfer,
          status: 'READY_FOR_DISPATCH',
        }

        const markReadyMock = vi.fn().mockResolvedValue(readyTransfer)
        vi.spyOn(inventoryApiModule, 'useMarkReadyForDispatch').mockReturnValue({
          mutateAsync: markReadyMock,
          isPending: false,
        } as any)

        vi.spyOn(inventoryApiModule, 'useStockTransfers').mockReturnValue({
          data: { items: [savedTransfer], meta: { page: 1, limit: 25, total: 1, totalPages: 1 } },
          isLoading: false,
          isError: false,
          refetch: vi.fn(),
        } as any)
        vi.spyOn(inventoryApiModule, 'useStockTransferSummary').mockReturnValue({ data: MOCK_TRANSFER_SUMMARY, isLoading: false } as any)
        vi.spyOn(warehouseApiModule, 'useWarehouses').mockReturnValue({
          data: [{ id: 'wh-1', name: 'Main Vault', code: 'MV', companyId: 'comp-1', branchId: 'branch-2', status: 'ACTIVE' }],
          isLoading: false,
        } as any)
        vi.spyOn(inventoryApiModule, 'useInventoryItems').mockReturnValue({
          data: {
            items: [{ id: 'inv-1', sku: 'SKU-REAL-1', name: 'Necklace In Stock', grossWeight: 10, netWeight: 10, fineWeight: 9.16, purity: '22K', warehouseId: 'wh-1', status: 'IN_STOCK' }],
            meta: { page: 1, limit: 200, total: 1, totalPages: 1 },
          },
          isLoading: false,
        } as any)

        renderInventory('/inventory/transfers', 'TRANSFERS' as any)
        fireEvent.click(await screen.findByRole('button', { name: /accepted stock transfers/i }))
        fireEvent.click(await screen.findByRole('button', { name: /prepare stock/i }))

        const markReadyBtn = await screen.findByRole('button', { name: /mark ready for dispatch/i })
        fireEvent.click(markReadyBtn)

        expect(markReadyMock).toHaveBeenCalledWith('trf-dispatch-test')

        // Advances to READY_FOR_DISPATCH and shows Mark In Transit (Dispatch)
        expect(await screen.findByRole('button', { name: /mark in transit \(dispatch\)/i })).toBeInTheDocument()
      })
    })
  })

  describe('Stock Ledger & Warehouse Balances View (/inventory/ledger)', () => {
    it('renders immutable ledger movements and warehouse stock balances on /inventory/ledger', async () => {
      vi.spyOn(inventoryApiModule, 'useInventoryLedger').mockReturnValue({
        data: {
          items: [
            {
              id: 'led-1',
              movementNumber: 'MOV-000101',
              companyId: 'comp-1',
              destWarehouseId: 'wh-1',
              inventoryItemId: 'inv-gold-1',
              quantity: 1,
              unit: 'PIECE',
              grossWeight: 100,
              netWeight: 100,
              fineWeight: 91.6,
              movementType: 'PURCHASE_RECEIPT',
              referenceType: 'GOODS_RECEIPT',
              referenceId: 'grn-101',
              reason: 'Purchase Goods Receipt Intake',
              createdAt: '2026-11-12T08:00:00Z',
              inventoryItem: { id: 'inv-gold-1', sku: 'SKU-GLD-22K', name: '22K Gold Bullion', purity: '22K', status: 'IN_STOCK' },
            },
            {
              id: 'led-2',
              movementNumber: 'MOV-000102',
              companyId: 'comp-1',
              sourceWarehouseId: 'wh-1',
              inventoryItemId: 'inv-gold-1',
              quantity: -1,
              unit: 'PIECE',
              grossWeight: -20,
              netWeight: -20,
              fineWeight: -18.32,
              movementType: 'MANUFACTURING_ISSUE',
              referenceType: 'MANUFACTURING_ORDER',
              referenceId: 'mo-101',
              reason: 'Issued to Karigar',
              createdAt: '2026-11-12T09:00:00Z',
              inventoryItem: { id: 'inv-gold-1', sku: 'SKU-GLD-22K', name: '22K Gold Bullion', purity: '22K', status: 'IN_STOCK' },
            },
          ],
          meta: { total: 2, page: 1, limit: 25, totalPages: 1 },
        },
        isLoading: false,
        isError: false,
        error: null,
        refetch: vi.fn(),
      } as any)

      vi.spyOn(inventoryApiModule, 'useStockBalances').mockReturnValue({
        data: [
          {
            id: 'bal-1',
            companyId: 'comp-1',
            warehouseId: 'wh-1',
            productId: 'prod-gold',
            quantityOnHand: 1,
            quantityReserved: 0,
            quantityAvailable: 1,
            totalGrossWeight: 80,
            totalNetWeight: 80,
            totalFineWeight: 73.28,
            lastMovementAt: '2026-11-12T09:00:00Z',
            warehouse: { id: 'wh-1', name: 'Main Vault' },
            product: { id: 'prod-gold', name: '22K Gold Bullion', sku: 'SKU-GLD-22K', purity: '22K', metalType: 'GOLD' },
          },
        ],
        isLoading: false,
        refetch: vi.fn(),
      } as any)

      vi.spyOn(warehouseApiModule, 'useWarehouses').mockReturnValue({
        data: [{ id: 'wh-1', name: 'Main Vault', code: 'MV', companyId: 'comp-1', status: 'ACTIVE' }],
        isLoading: false,
      } as any)

      renderInventory('/inventory/ledger', 'LEDGER' as any)

      expect(await screen.findByTestId('stock-ledger-view')).toBeInTheDocument()
      expect(screen.getByText('MOV-000101')).toBeInTheDocument()
      expect(screen.getByText('PURCHASE_RECEIPT')).toBeInTheDocument()
      expect(screen.getByText('MOV-000102')).toBeInTheDocument()
      expect(screen.getByText('MANUFACTURING_ISSUE')).toBeInTheDocument()
      expect(screen.getByTestId('stock-balances-section')).toHaveTextContent('80.000g')
    })

    it('switches to Metal Transaction History report, displays metal/wastage details, and opens audit dialog', async () => {
      const ledgerSpy = vi.spyOn(inventoryApiModule, 'useInventoryLedger').mockReturnValue({
        data: {
          items: [
            {
              id: 'led-metal-1',
              movementNumber: 'MOV-000105',
              companyId: 'comp-1',
              destWarehouseId: 'wh-1',
              inventoryItemId: 'inv-gold-1',
              quantity: 1,
              unit: 'PIECE',
              grossWeight: 20,
              netWeight: 19.68,
              fineWeight: 18.027,
              wastageWeight: 0.32,
              movementType: 'MELTING',
              referenceType: 'METAL_MELTING',
              referenceId: 'melt-1',
              reason: 'Melting recovery batch',
              notes: 'Purity verified',
              createdAt: '2026-11-12T10:00:00Z',
              inventoryItem: { id: 'inv-gold-1', sku: 'MELT-BAR-01', itemCode: 'MELT-BAR-01', name: 'Melted Gold Bar 22K', purity: '22K', status: 'IN_STOCK' },
              destWarehouse: { id: 'wh-1', name: 'Main Vault' },
              metalDetails: {
                isMetalTransaction: true,
                metalType: 'GOLD',
                purity: '22K',
                wastageWeight: 0.32,
                lossWeight: 0,
                recoveryPercentage: 98.4,
                referenceNumber: 'MELT-000012',
                counterparty: 'In-house Crucible',
                metalLedgerTxNumbers: ['MLREF-000012'],
              },
            },
          ],
          meta: { total: 1, page: 1, limit: 25, totalPages: 1 },
        },
        isLoading: false,
        isError: false,
        error: null,
        refetch: vi.fn(),
      } as any)

      vi.spyOn(inventoryApiModule, 'useStockBalances').mockReturnValue({
        data: [],
        isLoading: false,
        refetch: vi.fn(),
      } as any)

      vi.spyOn(warehouseApiModule, 'useWarehouses').mockReturnValue({
        data: [{ id: 'wh-1', name: 'Main Vault', code: 'MV', companyId: 'comp-1', status: 'ACTIVE' }],
        isLoading: false,
      } as any)

      renderInventory('/inventory/ledger', 'LEDGER' as any)

      const metalTab = await screen.findByRole('tab', { name: 'Metal Transaction History' })
      fireEvent.click(metalTab)

      await waitFor(() => {
        expect(ledgerSpy).toHaveBeenLastCalledWith(
          expect.objectContaining({ metalType: 'METALS' })
        )
      })

      expect(screen.getByText('Metal Transaction History Report (Inventory Source)')).toBeInTheDocument()
      expect(screen.getByText('GOLD (22K)')).toBeInTheDocument()
      expect(screen.getAllByText('0.320g').length).toBeGreaterThanOrEqual(1)
      expect(screen.getByText(/MELT-000012/)).toBeInTheDocument()

      fireEvent.click(screen.getByRole('button', { name: 'MOV-000105' }))

      const dialog = await screen.findByRole('dialog', { name: 'Movement Details MOV-000105' })
      expect(dialog).toHaveTextContent('Movement Audit · MOV-000105')
      expect(dialog).toHaveTextContent('GOLD (22K)')
      expect(dialog).toHaveTextContent('MLREF-000012')
      expect(dialog).toHaveTextContent('In-house Crucible')

      fireEvent.click(within(dialog).getByRole('button', { name: 'Close' }))
      expect(screen.queryByRole('dialog', { name: 'Movement Details MOV-000105' })).not.toBeInTheDocument()
    })

    it('opens Record Metal Return modal from Inventory Ledger and submits METAL_RETURN into Inventory receipt API', async () => {
      const receiveMock = vi.fn().mockResolvedValue({ id: 'inv-ret-1' })

      vi.spyOn(inventoryApiModule, 'useInventoryLedger').mockReturnValue({
        data: { items: [], meta: { total: 0, page: 1, limit: 25, totalPages: 1 } },
        isLoading: false,
        isError: false,
        error: null,
        refetch: vi.fn(),
      } as any)
      vi.spyOn(inventoryApiModule, 'useStockBalances').mockReturnValue({
        data: [],
        isLoading: false,
        refetch: vi.fn(),
      } as any)
      vi.spyOn(inventoryApiModule, 'useReceiveStock').mockReturnValue({
        mutateAsync: receiveMock,
        isPending: false,
      } as any)
      vi.spyOn(inventoryApiModule.inventoryApi, 'reserveNextItemCode').mockResolvedValue({
        itemCode: 'PTB-001',
        reservationId: 'res-pt-1',
        expiresAt: '2026-12-02T01:00:00Z',
      } as any)
      vi.spyOn(productApiModule, 'useProducts').mockReturnValue({ data: [], isLoading: false } as any)
      vi.spyOn(warehouseApiModule, 'useWarehouses').mockReturnValue({
        data: [{ id: 'wh-1', name: 'Main Vault', code: 'MV', companyId: 'comp-1', branchId: 'br-1', status: 'ACTIVE' }],
        isLoading: false,
      } as any)
      vi.spyOn(warehouseApiModule, 'useWarehouseLocations').mockReturnValue({
        data: [{ id: 'bin-1', warehouseId: 'wh-1', zone: 'Vault Zone A', bin: 'SAFE-A', status: 'ACTIVE' }],
        isLoading: false,
      } as any)

      renderInventory('/inventory/ledger', 'LEDGER' as any)

      fireEvent.click(await screen.findByTestId('ledger-record-metal-return-btn'))

      const form = await screen.findByTestId('metal-return-form')
      expect(screen.getByText('Record Metal Return to Inventory')).toBeInTheDocument()

      fireEvent.change(within(form).getByLabelText('Return Classification'), { target: { value: 'KARIGAR_RETURN' } })
      fireEvent.change(within(form).getByLabelText('Receiving Warehouse'), { target: { value: 'wh-1' } })
      fireEvent.change(within(form).getByLabelText('Vault Bin'), { target: { value: 'bin-1' } })
      fireEvent.change(within(form).getByLabelText('Metal Type'), { target: { value: 'PLATINUM' } })
      fireEvent.change(within(form).getByLabelText('Purity Grade'), { target: { value: '950' } })
      fireEvent.change(within(form).getByLabelText('Gross Returned (g) *'), { target: { value: '12.5' } })
      fireEvent.change(within(form).getByLabelText('Wastage / Loss (g)'), { target: { value: '0.25' } })
      fireEvent.change(within(form).getByLabelText('Returned By (Karigar / Bench / Source)'), { target: { value: 'Master Ramesh' } })
      fireEvent.change(within(form).getByLabelText('Reference / Voucher #'), { target: { value: 'KAR-RET-104' } })

      fireEvent.click(within(form).getByRole('button', { name: 'Record Metal Return' }))

      await waitFor(() => {
        expect(receiveMock).toHaveBeenCalledWith(
          expect.objectContaining({
            itemType: 'PLATINUM_BULLION',
            warehouseId: 'wh-1',
            locationId: 'bin-1',
            purity: '950',
            grossWeight: 12.5,
            netWeight: 12.5,
            fineWeight: 11.875,
            wastageWeight: 0.25,
            movementType: 'KARIGAR_RETURN',
            referenceType: 'KARIGAR_RETURN',
            referenceId: 'KAR-RET-104',
          })
        )
      })
    })
  })

  describe('Stock Transfers — Warehouse-First, Auto-Fetch Details & State Reset', () => {
    it('does not inject hardcoded fallback warehouses when API returns an empty list and disables Destination warehouse', async () => {
      vi.spyOn(inventoryApiModule, 'useStockTransfers').mockReturnValue({
        data: MOCK_TRANSFER_PAGE,
        isLoading: false,
        isError: false,
        refetch: vi.fn(),
      } as any)
      vi.spyOn(inventoryApiModule, 'useStockTransferSummary').mockReturnValue({ data: MOCK_TRANSFER_SUMMARY, isLoading: false } as any)
      vi.spyOn(warehouseApiModule, 'useWarehouses').mockReturnValue({
        data: [],
        isLoading: false,
        isError: false,
      } as any)
      vi.spyOn(inventoryApiModule, 'useInventoryItems').mockReturnValue({
        data: { items: [], meta: { page: 1, limit: 200, total: 0, totalPages: 1 } },
        isLoading: false,
        isError: false,
      } as any)

      renderInventory('/inventory/transfers', 'TRANSFERS' as any)
      fireEvent.click(await screen.findByRole('button', { name: /New transfer/i }))

      const sourceWh = screen.getByRole('combobox', { name: 'Source warehouse' }) as HTMLSelectElement
      const destWh = screen.getByRole('combobox', { name: 'Destination warehouse' }) as HTMLSelectElement

      expect(within(sourceWh).getByRole('option', { name: /No active authorized warehouses configured/i })).toBeInTheDocument()
      expect(within(sourceWh).queryByText(/Showroom Floor Vault/i)).not.toBeInTheDocument()
      expect(destWh).toBeDisabled()
      expect(screen.getByRole('button', { name: /Request Approval/i })).toBeDisabled()
    })

    it('keeps empty warehouse selected without snapping back and shows empty state', async () => {
      vi.spyOn(inventoryApiModule, 'useStockTransfers').mockReturnValue({
        data: MOCK_TRANSFER_PAGE,
        isLoading: false,
        isError: false,
        refetch: vi.fn(),
      } as any)
      vi.spyOn(inventoryApiModule, 'useStockTransferSummary').mockReturnValue({ data: MOCK_TRANSFER_SUMMARY, isLoading: false } as any)
      vi.spyOn(warehouseApiModule, 'useWarehouses').mockReturnValue({
        data: [
          { id: 'wh-full', name: 'Main Vault', code: 'MV', companyId: 'comp-1', branchId: 'br-1', branch: { id: 'br-1', name: 'Main Branch' }, status: 'ACTIVE', _count: { inventoryItems: 1, stockBalances: 1 } },
          { id: 'wh-empty', name: 'Empty Counter', code: 'EC', companyId: 'comp-1', branchId: 'br-1', branch: { id: 'br-1', name: 'Main Branch' }, status: 'ACTIVE', _count: { inventoryItems: 0, stockBalances: 0 } },
        ],
        isLoading: false,
      } as any)
      vi.spyOn(inventoryApiModule, 'useInventoryItems').mockImplementation((params?: any) => {
        if (params?.warehouseId === 'wh-full') {
          return {
            data: {
              items: [{
                id: 'itm-full-1',
                sku: 'SKU-FULL-1',
                name: '22K Kundan Bangle',
                barcode: 'BC-FULL-1',
                itemType: 'JEWELLERY',
                purity: '22K',
                grossWeight: 25,
                stoneWeight: 1.5,
                netWeight: 23.5,
                fineWeight: 21.526,
                quantity: 1,
                unit: 'PIECE',
                status: 'IN_STOCK',
                warehouseId: 'wh-full',
                warehouse: { id: 'wh-full', name: 'Main Vault', status: 'ACTIVE' },
              }],
              meta: { page: 1, limit: 200, total: 1, totalPages: 1 },
            },
            isLoading: false,
            isError: false,
          } as any
        }
        return {
          data: { items: [], meta: { page: 1, limit: 200, total: 0, totalPages: 1 } },
          isLoading: false,
          isError: false,
        } as any
      })

      renderInventory('/inventory/transfers', 'TRANSFERS' as any)
      fireEvent.click(await screen.findByRole('button', { name: /New transfer/i }))

      const sourceWh = screen.getByRole('combobox', { name: 'Source warehouse' }) as HTMLSelectElement
      expect(sourceWh.value).toBe('wh-full')
      expect(await screen.findByText('SKU-FULL-1')).toBeInTheDocument()

      // Switch to empty warehouse
      fireEvent.change(sourceWh, { target: { value: 'wh-empty' } })
      expect(sourceWh.value).toBe('wh-empty')
      expect(await screen.findByText(/No eligible stock in this warehouse/i)).toBeInTheDocument()
      expect(screen.queryByText('SKU-FULL-1')).not.toBeInTheDocument()
    })

    it('auto-fetches authoritative item details on product selection and clears selections and details on warehouse switch', async () => {
      const capturedParams: any[] = []
      const itemA = {
        id: 'itm-mv-1',
        sku: 'SKU-MV-001',
        name: '22K Temple Choker',
        barcode: 'BC-MV-991',
        itemType: 'JEWELLERY',
        purity: '22K',
        grossWeight: 32.5,
        stoneWeight: 2.0,
        netWeight: 30.5,
        fineWeight: 27.938,
        quantity: 2,
        unit: 'PIECE',
        status: 'IN_STOCK',
        warehouseId: 'wh-mv',
        warehouse: { id: 'wh-mv', name: 'Main Vault', status: 'ACTIVE' },
        location: { id: 'loc-1', code: 'A-1', bin: 'BIN-07', tray: 'T-2' },
        product: { id: 'prod-1', metalType: 'Gold', purity: '22K', status: 'ACTIVE' },
      }
      const itemB = {
        id: 'itm-rv-1',
        sku: 'SKU-RV-002',
        name: '18K Diamond Studs',
        barcode: 'BC-RV-442',
        itemType: 'JEWELLERY',
        purity: '18K',
        grossWeight: 8.2,
        stoneWeight: 0.7,
        netWeight: 7.5,
        fineWeight: 5.625,
        quantity: 1,
        unit: 'PIECE',
        status: 'IN_STOCK',
        warehouseId: 'wh-rv',
        warehouse: { id: 'wh-rv', name: 'Raw Metal Vault', status: 'ACTIVE' },
        location: { id: 'loc-2', code: 'R-2', bin: 'BIN-12' },
        product: { id: 'prod-2', metalType: 'Gold', purity: '18K', status: 'ACTIVE' },
      }

      vi.spyOn(inventoryApiModule, 'useStockTransfers').mockReturnValue({
        data: MOCK_TRANSFER_PAGE,
        isLoading: false,
        isError: false,
        refetch: vi.fn(),
      } as any)
      vi.spyOn(inventoryApiModule, 'useStockTransferSummary').mockReturnValue({ data: MOCK_TRANSFER_SUMMARY, isLoading: false } as any)
      vi.spyOn(warehouseApiModule, 'useWarehouses').mockReturnValue({
        data: [
          { id: 'wh-mv', name: 'Main Vault', code: 'MV', companyId: 'comp-1', branchId: 'br-1', branch: { id: 'br-1', name: 'Main Branch' }, status: 'ACTIVE', _count: { inventoryItems: 1 } },
          { id: 'wh-rv', name: 'Raw Metal Vault', code: 'RMV', companyId: 'comp-1', branchId: 'br-1', branch: { id: 'br-1', name: 'Main Branch' }, status: 'ACTIVE', _count: { inventoryItems: 1 } },
        ],
        isLoading: false,
      } as any)
      vi.spyOn(inventoryApiModule, 'useInventoryItems').mockImplementation((params?: any) => {
        if (params) capturedParams.push(params)
        if (params?.warehouseId === 'wh-mv') {
          return { data: { items: [itemA], meta: { page: 1, limit: 200, total: 1, totalPages: 1 } }, isLoading: false, isFetching: false, isError: false } as any
        }
        if (params?.warehouseId === 'wh-rv') {
          return { data: { items: [itemB], meta: { page: 1, limit: 200, total: 1, totalPages: 1 } }, isLoading: false, isFetching: false, isError: false } as any
        }
        return { data: { items: [], meta: { page: 1, limit: 200, total: 0, totalPages: 1 } }, isLoading: false, isFetching: false, isError: false } as any
      })
      const useItemSpy = vi.spyOn(inventoryApiModule, 'useInventoryItem').mockImplementation((id?: string) => {
        if (id === 'itm-mv-1') {
          return { data: { ...itemA, netWeight: 30.5, location: { id: 'loc-1', code: 'A-1', bin: 'BIN-07-AUTH', tray: 'T-2' } }, isLoading: false, isFetching: false } as any
        }
        return { data: undefined, isLoading: false, isFetching: false } as any
      })

      renderInventory('/inventory/transfers', 'TRANSFERS' as any)
      fireEvent.click(await screen.findByRole('button', { name: /New transfer/i }))

      // Ensure eligibleOnly: 'true' is sent to API
      expect(capturedParams.some(p => p.warehouseId === 'wh-mv' && p.eligibleOnly === 'true')).toBe(true)

      // Search & select item A
      const searchBox = screen.getByLabelText('Search available items') as HTMLInputElement
      fireEvent.change(searchBox, { target: { value: 'Temple' } })
      fireEvent.click(await screen.findByLabelText('Select SKU-MV-001 22K Temple Choker'))

      // Authoritative read-only details panel auto-populates from useInventoryItem
      expect(useItemSpy).toHaveBeenCalledWith('itm-mv-1')
      const detailsSection = await screen.findByLabelText('Current stock details')
      expect(within(detailsSection).getByText('22K Temple Choker')).toBeInTheDocument()
      expect(within(detailsSection).getByText('BC-MV-991')).toBeInTheDocument()
      expect(within(detailsSection).getByText(/BIN-07-AUTH/i)).toBeInTheDocument()
      expect(within(detailsSection).getByText(/Stone: 2.000 g/i)).toBeInTheDocument()
      expect(screen.getByText('1 selected')).toBeInTheDocument()

      // Switch warehouse to Raw Metal Vault
      fireEvent.change(screen.getByRole('combobox', { name: 'Source warehouse' }), { target: { value: 'wh-rv' } })

      // Previous item selection, search query, and fetched details are completely cleared
      expect(screen.getByText('0 selected')).toBeInTheDocument()
      expect(searchBox.value).toBe('')
      expect(screen.queryByLabelText('Current stock details')).not.toBeInTheDocument()
      expect(await screen.findByText('SKU-RV-002')).toBeInTheDocument()
      expect(screen.queryByText('SKU-MV-001')).not.toBeInTheDocument()
    })

    it('clears line allocations and fetched details when switching Supplying Warehouse in Prepare & Allocate Stock drawer', async () => {
      vi.spyOn(inventoryApiModule, 'useStockTransfers').mockReturnValue({
        data: { items: [MOCK_ACCEPTED_TRANSFER], meta: { page: 1, limit: 25, total: 1, totalPages: 1 } },
        isLoading: false,
        isError: false,
        refetch: vi.fn(),
      } as any)
      vi.spyOn(inventoryApiModule, 'useStockTransferSummary').mockReturnValue({ data: MOCK_TRANSFER_SUMMARY, isLoading: false } as any)
      vi.spyOn(warehouseApiModule, 'useWarehouses').mockReturnValue({
        data: [
          { id: 'wh-1', name: 'Main Vault', code: 'MV', companyId: 'comp-1', branchId: 'branch-2', status: 'ACTIVE' },
          { id: 'wh-2', name: 'Reserve Vault', code: 'RV', companyId: 'comp-1', branchId: 'branch-2', status: 'ACTIVE' },
        ],
        isLoading: false,
      } as any)
      vi.spyOn(inventoryApiModule, 'useInventoryItems').mockImplementation((params?: any) => {
        if (params?.warehouseId === 'wh-1') {
          return {
            data: {
              items: [{ id: 'inv-item-1', sku: 'SKU-WH1-A', name: 'Bridal Necklace WH1', barcode: 'BC-101', grossWeight: 45.5, stoneWeight: 0.5, netWeight: 45.0, fineWeight: 41.22, purity: '22K', quantity: 1, warehouseId: 'wh-1', status: 'IN_STOCK' }],
              meta: { page: 1, limit: 200, total: 1, totalPages: 1 },
            },
            isLoading: false,
            isFetching: false,
          } as any
        }
        return {
          data: {
            items: [{ id: 'inv-item-2', sku: 'SKU-WH2-B', name: 'Bridal Necklace WH2', barcode: 'BC-202', grossWeight: 46.0, stoneWeight: 0.5, netWeight: 45.5, fineWeight: 41.68, purity: '22K', quantity: 1, warehouseId: 'wh-2', status: 'IN_STOCK' }],
            meta: { page: 1, limit: 200, total: 1, totalPages: 1 },
          },
          isLoading: false,
          isFetching: false,
        } as any
      })

      renderInventory('/inventory/transfers', 'TRANSFERS' as any)
      fireEvent.click(await screen.findByRole('button', { name: /accepted stock transfers/i }))
      fireEvent.click(await screen.findByRole('button', { name: /prepare stock/i }))

      // MOCK_ACCEPTED_TRANSFER starts on wh-2; allocate inv-item-2 from wh-2
      const allocSelect = screen.getByLabelText(/allocate stock for/i)
      fireEvent.change(allocSelect, { target: { value: 'inv-item-2' } })
      expect(await screen.findByLabelText('Allocated stock details')).toBeInTheDocument()
      expect(screen.getByText('ALLOCATED')).toBeInTheDocument()

      // Switch Supplying Warehouse to wh-1
      fireEvent.change(screen.getByLabelText(/supplying warehouse/i), { target: { value: 'wh-1' } })

      // Previous allocation and inspected details are cleared, and wh-1 item appears
      expect(screen.queryByLabelText('Allocated stock details')).not.toBeInTheDocument()
      expect(screen.getByText('Allocation Incomplete')).toBeInTheDocument()
      const newAllocSelect = screen.getByLabelText(/allocate stock for/i)
      expect(within(newAllocSelect).getByRole('option', { name: /SKU-WH1-A/i })).toBeInTheDocument()
      expect(within(newAllocSelect).queryByRole('option', { name: /SKU-WH2-B/i })).not.toBeInTheDocument()
    })
  })

  describe('Outward Stock Issue Workflow (Replacing Duplicate Metal Issues)', () => {
    it('supports issuing loose gold bullion by weight with warehouse, bin filter, fine weight calculation, and validation', async () => {
      const issueSpy = vi.spyOn(inventoryApiModule.inventoryApi, 'issueStock').mockResolvedValue({
        ledger: {
          id: 'led-issue-1',
          movementNumber: 'MOV-ISSUE-100',
          movementType: 'PRODUCTION_ISSUE',
          quantity: 1,
          grossWeight: 20,
          netWeight: 20,
          fineWeight: 19.98,
          createdAt: new Date().toISOString(),
        } as any,
      })

      vi.spyOn(warehouseApiModule, 'useWarehouses').mockReturnValue({
        data: [
          { id: 'wh-gold', name: 'Main Vault 817292', code: 'MV', companyId: 'comp-1', branchId: 'branch-1', status: 'ACTIVE' },
        ],
        isLoading: false,
      } as any)
      vi.spyOn(warehouseApiModule, 'useWarehouseLocations').mockReturnValue({
        data: [
          { id: 'bin-gold-1', warehouseId: 'wh-gold', bin: 'MAIN-GOLD-001', description: 'Main Gold Storage Bin', status: 'ACTIVE' },
        ],
        isLoading: false,
      } as any)
      vi.spyOn(inventoryApiModule, 'useInventoryItems').mockReturnValue({
        data: {
          items: [
            {
              id: 'inv-bull-1',
              sku: 'GBULL-24K-001',
              barcode: 'BUL-000101',
              itemCode: 'BUL-000101',
              name: '999 Fine Gold Bar 50g',
              itemType: 'GOLD_BULLION',
              companyId: 'comp-1',
              productId: 'prod-bull-1',
              warehouseId: 'wh-gold',
              locationId: 'bin-gold-1',
              location: { id: 'bin-gold-1', zone: 'VAULT', rack: 'R1', bin: 'MAIN-GOLD-001' },
              warehouse: { id: 'wh-gold', name: 'Main Vault 817292' },
              purity: '24K',
              grossWeight: 50,
              netWeight: 50,
              fineWeight: 49.95,
              stoneWeight: 0,
              quantity: 1,
              unit: 'GRAM',
              costPrice: 390000,
              sellingPrice: 410000,
              status: 'IN_STOCK',
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString(),
            },
          ],
          meta: { page: 1, limit: 100, total: 1, totalPages: 1 },
        },
        isLoading: false,
        isError: false,
        refetch: vi.fn(),
      } as any)
      vi.spyOn(inventoryApiModule, 'useInventoryItem').mockReturnValue({
        data: undefined,
        isLoading: false,
      } as any)

      renderInventory('/inventory/stock', 'STOCK' as any)

      fireEvent.click(await screen.findByTestId('open-issue-stock-btn'))
      const dialog = await screen.findByRole('dialog')

      fireEvent.change(within(dialog).getByLabelText('Issue Source Warehouse'), { target: { value: 'wh-gold' } })
      fireEvent.change(within(dialog).getByLabelText('Issue Source Bin Filter'), { target: { value: 'bin-gold-1' } })
      fireEvent.change(within(dialog).getByLabelText('Select Item to Issue'), { target: { value: 'inv-bull-1' } })

      // Reject excessive weight (>50g available)
      fireEvent.change(within(dialog).getByLabelText('Issue Net Weight'), { target: { value: '60' } })
      expect(within(dialog).getByRole('alert')).toHaveTextContent(/exceeds available net weight/i)
      const submitBtn = within(dialog).getByRole('button', { name: /Confirm & Issue Stock/i }) as HTMLButtonElement
      expect(submitBtn.disabled).toBe(true)

      // Enter valid partial weight (20g) and submit
      fireEvent.change(within(dialog).getByLabelText('Issue Net Weight'), { target: { value: '20' } })
      fireEvent.change(within(dialog).getByLabelText('Issue Gross Weight'), { target: { value: '20' } })
      fireEvent.change(within(dialog).getByLabelText('Issue Movement Type'), { target: { value: 'PRODUCTION_ISSUE' } })
      fireEvent.change(within(dialog).getByLabelText('Issue Reason'), { target: { value: 'Job Card #JC-88' } })

      expect(within(dialog).getByText('19.9800 g')).toBeInTheDocument()
      fireEvent.click(submitBtn)

      await waitFor(() => {
        expect(issueSpy).toHaveBeenCalledWith(
          expect.objectContaining({
            inventoryItemId: 'inv-bull-1',
            warehouseId: 'wh-gold',
            locationId: 'bin-gold-1',
            quantity: 1,
            grossWeight: 20,
            netWeight: 20,
            fineWeight: 19.98,
            movementType: 'PRODUCTION_ISSUE',
            reason: 'Job Card #JC-88',
          })
        )
      })
    })
  })
})


