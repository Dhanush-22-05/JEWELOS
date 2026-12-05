import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  GenerateTagModal,
  detectItemMaterial,
  formatMaterialPurity,
} from './GenerateTagModal'

const mockInventoryItems = [
  {
    id: 'inv-gold-1',
    itemCode: 'BAR-CODE-MELT-000002',
    name: 'Molten GOLD Bar (24K)',
    sku: 'BAR-SKU-000002',
    purity: '24K',
    grossWeight: 19.0,
    sellingPrice: 0,
    status: 'IN_STOCK',
    itemType: 'GOLD_BULLION',
    branch: { name: 'Main Branch' },
  },
  {
    id: 'inv-gold-2',
    itemCode: 'BAR-CODE-MELT-000001',
    name: 'Molten GOLD Bar (24K)',
    sku: 'BAR-SKU-000001',
    purity: '24K',
    grossWeight: 0.001,
    sellingPrice: 0,
    status: 'IN_STOCK',
    itemType: 'GOLD_BULLION',
    branch: { name: 'Main Branch' },
  },
  {
    id: 'inv-silver-1',
    itemCode: 'M-CODE-MRCP-000002',
    name: 'SILVER Bullion Bar (999)',
    sku: 'M-SKU-000002',
    purity: '999',
    grossWeight: 8383.0,
    sellingPrice: 0,
    status: 'IN_STOCK',
    itemType: 'SILVER_BULLION',
    branch: { name: 'Main Branch' },
  },
  {
    id: 'inv-plat-1',
    itemCode: 'PLT-BAND-001',
    name: 'Platinum Wedding Band (Pt 950)',
    sku: 'PLT-SKU-001',
    purity: '950',
    grossWeight: 5.5,
    sellingPrice: 42000,
    status: 'IN_STOCK',
    itemType: 'JEWELLERY',
    product: { metalType: 'PLATINUM' },
    branch: { name: 'Main Branch' },
  },
  {
    id: 'inv-dia-1',
    itemCode: 'DIA-SOL-001',
    name: '1.05ct Round Brilliant Diamond Solitaire',
    sku: 'DIA-SKU-001',
    purity: 'VVS1',
    grossWeight: 3.2,
    sellingPrice: 125000,
    status: 'IN_STOCK',
    itemType: 'DIAMOND',
    branch: { name: 'Main Branch' },
  },
]

vi.mock('@/api/inventoryApi', () => ({
  useInventoryItems: () => ({
    data: { items: mockInventoryItems, total: 5 },
    isLoading: false,
  }),
}))

vi.mock('@/api/tagApi', () => ({
  useGenerateTag: () => ({
    mutateAsync: vi.fn(),
    isPending: false,
  }),
  useGenerateTagsBatch: () => ({
    mutateAsync: vi.fn(),
    isPending: false,
  }),
}))

describe('GenerateTagModal Material Filtering Suite', () => {
  let queryClient: QueryClient

  beforeEach(() => {
    queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    })
  })

  afterEach(() => {
    cleanup()
    vi.clearAllMocks()
  })

  it('detectItemMaterial accurately categorizes Gold, Silver, Platinum, and Diamond items', () => {
    expect(detectItemMaterial(mockInventoryItems[0])).toBe('GOLD')
    expect(detectItemMaterial(mockInventoryItems[1])).toBe('GOLD')
    expect(detectItemMaterial(mockInventoryItems[2])).toBe('SILVER')
    expect(detectItemMaterial(mockInventoryItems[3])).toBe('PLATINUM')
    expect(detectItemMaterial(mockInventoryItems[4])).toBe('DIAMOND')
  })

  it('formatMaterialPurity displays correct metal and avoids defaulting Silver to Gold', () => {
    expect(formatMaterialPurity(mockInventoryItems[0])).toBe('Gold 24K')
    expect(formatMaterialPurity(mockInventoryItems[2])).toBe('Silver 999')
    expect(formatMaterialPurity(mockInventoryItems[3])).toBe('Platinum 950')
    expect(formatMaterialPurity(mockInventoryItems[4])).toBe('Diamond VVS1')
  })

  it('renders material filter dropdown and quick pill buttons with accurate counts', () => {
    render(
      <QueryClientProvider client={queryClient}>
        <GenerateTagModal onClose={vi.fn()} onSuccess={vi.fn()} />
      </QueryClientProvider>
    )

    // Check modal title
    expect(screen.getByText('Generate Jewellery Tag')).toBeTruthy()

    // Check Dropdown
    const dropdown = screen.getByTestId('material-filter-dropdown') as HTMLSelectElement
    expect(dropdown).toBeTruthy()
    expect(screen.getByText(/All Materials \(5\)/i)).toBeTruthy()
    expect(screen.getByText(/Gold \(2\)/i)).toBeTruthy()
    expect(screen.getByText(/Silver \(1\)/i)).toBeTruthy()
    expect(screen.getByText(/Platinum \(1\)/i)).toBeTruthy()
    expect(screen.getByText(/Diamond \(1\)/i)).toBeTruthy()

    // Check Quick Tabs
    expect(screen.getByTestId('material-tab-all')).toBeTruthy()
    expect(screen.getByTestId('material-tab-gold')).toBeTruthy()
    expect(screen.getByTestId('material-tab-silver')).toBeTruthy()
    expect(screen.getByTestId('material-tab-platinum')).toBeTruthy()
    expect(screen.getByTestId('material-tab-diamond')).toBeTruthy()

    // Table shows all 5 items initially
    expect(screen.getByText('BAR-CODE-MELT-000002')).toBeTruthy()
    expect(screen.getByText('BAR-CODE-MELT-000001')).toBeTruthy()
    expect(screen.getByText('M-CODE-MRCP-000002')).toBeTruthy()
    expect(screen.getByText('PLT-BAND-001')).toBeTruthy()
    expect(screen.getByText('DIA-SOL-001')).toBeTruthy()
  })

  it('filters items when Gold pill or dropdown is selected', () => {
    render(
      <QueryClientProvider client={queryClient}>
        <GenerateTagModal onClose={vi.fn()} onSuccess={vi.fn()} />
      </QueryClientProvider>
    )

    // Click Gold pill
    fireEvent.click(screen.getByTestId('material-tab-gold'))

    // Gold items are present
    expect(screen.getByText('BAR-CODE-MELT-000002')).toBeTruthy()
    expect(screen.getByText('BAR-CODE-MELT-000001')).toBeTruthy()

    // Silver, Platinum, Diamond items are filtered out
    expect(screen.queryByText('M-CODE-MRCP-000002')).toBeNull()
    expect(screen.queryByText('PLT-BAND-001')).toBeNull()
    expect(screen.queryByText('DIA-SOL-001')).toBeNull()
    expect(screen.getByText(/Eligible Untagged Items \(2\)/i)).toBeTruthy()
  })

  it('filters items when Silver pill is selected and displays Silver 999 correctly', () => {
    render(
      <QueryClientProvider client={queryClient}>
        <GenerateTagModal onClose={vi.fn()} onSuccess={vi.fn()} />
      </QueryClientProvider>
    )

    // Click Silver pill
    fireEvent.click(screen.getByTestId('material-tab-silver'))

    // Only Silver item is present
    expect(screen.getByText('M-CODE-MRCP-000002')).toBeTruthy()
    expect(screen.getByText('SILVER Bullion Bar (999)')).toBeTruthy()
    expect(screen.getByText('Silver 999')).toBeTruthy()

    // Gold, Platinum, Diamond are filtered out
    expect(screen.queryByText('BAR-CODE-MELT-000002')).toBeNull()
    expect(screen.queryByText('PLT-BAND-001')).toBeNull()
    expect(screen.queryByText('DIA-SOL-001')).toBeNull()
  })

  it('filters items when Platinum or Diamond is selected from the dropdown', () => {
    render(
      <QueryClientProvider client={queryClient}>
        <GenerateTagModal onClose={vi.fn()} onSuccess={vi.fn()} />
      </QueryClientProvider>
    )

    const dropdown = screen.getByTestId('material-filter-dropdown')

    // Switch to Platinum
    fireEvent.change(dropdown, { target: { value: 'PLATINUM' } })
    expect(screen.getByText('PLT-BAND-001')).toBeTruthy()
    expect(screen.getByText('Platinum 950')).toBeTruthy()
    expect(screen.queryByText('BAR-CODE-MELT-000002')).toBeNull()

    // Switch to Diamond
    fireEvent.change(dropdown, { target: { value: 'DIAMOND' } })
    expect(screen.getByText('DIA-SOL-001')).toBeTruthy()
    expect(screen.getByText('Diamond VVS1')).toBeTruthy()
    expect(screen.queryByText('PLT-BAND-001')).toBeNull()
  })

  it('Select All operates on currently filtered items only', () => {
    render(
      <QueryClientProvider client={queryClient}>
        <GenerateTagModal onClose={vi.fn()} onSuccess={vi.fn()} />
      </QueryClientProvider>
    )

    // Filter to Gold (2 items)
    fireEvent.click(screen.getByTestId('material-tab-gold'))

    const selectAllBtn = screen.getByRole('button', { name: /Select All/i })
    fireEvent.click(selectAllBtn)

    // Footer shows 2 items selected and button updates to Generate 2 Tags
    expect(screen.getByText(/items selected/i)).toBeTruthy()
    expect(screen.getByRole('button', { name: /Generate 2 Tags/i })).toBeTruthy()

    // Button changed to Deselect All
    expect(screen.getByRole('button', { name: /Deselect All/i })).toBeTruthy()
  })
})
