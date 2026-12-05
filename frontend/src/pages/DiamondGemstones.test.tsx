import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { CANONICAL_NAV_ITEMS } from '@/config/navigation'
import { stonesApi } from '@/api/stonesApi'
import { DiamondGemstones } from './DiamondGemstones'

vi.mock('sonner', () => ({
  toast: Object.assign(vi.fn(), {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
  }),
}))

vi.mock('@/api/supplierApi', () => ({
  supplierApi: {
    listSuppliers: vi.fn().mockResolvedValue([
      { id: 'sup-1', name: 'Sparkle Jewels Ltd', businessName: 'Sparkle Jewels Ltd', code: 'SPARK' },
    ]),
  },
}))

vi.mock('@/api/warehouseApi', () => ({
  warehouseApi: {
    getWarehouses: vi.fn().mockResolvedValue([
      { id: 'wh-1', name: 'Main Vault', code: 'VAULT-01' },
    ]),
  },
}))

vi.mock('@/api/productApi', () => ({
  productApi: {
    listProducts: vi.fn().mockResolvedValue([]),
    getProducts: vi.fn().mockResolvedValue({ items: [], meta: { page: 1, limit: 25, total: 0, totalPages: 1 } }),
  },
}))

vi.mock('@/api/stonesApi', () => ({
  stonesApi: {
    listReadyMadeJewellery: vi.fn().mockResolvedValue([
      {
        id: 'rm-1',
        sku: 'DRING-100001',
        barcode: 'JWL-001001',
        name: 'Solitaire Diamond Engagement Ring',
        productType: 'RING',
        designName: 'Royal Floral Solitaire',
        metalType: 'GOLD',
        purity: '18K (750)',
        grossWeight: 4.85,
        netWeight: 4.6,
        diamondCarat: 1.25,
        diamondStoneCount: 1,
        diamondQuality: 'EF-VVS (Superior Brilliance)',
        certificateIssuer: 'IGI',
        certificateNumber: 'LG5891234',
        costPrice: 85000,
        sellingPrice: 115000,
        status: 'IN_STOCK',
        supplierName: 'Sparkle Jewels Ltd',
        purchaseInvoiceNo: 'INV-2026-999',
        tagNumber: 'JWL-001001',
        isReadyMade: true,
      },
    ]),
    createReadyMadeJewellery: vi.fn().mockResolvedValue({
      success: true,
      message: 'Successfully registered 1 ready-made diamond jewellery product(s)',
      batchSummary: {
        productName: 'Solitaire Diamond Engagement Ring',
        productType: 'RING',
        totalQuantity: 1,
        totalPurchaseValue: 85000,
        supplierInvoiceNo: 'INV-2026-999',
        supplierName: 'Sparkle Jewels Ltd',
      },
      items: [
        {
          id: 'rm-new',
          sku: 'DRING-100002',
          barcode: 'JWL-001002',
          name: 'Solitaire Diamond Engagement Ring',
          productType: 'RING',
          designName: 'Royal Floral Solitaire',
          metalType: 'GOLD',
          purity: '18K (750)',
          grossWeight: 4.85,
          netWeight: 4.6,
          diamondCarat: 1.25,
          costPrice: 85000,
          sellingPrice: 115000,
          status: 'IN_STOCK',
        },
      ],
    }),
    listDiamonds: vi.fn().mockResolvedValue([
      {
        id: 'dia-1',
        sku: 'DIA-100001',
        shape: 'ROUND',
        cut: 'EXCELLENT',
        color: 'F',
        clarity: 'VS1',
        carat: 1.05,
        certificateIssuer: 'GIA',
        certificateNumber: '2489102482',
        costPrice: 280000,
        sellingPrice: 350000,
        status: 'IN_STOCK',
      },
    ]),
    listGemstones: vi.fn().mockResolvedValue([
      {
        id: 'gem-1',
        code: 'GEM-001',
        name: 'Burmese Ruby',
        variety: 'Ruby',
        color: 'Pigeon Blood Red',
        origin: 'Burma / Myanmar',
        treatment: 'Natural Unheated',
        qualityGrade: 'AAA',
        unit: 'CARAT',
        ratePerUnit: 45000,
        status: 'ACTIVE',
      },
    ]),
    createGemstone: vi.fn().mockResolvedValue({
      id: 'gem-2',
      code: 'GEM-002',
      name: 'Colombian Emerald',
    }),
    calculateDiamondPrice: vi.fn().mockResolvedValue({
      ratePerCarat: 350000,
      baseValue: 350000,
      markupAmount: 52500,
      preGstValue: 402500,
      taxAmount: 12075,
      totalValue: 414575,
    }),
    listCertifications: vi.fn().mockResolvedValue([
      {
        id: 'cert-1',
        diamondId: 'dia-1',
        certificateNumber: '2489102482',
        certificateIssuer: 'GIA',
        certifiedCarat: 1.05,
        certifiedColor: 'F',
        certifiedClarity: 'VS1',
        certifiedCut: 'EXCELLENT',
        certifiedPolish: 'EXCELLENT',
        certifiedSymmetry: 'EXCELLENT',
        status: 'VERIFIED',
      },
    ]),
    getStoneLedger: vi.fn().mockResolvedValue([
      {
        id: 'led-1',
        createdAt: new Date().toISOString(),
        transactionType: 'INWARD',
        stoneType: 'DIAMOND',
        pieces: 1,
        carat: 1.05,
        referenceNo: 'LOT-2026-001',
      },
    ]),
    createDiamond: vi.fn().mockResolvedValue({
      id: 'dia-2',
      sku: 'DIA-999999',
    }),
    updateDiamond: vi.fn().mockResolvedValue({
      id: 'dia-1',
      sellingPrice: 360000,
    }),
    createCertification: vi.fn().mockResolvedValue({
      id: 'cert-2',
      diamondId: 'dia-1',
      certificateNumber: 'IGI-998877',
      certificateIssuer: 'IGI',
      certifiedCarat: 1.05,
      certifiedColor: 'F',
      certifiedClarity: 'VS1',
      certifiedCut: 'EXCELLENT',
      status: 'VERIFIED',
    }),
  },
}))

describe('DiamondGemstones Page', () => {
  let queryClient: QueryClient

  beforeEach(() => {
    queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false, gcTime: 0 },
      },
    })
  })

  afterEach(() => {
    cleanup()
    vi.clearAllMocks()
  })

  const renderComponent = (initialEntry = '/stones') => {
    return render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={[initialEntry]}>
          <Routes>
            <Route path="/stones" element={<DiamondGemstones />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    )
  }

  it('renders page header, 4C benchmark cards, and removes duplicate horizontal tab bar', async () => {
    renderComponent('/stones?tab=entry')

    expect(screen.getByText('Diamond & Gemstone Management')).toBeDefined()
    expect(screen.getByText('Natural 1.0ct (F, VS1)')).toBeDefined()
    expect(screen.getByText('Lab-Grown 1.0ct (E, VVS)')).toBeDefined()
    expect(screen.getByRole('heading', { name: 'New Diamond Stock Entry' })).toBeDefined()

    // Duplicate horizontal tab bar must be absent since sidebar provides section navigation
    expect(screen.queryByRole('button', { name: /Gemstone Inventory/i })).toBeNull()
    expect(screen.queryByRole('button', { name: /4C Grading & Certification/i })).toBeNull()
    expect(screen.queryByRole('button', { name: /Stone Valuation/i })).toBeNull()
    expect(screen.queryByRole('button', { name: /Stone Ledger/i })).toBeNull()
  })

  it('sidebar navigation label "New Diamond Stock Entry" matches active section heading cleanly', () => {
    const stonesSection = CANONICAL_NAV_ITEMS.find((item) => item.id === 'stones')
    expect(stonesSection).toBeDefined()
    const entrySubItem = stonesSection?.subItems?.find((sub) => sub.href === '/stones?tab=entry')
    expect(entrySubItem).toBeDefined()
    expect(entrySubItem?.label).toBe('New Diamond Stock Entry')

    renderComponent('/stones?tab=entry')
    const sectionHeading = screen.getByRole('heading', { name: 'New Diamond Stock Entry' })
    expect(sectionHeading.textContent?.trim()).toBe(entrySubItem?.label)
  })

  it('runs interactive 4C pricing simulator and calculates valuation', async () => {
    renderComponent('/stones?tab=valuation')

    expect(screen.getByText('Interactive 4C Diamond Pricing Simulator')).toBeDefined()

    const calcBtn = screen.getByText('Calculate Valuation')
    fireEvent.click(calcBtn)

    await waitFor(() => {
      expect(screen.getByText('Base Stone Value')).toBeDefined()
      expect(screen.getByText('Retail Markup (15%)')).toBeDefined()
      expect(screen.getByText('GST (3%)')).toBeDefined()
      expect(screen.getByText('Total Retail Billing Price')).toBeDefined()
    })
  })

  it('renders stone inventory and allows opening Edit Price modal', async () => {
    renderComponent('/stones?tab=diamonds')

    // Switch to Loose Diamonds view
    const looseBtn = screen.getByRole('button', { name: /Loose Diamonds/i })
    fireEvent.click(looseBtn)

    await waitFor(() => {
      expect(screen.getByText('DIA-100001')).toBeDefined()
      expect(screen.getByText('1.05 ct')).toBeDefined()
      expect(screen.getByText('GIA: 2489102482')).toBeDefined()
    })

    const editBtn = screen.getByText('Edit Price')
    fireEvent.click(editBtn)

    await waitFor(() => {
      expect(screen.getByText('Update Stone Pricing: DIA-100001')).toBeDefined()
      expect(screen.getByText('Derived Rate Per Carat:')).toBeDefined()
    })
  })

  it('renders 4C Certifications view via query tab and displays certified laboratory details', async () => {
    renderComponent('/stones?tab=certifications')

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: '4C Grading & Certification' })).toBeDefined()
      expect(screen.getByText('Certificate #')).toBeDefined()
      expect(screen.getByText('Issuer Lab')).toBeDefined()
      expect(screen.getByText('2489102482')).toBeDefined()
    })
  })

  it('Stock Entry Workbench renders Ready-Made Diamond Jewellery form with product type, specs, and supplier info', async () => {
    renderComponent('/stones?tab=entry')

    await waitFor(() => {
      expect(screen.getByText('Ready-Made Diamond Jewellery Stock Entry')).toBeDefined()
      expect(screen.getByText('A. Product Information')).toBeDefined()
      expect(screen.getByText(/B\. Jewellery Specifications/i)).toBeDefined()
      expect(screen.getByText(/C\. Supplier/i)).toBeDefined()
      expect(screen.getByText('Custom Supplier Design')).toBeDefined()
      expect(screen.getByText('Product Catalog Template')).toBeDefined()
    })
  })

  it('Stock Entry Workbench validates gross and net metal weights must be positive', async () => {
    renderComponent('/stones?tab=entry')

    await waitFor(() => {
      expect(screen.getByText('Ready-Made Diamond Jewellery Stock Entry')).toBeDefined()
    })

    const grossInput = screen.getByDisplayValue('5.500')
    fireEvent.change(grossInput, { target: { value: '0' } })

    const form = screen.getByTestId('ready-made-stock-entry-form')
    fireEvent.submit(form)

    await waitFor(() => {
      const banner = screen.getByTestId('modal-error-banner')
      expect(banner.textContent).toContain('Gross weight and net metal weight must be greater than zero')
    })
  })

  it('Stock Entry Workbench receives ready-made finished diamond jewellery successfully and calls stonesApi', async () => {
    renderComponent('/stones?tab=entry')

    await waitFor(() => {
      expect(screen.getByText('Ready-Made Diamond Jewellery Stock Entry')).toBeDefined()
    })

    const form = screen.getByTestId('ready-made-stock-entry-form')
    fireEvent.submit(form)

    await waitFor(() => {
      expect(stonesApi.createReadyMadeJewellery).toHaveBeenCalledWith(
        expect.objectContaining({
          productType: 'RING',
          metalType: 'GOLD',
          grossWeight: 5.5,
          netWeight: 5,
          diamondCarat: 2.5,
          quantity: 1,
        })
      )
    })
  })

  it('Stock Entry Workbench converts backend validation error into user-friendly message without raw JSON', async () => {
    vi.mocked(stonesApi.createReadyMadeJewellery).mockRejectedValueOnce(
      new Error('Supplier invoice INV-2026-999 already received.')
    )

    renderComponent('/stones?tab=entry')

    await waitFor(() => {
      expect(screen.getByText('Ready-Made Diamond Jewellery Stock Entry')).toBeDefined()
    })

    const form = screen.getByTestId('ready-made-stock-entry-form')
    fireEvent.submit(form)

    await waitFor(() => {
      const banner = screen.getByTestId('modal-error-banner')
      expect(banner.textContent).toBe('Supplier invoice INV-2026-999 already received.')
      expect(banner.textContent).not.toContain('[{"')
    })
  })

  it('Stock Entry Workbench displays both Ready-Made and Loose Diamond stock options', async () => {
    renderComponent('/stones?tab=entry')

    await waitFor(() => {
      expect(screen.getByTestId('diamond-stock-entry-tab-ready-made')).toBeDefined()
      expect(screen.getByTestId('diamond-stock-entry-tab-loose')).toBeDefined()
      expect(screen.getByText(/Ready-Made Diamond Stock Entry/i)).toBeDefined()
      expect(screen.getByText(/Loose Diamond Stock Entry/i)).toBeDefined()
    })
  })

  it('Stock Entry Workbench allows switching to Loose Diamond Stock Entry and submits loose diamond', async () => {
    renderComponent('/stones?tab=entry')

    const looseTabBtn = await screen.findByTestId('diamond-stock-entry-tab-loose')
    fireEvent.click(looseTabBtn)

    await waitFor(() => {
      expect(screen.getByText('Single Diamond')).toBeDefined()
      expect(screen.getByText('Diamond Parcel / Lot')).toBeDefined()
      expect(screen.getByText(/4Cs Grading/i)).toBeDefined()
    })

    const caratInputs = screen.getAllByDisplayValue('1.00')
    fireEvent.change(caratInputs[0]!, { target: { value: '1.50' } })

    const form = screen.getByTestId('loose-diamond-stock-entry-form')
    fireEvent.submit(form)

    await waitFor(() => {
      expect(stonesApi.createDiamond).toHaveBeenCalledWith(
        expect.objectContaining({
          carat: 1.5,
          diamondType: 'NATURAL',
        })
      )
    })
  })

  it('Ready-Made Diamond Stock Entry includes Quantity & Retail Pricing Engine with bidirectional calculations', async () => {
    renderComponent('/stones?tab=entry')

    await waitFor(() => {
      expect(screen.getByText(/5\. Quantity & Retail Pricing Engine/i)).toBeDefined()
      expect(screen.getByText(/Quantity Received \(Physical Pieces\)/i)).toBeDefined()
      expect(screen.getByText(/Retail Markup \(%\)/i)).toBeDefined()
      expect(screen.getByText(/Retail Selling Price Per Piece/i)).toBeDefined()
    })

    const costInputs = screen.getAllByRole('spinbutton')
    // Find unit cost and markup inputs
    const costInput = costInputs.find((input) => (input as HTMLInputElement).value === '120000') as HTMLInputElement
    expect(costInput).toBeDefined()
    fireEvent.change(costInput, { target: { value: '50000' } })

    const markupInput = costInputs.find((input) => (input as HTMLInputElement).value === '30') as HTMLInputElement
    expect(markupInput).toBeDefined()
    fireEvent.change(markupInput, { target: { value: '25' } })

    await waitFor(() => {
      const sellingInput = costInputs.find((input) => (input as HTMLInputElement).value === '62500') as HTMLInputElement
      expect(sellingInput).toBeDefined()
    })
  })

  it('Diamond Inventory renders ready-made diamond jewellery and opens finished jewellery dossier', async () => {
    renderComponent('/stones?tab=diamonds')

    await waitFor(() => {
      expect(screen.getByText('DRING-100001')).toBeDefined()
      expect(screen.getByText('JWL-001001')).toBeDefined()
      expect(screen.getByText('Solitaire Diamond Engagement Ring')).toBeDefined()
      expect(screen.getByText('1.25 ct')).toBeDefined()
      expect(screen.getByText('IGI: LG5891234')).toBeDefined()
    })

    const viewBtn = screen.getByRole('button', { name: /^View$/i })
    fireEvent.click(viewBtn)

    await waitFor(() => {
      expect(screen.getByText('Finished Jewellery Dossier: DRING-100001')).toBeDefined()
      expect(screen.getByText('Retail Billing Price')).toBeDefined()
      expect(screen.getByText('Unit Purchase Cost')).toBeDefined()
    })
  })

  it('Diamond Inventory allows switching to Loose Diamonds view and opens Diamond Details modal', async () => {
    renderComponent('/stones?tab=diamonds')

    // Switch to Loose Diamonds view
    const looseBtn = screen.getByRole('button', { name: /Loose Diamonds/i })
    fireEvent.click(looseBtn)

    await waitFor(() => {
      expect(screen.getByText('DIA-100001')).toBeDefined()
    })

    // Confirm duplicate button is REMOVED
    expect(screen.queryByText('Add Certified Diamond')).toBeNull()
    // Confirm Stock Entry Workbench button is present
    expect(screen.getAllByText('Stock Entry Workbench').length).toBeGreaterThan(0)

    // Open diamond details modal
    const viewDetailsBtn = screen.getByRole('button', { name: /View Details/i })
    fireEvent.click(viewDetailsBtn)

    await waitFor(() => {
      expect(screen.getByText('Diamond Dossier: DIA-100001')).toBeDefined()
      expect(screen.getByText('Laboratory Certificate Dossier')).toBeDefined()
      expect(screen.getByText('2489102482')).toBeDefined()
      expect(screen.getByText('GIA')).toBeDefined()
      expect(screen.getByText('Certified Active')).toBeDefined()
    })
  })

  it('Add Certification modal fetches and displays existing diamonds from inventory', async () => {
    renderComponent('/stones?tab=certifications')

    const addCertButtons = screen.getAllByRole('button', { name: /Add Certification/i })
    fireEvent.click(addCertButtons[0])

    await waitFor(() => {
      expect(screen.getByText('Add Laboratory Certification')).toBeDefined()
      expect(screen.getByTestId('certification-diamond-selection-section')).toBeDefined()
      // Existing diamond rendered in table
      expect(screen.getByText('DIA-100001')).toBeDefined()
      expect(screen.getByText('ROUND · EXCELLENT')).toBeDefined()
      expect(screen.getByText('F / VS1')).toBeDefined()
    })
  })

  it('Add Certification modal auto-populates carat and grading when a diamond is selected and saves certification', async () => {
    renderComponent('/stones?tab=certifications')

    const addCertButtons = screen.getAllByRole('button', { name: /Add Certification/i })
    fireEvent.click(addCertButtons[0])

    await waitFor(() => {
      expect(screen.getByText('DIA-100001')).toBeDefined()
    })

    // Click diamond row to select it
    const diamondRow = screen.getByText('DIA-100001').closest('tr')!
    fireEvent.click(diamondRow)

    await waitFor(() => {
      expect(screen.getByTestId('selected-diamond-summary')).toBeDefined()
      // Auto-populated fields
      expect(screen.getByDisplayValue('1.05')).toBeDefined()
      expect(screen.getByDisplayValue('F (Colorless)')).toBeDefined()
    })

    // Enter a new certificate number
    const certNumInput = screen.getByPlaceholderText('e.g. 2489102482')
    fireEvent.change(certNumInput, { target: { value: 'IGI-998877' } })

    const saveBtn = screen.getByRole('button', { name: /Save Certificate/i })
    expect(saveBtn.hasAttribute('disabled')).toBe(false)
    fireEvent.click(saveBtn)

    await waitFor(() => {
      expect(stonesApi.createCertification).toHaveBeenCalledWith(
        expect.objectContaining({
          diamondId: 'dia-1',
          certificateNumber: 'IGI-998877',
          certificateIssuer: 'GIA',
          certifiedCarat: 1.05,
          certifiedColor: 'F',
          certifiedClarity: 'VS1',
          certifiedCut: 'EXCELLENT',
        })
      )
    })
  })

  it('Add Certification modal displays informational alert when no diamonds exist in inventory', async () => {
    vi.mocked(stonesApi.listDiamonds).mockResolvedValueOnce([])

    renderComponent('/stones?tab=certifications')

    const addCertButtons = screen.getAllByRole('button', { name: /Add Certification/i })
    fireEvent.click(addCertButtons[0])

    await waitFor(() => {
      expect(screen.getByTestId('no-diamonds-alert')).toBeDefined()
      expect(
        screen.getByText(/No existing diamonds found in inventory/i)
      ).toBeDefined()
    })
  })

  it('Add Certification modal converts duplicate certificate backend error into friendly message', async () => {
    vi.mocked(stonesApi.createCertification).mockRejectedValueOnce(
      new Error('Certificate number "GIA-2489102482" is already registered for this company.')
    )

    renderComponent('/stones?tab=certifications')

    const addCertButtons = screen.getAllByRole('button', { name: /Add Certification/i })
    fireEvent.click(addCertButtons[0])

    await waitFor(() => {
      expect(screen.getByText('DIA-100001')).toBeDefined()
    })

    const diamondRow = screen.getByText('DIA-100001').closest('tr')!
    fireEvent.click(diamondRow)

    const certNumInput = screen.getByPlaceholderText('e.g. 2489102482')
    fireEvent.change(certNumInput, { target: { value: 'GIA-2489102482' } })

    const saveBtn = screen.getByRole('button', { name: /Save Certificate/i })
    fireEvent.click(saveBtn)

    await waitFor(() => {
      const banner = screen.getByTestId('certification-error-banner')
      expect(banner.textContent).toContain('already registered for this company')
    })
  })

  it('renders Gemstone Inventory tab with table headers, barcode column, filters, and gemstone rows', async () => {
    renderComponent('/stones?tab=gemstones')

    await waitFor(() => {
      expect(screen.getByTestId('gemstone-inventory-table-region')).toBeDefined()
      expect(screen.getByText('Barcode')).toBeDefined()
      expect(screen.getAllByText('GEM-001').length).toBeGreaterThanOrEqual(1)
      expect(screen.getByText('Burmese Ruby')).toBeDefined()
      expect(screen.getByText('Pigeon Blood Red')).toBeDefined()
      expect(screen.getByText('Burma / Myanmar')).toBeDefined()
      expect(screen.getByText('Natural Unheated')).toBeDefined()
      expect(screen.getByText('AAA')).toBeDefined()
      expect(screen.getByText('CARAT')).toBeDefined()
      expect(screen.getByText(/45,000/)).toBeDefined()
      expect(screen.getByText('ACTIVE')).toBeDefined()
      expect(screen.getByRole('button', { name: /Print Barcode/i })).toBeDefined()
    })
  })

  it('clicking Print Barcode opens tag printing modal for gemstone', async () => {
    renderComponent('/stones?tab=gemstones')

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Print Barcode/i })).toBeDefined()
    })

    const printBtn = screen.getByRole('button', { name: /Print Barcode/i })
    fireEvent.click(printBtn)

    await waitFor(() => {
      expect(screen.getByText(/Jewellery Tag & Label/i)).toBeDefined()
    })
  })

  it('allows opening Register Precious Gemstone modal from header button and registers gemstone', async () => {
    renderComponent('/stones?tab=gemstones')

    const addBtn = screen.getByRole('button', { name: /Add Gemstone/i })
    fireEvent.click(addBtn)

    await waitFor(() => {
      expect(screen.getByText('Register Precious Gemstone')).toBeDefined()
    })

    const nameInput = screen.getByPlaceholderText('e.g. Burmese Pigeon Blood Ruby')
    fireEvent.change(nameInput, { target: { value: 'Colombian Emerald' } })

    const originInput = screen.getByPlaceholderText(/Burma \(Myanmar\), Colombia/i)
    fireEvent.change(originInput, { target: { value: 'Muzo, Colombia' } })

    const rateInput = screen.getByPlaceholderText('e.g. 45000')
    fireEvent.change(rateInput, { target: { value: '60000' } })

    const submitBtn = screen.getByRole('button', { name: /Save Gemstone/i })
    expect(submitBtn.hasAttribute('disabled')).toBe(false)
    fireEvent.click(submitBtn)

    await waitFor(() => {
      expect(stonesApi.createGemstone).toHaveBeenCalledWith(
        expect.objectContaining({
          name: 'Colombian Emerald',
          origin: 'Muzo, Colombia',
          ratePerUnit: 60000,
        })
      )
    })
  })

  it('Register Precious Gemstone modal displays inline validation error and disables submit for invalid rate', async () => {
    renderComponent('/stones?tab=gemstones')

    const addBtn = screen.getByRole('button', { name: /Add Gemstone/i })
    fireEvent.click(addBtn)

    await waitFor(() => {
      expect(screen.getByText('Register Precious Gemstone')).toBeDefined()
    })

    const rateInput = screen.getByPlaceholderText('e.g. 45000')
    const submitBtn = screen.getByRole('button', { name: /Save Gemstone/i })

    // Set invalid negative rate
    fireEvent.change(rateInput, { target: { value: '-500' } })

    await waitFor(() => {
      expect(screen.getByTestId('rate-inline-error')).toBeDefined()
      expect(screen.getByTestId('rate-inline-error').textContent).toBe(
        'Rate per unit must be a valid positive number.'
      )
      expect(submitBtn.hasAttribute('disabled')).toBe(true)
    })
  })

  it('Register Precious Gemstone displays error banner when creation fails', async () => {
    vi.mocked(stonesApi.createGemstone).mockRejectedValueOnce(
      new Error('Gemstone code already exists.')
    )

    renderComponent('/stones?tab=gemstones')

    const addBtn = screen.getByRole('button', { name: /Add Gemstone/i })
    fireEvent.click(addBtn)

    await waitFor(() => {
      expect(screen.getByText('Register Precious Gemstone')).toBeDefined()
    })

    const nameInput = screen.getByPlaceholderText('e.g. Burmese Pigeon Blood Ruby')
    fireEvent.change(nameInput, { target: { value: 'Blue Sapphire' } })

    const submitBtn = screen.getByRole('button', { name: /Save Gemstone/i })
    fireEvent.click(submitBtn)

    await waitFor(() => {
      const banner = screen.getByTestId('gemstone-modal-error-banner')
      expect(banner.textContent).toBe('Gemstone code already exists.')
    })
  })

  it('renders compact search toolbar and filters ready-made diamond jewellery', async () => {
    renderComponent('/stones?tab=diamonds')

    // 1. Verify Compact Search Toolbar is present with correct placeholder
    const searchInput = screen.getByPlaceholderText('Search barcode, SKU, product, design, certificate...')
    expect(searchInput).toBeDefined()

    // 2. Verify Article Type, Metal, and Status dropdowns are present with default values
    const articleTypeSelect = screen.getByLabelText('Article Type') as HTMLSelectElement
    const metalSelect = screen.getByLabelText('Metal') as HTMLSelectElement
    const statusSelect = screen.getByLabelText('Status') as HTMLSelectElement

    expect(articleTypeSelect.value).toBe('ALL')
    expect(metalSelect.value).toBe('ALL')
    expect(statusSelect.value).toBe('ALL')

    // 3. Verify Result Information displays matching record counts
    expect(screen.getAllByText(/Ready-Made Diamond Jewellery/i).length).toBeGreaterThan(0)
    expect(screen.getByText(/Showing/i)).toBeDefined()

    // 4. Clear Filters should NOT be rendered initially when no filter is active
    expect(screen.queryByRole('button', { name: /Clear Filters/i })).toBeNull()

    // 5. Change filter: Select Article Type = "RING"
    fireEvent.change(articleTypeSelect, { target: { value: 'RING' } })

    // 6. Verify "Clear Filters" button appears and active filter badge shows
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Clear Filters/i })).toBeDefined()
      expect(screen.getByText(/1 filter active/i)).toBeDefined()
    })

    // 7. Click "Clear Filters" button
    const clearBtn = screen.getByRole('button', { name: /Clear Filters/i })
    fireEvent.click(clearBtn)

    // 8. Verify filters reset back to "ALL" and Clear Filters button disappears
    await waitFor(() => {
      expect((screen.getByLabelText('Article Type') as HTMLSelectElement).value).toBe('ALL')
      expect(screen.queryByRole('button', { name: /Clear Filters/i })).toBeNull()
    })
  })

  it('filters ready-made diamond jewellery by search query and allows clearing search with X button', async () => {
    renderComponent('/stones?tab=diamonds')

    const searchInput = screen.getByPlaceholderText('Search barcode, SKU, product, design, certificate...') as HTMLInputElement
    fireEvent.change(searchInput, { target: { value: 'DRING-100001' } })

    // Verify clear X button appears inside search input
    await waitFor(() => {
      expect(screen.getByLabelText('Clear Search Input')).toBeDefined()
    })

    // Click the X button to clear search input
    fireEvent.click(screen.getByLabelText('Clear Search Input'))
    expect(searchInput.value).toBe('')
  })
})

