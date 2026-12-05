import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { Developer } from './Developer'
import { developerApi } from '@/api/developerApi'
import { apiClient } from '@/api/apiClient'

vi.mock('sonner', () => ({
  toast: Object.assign(vi.fn(), {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
  }),
}))

const mockApiKeys = [
  {
    id: 'key-test-1',
    name: 'Showroom POS Terminal Key',
    keyPrefix: 'jwl_live_7f82b4',
    scopes: ['pos:write', 'sales:read'],
    environment: 'production' as const,
    status: 'ACTIVE' as const,
    createdAt: '2026-11-01T00:00:00.000Z',
    lastUsedAt: '2026-11-20T10:00:00.000Z',
    expiresAt: null,
  },
  {
    id: 'key-test-revoked',
    name: 'Legacy Counter Scanner',
    keyPrefix: 'jwl_test_998877',
    scopes: ['inventory:read'],
    environment: 'test' as const,
    status: 'REVOKED' as const,
    createdAt: '2026-10-01T00:00:00.000Z',
    lastUsedAt: null,
    expiresAt: null,
  },
]

const mockWebhooks = [
  {
    id: 'wh-test-1',
    url: 'https://example.com/api/test-webhook',
    description: 'Central Accounting Webhook',
    secret: 'whsec_test_secret_12345',
    events: ['sales.invoice_created'],
    status: 'ACTIVE' as const,
    createdAt: '2026-11-01T00:00:00.000Z',
    lastDeliveredAt: '2026-11-20T10:00:00.000Z',
    lastDeliveryStatus: 200,
    failureCount: 0,
  },
]

const mockLogs = [
  {
    id: 'log-ok',
    webhookId: 'wh-test-1',
    event: 'sales.invoice_created',
    statusCode: 200,
    durationMs: 100,
    payloadPreview: '{"invoice":"INV-1"}',
    deliveredAt: '2026-11-20T10:00:00.000Z',
    status: 'SUCCESS' as const,
  },
  {
    id: 'log-err',
    webhookId: 'wh-test-1',
    event: 'sales.payment_received',
    statusCode: 500,
    durationMs: 200,
    payloadPreview: '{"payment":"PAY-1"}',
    deliveredAt: '2026-11-20T09:50:00.000Z',
    status: 'FAILED' as const,
    errorMessage: 'Endpoint returned HTTP 500',
  },
]

const mockHealth = {
  service: 'jewelos-backend',
  version: '1.0.0',
  status: 'HEALTHY' as const,
  uptimeSeconds: 7200,
  timestamp: '2026-11-21T10:00:00.000Z',
  nodeVersion: 'v20.18.0',
  platform: 'Windows (win32)',
  arch: 'x64',
  pid: 1234,
  memory: {
    heapTotalMb: 96,
    heapUsedMb: 48,
    rssMb: 120,
    percentUsed: 50,
  },
  database: {
    status: 'CONNECTED' as const,
    latencyMs: 2,
    host: '127.0.0.1',
    port: 5432,
    name: 'jewelos',
    engine: 'PostgreSQL 17.0',
    tableStats: [
      { table: 'Companies & Organizations', count: 1 },
      { table: 'Inventory Items (Live Stock)', count: 25 },
    ],
  },
}

const mockEnv = {
  nodeEnv: 'development',
  port: 3000,
  appVersion: '1.0.0',
  databaseUrlMasked: 'postgresql://postgres:••••••••@127.0.0.1:5432/jewelos',
  frontendOrigins: ['http://localhost:5174'],
  jwtAlgorithm: 'HS256',
  jwtExpiry: '1d',
  storageEngine: 'Local File System',
  uploadsDir: 'D:\\JEWELOS\\uploads',
  features: [
    {
      name: 'Multi-Branch Inventory & Stock Transfers',
      key: 'FEATURE_STOCK_TRANSFERS',
      enabled: true,
      description: 'Authorized inter-branch stock movements',
    },
  ],
}

function mockAllDeveloperEndpoints() {
  vi.spyOn(developerApi, 'getApiKeys').mockResolvedValue(mockApiKeys)
  vi.spyOn(developerApi, 'getWebhooks').mockResolvedValue(mockWebhooks)
  vi.spyOn(developerApi, 'getDeliveryLogs').mockResolvedValue(mockLogs)
  vi.spyOn(developerApi, 'getSystemHealth').mockResolvedValue(mockHealth)
  vi.spyOn(developerApi, 'getEnvironmentConfig').mockResolvedValue(mockEnv)
}

function renderDeveloper(initialUrl = '/developer?tab=keys') {
  return render(
    <MemoryRouter initialEntries={[initialUrl]}>
      <Routes>
        <Route path="/developer" element={<Developer />} />
        <Route path="/developer/:tab" element={<Developer />} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('Developer & System Page Component & API Contract', () => {
  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
  })

  it('unwraps apiClient JSON responses directly without requiring res.data', async () => {
    const getSpy = vi.spyOn(apiClient, 'get').mockResolvedValueOnce({
      success: true,
      webhooks: mockWebhooks,
    } as never)

    const result = await developerApi.getWebhooks()
    expect(getSpy).toHaveBeenCalledWith('/developer/webhooks')
    expect(result).toEqual(mockWebhooks)
  })

  it('renders Developer / System without duplicate breadcrumb or duplicate horizontal tab bar', async () => {
    mockAllDeveloperEndpoints()

    renderDeveloper('/developer?tab=keys')

    expect(screen.getByRole('heading', { name: /Developer \/ System/i })).toBeInTheDocument()
    expect(screen.getByText('API Keys & Secrets')).toBeInTheDocument()

    // Duplicate local Back button & duplicate horizontal tab buttons must not be rendered
    expect(screen.queryByText('← Back')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Webhooks & Events' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'System Health & DB' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Environment Config' })).not.toBeInTheDocument()

    expect(await screen.findByText('Showroom POS Terminal Key')).toBeInTheDocument()
    expect(screen.getByText(/jwl_live_7f82b4/)).toBeInTheDocument()
  })

  it('displays visible error alert banner instead of silently showing empty state on API failure', async () => {
    vi.spyOn(developerApi, 'getApiKeys').mockRejectedValue(new Error('401 Unauthorized'))
    vi.spyOn(developerApi, 'getWebhooks').mockRejectedValue(new Error('Network down'))
    vi.spyOn(developerApi, 'getDeliveryLogs').mockResolvedValue([])
    vi.spyOn(developerApi, 'getSystemHealth').mockResolvedValue(mockHealth)
    vi.spyOn(developerApi, 'getEnvironmentConfig').mockResolvedValue(mockEnv)

    renderDeveloper('/developer?tab=webhooks')

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent(/Failed to load some Developer \/ System data/i)
    expect(alert).toHaveTextContent(/Webhooks: Network down/i)
    expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument()
  })

  it('computes real delivery health metrics, renders Test Ping inspector modal, and supports pause toggle', async () => {
    mockAllDeveloperEndpoints()
    vi.spyOn(developerApi, 'testWebhook').mockResolvedValue({
      id: 'log-ping-1',
      webhookId: 'wh-test-1',
      event: 'system.ping',
      statusCode: 200,
      durationMs: 25,
      payloadPreview: '{"event":"system.ping"}',
      deliveredAt: '2026-11-21T10:05:00.000Z',
      status: 'SUCCESS',
      signatureHeader: 't=2026-11-21T10:05:00.000Z,v1=abcdef',
      simulated: true,
    })
    vi.spyOn(developerApi, 'updateWebhook').mockResolvedValue({
      ...mockWebhooks[0],
      status: 'PAUSED',
    })

    renderDeveloper('/developer?tab=webhooks')

    expect(await screen.findByText('Active Webhook Endpoints')).toBeInTheDocument()
    expect(screen.getAllByText('https://example.com/api/test-webhook').length).toBeGreaterThanOrEqual(1)

    // Computed from mockLogs (1 ok, 1 fail -> 50%, avg (100+200)/2 = 150ms), NOT hardcoded 99.8%
    expect(screen.getByText('50%')).toBeInTheDocument()
    expect(screen.getByText('Avg latency 150ms (1 failed)')).toBeInTheDocument()

    // Trigger Test Ping and check inspection modal opens
    fireEvent.click(screen.getByRole('button', { name: /Test Ping/i }))
    expect(await screen.findByText('Webhook Delivery Inspection')).toBeInTheDocument()
    expect(screen.getByText('t=2026-11-21T10:05:00.000Z,v1=abcdef')).toBeInTheDocument()

    // Pause webhook
    fireEvent.click(screen.getByRole('button', { name: 'Pause' }))
    await waitFor(() => {
      expect(developerApi.updateWebhook).toHaveBeenCalledWith('wh-test-1', { status: 'PAUSED' })
    })
  })

  it('switches to System Health & DB via /developer/health path param and displays PostgreSQL telemetry', async () => {
    mockAllDeveloperEndpoints()

    renderDeveloper('/developer/health')

    expect(await screen.findByText(/JewelOS Backend & PostgreSQL Engine are Operational/i)).toBeInTheDocument()
    expect(screen.getByText('PostgreSQL 17.0')).toBeInTheDocument()
    expect(screen.getByText('Live PostgreSQL Table Row Statistics')).toBeInTheDocument()
    expect(screen.getByText('Inventory Items (Live Stock)')).toBeInTheDocument()
  })

  it('switches to Environment Config tab and displays masked settings', async () => {
    mockAllDeveloperEndpoints()

    renderDeveloper('/developer?tab=env')

    expect(await screen.findByText('Environment & Security Variables')).toBeInTheDocument()
    expect(screen.getByText('postgresql://postgres:••••••••@127.0.0.1:5432/jewelos')).toBeInTheDocument()
    expect(screen.getByText('HS256 (Validity: 1d)')).toBeInTheDocument()
    expect(screen.getByText('Multi-Branch Inventory & Stock Transfers')).toBeInTheDocument()
  })

  it('opens Generate API Key modal, handles creation, and allows deleting revoked keys via confirm dialog', async () => {
    mockAllDeveloperEndpoints()
    vi.spyOn(developerApi, 'createApiKey').mockResolvedValue({
      apiKey: {
        id: 'key-new-1',
        name: 'New Mobile Scanner',
        keyPrefix: 'jwl_live_112233',
        scopes: ['inventory:read'],
        environment: 'production',
        status: 'ACTIVE',
        createdAt: new Date().toISOString(),
        lastUsedAt: null,
        expiresAt: null,
      },
      rawSecret: 'jwl_live_112233445566778899aabbcc',
    })
    vi.spyOn(developerApi, 'deleteApiKey').mockResolvedValue(true)

    renderDeveloper('/developer?tab=keys')

    const generateBtn = await screen.findByRole('button', { name: /Generate New Key/i })
    fireEvent.click(generateBtn)

    expect(screen.getByText('Key Name / Application Purpose *')).toBeInTheDocument()

    const nameInput = screen.getByPlaceholderText(/Warehouse Barcode Scanner/i)
    fireEvent.change(nameInput, { target: { value: 'New Mobile Scanner' } })

    const submitBtn = screen.getByRole('button', { name: 'Generate API Key' })
    fireEvent.click(submitBtn)

    await waitFor(() => {
      expect(developerApi.createApiKey).toHaveBeenCalledWith(
        expect.objectContaining({ name: 'New Mobile Scanner' }),
      )
    })

    expect(await screen.findByText('API Key Generated Successfully')).toBeInTheDocument()
    expect(screen.getByDisplayValue('jwl_live_112233445566778899aabbcc')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /I have saved my secret key/i }))

    // Permanent delete on revoked key opens themed ConfirmDialog instead of window.confirm
    fireEvent.click(screen.getByRole('button', { name: 'Permanently delete Legacy Counter Scanner' }))
    expect(await screen.findByText('Permanently Delete API Key')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Delete Permanently' }))

    await waitFor(() => {
      expect(developerApi.deleteApiKey).toHaveBeenCalledWith('key-test-revoked')
    })
  })
})
