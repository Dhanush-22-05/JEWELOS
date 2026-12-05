import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { CRMOffers } from './CRMOffers'
import { campaignApi } from '@/api/campaignApi'

vi.mock('@/api/campaignApi', () => ({
  campaignApi: {
    context: vi.fn(),
    list: vi.fn(),
    analytics: vi.fn(),
    audience: vi.fn(),
    create: vi.fn(),
    upload: vi.fn(),
    updateConsent: vi.fn(),
    dispatch: vi.fn(),
    schedule: vi.fn(),
    deliveries: vi.fn(),
    retry: vi.fn(),
    cancel: vi.fn(),
    delete: vi.fn(),
  },
}))

const analytics = {
  totalCampaigns: 0,
  activeOffers: 0,
  scheduledCampaigns: 0,
  totalEligibleRecipients: 0,
  sent: 0,
  delivered: 0,
  failed: 0,
  excluded: 0,
  deliveryRate: null,
  clicked: null,
  redeemed: null,
  byChannel: [],
  note: 'Provider events only.',
}

function renderPage() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(<QueryClientProvider client={queryClient}><CRMOffers /></QueryClientProvider>)
}

describe('CRMOffers', () => {
  afterEach(() => {
    cleanup()
    vi.clearAllMocks()
  })

  it('renders the campaign sections and exposes provider readiness transparently', async () => {
    vi.mocked(campaignApi.context).mockResolvedValue({
      companies: [{ id: 'company-1', name: 'Company One' }],
      companyWideCompanies: ['company-1'],
      branches: [],
      providers: { WHATSAPP: false, SMS: false, EMAIL: false },
    })
    vi.mocked(campaignApi.list).mockResolvedValue({ campaigns: [], total: 0, page: 1, pageSize: 100 })
    vi.mocked(campaignApi.analytics).mockResolvedValue(analytics)

    renderPage()

    expect(await screen.findAllByText('Offers & Festive Campaigns')).toHaveLength(2)
    expect(screen.getByRole('button', { name: /Campaign Dashboard/ })).toBeTruthy()
    expect(screen.getByRole('button', { name: /All Campaigns/ })).toBeTruthy()
    expect(screen.getAllByRole('navigation', { name: 'Campaign sections' })[0].querySelectorAll('button')).toHaveLength(4)
    expect(screen.queryByRole('button', { name: /Campaign Delivery History/ })).toBeNull()
    expect(screen.queryByRole('button', { name: /Campaign Analytics/ })).toBeNull()
    expect(screen.getAllByRole('combobox', { name: 'Campaign delivery channel' })).toHaveLength(1)
    fireEvent.click(screen.getByRole('button', { name: /All Campaigns/ }))
    expect(screen.getByText('All campaigns')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /Campaign Dashboard/ }))
    expect(screen.getByText('Campaign performance')).toBeTruthy()
    expect(await screen.findByText(/Delivery providers are not configured/)).toBeTruthy()
  })

  it('opens the validated draft offer form without inserting placeholder customer data', async () => {
    vi.mocked(campaignApi.context).mockResolvedValue({
      companies: [{ id: 'company-1', name: 'Company One' }],
      companyWideCompanies: ['company-1'],
      branches: [],
      providers: { WHATSAPP: false, SMS: false, EMAIL: false },
    })
    vi.mocked(campaignApi.list).mockResolvedValue({ campaigns: [], total: 0, page: 1, pageSize: 100 })
    vi.mocked(campaignApi.analytics).mockResolvedValue(analytics)

    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: /Create New Offer/ }))

    expect(screen.getByLabelText('Offer title')).toBeTruthy()
    expect(screen.getByLabelText('Offer description / promotional message')).toBeTruthy()
    expect(screen.queryByText(/Arun Kumar|Priya Mehta/)).toBeNull()
    const image = new File(['image'], 'diwali-poster.png', { type: 'image/png' })
    fireEvent.change(screen.getByLabelText(/Promotional image/), { target: { files: [image] } })
    expect(screen.getByText('diwali-poster.png')).toBeTruthy()

    // Delete button appears after upload
    const deleteBtn = screen.getByRole('button', { name: /Delete diwali-poster\.png/i })
    expect(deleteBtn).toBeTruthy()

    // Clicking delete button removes the image
    fireEvent.click(deleteBtn)
    expect(screen.queryByText('diwali-poster.png')).toBeNull()

    // Allows multiple images to be selected
    const image1 = new File(['image1'], 'diwali-poster-1.png', { type: 'image/png' })
    const image2 = new File(['image2'], 'diwali-poster-2.png', { type: 'image/png' })
    fireEvent.change(screen.getByLabelText(/Promotional image/), { target: { files: [image1, image2] } })
    expect(screen.getByText('diwali-poster-1.png')).toBeTruthy()
    expect(screen.getByText('diwali-poster-2.png')).toBeTruthy()
    expect(screen.getByRole('button', { name: /Delete diwali-poster-1\.png/i })).toBeTruthy()
    expect(screen.getByRole('button', { name: /Delete diwali-poster-2\.png/i })).toBeTruthy()
  })

  it('selects all eligible matching customers across audience pages', async () => {
    vi.mocked(campaignApi.context).mockResolvedValue({
      companies: [{ id: 'company-1', name: 'Company One' }],
      companyWideCompanies: ['company-1'],
      branches: [],
      providers: { WHATSAPP: true, SMS: false, EMAIL: false },
    })
    vi.mocked(campaignApi.list).mockResolvedValue({ campaigns: [], total: 0, page: 1, pageSize: 25 })
    vi.mocked(campaignApi.analytics).mockResolvedValue(analytics)
    vi.mocked(campaignApi.audience).mockResolvedValue({
      customers: [],
      eligibleCount: 2,
      eligibleCustomerIds: ['customer-1', 'customer-2'],
      excludedCount: 0,
      excludedReasons: {},
      page: 1,
      pageSize: 25,
      total: 2,
      truncated: false,
      channel: 'WHATSAPP',
    })

    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: /Customer Audience/ }))
    fireEvent.click(await screen.findByRole('button', { name: /Select all eligible matching \(2\)/ }))

    expect(screen.getByText('Selected: 2')).toBeTruthy()
  })

  it('renders festive campaign presets and auto-fills the offer creation form upon selection', async () => {
    vi.mocked(campaignApi.context).mockResolvedValue({
      companies: [{ id: 'company-1', name: 'Company One' }],
      companyWideCompanies: ['company-1'],
      branches: [],
      providers: { WHATSAPP: true, SMS: false, EMAIL: false },
    })
    vi.mocked(campaignApi.list).mockResolvedValue({ campaigns: [], total: 0, page: 1, pageSize: 25 })
    vi.mocked(campaignApi.analytics).mockResolvedValue(analytics)

    renderPage()

    expect(await screen.findByText('Popular Jewellery Festive Campaign Templates')).toBeTruthy()
    expect(screen.getByText(/Diwali Dhamaka/)).toBeTruthy()
    expect(screen.getByText(/Dhanteras Shubh Muhurat/)).toBeTruthy()

    // Click Diwali Dhamaka template button
    fireEvent.click(screen.getByText(/Diwali Dhamaka/))

    // Should switch to Create Offer form and prefill title and description
    expect(screen.getByLabelText('Offer title')).toHaveValue('Diwali Dhamaka - Zero Making Charges')
    expect(screen.getByLabelText('Offer description / promotional message')).toHaveValue(
      'Celebrate Diwali with zero making charges on all 22K gold & diamond jewellery. Limited time festive offer!'
    )
    expect(screen.getByLabelText(/Start date/)).not.toHaveValue('')
    expect(screen.getByLabelText(/Expiry date/)).not.toHaveValue('')
  })

  it('renders prominent header create button and empty state action buttons on dashboard', async () => {
    vi.mocked(campaignApi.context).mockResolvedValue({
      companies: [{ id: 'company-1', name: 'Company One' }],
      companyWideCompanies: ['company-1'],
      branches: [],
      providers: { WHATSAPP: false, SMS: false, EMAIL: false },
    })
    vi.mocked(campaignApi.list).mockResolvedValue({ campaigns: [], total: 0, page: 1, pageSize: 25 })
    vi.mocked(campaignApi.analytics).mockResolvedValue(analytics)

    renderPage()

    // Header "+ Create Offer" button
    const headerCreateBtn = await screen.findByRole('button', { name: /\+ Create Offer/ })
    expect(headerCreateBtn).toBeTruthy()

    // Dashboard empty state buttons (async loaded after listQuery resolves)
    expect(await screen.findByRole('button', { name: /Create Your First Offer/ })).toBeTruthy()
    expect(screen.getByRole('button', { name: /Use Diwali Dhamaka Template/ })).toBeTruthy()

    // Clicking header create button opens the draft offer form
    fireEvent.click(headerCreateBtn)
    expect(screen.getByLabelText('Offer title')).toBeTruthy()
  })

  it('allows deleting draft campaigns from All Campaigns section', async () => {
    vi.mocked(campaignApi.context).mockResolvedValue({
      companies: [{ id: 'company-1', name: 'Company One' }],
      companyWideCompanies: ['company-1'],
      branches: [],
      providers: { WHATSAPP: false, SMS: false, EMAIL: false },
    })
    const mockCampaign = {
      id: 'camp-123',
      companyId: 'company-1',
      branchId: null,
      title: 'Akshaya Tritiya Gold Promo',
      description: 'Special 10% discount',
      imageUrl: null,
      offerType: 'PERCENTAGE_DISCOUNT' as const,
      discountValue: 10,
      startsAt: '2026-11-20T00:00:00.000Z',
      expiresAt: '2026-12-20T00:00:00.000Z',
      applicableItems: [],
      minimumPurchase: null,
      terms: null,
      status: 'DRAFT' as const,
      scheduledAt: null,
      createdAt: '2026-11-20T00:00:00.000Z',
      updatedAt: '2026-11-20T00:00:00.000Z',
      _count: { recipients: 0 },
    }
    vi.mocked(campaignApi.list).mockResolvedValue({ campaigns: [mockCampaign], total: 1, page: 1, pageSize: 25 })
    vi.mocked(campaignApi.analytics).mockResolvedValue(analytics)
    vi.mocked(campaignApi.delete).mockResolvedValue({ success: true, message: 'Draft campaign deleted.' })

    vi.spyOn(window, 'confirm').mockReturnValue(true)

    renderPage()

    // Navigate to All Campaigns
    fireEvent.click(await screen.findByRole('button', { name: /All Campaigns/ }))
    expect(await screen.findByText('Akshaya Tritiya Gold Promo')).toBeTruthy()

    // Find and click Delete button
    const deleteBtn = screen.getByRole('button', { name: /Delete/ })
    expect(deleteBtn).toBeTruthy()
    fireEvent.click(deleteBtn)

    expect(window.confirm).toHaveBeenCalledWith(expect.stringContaining('Akshaya Tritiya Gold Promo'))
    await waitFor(() => {
      expect(campaignApi.delete).toHaveBeenCalledWith('camp-123', 'company-1', undefined)
    })
  })
})
