import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { ProductForm } from './ProductForm'
import { productApi, type Product } from '@/api/productApi'

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: false },
  },
})

function renderWithClient(ui: React.ReactElement) {
  return render(<QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>)
}

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe('ProductForm Component', () => {
  it('renders modal in create mode with tabs, sequential Next button, and hides Create Product initially', () => {
    const handleClose = vi.fn()
    const handleSuccess = vi.fn()

    renderWithClient(<ProductForm onClose={handleClose} onSuccess={handleSuccess} />)

    expect(screen.getByText('Add New Jewellery Product')).toBeTruthy()
    expect(screen.getByText('Basic & Identity')).toBeTruthy()
    expect(screen.getByText('Weights & Metal')).toBeTruthy()
    expect(screen.getByText('Charges & Taxes')).toBeTruthy()
    expect(screen.getByText('Diamond & Gemstone')).toBeTruthy()

    // Required fields in general tab
    expect(screen.getByText(/Product SKU/i)).toBeTruthy()
    expect(screen.getByText('Product Name *')).toBeTruthy()
    expect(screen.getByText('Category *')).toBeTruthy()

    // On step 1, Next button is shown and Create Product is hidden
    expect(screen.getByText('Next: Weights & Metal')).toBeTruthy()
    expect(screen.queryByText('Create Product')).toBeNull()
  })

  it('navigates sequentially between tabs with Next and Back buttons', async () => {
    const handleClose = vi.fn()
    const handleSuccess = vi.fn()

    renderWithClient(<ProductForm onClose={handleClose} onSuccess={handleSuccess} />)

    // Fill required Name in Step 1
    const nameInput = screen.getByPlaceholderText('e.g. 22K Traditional Bridal Gold Choker')
    fireEvent.change(nameInput, { target: { value: '22K Gold Traditional Necklace' } })

    // Advance to Step 2: Weights & Metal
    fireEvent.click(screen.getByText('Next: Weights & Metal'))

    await waitFor(() => {
      expect(screen.getByText(/Gross Weight/i)).toBeTruthy()
      expect(screen.getByText('Next: Charges & Taxes')).toBeTruthy()
    })

    // Advance to Step 3: Charges & Taxes
    fireEvent.click(screen.getByText('Next: Charges & Taxes'))

    await waitFor(() => {
      expect(screen.getByText('Making Charge Method *')).toBeTruthy()
      expect(screen.getByText('Next: Diamond & Gemstone')).toBeTruthy()
    })

    // Advance to Step 4: Diamond & Gemstone
    fireEvent.click(screen.getByText('Next: Diamond & Gemstone'))

    await waitFor(() => {
      expect(screen.getByText(/contain diamonds or gemstones/i)).toBeTruthy()
      expect(screen.getByText('Create Product')).toBeTruthy()
    })

    // Toggle stones checkbox to reveal diamond fields
    fireEvent.click(screen.getByRole('checkbox'))
    await waitFor(() => {
      expect(screen.getByText('Total Diamond Carat (cts)')).toBeTruthy()
    })

    // Click Back to return to Charges & Taxes
    fireEvent.click(screen.getByText('Back'))

    await waitFor(() => {
      expect(screen.getByText('Making Charge Method *')).toBeTruthy()
    })
  })

  it('validates that net weight cannot exceed gross weight', async () => {
    const handleClose = vi.fn()
    const handleSuccess = vi.fn()

    renderWithClient(<ProductForm onClose={handleClose} onSuccess={handleSuccess} />)

    // Switch to weights
    fireEvent.click(screen.getByText('Weights & Metal'))

    // Set gross weight = 5, net weight = 10
    const weightInputs = screen.getAllByPlaceholderText('0.000')
    const grossInput = weightInputs[0]!
    const netInput = weightInputs[2]!

    fireEvent.change(grossInput, { target: { value: '5.0' } })
    fireEvent.change(netInput, { target: { value: '10.0' } })

    // Try advancing to next step with invalid weights
    fireEvent.click(screen.getByText('Next: Charges & Taxes'))

    await waitFor(() => {
      expect(screen.getByText('Net weight cannot exceed gross weight')).toBeTruthy()
    })
    expect(handleSuccess).not.toHaveBeenCalled()
  })

  it('renders in edit mode with pre-filled product details and allows direct updating', () => {
    const handleClose = vi.fn()
    const handleSuccess = vi.fn()

    const mockProduct: Product = {
      id: 'prod-123',
      sku: 'SKU-DIAMOND-01',
      name: 'Princess Cut Solitaire Ring',
      categoryId: 'cat-ring',
      grossWeight: 7.5,
      netWeight: 7.2,
      sellingPrice: 85000,
      metalType: 'GOLD',
      purity: '18K',
      status: 'ACTIVE',
      diamondCarat: 0.75,
      diamondClarity: 'VVS1',
    }

    renderWithClient(
      <ProductForm onClose={handleClose} onSuccess={handleSuccess} initialProduct={mockProduct} />
    )

    expect(screen.getByText('Edit Product: SKU-DIAMOND-01')).toBeTruthy()
    expect(screen.getByDisplayValue('SKU-DIAMOND-01')).toBeTruthy()
    expect(screen.getByDisplayValue('Princess Cut Solitaire Ring')).toBeTruthy()
    expect(screen.getByText('Update Product')).toBeTruthy()
  })
})
