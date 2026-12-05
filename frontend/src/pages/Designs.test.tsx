import { describe, expect, it, vi, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { Designs } from './Designs'
import { CadModels } from './CadModels'
import { SeasonalCollections } from './SeasonalCollections'
import { Sidebar } from '@/layouts/Sidebar'
import { designApi } from '@/api/designApi'

vi.mock('@/store/AuthContext', () => ({
  useAuth: () => ({
    user: { id: 'usr-1', firstName: 'Admin', role: 'ADMIN' },
    isAuthenticated: true,
    logout: vi.fn(),
  }),
  useHasPermission: () => true,
}))

vi.mock('@/api/designApi', () => ({
  designApi: {
    getDesigns: vi.fn(),
    getCadModels: vi.fn(),
    getCollections: vi.fn(),
    getDesignById: vi.fn(),
    createDesign: vi.fn(),
    updateDesign: vi.fn(),
    deleteDesign: vi.fn(),
    createCadModel: vi.fn(),
    updateCadModelStatus: vi.fn(),
    downloadCadFile: vi.fn(),
    createCollection: vi.fn(),
    updateCollection: vi.fn(),
    deleteCollection: vi.fn(),
    addDesignsToCollection: vi.fn(),
    removeDesignFromCollection: vi.fn(),
  },
}))

describe('Design & CAD Module — 3 Distinct Submenu Pages and Navigation', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(designApi.getDesigns).mockResolvedValue([
      {
        id: 'des-1',
        designNumber: 'DES-001',
        name: 'Royal Kundan Choker',
        category: 'NECKLACES',
        metal: 'GOLD_22K',
        purity: '22K',
        style: 'Temple / Antique',
        status: 'ACTIVE',
        companyId: 'comp-1',
        branchId: 'br-1',
        createdAt: '2026-11-04T00:00:00Z',
        updatedAt: '2026-11-04T00:00:00Z',
        cadModels: [],
        collections: [],
      },
    ])

    vi.mocked(designApi.getCadModels).mockResolvedValue([
      {
        id: 'cad-1',
        fileName: 'choker_v1.3dm',
        fileFormat: '3DM',
        fileSize: 1048576,
        filePath: 'uploads/cad/test.3dm',
        version: 'v1.0',
        software: 'MatrixGold',
        status: 'APPROVED',
        companyId: 'comp-1',
        createdAt: '2026-11-04T00:00:00Z',
        updatedAt: '2026-11-04T00:00:00Z',
        design: {
          id: 'des-1',
          designCode: 'DES-001',
          name: 'Royal Kundan Choker',
        },
      },
    ])

    vi.mocked(designApi.getCollections).mockResolvedValue([
      {
        id: 'col-1',
        name: 'Diwali Heritage 2026',
        season: 'FESTIVE',
        year: 2026,
        status: 'ACTIVE',
        description: 'Heritage festive line',
        companyId: 'comp-1',
        createdAt: '2026-11-04T00:00:00Z',
        updatedAt: '2026-11-04T00:00:00Z',
        designs: [],
      },
    ])
  })

  it('renders Design Catalog page independently with title, search, and designs', async () => {
    render(
      <MemoryRouter initialEntries={['/designs']}>
        <Designs />
      </MemoryRouter>
    )

    expect(screen.getByText('Design Catalog')).toBeInTheDocument()
    expect(screen.getByText(/New Design/i)).toBeInTheDocument()
    expect(screen.getByPlaceholderText(/search by code/i)).toBeInTheDocument()

    await waitFor(() => {
      expect(screen.getByText('DES-001')).toBeInTheDocument()
      expect(screen.getByText('Royal Kundan Choker')).toBeInTheDocument()
    })
  })

  it('renders CAD Models page independently with title, upload button, and model list', async () => {
    render(
      <MemoryRouter initialEntries={['/designs/cad']}>
        <CadModels />
      </MemoryRouter>
    )

    expect(screen.getByRole('heading', { level: 1, name: 'CAD Models' })).toBeInTheDocument()
    expect(screen.getByText(/Upload CAD Model/i)).toBeInTheDocument()
    expect(screen.getByPlaceholderText(/search by cad number/i)).toBeInTheDocument()

    await waitFor(() => {
      expect(screen.getByText('choker_v1.3dm')).toBeInTheDocument()
      expect(screen.getByText('MatrixGold')).toBeInTheDocument()
    })
  })

  it('renders Seasonal Collections page independently with title, create button, and collection list', async () => {
    render(
      <MemoryRouter initialEntries={['/designs/collections']}>
        <SeasonalCollections />
      </MemoryRouter>
    )

    expect(screen.getByRole('heading', { level: 1, name: 'Seasonal Collections' })).toBeInTheDocument()
    expect(screen.getByText(/Create Collection/i)).toBeInTheDocument()
    expect(screen.getByPlaceholderText(/search by collection code/i)).toBeInTheDocument()

    await waitFor(() => {
      expect(screen.getByText('Diwali Heritage 2026')).toBeInTheDocument()
      expect(screen.getByText('Heritage festive line')).toBeInTheDocument()
    })
  })

  it('verifies Sidebar includes all 3 distinct submenu links under Design & CAD', () => {
    render(
      <MemoryRouter initialEntries={['/designs']}>
        <Sidebar isOpen={true} onClose={vi.fn()} />
      </MemoryRouter>
    )

    const designCatalogLink = screen.getByRole('link', { name: 'Design Catalog' })
    const cadModelsLink = screen.getByRole('link', { name: 'CAD Models' })
    const seasonalCollectionsLink = screen.getByRole('link', { name: 'Seasonal Collections' })

    expect(designCatalogLink).toBeInTheDocument()
    expect(designCatalogLink).toHaveAttribute('href', '/designs')

    expect(cadModelsLink).toBeInTheDocument()
    expect(cadModelsLink).toHaveAttribute('href', '/designs/cad')

    expect(seasonalCollectionsLink).toBeInTheDocument()
    expect(seasonalCollectionsLink).toHaveAttribute('href', '/designs/collections')
  })
})
