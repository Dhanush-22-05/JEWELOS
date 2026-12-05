import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { Tags } from './Tags'
import { TagDetails } from './TagDetails'
import type { TagItem } from '@/api/tagApi'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  localStorage.clear()
  sessionStorage.clear()
})

const tag: TagItem = {
  id: 'tag-1',
  tagNumber: 'TAG-0001',
  sku: 'SKU-1',
  huid: null,
  category: 'Rings',
  metal: 'Gold',
  purity: '22K',
  grossWeight: 4.5,
  netWeight: 4.2,
  fineWeight: 3.85,
  branch: 'Main Branch',
  price: 42500,
  status: 'IN_STOCK',
  createdAt: '2026-10-05T00:00:00.000Z',
  updatedAt: '2026-10-06T00:00:00.000Z',
}

describe('Tags workflow', () => {
  it('loads the list and selected tag details from the API without fabricating extensions', async () => {
    const fetch = vi.fn(async (input: RequestInfo | URL) => {
      const body = String(input).endsWith('/tags/tag-1') ? tag : [tag]
      return new Response(JSON.stringify(body), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      })
    })
    vi.stubGlobal('fetch', fetch)
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })

    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={['/tags']}>
          <Routes>
            <Route path="/tags" element={<Tags />} />
            <Route path="/tags/:id" element={<TagDetails />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    )

    fireEvent.click(await screen.findByText('TAG-0001'))
    expect(await screen.findByText('Tag & Hallmark Identification')).toBeTruthy()
    expect(screen.getByText('4.500 g')).toBeTruthy()
    expect(fetch).toHaveBeenCalledWith(expect.stringMatching(/\/tags(\?.*)?$/), expect.any(Object))
    expect(fetch).toHaveBeenCalledWith(expect.stringMatching(/\/tags\/tag-1$/), expect.any(Object))
  })
})
