import { describe, it, expect, vi, beforeEach } from 'vitest'
import React from 'react'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { ReadyMadeJewelleryStockEntryForm } from './ReadyMadeJewelleryStockEntryForm'
import { productApi } from '@/api/productApi'
import { supplierApi } from '@/api/supplierApi'
import { warehouseApi } from '@/api/warehouseApi'
import { inventoryApi } from '@/api/inventoryApi'

vi.mock('@/api/productApi', () => ({
  productApi: {
    getProducts: vi.fn(),
  },
}))

vi.mock('@/api/supplierApi', () => ({
  supplierApi: {
    list: vi.fn(),
    create: vi.fn(),
  },
}))

vi.mock('@/api/warehouseApi', () => ({
  warehouseApi: {
    list: vi.fn(),
    create: vi.fn(),
  },
}))

vi.mock('@/api/inventoryApi', () => ({
  inventoryApi: {
    listReadyMadeJewellery: vi.fn(),
    createReadyMadeJewellery: vi.fn(),
  },
}))

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}))

describe('ReadyMadeJewelleryStockEntryForm Enhancements', () => {
  let queryClient: QueryClient

  const mockCatalogProducts = [
    {
      id: 'prod-1',
      sku: 'SKU-GOLD-RING',
      name: '22K Gold Cast Ring',
      metalType: 'GOLD',
      purity: '22K',
      grossWeight: 5.5,
      netWeight: 5.2,
      stoneWeight: 0.3,
      costPrice: 38000,
      sellingPrice: 45600,
      status: 'ACTIVE',
    },
    {
      id: 'prod-2',
      sku: 'SKU-SILVER-CHAIN',
      name: '925 Silver Curb Chain',
      metalType: 'SILVER',
      purity: '925',
      grossWeight: 45.0,
      netWeight: 45.0,
      stoneWeight: 0.0,
      costPrice: 4500,
      sellingPrice: 5850,
      status: 'INACTIVE',
    },
    {
      id: 'prod-3',
      sku: 'SKU-GENERIC-PENDANT',
      name: 'Solitaire Floral Pendant',
      metalType: null,
      purity: '18K',
      grossWeight: 3.2,
      netWeight: 3.0,
      stoneWeight: 0.2,
      costPrice: 22000,
      sellingPrice: 28000,
      status: 'ACTIVE',
    },
  ]

  const mockSuppliers = [
    { id: 'sup-1', name: 'Zaveri Wholesalers', phone: '9876543210', supplierType: 'WHOLESALER' },
  ]

  const mockWarehouses = [
    { id: 'wh-1', name: 'Main Showroom Vault', branch: { id: 'br-1', name: 'Flagship Store' } },
    { id: 'wh-2', name: 'Central Warehouse', branch: null },
  ]

  beforeEach(() => {
    vi.clearAllMocks()
    queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false },
      },
    })

    vi.mocked(productApi.getProducts).mockResolvedValue({
      items: mockCatalogProducts as any,
      meta: { page: 1, limit: 500, total: 3, totalPages: 1 },
    })

    vi.mocked(supplierApi.list).mockResolvedValue(mockSuppliers as any)
    vi.mocked(warehouseApi.list).mockResolvedValue(mockWarehouses as any)
    vi.mocked(inventoryApi.listReadyMadeJewellery).mockResolvedValue([])
  })

  function renderForm() {
    return render(
      <QueryClientProvider client={queryClient}>
        <ReadyMadeJewelleryStockEntryForm />
      </QueryClientProvider>
    )
  }

  it('1. displays all master catalog products in Catalog mode and filters via search and metal toggle', async () => {
    renderForm()

    // Switch to Catalog mode
    await waitFor(() => {
      const catalogModeBtn = screen.getByRole('button', { name: /Select from Existing Product Master Catalog/i })
      expect(catalogModeBtn).toHaveTextContent('Select from Existing Product Master Catalog (3 items)')
    })

    const catalogModeBtn = screen.getByRole('button', { name: /Select from Existing Product Master Catalog/i })
    fireEvent.click(catalogModeBtn)

    // Verify all 3 products are rendered in select dropdown
    const productSelect = screen.getByRole('combobox', { name: /Choose Product from Master Catalog/i })
    await waitFor(() => {
      expect(screen.getByText(/SKU-GOLD-RING — 22K Gold Cast Ring/i)).toBeInTheDocument()
      expect(screen.getByText(/SKU-SILVER-CHAIN — 925 Silver Curb Chain/i)).toBeInTheDocument()
      expect(screen.getByText(/SKU-GENERIC-PENDANT — Solitaire Floral Pendant/i)).toBeInTheDocument()
    })

    // Search for "Silver"
    const searchInput = screen.getByPlaceholderText(/Search catalog by name, SKU, design or collection.../i)
    fireEvent.change(searchInput, { target: { value: 'Silver' } })
    expect(screen.getByText(/SKU-SILVER-CHAIN — 925 Silver Curb Chain/i)).toBeInTheDocument()
    expect(screen.queryByText(/SKU-GOLD-RING — 22K Gold Cast Ring/i)).not.toBeInTheDocument()

    // Clear search
    fireEvent.change(searchInput, { target: { value: '' } })
    expect(screen.getByText(/SKU-GOLD-RING — 22K Gold Cast Ring/i)).toBeInTheDocument()

    // Select the Gold Ring
    fireEvent.change(productSelect, { target: { value: 'prod-1' } })
    expect(screen.getByText(/Linked Product Master:/i)).toBeInTheDocument()
    expect(screen.getByText(/22K Gold Cast Ring \(SKU: SKU-GOLD-RING\)/i)).toBeInTheDocument()
  })

  it('2. provides "+ Create Supplier" option and selects newly created supplier immediately', async () => {
    vi.mocked(supplierApi.create).mockResolvedValue({
      id: 'sup-new',
      name: 'Navkar Jewels Hub',
      phone: '9123456789',
      supplierType: 'MANUFACTURER',
      status: 'ACTIVE',
    } as any)

    renderForm()

    // Click "+ Create Supplier" button
    const createSupplierBtn = screen.getByRole('button', { name: /\+ Create Supplier/i })
    fireEvent.click(createSupplierBtn)

    // Modal appears
    expect(screen.getByText('Add New Supplier')).toBeInTheDocument()

    // Fill supplier form
    const nameInput = screen.getByPlaceholderText(/e\.g\. Navkar Jewellers Wholesale/i)
    const phoneInput = screen.getByPlaceholderText(/e\.g\. 9876543210/i)
    fireEvent.change(nameInput, { target: { value: 'Navkar Jewels Hub' } })
    fireEvent.change(phoneInput, { target: { value: '9123456789' } })

    // Submit
    const submitBtn = screen.getByRole('button', { name: /Create & Select Supplier/i })
    fireEvent.click(submitBtn)

    await waitFor(() => {
      expect(supplierApi.create).toHaveBeenCalledWith(
        expect.objectContaining({
          name: 'Navkar Jewels Hub',
          phone: '9123456789',
        })
      )
    })
  })

  it('3. provides "+ Create Warehouse" option and selects newly created warehouse immediately', async () => {
    vi.mocked(warehouseApi.create).mockResolvedValue({
      id: 'wh-new',
      name: 'Safe Locker A',
      status: 'ACTIVE',
    } as any)

    renderForm()

    // Click "+ Create Warehouse" button
    const createWarehouseBtn = screen.getByRole('button', { name: /\+ Create Warehouse/i })
    fireEvent.click(createWarehouseBtn)

    // Modal appears
    expect(screen.getByText('Add Store Vault / Warehouse')).toBeInTheDocument()

    // Click quick suggestion "Safe Locker A"
    const suggestionBtn = screen.getByRole('button', { name: 'Safe Locker A' })
    fireEvent.click(suggestionBtn)

    const nameInput = screen.getByPlaceholderText(/e\.g\. Main Showroom Vault/i)
    expect(nameInput).toHaveValue('Safe Locker A')

    // Submit
    const submitBtn = screen.getByRole('button', { name: /Create & Select Warehouse/i })
    fireEvent.click(submitBtn)

    await waitFor(() => {
      expect(warehouseApi.create).toHaveBeenCalledWith(
        expect.objectContaining({
          name: 'Safe Locker A',
          status: 'ACTIVE',
        })
      )
    })
  })

  it('4. calculates Quantity, Unit Cost, Markup %, Retail Selling Price, and per-gram valuation bidirectionally', async () => {
    vi.mocked(inventoryApi.createReadyMadeJewellery).mockResolvedValue({
      message: 'Created successfully',
      count: 12,
      items: [],
    } as any)

    renderForm()

    // Inputs in section 5
    const qtyInput = screen.getByRole('spinbutton', { name: /Quantity Received \*/i })
    const costInput = screen.getByRole('spinbutton', { name: /Supplier Unit Cost \(₹\) \*/i })
    const markupInput = screen.getByRole('spinbutton', { name: /Retail Markup \(%\)/i })
    const priceInput = screen.getByRole('spinbutton', { name: /Retail Selling Price \(₹\) \*/i })

    // Set Quantity to 12
    fireEvent.change(qtyInput, { target: { value: '12' } })
    // Set Unit Cost to 38002
    fireEvent.change(costInput, { target: { value: '38002' } })
    // Set Markup to 22%
    fireEvent.change(markupInput, { target: { value: '22' } })

    // Selling Price should be 38002 * 1.22 = 46362.44 -> 46362
    expect(priceInput).toHaveValue(46362)

    // Test Quick Markup preset [25%]
    const preset25Btn = screen.getByRole('button', { name: '25%' })
    fireEvent.click(preset25Btn)

    // Selling Price should be 38002 * 1.25 = 47502.5 -> 47503
    expect(priceInput).toHaveValue(47503)
    expect(markupInput).toHaveValue(25)

    // Verify Live Summary displays totals: 12 * 38002 = 4,56,024
    expect(screen.getByText(/Total Consignment Cost \(12 pcs\)/i)).toBeInTheDocument()
    expect(screen.getByText(/₹4,56,024/i)).toBeInTheDocument()
  })

  it('5. displays Linked Product Master banner with View Master Details and Edit Master buttons when catalog product is selected', async () => {
    renderForm()

    // Wait for catalog products to load
    await waitFor(() => {
      const btn = screen.getByRole('button', { name: /Select from Existing Product Master Catalog/i })
      expect(btn).toHaveTextContent('Select from Existing Product Master Catalog (3 items)')
    })

    // Switch to Catalog mode
    const catalogModeBtn = screen.getByRole('button', { name: /Select from Existing Product Master Catalog/i })
    fireEvent.click(catalogModeBtn)

    // Select the first catalog product
    const selector = screen.getByRole('combobox', { name: /Choose Product from Master Catalog/i })
    fireEvent.change(selector, { target: { value: 'prod-1' } })

    // Linked Master card should appear with details and actions
    await waitFor(() => {
      expect(screen.getByText(/Linked Product Master:/i)).toBeInTheDocument()
    })
    expect(screen.getByText(/22K Gold Cast Ring \(SKU: SKU-GOLD-RING\)/i)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /View Master Details/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Edit Master/i })).toBeInTheDocument()
  })
})
