import fs from 'fs'
import path from 'path'
import { prisma } from '../lib/prisma'
import type {
  ApiKey,
  CreateApiKeyDto,
  WebhookEndpoint,
  CreateWebhookDto,
  UpdateWebhookDto,
  WebhookDeliveryLog,
  SystemHealthInfo,
  EnvironmentConfigInfo,
} from './developer.types'

const DEFAULT_STORE_PATH = path.resolve(__dirname, '../../data/developer-store.json')

interface DeveloperStoreData {
  apiKeys: ApiKey[]
  webhooks: WebhookEndpoint[]
  deliveryLogs: WebhookDeliveryLog[]
}

const DEFAULT_STORE: DeveloperStoreData = {
  apiKeys: [
    {
      id: 'key-default-pos',
      name: 'Main Showroom POS Terminal',
      keyPrefix: 'jwl_live_7f82b4',
      keyHash: 'd7a8fbb307d7809469ca933b02d8cf5e6c30e42a35ce62f63f5715d344171b3e',
      scopes: ['pos:write', 'sales:read', 'inventory:read', 'customers:read'],
      environment: 'production',
      status: 'ACTIVE',
      createdAt: new Date(Date.now() - 30 * 86400000).toISOString(),
      lastUsedAt: new Date(Date.now() - 15 * 60000).toISOString(),
      expiresAt: null,
    },
    {
      id: 'key-default-sync',
      name: 'E-Commerce Website Inventory Sync',
      keyPrefix: 'jwl_live_2c91a0',
      keyHash: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
      scopes: ['inventory:read', 'products:read', 'orders:write', 'rates:read'],
      environment: 'production',
      status: 'ACTIVE',
      createdAt: new Date(Date.now() - 14 * 86400000).toISOString(),
      lastUsedAt: new Date(Date.now() - 2 * 3600000).toISOString(),
      expiresAt: null,
    },
    {
      id: 'key-default-sandbox',
      name: 'Mobile App Staging Sandbox',
      keyPrefix: 'jwl_test_5d13e9',
      keyHash: 'ca978112ca1bbdcafac231b39a23dc4da786eff8147c4e72b9807785afee48bb',
      scopes: ['*'],
      environment: 'test',
      status: 'ACTIVE',
      createdAt: new Date(Date.now() - 5 * 86400000).toISOString(),
      lastUsedAt: new Date(Date.now() - 24 * 3600000).toISOString(),
      expiresAt: new Date(Date.now() + 60 * 86400000).toISOString(),
    },
  ],
  webhooks: [
    {
      id: 'wh-default-erp-sync',
      url: 'https://api.jewelos-cloud.internal/hooks/inventory-sync',
      description: 'Real-time stock level synchronization to central vault ledger',
      secret: 'whsec_99a82b4c7f01de45821035ac',
      events: ['inventory.stock_updated', 'inventory.transfer_completed', 'qc.huid_verified'],
      status: 'ACTIVE',
      createdAt: new Date(Date.now() - 20 * 86400000).toISOString(),
      lastDeliveredAt: new Date(Date.now() - 10 * 60000).toISOString(),
      lastDeliveryStatus: 200,
      failureCount: 0,
    },
    {
      id: 'wh-default-whatsapp',
      url: 'https://notify.jewelos.in/webhooks/customer-receipts',
      description: 'Customer digital invoice & WhatsApp bill dispatcher',
      secret: 'whsec_33d71e892c55fa87901b44fe',
      events: ['sales.invoice_created', 'sales.payment_received'],
      status: 'ACTIVE',
      createdAt: new Date(Date.now() - 10 * 86400000).toISOString(),
      lastDeliveredAt: new Date(Date.now() - 45 * 60000).toISOString(),
      lastDeliveryStatus: 200,
      failureCount: 0,
    },
  ],
  deliveryLogs: [
    {
      id: 'del-log-1',
      webhookId: 'wh-default-erp-sync',
      event: 'inventory.stock_updated',
      statusCode: 200,
      durationMs: 42,
      payloadPreview: '{"sku":"SKU-100","branch":"Main Branch","quantity":1,"weight":4.5}',
      deliveredAt: new Date(Date.now() - 10 * 60000).toISOString(),
      status: 'SUCCESS',
    },
    {
      id: 'del-log-2',
      webhookId: 'wh-default-whatsapp',
      event: 'sales.invoice_created',
      statusCode: 200,
      durationMs: 118,
      payloadPreview: '{"invoiceNumber":"INV-2026-0042","customerMobile":"9876543210","grandTotal":85200}',
      deliveredAt: new Date(Date.now() - 45 * 60000).toISOString(),
      status: 'SUCCESS',
    },
  ],
}

export class DeveloperRepository {
  private memoryData: DeveloperStoreData | null = null

  constructor(private readonly storePath: string = DEFAULT_STORE_PATH) {}

  private loadStore(): DeveloperStoreData {
    if (this.memoryData) return this.memoryData
    try {
      if (fs.existsSync(this.storePath)) {
        const raw = fs.readFileSync(this.storePath, 'utf-8')
        this.memoryData = JSON.parse(raw)
        return this.memoryData!
      }
    } catch (err) {
      console.warn('Developer store file read failed, falling back to defaults:', err)
    }

    this.memoryData = JSON.parse(JSON.stringify(DEFAULT_STORE))
    this.saveStore()
    return this.memoryData!
  }

  private saveStore(): void {
    if (!this.memoryData) return
    try {
      const dir = path.dirname(this.storePath)
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true })
      fs.writeFileSync(this.storePath, JSON.stringify(this.memoryData, null, 2), 'utf-8')
    } catch (err) {
      console.warn('Developer store save failed (in-memory preserved):', err)
    }
  }

  // ─── API Keys ───────────────────────────────────────────────────────────────
  async listApiKeys(): Promise<ApiKey[]> {
    const store = this.loadStore()
    return [...store.apiKeys]
  }

  async saveApiKey(apiKey: ApiKey): Promise<ApiKey> {
    const store = this.loadStore()
    const index = store.apiKeys.findIndex(k => k.id === apiKey.id)
    if (index >= 0) {
      store.apiKeys[index] = apiKey
    } else {
      store.apiKeys.unshift(apiKey)
    }
    this.saveStore()
    return apiKey
  }

  async findApiKeyById(id: string): Promise<ApiKey | null> {
    const store = this.loadStore()
    return store.apiKeys.find(k => k.id === id) || null
  }

  async revokeApiKey(id: string): Promise<ApiKey | null> {
    const store = this.loadStore()
    const key = store.apiKeys.find(k => k.id === id)
    if (!key) return null
    key.status = 'REVOKED'
    this.saveStore()
    return key
  }

  async deleteApiKey(id: string): Promise<boolean> {
    const store = this.loadStore()
    const initialLen = store.apiKeys.length
    store.apiKeys = store.apiKeys.filter(k => k.id !== id)
    if (store.apiKeys.length !== initialLen) {
      this.saveStore()
      return true
    }
    return false
  }

  // ─── Webhooks ──────────────────────────────────────────────────────────────
  async listWebhooks(): Promise<WebhookEndpoint[]> {
    const store = this.loadStore()
    return [...store.webhooks]
  }

  async saveWebhook(webhook: WebhookEndpoint): Promise<WebhookEndpoint> {
    const store = this.loadStore()
    const index = store.webhooks.findIndex(w => w.id === webhook.id)
    if (index >= 0) {
      store.webhooks[index] = webhook
    } else {
      store.webhooks.unshift(webhook)
    }
    this.saveStore()
    return webhook
  }

  async findWebhookById(id: string): Promise<WebhookEndpoint | null> {
    const store = this.loadStore()
    return store.webhooks.find(w => w.id === id) || null
  }

  async deleteWebhook(id: string): Promise<boolean> {
    const store = this.loadStore()
    const initialLen = store.webhooks.length
    store.webhooks = store.webhooks.filter(w => w.id !== id)
    if (store.webhooks.length !== initialLen) {
      this.saveStore()
      return true
    }
    return false
  }

  async addDeliveryLog(log: WebhookDeliveryLog): Promise<void> {
    const store = this.loadStore()
    store.deliveryLogs.unshift(log)
    if (store.deliveryLogs.length > 100) store.deliveryLogs = store.deliveryLogs.slice(0, 100)

    // Update webhook last delivery status and consecutive failure counter
    const wh = store.webhooks.find(w => w.id === log.webhookId)
    if (wh) {
      wh.lastDeliveredAt = log.deliveredAt
      wh.lastDeliveryStatus = log.statusCode
      wh.failureCount = log.status === 'FAILED' ? wh.failureCount + 1 : 0
    }

    this.saveStore()
  }

  async listDeliveryLogs(): Promise<WebhookDeliveryLog[]> {
    const store = this.loadStore()
    return [...store.deliveryLogs]
  }

  async clearDeliveryLogs(): Promise<number> {
    const store = this.loadStore()
    const count = store.deliveryLogs.length
    store.deliveryLogs = []
    this.saveStore()
    return count
  }

  private parseDatabaseCoordinates(): { host: string; port: number; name: string } {
    const rawUrl = process.env.DATABASE_URL
    if (rawUrl) {
      try {
        const parsed = new URL(rawUrl)
        return {
          host: parsed.hostname || '127.0.0.1',
          port: parsed.port ? Number(parsed.port) || 5432 : 5432,
          name: parsed.pathname.replace(/^\/+/, '') || 'jewelos',
        }
      } catch {
        // Fallback below if DATABASE_URL is malformed
      }
    }
    return { host: '127.0.0.1', port: 5432, name: 'jewelos' }
  }

  // ─── System Health & DB Statistics ──────────────────────────────────────────
  async getDatabaseHealth(): Promise<{
    status: 'CONNECTED' | 'DISCONNECTED'
    latencyMs: number
    host: string
    port: number
    name: string
    engine: string
    tableStats: Array<{ table: string; count: number }>
  }> {
    const start = Date.now()
    let isConnected = false
    let engine = 'PostgreSQL (Relational Enterprise)'
    let tableStats: Array<{ table: string; count: number }> = []
    const coords = this.parseDatabaseCoordinates()

    try {
      const versionRows = await prisma.$queryRaw<Array<{ version: string }>>`SELECT version() AS version;`
      const rawVersion = versionRows?.[0]?.version || ''
      const versionMatch = rawVersion.match(/PostgreSQL\s+([\d.]+)/i)
      if (versionMatch) {
        engine = `PostgreSQL ${versionMatch[1]} (Relational Enterprise)`
      }
      isConnected = true

      // Query genuine table stats safely
      const [companies, branches, users, inventory, tags, customers, invoices] = await Promise.all([
        prisma.company.count().catch(() => 0),
        prisma.branch.count().catch(() => 0),
        prisma.user.count().catch(() => 0),
        prisma.inventoryItem.count().catch(() => 0),
        prisma.tag.count().catch(() => 0),
        prisma.customer.count().catch(() => 0),
        prisma.salesInvoice.count().catch(() => 0),
      ])

      tableStats = [
        { table: 'Companies & Organizations', count: companies },
        { table: 'Branches & Vaults', count: branches },
        { table: 'Staff & User Accounts', count: users },
        { table: 'Inventory Items (Live Stock)', count: inventory },
        { table: 'Jewellery Tags & HUID Barcodes', count: tags },
        { table: 'Customer Profiles', count: customers },
        { table: 'Sales Invoices & Transactions', count: invoices },
      ]
    } catch (err) {
      console.error('Database diagnostic ping failed:', err)
      isConnected = false
    }

    const latencyMs = Date.now() - start

    return {
      status: isConnected ? 'CONNECTED' : 'DISCONNECTED',
      latencyMs: isConnected ? latencyMs : 0,
      host: coords.host,
      port: coords.port,
      name: coords.name,
      engine,
      tableStats,
    }
  }
}

export const developerRepository = new DeveloperRepository()
