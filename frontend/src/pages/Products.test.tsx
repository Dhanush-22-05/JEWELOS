import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { Products } from './Products'
import { productApi, type Product } from '@/api/productApi'

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: false },
  },
})

function renderWithClient(ui: React.ReactElement) {
  return render(<QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>)
}

const mockProducts: Product[] = [
  {
    id: 'prod-1',
    sku: 'SKU-GOLD-101',
    name: '22K Gold Antique Necklace',
    categoryId: 'cat-necklaces',
    category: { id: 'cat-necklaces', name: 'Necklaces' },
    metalType: 'GOLD',
    purity: '22K',
    grossWeight: 24.5,
    netWeight: 23.8,
    stoneWeight: 0.7,
    makingCharge: 450,
    makingChargeType: 'PER_GRAM',
    sellingPrice: 185000,
    costPrice: 150000,
    hsnCode: '7113',
    taxRate: 3.0,
    status: 'ACTIVE',
    metadata: {
      articleType: 'Necklace',
      metalColor: 'Yellow',
    },
  },
  {
    id: 'prod-2',
    sku: 'SKU-SILV-202',
    name: '925 Sterling Silver Bangle',
    categoryId: 'cat-bangles',
    category: { id: 'cat-bangles', name: 'Bangles' },
    metalType: 'SILVER',
    purity: '925',
    grossWeight: 15.0,
    netWeight: 15.0,
    stoneWeight: 0,
    makingCharge: 150,
    makingChargeType: 'PER_GRAM',
    sellingPrice: 4500,
    costPrice: 3200,
    hsnCode: '7113',
    taxRate: 3.0,
    status: 'INACTIVE',
    metadata: {
      articleType: 'Bangles',
      metalColor: 'White',
    },
  },
]

const mockLooseProducts: Product[] = [
  {
    id: 'mat-1',
    sku: 'GBULL-99901',
    name: '24K 999 Fine Gold Bullion Bar 100g',
    productType: 'GOLD_BULLION',
    metalType: 'GOLD',
    purity: '24K (999 Fine)',
    grossWeight: 0,
    netWeight: 0,
    costPrice: 7400,
    sellingPrice: 7650,
    unit: 'Gram (g)',
    hsnCode: '7108',
    status: 'ACTIVE',
  },
  {
    id: 'mat-2',
    sku: 'DIA-1002',
    name: 'Round Brilliant Natural Loose Diamond 1.00ct',
    productType: 'DIAMOND',
    metalType: 'DIAMOND',
    diamondClarity: 'VVS1',
    diamondColor: 'F',
    diamondCut: 'EXCELLENT',
    diamondShape: 'ROUND',
    diamondCarat: 1.0,
    costPrice: 185000,
    sellingPrice: 235000,
    unit: 'Carat (ct)',
    hsnCode: '7102',
    status: 'ACTIVE',
  },
]

afterEach(() => {
  cleanup()
  queryClient.clear()
  vi.clearAllMocks()
})

describe('Products Page Component', () => {
  it('renders both + Add Ready-Made and + Add Loose Product Master buttons', async () => {
    vi.spyOn(productApi, 'getProducts').mockResolvedValueOnce({
      items: mockProducts,
      meta: { page: 1, limit: 25, total: 2, totalPages: 1 },
    })

    renderWithClient(<Products />)

    expect(screen.getAllByText(/Product Masters/i).length).toBeGreaterThan(0)
    expect(screen.getByRole('button', { name: /\+ Add Ready-Made Product Master/i })).toBeTruthy()
    expect(screen.getByRole('button', { name: /\+ Add Loose Product Master/i })).toBeTruthy()
    expect(screen.getByRole('button', { name: /Inward Finished Stock/i })).toBeTruthy()

    // Wait for mock data
    await waitFor(() => {
      expect(screen.getByText('SKU-GOLD-101')).toBeTruthy()
      expect(screen.getByText('22K Gold Antique Necklace')).toBeTruthy()
    })
  })

  it('opens dedicated Ready-Made Product Master form with all sections', async () => {
    vi.spyOn(productApi, 'getProducts').mockResolvedValue({
      items: [],
      meta: { page: 1, limit: 25, total: 0, totalPages: 1 },
    })

    renderWithClient(<Products />)

    fireEvent.click(screen.getByRole('button', { name: /\+ Add Ready-Made Product Master/i }))

    expect(await screen.findByText('Add Ready-Made Product Master')).toBeTruthy()
    expect(screen.getByText('A. Product Information')).toBeTruthy()
    expect(screen.getByText('B. Metal Specifications')).toBeTruthy()
    expect(screen.getByText('C. Stone and Diamond Specifications')).toBeTruthy()
    expect(screen.getByText('D. Pricing')).toBeTruthy()
    expect(screen.getByRole('button', { name: /Save Ready-Made Product Master/i })).toBeTruthy()

    // Test cancel closes modal
    fireEvent.click(screen.getByRole('button', { name: /Cancel/i }))
    await waitFor(() => {
      expect(screen.queryByText('Add Ready-Made Product Master')).toBeNull()
    })
  })

  it('opens dedicated Loose Product Master form with material type selector and conditional fields', async () => {
    vi.spyOn(productApi, 'getProducts').mockResolvedValue({
      items: [],
      meta: { page: 1, limit: 25, total: 0, totalPages: 1 },
    })

    renderWithClient(<Products />)

    fireEvent.click(screen.getByRole('button', { name: /\+ Add Loose Product Master/i }))

    expect(await screen.findByText('Add Loose Product Master')).toBeTruthy()
    expect(screen.getByText(/Select Loose Material Type/i)).toBeTruthy()
    expect(screen.getByText('Loose Gold Bullion')).toBeTruthy()
    expect(screen.getByText('Loose Silver Bullion')).toBeTruthy()
    expect(screen.getByText('Loose Platinum Bullion')).toBeTruthy()
    expect(screen.getByText('Loose Diamonds')).toBeTruthy()
    expect(screen.getByText('Loose Gemstones')).toBeTruthy()

    // Switch to Loose Diamonds
    fireEvent.click(screen.getByText('Loose Diamonds'))
    expect(await screen.findByText(/C\. Loose Diamond Specifications/i)).toBeTruthy()

    // Switch to Loose Gemstones
    fireEvent.click(screen.getByText('Loose Gemstones'))
    expect(await screen.findByText(/D\. Loose Gemstone Specifications/i)).toBeTruthy()

    // Cancel modal
    fireEvent.click(screen.getByRole('button', { name: /Cancel/i }))
    await waitFor(() => {
      expect(screen.queryByText('Add Loose Product Master')).toBeNull()
    })
  })

  it('switches to Material Masters tab and displays loose product catalogue', async () => {
    vi.spyOn(productApi, 'getProducts').mockImplementation(async (params) => {
      if (params?.masterType === 'MATERIAL') {
        return {
          items: mockLooseProducts,
          meta: { page: 1, limit: 25, total: 2, totalPages: 1 },
        }
      }
      return {
        items: mockProducts,
        meta: { page: 1, limit: 25, total: 2, totalPages: 1 },
      }
    })

    renderWithClient(<Products />)

    // Switch section to Material Masters
    const materialTab = screen.getByRole('button', { name: /Material Masters/i })
    fireEvent.click(materialTab)

    await waitFor(() => {
      expect(screen.getByText('GBULL-99901')).toBeTruthy()
      expect(screen.getByText('DIA-1002')).toBeTruthy()
    })
  })

  it('wraps table in StickyTableContainer with horizontal scrollbar', async () => {
    vi.spyOn(productApi, 'getProducts').mockResolvedValueOnce({
      items: mockProducts,
      meta: { page: 1, limit: 25, total: 2, totalPages: 1 },
    })

    renderWithClient(<Products />)

    const tableRegion = await screen.findByTestId('products-table-region')
    expect(tableRegion).toBeInTheDocument()

    const scrollContainer = tableRegion.querySelector('.sticky-table-scroll') as HTMLDivElement
    expect(scrollContainer).toBeInTheDocument()

    const table = tableRegion.querySelector('table')
    expect(table).toBeInTheDocument()
    expect(table?.style.width).toBe('max-content')
  })

  it('renders clean Metal & Purity in Product Master table without raw BESPOKE_METADATA JSON', async () => {
    const productsWithContamination: Product[] = [
      {
        id: 'prod-contam-1',
        sku: 'SKU-GOLD-CONTAM',
        name: '22K Antique Royal Choker',
        categoryId: 'cat-necklaces',
        category: { id: 'cat-necklaces', name: 'Necklaces' },
        metalType: 'GOLD',
        purity: '22K (916) <-- BESPOKE_METADATA: {"designDescription":"Handcrafted antique","customerRequirements":"Rush order"}',
        description: 'Antique choker design <-- BESPOKE_METADATA: {"notes":"confidential"}',
        grossWeight: 35.0,
        netWeight: 34.2,
        stoneWeight: 0.8,
        sellingPrice: 245000,
        costPrice: 210000,
        status: 'ACTIVE',
      },
    ]

    vi.spyOn(productApi, 'getProducts').mockResolvedValueOnce({
      items: productsWithContamination,
      meta: { page: 1, limit: 25, total: 1, totalPages: 1 },
    })

    renderWithClient(<Products />)

    expect(await screen.findByText('SKU-GOLD-CONTAM')).toBeInTheDocument()
    expect(screen.getByText('22K (916)')).toBeInTheDocument()
    expect(screen.getByText('GOLD')).toBeInTheDocument()
    expect(screen.getByText('Antique choker design')).toBeInTheDocument()

    // Ensure raw BESPOKE_METADATA or JSON strings are NEVER displayed in table
    expect(screen.queryByText(/BESPOKE_METADATA/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/\{"designDescription"/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/<--/i)).not.toBeInTheDocument()
  })
})
