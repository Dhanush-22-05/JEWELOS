import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, fireEvent, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { Marketing } from './Marketing'

const { mockContext, mockTemplates, mockProviders } = vi.hoisted(() => {
  return {
    mockContext: {
      companies: [{ id: 'comp-1', name: 'JewelOS Main Co' }],
      companyWideCompanies: ['comp-1'],
      branches: [{ companyId: 'comp-1', branchId: 'br-1', name: 'Main Showroom' }],
      providers: { WHATSAPP: true, SMS: false, EMAIL: false },
    },
    mockTemplates: [
      {
        id: 'tpl-1',
        companyId: 'comp-1',
        branchId: null,
        name: 'Diwali Festive Greetings',
        channel: 'WHATSAPP' as const,
        category: 'FESTIVAL' as const,
        festivalName: 'DIWALI',
        subject: 'Shubh Deepavali',
        body: 'Dear {customer_name}, Happy Diwali!',
        variables: ['customer_name'],
        dltTemplateId: null,
        whatsappTemplateName: null,
        status: 'ACTIVE' as const,
        createdAt: '2026-10-01T00:00:00.000Z',
        updatedAt: '2026-10-01T00:00:00.000Z',
      },
    ],
    mockProviders: [
      {
        channel: 'WHATSAPP' as const,
        providerName: 'Meta Cloud API',
        configured: true,
        status: 'CONNECTED' as const,
        details: { phoneNumberId: '108***452' },
      },
      {
        channel: 'SMS' as const,
        providerName: 'DLT SMS Gateway',
        configured: false,
        status: 'DISCONNECTED' as const,
        details: { senderId: 'JWLOS' },
      },
    ],
  }
})

vi.mock('@/api/campaignApi', () => ({
  campaignApi: {
    context: vi.fn().mockResolvedValue(mockContext),
  },
}))

vi.mock('@/api/marketingApi', () => ({
  marketingApi: {
    getTemplates: vi.fn().mockResolvedValue(mockTemplates),
    getProviderStatus: vi.fn().mockResolvedValue(mockProviders),
    createTemplate: vi.fn().mockResolvedValue(mockTemplates[0]),
    updateTemplate: vi.fn().mockResolvedValue(mockTemplates[0]),
    deleteTemplate: vi.fn().mockResolvedValue({ success: true, message: 'Deleted' }),
    sendBroadcast: vi.fn().mockResolvedValue({
      success: true,
      channel: 'WHATSAPP',
      audienceFilter: 'ALL',
      targetedCount: 120,
      mode: 'DISPATCHED_LIVE',
      note: 'Dispatched',
      dispatchedAt: new Date().toISOString(),
      recipientsSample: [],
    }),
  },
}))

function renderMarketing(initialEntries = ['/marketing']) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0 },
    },
  })

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={initialEntries}>
        <Routes>
          <Route path="/marketing" element={<Marketing />} />
          <Route path="/crm-offers" element={<div data-testid="crm-offers-page">Canonical Offers & Campaigns</div>} />
          <Route path="/vip-customers" element={<div data-testid="vip-customers-page">Canonical VIP & Loyalty Rewards</div>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>
  )
}

describe('Marketing Page Component (Canonical WhatsApp & SMS Alerts)', () => {
  afterEach(() => {
    cleanup()
    vi.clearAllMocks()
  })

  it('renders marketing hub with WhatsApp & SMS alerts as canonical focus', async () => {
    renderMarketing(['/marketing'])

    expect(screen.getByText('JewelOS Marketing Hub')).toBeInTheDocument()
    expect(screen.getByText('WhatsApp & SMS Alerts')).toBeInTheDocument()
    expect(
      screen.getByText(/Manage automated WhatsApp & SMS customer alerts, transactional notifications, and broadcast campaigns/i)
    ).toBeInTheDocument()
  })

  it('displays canonical cross-navigation banners to CRM modules and keeps festive campaigns clean', async () => {
    renderMarketing(['/marketing'])

    expect(screen.getByText('VIP & Loyalty Rewards')).toBeInTheDocument()
    expect(screen.getByText(/Managed under CRM & Customers for tiers, points & member benefits/i)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Go to Loyalty' })).toBeInTheDocument()

    // Confirms "Offers & Festive Campaigns" card was removed from Marketing Hub to eliminate duplicate navigation
    expect(screen.queryByText('Offers & Festive Campaigns')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Go to Campaigns' })).not.toBeInTheDocument()
  })

  it('shows multi-channel provider gateway status and automated customer journey triggers', async () => {
    renderMarketing(['/marketing'])

    await waitFor(() => {
      expect(screen.getByText('WhatsApp Business')).toBeInTheDocument()
      expect(screen.getByText('DLT SMS Gateway')).toBeInTheDocument()
      expect(screen.getByText('Automated Customer Journey Triggers')).toBeInTheDocument()
      expect(screen.getByText(/Birthday Greetings/)).toBeInTheDocument()
      expect(screen.getAllByText(/Anniversary Wishes/).length).toBeGreaterThanOrEqual(1)
      expect(screen.getByText(/Invoice Receipt/)).toBeInTheDocument()
      expect(screen.getByText(/Payment Due Reminder/)).toBeInTheDocument()
    })
  })

  it('renders message templates library and allows opening the broadcast modal', async () => {
    renderMarketing(['/marketing'])

    await waitFor(() => {
      expect(screen.getByText('Diwali Festive Greetings')).toBeInTheDocument()
      expect(screen.getByText(/Happy Diwali!/)).toBeInTheDocument()
    })

    const sendBroadcastBtn = screen.getByRole('button', { name: /Send Instant Broadcast/i })
    expect(sendBroadcastBtn).toBeInTheDocument()

    fireEvent.click(sendBroadcastBtn)

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Send Instant Broadcast' })).toBeInTheDocument()
      expect(screen.getByRole('button', { name: /Dispatch Broadcast/i })).toBeInTheDocument()
    })
  })

  it('redirects ?tab=campaigns to canonical CRM Offers & Campaigns (/crm-offers)', async () => {
    renderMarketing(['/marketing?tab=campaigns'])

    await waitFor(() => {
      expect(screen.getByTestId('crm-offers-page')).toBeInTheDocument()
      expect(screen.getByText('Canonical Offers & Campaigns')).toBeInTheDocument()
    })
  })

  it('redirects ?tab=loyalty to canonical VIP & Loyalty Rewards (/vip-customers)', async () => {
    renderMarketing(['/marketing?tab=loyalty'])

    await waitFor(() => {
      expect(screen.getByTestId('vip-customers-page')).toBeInTheDocument()
      expect(screen.getByText('Canonical VIP & Loyalty Rewards')).toBeInTheDocument()
    })
  })

  it('has exactly 1 Create Template button on the page in the templates library', async () => {
    renderMarketing(['/marketing'])

    // Exactly 1 Create Template button on the page (none in top header)
    const createTemplateButtons = screen.getAllByRole('button', { name: /Create Template/i })
    expect(createTemplateButtons).toHaveLength(1)
  })

  it('links Automated Customer Journey Triggers to instant broadcast with pre-selected audience', async () => {
    renderMarketing(['/marketing'])

    // Click Birthday Greetings trigger card
    const birthdayCard = screen.getByText(/Birthday Greetings/i).closest('div[role="button"]')
    expect(birthdayCard).toBeTruthy()
    fireEvent.click(birthdayCard!)

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Send Instant Broadcast' })).toBeInTheDocument()
      const audienceSelect = screen.getByLabelText(/Audience Segment/i) as HTMLSelectElement
      expect(audienceSelect.value).toBe('BIRTHDAY_TODAY')
    })
  })

  it('shows all audience segment items and pre-approved template message preview in broadcast modal without redundant message textarea', async () => {
    renderMarketing(['/marketing'])

    await waitFor(() => {
      expect(screen.getByText('Diwali Festive Greetings')).toBeInTheDocument()
    })

    const sendBroadcastBtn = screen.getByRole('button', { name: /Send Instant Broadcast/i })
    fireEvent.click(sendBroadcastBtn)

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Send Instant Broadcast' })).toBeInTheDocument()
    })

    // Check all audience items exist
    expect(screen.getByText(/Birthday Greetings \(Birthday Today\)/i)).toBeInTheDocument()
    expect(screen.getByText(/Anniversary Wishes \(Anniversary Today\)/i)).toBeInTheDocument()
    expect(screen.getAllByText(/Invoice Receipt & Points/i).length).toBeGreaterThanOrEqual(1)
    expect(screen.getAllByText(/Payment Due Reminder/i).length).toBeGreaterThanOrEqual(1)
    expect(screen.getByText('All Active Customers')).toBeInTheDocument()
    expect(screen.getByText(/VIP Tier Customers/i)).toBeInTheDocument()
    expect(screen.getByText(/High Spenders/i)).toBeInTheDocument()
    expect(screen.getByText(/Inactive Customers/i)).toBeInTheDocument()

    // No redundant message textarea exists
    expect(screen.queryByPlaceholderText(/Namaste \{customer_name\}! Special jewellery festive preview/i)).not.toBeInTheDocument()
    expect(screen.getByText('Template Message Preview')).toBeInTheDocument()
    expect(screen.getByText('✓ Pre-Approved Template Content')).toBeInTheDocument()
    expect(screen.getAllByText('Dear {customer_name}, Happy Diwali!').length).toBeGreaterThanOrEqual(1)
  })

  it('removes redundant company and branch dropdowns and renders active branch badge', async () => {
    renderMarketing(['/marketing'])

    // Redundant dropdowns should not exist
    expect(screen.queryByRole('combobox', { name: /all branches/i })).not.toBeInTheDocument()
    expect(screen.queryByText('All Branches')).not.toBeInTheDocument()

    // Active branch indicator should be displayed
    expect(screen.getByText(/Branch:/i)).toBeInTheDocument()
  })

  it('opens Create Communication Template modal with Broadcast Channel options, offers pre-built templates, rich variables, and channel previews', async () => {
    renderMarketing(['/marketing'])

    const createTemplateBtn = screen.getByTestId('create-template-btn')
    expect(createTemplateBtn).toBeInTheDocument()
    fireEvent.click(createTemplateBtn)

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Create Communication Template' })).toBeInTheDocument()
    })

    // 1. Broadcast Channel * selector must exist with WhatsApp, SMS, and Email options
    expect(screen.getByText(/Broadcast Channel \*/i)).toBeInTheDocument()
    expect(screen.getByTestId('channel-whatsapp-btn')).toBeInTheDocument()
    expect(screen.getByTestId('channel-sms-btn')).toBeInTheDocument()
    expect(screen.getByTestId('channel-email-btn')).toBeInTheDocument()

    // 2. Pre-built templates preset selector must exist
    expect(screen.getByText(/Load from Pre-built Jewellery Templates/i)).toBeInTheDocument()
    const presetSelect = screen.getByTestId('template-preset-select')
    expect(presetSelect).toBeInTheDocument()

    // 3. Rich variables categorized pills exist
    expect(screen.getByRole('button', { name: 'Gold Rates' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Customer & Store' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Loyalty & Offers' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Billing & POS' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Orders & Chits' })).toBeInTheDocument()

    // 4. Live smartphone preview exists for WhatsApp
    expect(screen.getByText(/Live Smartphone Customer Preview/i)).toBeInTheDocument()
    expect(screen.getByText(/Official Business Account • Online/i)).toBeInTheDocument()

    // 5. Switching to SMS shows DLT fields and SMS preview
    fireEvent.click(screen.getByTestId('channel-sms-btn'))
    await waitFor(() => {
      expect(screen.getByText(/TRAI DLT Template ID/i)).toBeInTheDocument()
      expect(screen.getByText(/Live Mobile SMS Customer Preview/i)).toBeInTheDocument()
      expect(screen.getAllByText(/VK-JEWELOS/i).length).toBeGreaterThanOrEqual(1)
    })

    // 6. Switching to Email shows Email Subject and Email preview
    fireEvent.click(screen.getByTestId('channel-email-btn'))
    await waitFor(() => {
      expect(screen.getByText(/Email Subject Line \*/i)).toBeInTheDocument()
      expect(screen.getByText(/Live Email Customer/i)).toBeInTheDocument()
    })

    // 7. Selecting a preset auto-populates the body and updates preview
    fireEvent.change(presetSelect, { target: { value: 'diwali_festive' } })
    await waitFor(() => {
      expect(screen.getByTestId('template-name-input')).toHaveValue('Diwali & Dhanteras Festive Dhamaka')
      expect(screen.getAllByText(/Shubh Deepavali Exclusive Offer/i).length).toBeGreaterThan(0)
    })
  }, 15000)

  it('renders pre-created templates library below filter bar with edit option', async () => {
    renderMarketing(['/marketing'])

    await waitFor(() => {
      expect(screen.getByText('Diwali & Dhanteras Festive Dhamaka')).toBeInTheDocument()
      expect(screen.getByText('Akshaya Tritiya Auspicious Gold Booking')).toBeInTheDocument()
      expect(screen.getByText('Daily Live Gold & Silver Rates Bulletin')).toBeInTheDocument()
    })

    // Verify Edit buttons exist for templates
    const editBtns = screen.getAllByRole('button', { name: /Edit/i })
    expect(editBtns.length).toBeGreaterThan(0)

    // Click Edit on the first template to open edit modal
    fireEvent.click(editBtns[0])
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Edit Communication Template' })).toBeInTheDocument()
      expect(screen.getByRole('button', { name: /Update Template/i })).toBeInTheDocument()
    })
  })
})
