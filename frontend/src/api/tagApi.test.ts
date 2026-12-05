import { afterEach, describe, expect, it, vi } from 'vitest'
import { tagApi, type TagItem } from './tagApi'

afterEach(() => {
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

describe('tagApi', () => {
  it('loads tag inventory from the schema-backed list route', async () => {
    const fetch = vi.fn(async () => new Response(JSON.stringify([tag]), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    }))
    vi.stubGlobal('fetch', fetch)

    await expect(tagApi.getTags()).resolves.toEqual({
      items: [tag],
      total: 1,
      page: 1,
      limit: 1,
      totalPages: 1,
    })
    expect(fetch).toHaveBeenCalledWith(
      expect.stringMatching(/\/tags$/),
      expect.objectContaining({ headers: expect.objectContaining({ 'Content-Type': 'application/json' }) }),
    )
  })

  it('loads a tag detail from its tenant-scoped detail route', async () => {
    const fetch = vi.fn(async () => new Response(JSON.stringify(tag), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    }))
    vi.stubGlobal('fetch', fetch)

    await expect(tagApi.getTagById(tag.id)).resolves.toEqual(tag)
    expect(fetch).toHaveBeenCalledWith(
      expect.stringMatching(/\/tags\/tag-1$/),
      expect.objectContaining({ headers: expect.objectContaining({ 'Content-Type': 'application/json' }) }),
    )
  })
})
