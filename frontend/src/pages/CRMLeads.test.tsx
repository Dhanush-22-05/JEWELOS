import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { CRMLeads } from './CRMLeads'
import { toast } from 'sonner'
import * as feedbackApiModule from '@/api/feedbackApi'
import * as customerApiModule from '@/api/customerApi'
import * as productApiModule from '@/api/productApi'
import * as salesApiModule from '@/api/salesApi'
import * as crmLeadApiModule from '@/api/crmLeadApi'
import * as warehouseApiModule from '@/api/warehouseApi'
import * as inventoryApiModule from '@/api/inventoryApi'

vi.mock('sonner', () => ({
  toast: Object.assign(vi.fn(), {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
  }),
}))

function renderWithClient(ui: React.ReactElement, initialEntries = ['/']) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
      },
    },
  })
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={initialEntries}>
        {ui}
      </MemoryRouter>
    </QueryClientProvider>
  )
}

describe('CRMLeads Page Suite (Sales Leads & Pipeline)', () => {
  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
    localStorage.clear()
  })

  it('renders Sales Leads & Pipeline page with KPIs and initial leads', () => {
    renderWithClient(<CRMLeads />)

    expect(screen.getByRole('heading', { name: 'Sales Leads & Pipeline' })).toBeInTheDocument()
    expect(screen.getByText('CRM Pipeline')).toBeInTheDocument()

    // Leads KPIs
    expect(screen.getByText('Total Inquiries')).toBeInTheDocument()
    expect(screen.getByText('Active in Pipeline')).toBeInTheDocument()

    // Sample Lead
    expect(screen.getByText('Simran Kaur')).toBeInTheDocument()
  })

  it('creates a new sales lead and displays it in the pipeline', () => {
    renderWithClient(<CRMLeads />)

    const newLeadBtn = screen.getByRole('button', { name: /New Sales Lead/i })
    fireEvent.click(newLeadBtn)

    expect(screen.getByText('Add New Sales Lead')).toBeInTheDocument()

    const nameInput = screen.getByPlaceholderText('e.g. Ramesh Chandra')
    fireEvent.change(nameInput, { target: { value: 'Deepika Padukone' } })

    const mobileInput = screen.getByPlaceholderText('e.g. +91 98765 43210')
    fireEvent.change(mobileInput, { target: { value: '+91 99999 88888' } })

    const createBtn = screen.getByRole('button', { name: 'Create Lead' })
    fireEvent.click(createBtn)

    expect(screen.getByText('Deepika Padukone')).toBeInTheDocument()
    expect(toast.success).toHaveBeenCalledWith(expect.stringContaining('created successfully'))
  })

  it('auto-fills customer name and mobile when selecting an existing registered customer', async () => {
    vi.spyOn(customerApiModule, 'useCustomers').mockReturnValue({
      data: [
        { id: 'c-101', firstName: 'Ramesh', lastName: 'Chandra', mobile: '9876543210', status: 'ACTIVE', outstanding: 12500, loyaltyPoints: 450, city: 'Jaipur' },
      ],
      isLoading: false,
    } as any)

    renderWithClient(<CRMLeads />)

    const newLeadBtn = screen.getByRole('button', { name: /New Sales Lead/i })
    fireEvent.click(newLeadBtn)

    expect(screen.getByText('Add New Sales Lead')).toBeInTheDocument()

    // Select existing customer from the dropdown
    const customerSelect = screen.getByLabelText(/Select Registered Customer/i)
    fireEvent.change(customerSelect, { target: { value: 'c-101' } })

    // Verify name and mobile were auto-filled
    const nameInput = screen.getByPlaceholderText('e.g. Ramesh Chandra') as HTMLInputElement
    const mobileInput = screen.getByPlaceholderText('e.g. +91 98765 43210') as HTMLInputElement
    expect(nameInput.value).toBe('Ramesh Chandra')
    expect(mobileInput.value).toBe('9876543210')

    // Verify verified customer banner is rendered
    expect(screen.getByText(/Verified Customer/i)).toBeInTheDocument()
    expect(screen.getAllByText(/Jaipur/i).length).toBeGreaterThan(0)

    // Click Create Lead
    const createBtn = screen.getByRole('button', { name: 'Create Lead' })
    fireEvent.click(createBtn)

    // Verify lead rendered in list with Registered Client badge
    expect(screen.getByText('Ramesh Chandra')).toBeInTheDocument()
    expect(screen.getByText(/Registered Client/i)).toBeInTheDocument()
  })

  it('shows directory suggestions when typing customer name and auto-fills on click', async () => {
    vi.spyOn(customerApiModule, 'useCustomers').mockReturnValue({
      data: [
        { id: 'c-102', firstName: 'Vikram', lastName: 'Aditya', mobile: '9811122233', status: 'ACTIVE', outstanding: 0, loyaltyPoints: 100 },
      ],
      isLoading: false,
    } as any)

    renderWithClient(<CRMLeads />)

    const newLeadBtn = screen.getByRole('button', { name: /New Sales Lead/i })
    fireEvent.click(newLeadBtn)

    // Type partial name
    const nameInput = screen.getByPlaceholderText('e.g. Ramesh Chandra') as HTMLInputElement
    fireEvent.change(nameInput, { target: { value: 'Vik' } })

    // Suggestion button appears
    const suggestionBtn = await screen.findByRole('button', { name: /\+ Vikram Aditya \(9811122233\)/i })
    expect(suggestionBtn).toBeInTheDocument()
    fireEvent.click(suggestionBtn)

    // Auto-filled
    const mobileInput = screen.getByPlaceholderText('e.g. +91 98765 43210') as HTMLInputElement
    expect(nameInput.value).toBe('Vikram Aditya')
    expect(mobileInput.value).toBe('9811122233')
  })

  it('auto-fills product interest, budget and displays product inspection card when selecting a showroom product', async () => {
    vi.spyOn(productApiModule, 'useProducts').mockReturnValue({
      data: [
        {
          id: 'prod-401',
          sku: 'SKU-CHOKER-22K',
          name: '22K Gold Antique Choker',
          metalType: 'GOLD',
          purity: '22K',
          grossWeight: 45.5,
          netWeight: 42.0,
          sellingPrice: 325000,
          status: 'ACTIVE',
          description: 'Handcrafted temple antique choker necklace with intricate ruby carvings.',
        },
      ],
      isLoading: false,
    } as any)

    renderWithClient(<CRMLeads />)

    const newLeadBtn = screen.getByRole('button', { name: /New Sales Lead/i })
    fireEvent.click(newLeadBtn)

    // Enter required customer info
    const nameInput = screen.getByPlaceholderText('e.g. Ramesh Chandra')
    fireEvent.change(nameInput, { target: { value: 'Meera Bai' } })
    const mobileInput = screen.getByPlaceholderText('e.g. +91 98765 43210')
    fireEvent.change(mobileInput, { target: { value: '9898989898' } })

    // Select catalog product
    const productSelect = screen.getByLabelText(/Select Catalog Product/i)
    fireEvent.change(productSelect, { target: { value: 'prod-401' } })

    // Verify auto-fill of interest and budget
    const interestInput = screen.getByPlaceholderText('e.g. 22K Gold Antique Choker') as HTMLInputElement
    const budgetInput = screen.getByPlaceholderText('e.g. 150000') as HTMLInputElement
    expect(interestInput.value).toContain('22K Gold Antique Choker')
    expect(interestInput.value).toContain('SKU-CHOKER-22K')
    expect(budgetInput.value).toBe('325000')

    // Verify product inspection card inside modal
    expect(screen.getByText('SKU-CHOKER-22K')).toBeInTheDocument()
    expect(screen.getByText('45.5g')).toBeInTheDocument()

    // Click "See Product Details" to open full preview modal
    const seeDetailsBtn = screen.getByRole('button', { name: /See Product Details/i })
    fireEvent.click(seeDetailsBtn)

    // Full modal opened
    expect(screen.getByText('Handcrafted temple antique choker necklace with intricate ruby carvings.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Close Preview' })).toBeInTheDocument()

    // Close preview
    fireEvent.click(screen.getByRole('button', { name: 'Close Preview' }))

    // Create lead
    const createBtn = screen.getByRole('button', { name: 'Create Lead' })
    fireEvent.click(createBtn)

    // Verify in table
    expect(screen.getByText('Meera Bai')).toBeInTheDocument()
    expect(screen.getAllByText(/SKU-CHOKER-22K/i).length).toBeGreaterThan(0)
  })

  it('opens Won / Convert modal and connects lead to a genuine sales invoice', async () => {
    const convertSpy = vi.spyOn(crmLeadApiModule.crmLeadApi, 'convertLead').mockResolvedValueOnce({
      id: 'lead-1',
      stage: 'WON',
      convertedRevenue: 185000,
    } as any)

    vi.spyOn(salesApiModule, 'useInvoices').mockReturnValue({
      data: [
        {
          id: 'inv-win-777',
          invoiceNumber: 'INV-2026-WIN777',
          grandTotal: 185000,
          status: 'POSTED',
          invoiceDate: '2026-11-20',
          customerId: 'c-101',
          customer: { firstName: 'Simran', lastName: 'Kaur' },
        },
      ],
      isLoading: false,
    } as any)

    renderWithClient(<CRMLeads />)

    // Click "Won / Convert" on first lead
    const convertBtns = screen.getAllByRole('button', { name: /Won \/ Convert/i })
    expect(convertBtns.length).toBeGreaterThan(0)
    fireEvent.click(convertBtns[0])

    // Verify Convert to Won Modal is displayed
    expect(screen.getByText('Convert Lead to Won Sale')).toBeInTheDocument()
    expect(screen.getByText(/genuine completed sales invoice/i)).toBeInTheDocument()

    // Select the completed invoice
    const invoiceSelect = screen.getByDisplayValue(/Select an eligible sales invoice/i)
    fireEvent.change(invoiceSelect, { target: { value: 'inv-win-777' } })

    // Verify verified sales revenue to be booked is rendered
    expect(screen.getByText(/Verified Sales Revenue to be Booked:/i)).toBeInTheDocument()
    expect(screen.getAllByText(/₹1,85,000/i).length).toBeGreaterThan(0)

    // Confirm conversion
    const confirmBtn = screen.getByRole('button', { name: /Confirm Sale \(Mark WON\)/i })
    fireEvent.click(confirmBtn)

    await waitFor(() => {
      expect(convertSpy).toHaveBeenCalledWith(
        'lead-1',
        expect.objectContaining({
          convertedInvoiceId: 'inv-win-777',
        })
      )
    })

    // Verify lead marked WON
    expect(toast.success).toHaveBeenCalledWith(expect.stringContaining('Deal WON!'))
  })

  it('enforces two-step showroom inspection: warehouse must be selected first before catalog product', async () => {
    vi.spyOn(warehouseApiModule, 'useWarehouses').mockReturnValue({
      data: [
        { id: 'wh-flagship', name: 'Main Showroom - Flagship Store', city: 'T. Nagar, Chennai', status: 'ACTIVE', companyId: 'comp-1' },
        { id: 'wh-mall', name: 'Express Boutique - Mall', city: 'Velachery', status: 'ACTIVE', companyId: 'comp-1' },
      ],
      isLoading: false,
    } as any)

    vi.spyOn(productApiModule, 'useProducts').mockReturnValue({
      data: [
        {
          id: 'prod-diamond-necklace',
          sku: 'SKU-DIA-NECK-18K',
          name: '18K Diamond Solitaire Necklace',
          metalType: 'GOLD',
          purity: '18K',
          grossWeight: 28.5,
          netWeight: 26.0,
          sellingPrice: 480000,
          status: 'ACTIVE',
          description: 'Certified VVS-EF solitaire necklace in 18K white gold.',
        },
      ],
      isLoading: false,
    } as any)

    renderWithClient(<CRMLeads />)

    const newLeadBtn = screen.getByRole('button', { name: /New Sales Lead/i })
    fireEvent.click(newLeadBtn)

    expect(screen.getByText('Add New Sales Lead')).toBeInTheDocument()

    // Enter customer info
    const nameInput = screen.getByPlaceholderText('e.g. Ramesh Chandra')
    fireEvent.change(nameInput, { target: { value: 'Radhika Merchant' } })
    const mobileInput = screen.getByPlaceholderText('e.g. +91 98765 43210')
    fireEvent.change(mobileInput, { target: { value: '9840123456' } })

    // Verify Step 1: Warehouse selector is present
    const warehouseSelect = screen.getByLabelText(/Select Showroom \/ Warehouse Location/i) as HTMLSelectElement
    expect(warehouseSelect).toBeInTheDocument()
    expect(screen.getByText(/Main Showroom - Flagship Store \(T. Nagar, Chennai\)/i)).toBeInTheDocument()

    // Verify Step 2: Product selector is initially disabled pending warehouse selection
    const productSelect = screen.getByLabelText(/Select Catalog Product/i) as HTMLSelectElement
    expect(productSelect).toBeDisabled()
    expect(screen.getByText(/Please select a warehouse above first/i)).toBeInTheDocument()

    // Step 1: Select Showroom / Warehouse
    fireEvent.change(warehouseSelect, { target: { value: 'wh-flagship' } })

    // Step 2: Product selector is now enabled
    expect(productSelect).not.toBeDisabled()
    expect(screen.getByText(/Selected Showroom: Main Showroom - Flagship Store/i)).toBeInTheDocument()

    // Step 2: Select the product visited by customer
    fireEvent.change(productSelect, { target: { value: 'prod-diamond-necklace' } })

    // Verify product inspection card is shown with showroom badge
    expect(screen.getByText('18K Diamond Solitaire Necklace')).toBeInTheDocument()
    expect(screen.getByText('SKU-DIA-NECK-18K')).toBeInTheDocument()
    expect(screen.getAllByText(/Showroom: Main Showroom - Flagship Store/i).length).toBe(2)

    // Submit Lead
    const createBtn = screen.getByRole('button', { name: 'Create Lead' })
    fireEvent.click(createBtn)

    // Verify lead rendered in list with showroom visit recorded in notes
    expect(screen.getByText('Radhika Merchant')).toBeInTheDocument()
    expect(screen.getByText(/\[Showroom Visit: Main Showroom - Flagship Store\]/i)).toBeInTheDocument()
    expect(toast.success).toHaveBeenCalledWith(expect.stringContaining('created successfully'))
  })

  it('does not render customer feedback link or QR action button inside the sales leads & pipeline table', () => {
    renderWithClient(<CRMLeads />)

    // Verify Sales Leads & Pipeline is displayed
    expect(screen.getByText('Sales Leads & Pipeline')).toBeInTheDocument()
    expect(screen.getByText('Simran Kaur')).toBeInTheDocument()

    // Assert that "Generate Feedback Link & QR" is NOT present in any table row
    expect(screen.queryByTitle('Generate Feedback Link & QR')).not.toBeInTheDocument()
  })

  it('keeps Sales Leads & Pipeline focused exclusively on sales pipeline without customer feedback elements', () => {
    renderWithClient(<CRMLeads />)

    expect(screen.getByRole('heading', { name: 'Sales Leads & Pipeline' })).toBeInTheDocument()
    expect(screen.getByText('CRM Pipeline')).toBeInTheDocument()
    expect(screen.queryByText('Customer Feedback & Complaints')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Generate Feedback Link/i })).not.toBeInTheDocument()
  })

  it('shows directory suggestions when typing mobile number and auto-fills customer details on click', async () => {
    vi.spyOn(customerApiModule, 'useCustomers').mockReturnValue({
      data: [
        { id: 'c-303', firstName: 'Kavita', lastName: 'Krishnan', mobile: '9840112233', city: 'Chennai', status: 'ACTIVE', outstanding: 12000, loyaltyPoints: 450 },
      ],
      isLoading: false,
    } as any)

    renderWithClient(<CRMLeads />)

    const newLeadBtn = screen.getByRole('button', { name: /New Sales Lead/i })
    fireEvent.click(newLeadBtn)

    // Type partial mobile digits
    const mobileInput = screen.getByPlaceholderText('e.g. +91 98765 43210') as HTMLInputElement
    fireEvent.change(mobileInput, { target: { value: '98401' } })

    // Suggestion button appears under mobile
    const suggestionBtn = await screen.findByRole('button', { name: /\+ Kavita Krishnan \(9840112233\)/i })
    expect(suggestionBtn).toBeInTheDocument()
    fireEvent.click(suggestionBtn)

    // Verified auto-filled fields
    const nameInput = screen.getByPlaceholderText('e.g. Ramesh Chandra') as HTMLInputElement
    expect(nameInput.value).toBe('Kavita Krishnan')
    expect(mobileInput.value).toBe('9840112233')
    expect(screen.getByText(/Verified Customer: Kavita Krishnan/i)).toBeInTheDocument()
  })

  it('allows inspecting showroom product details via the View Product button in lead row', async () => {
    vi.spyOn(productApiModule, 'useProducts').mockReturnValue({
      data: [
        {
          id: 'prod-antique-choker',
          sku: 'SKU-ANTIQUE-CHOKER',
          name: '22K Bridal Necklace Set',
          category: 'Jewellery',
          metalType: 'Gold',
          purity: '22K',
          grossWeight: 45.5,
          netWeight: 44.0,
          sellingPrice: 350000,
          isActive: true,
          description: 'Handcrafted antique temple bridal choker in pure 22K gold',
        },
      ],
      isLoading: false,
    } as any)

    renderWithClient(<CRMLeads />)

    // Look for View Product button in lead row
    const viewProductBtn = await screen.findByRole('button', { name: /View Product/i })
    expect(viewProductBtn).toBeInTheDocument()
    fireEvent.click(viewProductBtn)

    // Modal opens showing full product details
    expect(screen.getByRole('heading', { name: '22K Bridal Necklace Set' })).toBeInTheDocument()
    expect(screen.getByText(/Handcrafted antique temple bridal choker in pure 22K gold/i)).toBeInTheDocument()
    expect(screen.getByText(/45.5g \/ 44g/i)).toBeInTheDocument()
    expect(screen.getByText('Close Preview')).toBeInTheDocument()

    // Close preview
    fireEvent.click(screen.getByText('Close Preview'))
    expect(screen.queryByRole('heading', { name: '22K Bridal Necklace Set' })).not.toBeInTheDocument()
  })
})
