import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { Pos } from './Pos'
import { toast } from 'sonner'
import type { TagItem } from '@/api/tagApi'

vi.mock('@/store/AuthContext', () => ({
  useAuth: () => ({
    user: {
      id: 'usr-admin',
      firstName: 'Admin',
      lastName: 'Manager',
      role: 'ADMIN',
      companyId: 'cmur6n8zq0001yrhme2umaf3i',
      branchId: 'cmur6n96l0003yrhm1xkl1wuo',
    },
    isAuthenticated: true,
  }),
}))

vi.mock('sonner', () => ({
  toast: Object.assign(vi.fn(), {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
  }),
}))

const mockDbTags: TagItem[] = [
  {
    id: 'tag-db-1',
    tagNumber: 'TAG-10045',
    sku: 'SKU-4421',
    huid: 'HD89A1',
    category: 'Rings',
    metal: 'Gold',
    purity: '22K',
    grossWeight: 5.42,
    netWeight: 5.2,
    fineWeight: 4.76,
    branch: 'Showroom Main',
    price: 42500,
    status: 'AVAILABLE',
    createdAt: '2026-10-10T10:00:00.000Z',
  },
  {
    id: 'tag-db-2',
    tagNumber: 'TAG-10047',
    sku: 'SKU-4423',
    huid: 'HD89A3',
    category: 'Necklace',
    metal: 'Gold',
    purity: '22K',
    grossWeight: 24.15,
    netWeight: 23.8,
    fineWeight: 21.82,
    branch: 'Showroom Main',
    price: 185000,
    status: 'AVAILABLE',
    createdAt: '2026-10-10T10:00:00.000Z',
  },
]

describe('POS Barcode Scanner & Tag Management Workflow', () => {
  let queryClient: QueryClient

  beforeEach(() => {
    queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false },
        mutations: { retry: false },
      },
    })
  })

  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
    vi.clearAllMocks()
    localStorage.clear()
    sessionStorage.clear()
  })

  function renderPos(initialUrl = '/pos') {
    return render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={[initialUrl]}>
          <Routes>
            <Route path="/pos" element={<Pos />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    )
  }

  it('scans an item by exact tag number and adds it to the cart', async () => {
    const fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input)
      if (url.includes('/tags')) {
        return new Response(JSON.stringify(mockDbTags), {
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

    renderPos()

    const barcodeInput = screen.getByTestId('barcode-input')
    expect(barcodeInput).toBeTruthy()

    // Scan TAG-10045
    fireEvent.change(barcodeInput, { target: { value: 'TAG-10045' } })
    fireEvent.keyDown(barcodeInput, { key: 'Enter' })

    // Toast confirmation
    expect(toast.success).toHaveBeenCalledWith(expect.stringContaining('TAG-10045'))

    // Cart table now displays the item
    expect(await screen.findByText('TAG-10045')).toBeTruthy()
  })

  it('scans an item by numeric suffix (e.g. 10045 or 10047) or HUID', async () => {
    const fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input)
      if (url.includes('/tags')) {
        return new Response(JSON.stringify(mockDbTags), {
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

    renderPos()

    const barcodeInput = screen.getByTestId('barcode-input')

    // Scan using numeric suffix "10047"
    fireEvent.change(barcodeInput, { target: { value: '10047' } })
    fireEvent.keyDown(barcodeInput, { key: 'Enter' })

    expect(toast.success).toHaveBeenCalledWith(expect.stringContaining('TAG-10047'))
    expect(await screen.findByText('TAG-10047')).toBeTruthy()

    // Scan using HUID "HD89A1"
    fireEvent.change(barcodeInput, { target: { value: 'HD89A1' } })
    fireEvent.keyDown(barcodeInput, { key: 'Enter' })

    expect(toast.success).toHaveBeenCalledWith(expect.stringContaining('TAG-10045'))
    expect(await screen.findByText('TAG-10045')).toBeTruthy()
  })

  it('increments quantity when an existing item is rescanned', async () => {
    const fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input)
      if (url.includes('/tags')) {
        return new Response(JSON.stringify(mockDbTags), {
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

    renderPos()

    const barcodeInput = screen.getByTestId('barcode-input')

    // First scan
    fireEvent.change(barcodeInput, { target: { value: 'TAG-10045' } })
    fireEvent.keyDown(barcodeInput, { key: 'Enter' })

    expect(await screen.findByText('TAG-10045')).toBeTruthy()

    // Second scan of same tag
    fireEvent.change(barcodeInput, { target: { value: 'TAG-10045' } })
    fireEvent.keyDown(barcodeInput, { key: 'Enter' })

    // Toast called again
    expect(toast.success).toHaveBeenCalledTimes(2)

    // Verify row is not duplicated in table
    const rows = screen.getAllByText('TAG-10045')
    expect(rows.length).toBe(1)
  })

  it('displays autocomplete suggestions and allows clicking a tag to add to cart', async () => {
    const fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input)
      if (url.includes('/tags')) {
        return new Response(JSON.stringify(mockDbTags), {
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

    renderPos()

    const barcodeInput = screen.getByTestId('barcode-input')

    // Type partial search "10047"
    fireEvent.change(barcodeInput, { target: { value: '10047' } })

    // Autocomplete dropdown opens
    const suggestions = await screen.findByTestId('tag-suggestions')
    expect(suggestions).toBeTruthy()
    expect(screen.getByText(/TAG-10047/)).toBeTruthy()

    // Click suggestion
    fireEvent.click(screen.getByText(/TAG-10047/))

    // Added to cart
    expect(await screen.findByText('TAG-10047')).toBeTruthy()
  })

  it('opens camera scanner modal and adds item when test tag is clicked', async () => {
    const fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input)
      if (url.includes('/tags')) {
        return new Response(JSON.stringify(mockDbTags), {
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

    renderPos()

    // Camera button is present
    const cameraBtn = screen.getByTestId('camera-scanner-btn')
    expect(cameraBtn).toBeTruthy()

    // Click camera button to open modal
    fireEvent.click(cameraBtn)

    // Modal is opened
    expect(await screen.findByText('Barcode & QR Scanner')).toBeTruthy()

    // Click quick test tag button in the modal
    const testTagBtn = screen.getByTestId('quick-tag-TAG-10045')
    expect(testTagBtn).toBeTruthy()
    fireEvent.click(testTagBtn)

    // Modal closes and item is added to cart
    await waitFor(() => {
      expect(screen.queryByText('Barcode & QR Scanner')).toBeNull()
    })
    expect(await screen.findByText('TAG-10045')).toBeTruthy()
  })

  it('handles hardware barcode scanner keystroke wedge listener from outside input', async () => {
    const fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input)
      if (url.includes('/tags')) {
        return new Response(JSON.stringify(mockDbTags), {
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

    renderPos()

    // Simulating rapid key events as sent by handheld USB HID barcode scanners
    const code = 'TAG-10045'
    for (const char of code) {
      fireEvent.keyDown(window, { key: char })
    }
    fireEvent.keyDown(window, { key: 'Enter' })

    // Successfully processed and added to cart
    expect(await screen.findByText('TAG-10045')).toBeTruthy()
    expect(toast.success).toHaveBeenCalledWith(expect.stringContaining('TAG-10045'))
  })

  it('falls back to server API search when tag is not in initial local list', async () => {
    const remoteTag: TagItem = {
      id: 'tag-remote-99',
      tagNumber: 'TAG-99999',
      sku: 'SKU-9999',
      huid: 'HD9999',
      category: 'Bangles',
      metal: 'Gold',
      purity: '22K',
      grossWeight: 18.5,
      netWeight: 18.0,
      fineWeight: 16.5,
      branch: 'Showroom Main',
      price: 145000,
      status: 'AVAILABLE',
      createdAt: '2026-10-10T10:00:00.000Z',
    }

    const fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input)
      if (url.includes('/tags') && url.includes('search=TAG-99999')) {
        return new Response(JSON.stringify([remoteTag]), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        })
      }
      if (url.includes('/tags')) {
        return new Response(JSON.stringify(mockDbTags), {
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

    renderPos()

    const barcodeInput = screen.getByTestId('barcode-input')
    fireEvent.change(barcodeInput, { target: { value: 'TAG-99999' } })
    fireEvent.keyDown(barcodeInput, { key: 'Enter' })

    // Fetched from live API and added to cart
    expect(await screen.findByText('TAG-99999')).toBeTruthy()
    expect(screen.getByText('Bangles')).toBeTruthy()
  })

  it('displays error toast when non-existent tag is scanned', async () => {
    const fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input)
      if (url.includes('/tags') && url.includes('search=')) {
        return new Response(JSON.stringify([]), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        })
      }
      return new Response(JSON.stringify(mockDbTags), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      })
    })
    vi.stubGlobal('fetch', fetch)

    renderPos()

    const barcodeInput = screen.getByTestId('barcode-input')
    fireEvent.change(barcodeInput, { target: { value: 'UNKNOWN-00000' } })
    fireEvent.keyDown(barcodeInput, { key: 'Enter' })

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith('No jewellery tag or barcode found matching "UNKNOWN-00000".')
    })
  })
})

