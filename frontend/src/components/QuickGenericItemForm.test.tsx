import { describe, it, expect, vi, beforeEach } from 'vitest'
import React from 'react'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { QuickGenericItemForm } from './QuickGenericItemForm'
import { productApi } from '@/api/productApi'
import { supplierApi } from '@/api/supplierApi'
import { warehouseApi } from '@/api/warehouseApi'
import { inventoryApi } from '@/api/inventoryApi'
import { toast } from 'sonner'

vi.mock('@/api/productApi', () => ({
  productApi: {
    getProducts: vi.fn(),
  },
  useProducts: vi.fn(),
}))

vi.mock('@/api/supplierApi', () => ({
  supplierApi: {
    list: vi.fn(),
  },
  useSuppliers: vi.fn(),
}))

vi.mock('@/api/warehouseApi', () => ({
  warehouseApi: {
    list: vi.fn(),
  },
  useWarehouses: vi.fn(),
}))

vi.mock('@/api/inventoryApi', () => ({
  inventoryApi: {
    createGenericMaterial: vi.fn(),
    listGenericMaterials: vi.fn(),
  },
}))

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}))

import { useProducts } from '@/api/productApi'
import { useSuppliers } from '@/api/supplierApi'
import { useWarehouses } from '@/api/warehouseApi'

describe('QuickGenericItemForm Unit Tests', () => {
  let queryClient: QueryClient

  const mockSuppliers = [
    { id: 'sup-1', name: 'MMTC PAMP India', phone: '9876543210', status: 'ACTIVE' },
    { id: 'sup-2', name: 'Refinery Tools & Consumables Co', phone: '9123456780', status: 'ACTIVE' },
  ]

  const mockWarehouses = [
    { id: 'wh-1', name: 'Central Vault', code: 'CV-01' },
    { id: 'wh-2', name: 'Workshop Storage', code: 'WS-01' },
  ]

  const mockExistingMasters = [
    {
      id: 'prod-bull-1',
      sku: 'GBULL-100G-999',
      name: '999 Fine Gold Minted Bar 100g',
      productType: 'GOLD_BULLION',
      metalType: 'GOLD',
      purity: '24K (999 Fine)',
      brand: 'MMTC-PAMP',
      description: 'Investment grade bullion bar',
      status: 'ACTIVE',
    },
    {
      id: 'prod-raw-1',
      sku: 'SOLDER-MED-SILV',
      name: 'Medium Silver Solder Wire',
      productType: 'RAW_MATERIAL',
      description: '65% silver content workshop solder',
      brand: 'Cookson',
      status: 'ACTIVE',
    },
  ]

  beforeEach(() => {
    queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false },
      },
    })
    vi.clearAllMocks()

    vi.mocked(useSuppliers).mockReturnValue({
      data: mockSuppliers,
      isLoading: false,
    } as any)

    vi.mocked(useWarehouses).mockReturnValue({
      data: mockWarehouses,
      isLoading: false,
    } as any)

    vi.mocked(useProducts).mockReturnValue({
      data: mockExistingMasters,
      isLoading: false,
    } as any)
  })

  function renderForm(props = {}) {
    return render(
      <QueryClientProvider client={queryClient}>
        <QuickGenericItemForm {...props} />
      </QueryClientProvider>
    )
  }

  it('renders all 5 loose & raw material categories correctly', () => {
    renderForm()

    expect(screen.getByText('Gold Bullion')).toBeInTheDocument()
    expect(screen.getByText('Silver Bullion')).toBeInTheDocument()
    expect(screen.getByText('Platinum Bullion')).toBeInTheDocument()
    expect(screen.getByText('Raw Materials')).toBeInTheDocument()
    expect(screen.getByText('Consumables')).toBeInTheDocument()
  })

  it('calculates fine weight and total cost live for Gold Bullion', async () => {
    renderForm({ initialCategory: 'GOLD_BULLION' })

    // Enter material name
    const nameInput = screen.getByLabelText('Material Name')
    fireEvent.change(nameInput, { target: { value: '999 Gold Minted Bar 100g' } })

    // Enter gross weight = 100g
    const grossWeightInput = screen.getByLabelText('Gross Weight')
    fireEvent.change(grossWeightInput, { target: { value: '100' } })

    // Default purity is 24K (999 Fine) -> fine weight factor is 0.999 -> 99.900 g
    expect(screen.getByText('99.900 g')).toBeInTheDocument()
    expect(screen.getByText('Factor: 0.999')).toBeInTheDocument()

    // Enter purchase rate = 7200 / gram
    const rateInput = screen.getByLabelText('Purchase Rate')
    fireEvent.change(rateInput, { target: { value: '7200' } })

    // Subtotal: 100 * 7200 = ₹7,20,000.00
    // GST 3%: ₹21,600.00
    // Total landing cost: ₹7,41,600.00
    expect(screen.getByText(/7,20,000/)).toBeInTheDocument()
    expect(screen.getByText(/21,600/)).toBeInTheDocument()
    expect(screen.getByText(/7,41,600/)).toBeInTheDocument()
  })

  it('switches to Workshop Raw Materials and updates inputs to non-metal units', async () => {
    renderForm()

    // Click Workshop Raw Materials tab
    fireEvent.click(screen.getByText('Raw Materials'))

    // Should display workshop material type and quantity fields
    expect(screen.getByText('Material Classification Type')).toBeInTheDocument()
    expect(screen.getByText('Unit of Measurement')).toBeInTheDocument()
    expect(screen.getByText('Minimum Reorder Level')).toBeInTheDocument()

    // Consumables/tools GST default is 18%
    const gstSelect = screen.getByDisplayValue('18% (Standard Supplies / Consumables)')
    expect(gstSelect).toBeInTheDocument()
  })

  it('validates required fields and prevents submit with 0 weight', async () => {
    renderForm({ initialCategory: 'GOLD_BULLION' })

    // Submit without entering required name and weight
    const submitBtn = screen.getByRole('button', { name: /Inward Gold Bullion into Stock/i })
    const form = submitBtn.closest('form')!
    fireEvent.submit(form)

    expect(toast.error).toHaveBeenCalledWith('Material name is required.')
    expect(inventoryApi.createGenericMaterial).not.toHaveBeenCalled()
  })

  it('submits Gold Bullion successfully and displays generated sequential barcode', async () => {
    const mockSuccessResponse = {
      success: true,
      data: {
        item: {
          id: 'inv-item-1',
          barcode: 'BUL-000101',
          sku: 'GBULL-100G-999-BUL-000101',
          name: '999 Fine Gold Bar 100g',
          grossWeight: 100.0,
          fineWeight: 99.9,
          productType: 'GOLD_BULLION',
        },
        barcode: 'BUL-000101',
        material: {
          id: 'prod-1',
          sku: 'GBULL-100G-999',
          name: '999 Fine Gold Bar 100g',
        },
        totalCost: 741600,
        warehouseName: 'Central Vault',
      },
      message: 'Generic material stock inwarded and ledger balance updated successfully.',
    }

    vi.mocked(inventoryApi.createGenericMaterial).mockResolvedValue(mockSuccessResponse as any)

    renderForm({ initialCategory: 'GOLD_BULLION' })

    // Fill in required fields
    fireEvent.change(screen.getByLabelText('Material Name'), {
      target: { value: '999 Fine Gold Bar 100g' },
    })
    fireEvent.change(screen.getByLabelText('Gross Weight'), {
      target: { value: '100' },
    })
    fireEvent.change(screen.getByLabelText('Purchase Rate'), {
      target: { value: '7200' },
    })

    // Submit
    const submitBtn = screen.getByRole('button', { name: /Inward Gold Bullion into Stock/i })
    const form = submitBtn.closest('form')!
    fireEvent.submit(form)

    await waitFor(() => {
      expect(inventoryApi.createGenericMaterial).toHaveBeenCalledWith(
        expect.objectContaining({
          materialCategory: 'GOLD_BULLION',
          name: '999 Fine Gold Bar 100g',
          grossWeight: 100,
          fineWeight: 99.9,
          metalType: 'GOLD',
          taxRate: 3,
        })
      )
    })

    // Should display success receipt with sequential barcode BUL-000101
    expect(await screen.findByText('Material Stock Inwarded Successfully!')).toBeInTheDocument()
    expect(screen.getByText('BUL-000101')).toBeInTheDocument()
    expect(screen.getByText('Inward Another Item (Same Invoice)')).toBeInTheDocument()
    expect(screen.getByText('Print Lot Label')).toBeInTheDocument()
  })

  it('supports selecting existing material master catalogue item', async () => {
    renderForm({ initialCategory: 'GOLD_BULLION' })

    // Click "Select from Existing Master"
    fireEvent.click(screen.getByRole('button', { name: /Select from Existing Master/i }))

    expect(screen.getByText(/Select Existing Loose Gold Bullion Master/i)).toBeInTheDocument()

    // Select the existing master
    const select = screen.getByLabelText(/Select Existing Loose Gold Bullion Master/i)
    fireEvent.change(select, { target: { value: 'prod-bull-1' } })

    // Material Name and SKU should be pre-filled from master
    const nameInput = screen.getByLabelText('Material Name') as HTMLInputElement
    expect(nameInput.value).toBe('999 Fine Gold Minted Bar 100g')
  })
})
