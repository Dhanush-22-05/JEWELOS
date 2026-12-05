import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { Tags } from './Tags'
import type { TagItem } from '@/api/tagApi'

const mockTags: TagItem[] = [
  {
    id: 'tag-1',
    tagNumber: 'TAG-000001',
    sku: 'SKU-GOLD-RING-01',
    huid: 'AB1234',
    category: 'Rings',
    metal: 'Gold',
    purity: '22K',
    grossWeight: 4.5,
    netWeight: 4.2,
    fineWeight: 3.847,
    branch: 'Showroom Main',
    price: 32500,
    status: 'IN_STOCK',
    createdAt: '2026-10-20T10:00:00.000Z',
    inventoryItem: {
      id: 'inv-1',
      sku: 'SKU-GOLD-RING-01',
      barcode: 'BC-100001',
      itemCode: 'RNG-000001',
      name: '22K Gold Antique Ring',
      itemType: 'RING',
      grossWeight: 4.5,
      netWeight: 4.2,
      fineWeight: 3.847,
      sellingPrice: 32500,
      status: 'IN_STOCK',
    },
  },
  {
    id: 'tag-2',
    tagNumber: 'TAG-000002',
    sku: 'SKU-GOLD-NECK-02',
    huid: null,
    category: 'Necklaces',
    metal: 'Gold',
    purity: '22K',
    grossWeight: 28.5,
    netWeight: 27.0,
    fineWeight: 24.732,
    branch: 'Showroom Main',
    price: 215000,
    status: 'IN_STOCK',
    createdAt: '2026-10-21T11:00:00.000Z',
    inventoryItem: {
      id: 'inv-2',
      sku: 'SKU-GOLD-NECK-02',
      barcode: 'BC-100002',
      itemCode: 'NKL-000002',
      name: '22K Traditional Choker',
      itemType: 'NECKLACE',
      grossWeight: 28.5,
      netWeight: 27.0,
      fineWeight: 24.732,
      sellingPrice: 215000,
      status: 'IN_STOCK',
    },
  },
]

const mockUntaggedItems: TagItem[] = [
  {
    id: 'untagged-inv-99',
    tagNumber: '',
    sku: 'SKU-UNTAGGED-01',
    huid: null,
    category: 'Earrings',
    metal: 'Gold',
    purity: '22K',
    grossWeight: 6.2,
    netWeight: 6.0,
    fineWeight: 5.496,
    branch: 'Showroom Main',
    price: 45000,
    status: 'UNTAGGED',
    createdAt: '2026-10-22T10:00:00.000Z',
    inventoryItemId: 'inv-99',
    inventoryItem: {
      id: 'inv-99',
      sku: 'SKU-UNTAGGED-01',
      barcode: 'BC-999999',
      itemCode: 'EAR-000099',
      name: '22K Gold Stud Earrings',
      itemType: 'EARRINGS',
      grossWeight: 6.2,
      netWeight: 6.0,
      fineWeight: 5.496,
      sellingPrice: 45000,
      status: 'IN_STOCK',
    },
  },
]

describe('Tag Management Page & Label Printing Suite', () => {
  let queryClient: QueryClient

  beforeEach(() => {
    queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false },
        mutations: { retry: false },
      },
    })

    const fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input)
      if (url.includes('/tags') && !url.includes('/tags/')) {
        if (url.includes('status=UNTAGGED')) {
          return new Response(JSON.stringify(mockUntaggedItems), {
            status: 200,
            headers: { 'content-type': 'application/json' },
          })
        }
        return new Response(JSON.stringify(mockTags), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        })
      }
      if (url.includes('/inventory')) {
        return new Response(JSON.stringify({ success: true, data: { items: [], total: 0 } }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        })
      }
      return new Response(JSON.stringify([]), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      })
    })
    vi.stubGlobal('fetch', fetch)
  })

  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
    vi.clearAllMocks()
  })

  function renderTags() {
    return render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={['/tags']}>
          <Routes>
            <Route path="/tags" element={<Tags />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    )
  }

  it('renders Tag Management page with tag records and HUID badges', async () => {
    renderTags()

    expect(screen.getByText('Tag Management')).toBeTruthy()
    expect(await screen.findByText('TAG-000001')).toBeTruthy()
    expect(screen.getByText('TAG-000002')).toBeTruthy()
    expect(screen.getByText('AB1234')).toBeTruthy()
  })

  it('filters tags by search query', async () => {
    renderTags()

    const searchInput = await screen.findByPlaceholderText(/Search by Tag Number/i)
    fireEvent.change(searchInput, { target: { value: 'TAG-000001' } })

    expect(screen.getByText('TAG-000001')).toBeTruthy()
    expect(screen.queryByText('TAG-000002')).toBeNull()
  })

  it('opens Print Tag Label modal when Print button is clicked', async () => {
    renderTags()

    expect(await screen.findByText('TAG-000001')).toBeTruthy()
    const printButtons = screen.getAllByRole('button', { name: /Print/i })
    expect(printButtons.length).toBeGreaterThan(0)

    fireEvent.click(printButtons[0]!)

    expect(await screen.findByText('Jewellery Tag & Label')).toBeTruthy()
    expect(screen.getAllByText('TAG-000001').length).toBeGreaterThan(0)
    expect(screen.getByText(/BIS HALLMARK/i)).toBeTruthy()
    expect(screen.getByText(/HUID: AB1234/i)).toBeTruthy()
    expect(screen.getByRole('button', { name: /Print Label/i })).toBeTruthy()
  })

  it('opens Generate Tag modal when Generate Tag button is clicked', async () => {
    renderTags()

    const generateBtn = screen.getByRole('button', { name: /Generate Tag/i })
    fireEvent.click(generateBtn)

    expect(await screen.findByText('Generate Jewellery Tag')).toBeTruthy()
    expect(screen.getByText(/BIS Hallmark Unique ID/i)).toBeTruthy()
  })

  it('opens Barcode & QR Scanner modal when Scan Barcode button is clicked and filters tag', async () => {
    renderTags()

    const scanBtn = screen.getByTestId('tags-scan-btn')
    expect(scanBtn).toBeInTheDocument()
    fireEvent.click(scanBtn)

    // Barcode scanner modal is rendered
    expect(await screen.findByText('Barcode & QR Scanner')).toBeTruthy()

    // Enter code manually or simulate
    const manualInput = screen.getByPlaceholderText(/type Tag No \/ Barcode/i)
    fireEvent.change(manualInput, { target: { value: 'TAG-000001' } })
    fireEvent.submit(manualInput.closest('form')!)

    // Modal closes and table is filtered
    await waitFor(() => {
      expect(screen.queryByText('Barcode & QR Scanner')).toBeNull()
    })
    const searchInput = screen.getByPlaceholderText(/Search by Tag Number/i) as HTMLInputElement
    expect(searchInput.value).toBe('TAG-000001')
    expect(screen.getByText('TAG-000001')).toBeTruthy()
  })

  it('wraps Tags table in StickyTableContainer with sticky horizontal scrollbar support', async () => {
    renderTags()

    const tableRegion = await screen.findByTestId('tags-table-region')
    expect(tableRegion).toBeInTheDocument()

    const scrollContainer = tableRegion.querySelector('.sticky-table-scroll') as HTMLDivElement
    expect(scrollContainer).toBeInTheDocument()

    const table = tableRegion.querySelector('table')
    expect(table).toBeInTheDocument()
    expect(table?.style.width).toBe('max-content')

    // Simulate table width overflow
    Object.defineProperties(scrollContainer, {
      scrollWidth: { configurable: true, value: 1800 },
      clientWidth: { configurable: true, value: 900 },
    })
    fireEvent(window, new Event('resize'))

    const scrollbarTrack = await screen.findByRole('scrollbar', {
      name: 'Tags table horizontal scrollbar',
    })
    expect(scrollbarTrack).toBeInTheDocument()
    expect(scrollbarTrack).toHaveAttribute('aria-orientation', 'horizontal')
    expect(scrollbarTrack).toHaveStyle({ position: 'sticky', bottom: '0' })

    // Test bidirectional synchronization
    scrollContainer.scrollLeft = 400
    fireEvent.scroll(scrollContainer)
    await waitFor(() => expect(scrollbarTrack.scrollLeft).toBe(400))
  })

  it('filters by Untagged Stock card, shows untagged items with UNTAGGED badges and inline Generate button', async () => {
    renderTags()

    // Find and click the Untagged Stock metric card
    const untaggedCard = screen.getByText('Untagged Stock').closest('div')!
    fireEvent.click(untaggedCard)

    // Verify untagged items are displayed
    expect(await screen.findByText('EAR-000099')).toBeTruthy()
    expect(screen.getAllByText('UNTAGGED').length).toBeGreaterThan(0)
    expect(screen.getByRole('button', { name: /^Generate$/i })).toBeTruthy()

    // Click Generate on the untagged row to open GenerateTagModal
    const inlineGenBtn = screen.getByRole('button', { name: /^Generate$/i })
    fireEvent.click(inlineGenBtn)

    expect(await screen.findByText('Generate Jewellery Tag')).toBeTruthy()
  })
})

