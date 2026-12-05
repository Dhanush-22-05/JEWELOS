import crypto from 'crypto'
import os from 'os'
import path from 'path'
import { developerRepository, DeveloperRepository } from './developer.repository'
import type {
  ApiKey,
  PublicApiKey,
  CreateApiKeyDto,
  WebhookEndpoint,
  CreateWebhookDto,
  UpdateWebhookDto,
  WebhookDeliveryLog,
  SystemHealthInfo,
  EnvironmentConfigInfo,
} from './developer.types'

export class DeveloperService {
  constructor(private repo: DeveloperRepository = developerRepository) {}

  private sanitizeApiKey(apiKey: ApiKey): PublicApiKey {
    const { keyHash: _omitted, ...publicKey } = apiKey
    return publicKey
  }

  private validateWebhookUrl(rawUrl: string): string {
    const trimmed = rawUrl.trim()
    try {
      const parsed = new URL(trimmed)
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        throw new Error('Only http:// and https:// webhook URLs are supported.')
      }
      return parsed.toString()
    } catch (err) {
      if (err instanceof Error && err.message.includes('http://')) throw err
      throw new Error('A valid HTTP/HTTPS endpoint URL is required.')
    }
  }

  // ─── API Key Management ─────────────────────────────────────────────────────
  async createApiKey(dto: CreateApiKeyDto): Promise<{ apiKey: PublicApiKey; rawSecret: string }> {
    const trimmedName = dto.name?.trim()
    if (!trimmedName) {
      throw new Error('A valid key name is required.')
    }

    const isProd = dto.environment !== 'test'
    const prefixStr = isProd ? 'jwl_live_' : 'jwl_test_'
    const randomBytes = crypto.randomBytes(24).toString('hex')
    const rawSecret = `${prefixStr}${randomBytes}`
    const keyPrefix = `${prefixStr}${randomBytes.slice(0, 6)}`
    const keyHash = crypto.createHash('sha256').update(rawSecret).digest('hex')

    const expiresAt = dto.expiresInDays && dto.expiresInDays > 0
      ? new Date(Date.now() + dto.expiresInDays * 86400000).toISOString()
      : null

    const apiKey: ApiKey = {
      id: `key-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`,
      name: trimmedName,
      keyPrefix,
      keyHash,
      scopes: dto.scopes && dto.scopes.length > 0 ? dto.scopes : ['*'],
      environment: isProd ? 'production' : 'test',
      status: 'ACTIVE',
      createdAt: new Date().toISOString(),
      lastUsedAt: null,
      expiresAt,
    }

    await this.repo.saveApiKey(apiKey)
    return { apiKey: this.sanitizeApiKey(apiKey), rawSecret }
  }

  async listApiKeys(): Promise<PublicApiKey[]> {
    const keys = await this.repo.listApiKeys()
    return keys.map(k => this.sanitizeApiKey(k))
  }

  async revokeApiKey(id: string): Promise<PublicApiKey> {
    const updated = await this.repo.revokeApiKey(id)
    if (!updated) throw new Error(`API key with ID ${id} not found.`)
    return this.sanitizeApiKey(updated)
  }

  async regenerateApiKey(id: string): Promise<{ apiKey: PublicApiKey; rawSecret: string }> {
    const existing = await this.repo.findApiKeyById(id)
    if (!existing) throw new Error(`API key with ID ${id} not found.`)

    await this.repo.revokeApiKey(id)

    const remainingDays = existing.expiresAt
      ? Math.max(1, Math.ceil((new Date(existing.expiresAt).getTime() - Date.now()) / 86400000))
      : undefined

    const baseName = existing.name.replace(/\s*\(Regenerated\)$/i, '').trim()

    return this.createApiKey({
      name: `${baseName} (Regenerated)`,
      scopes: existing.scopes,
      environment: existing.environment,
      ...(remainingDays ? { expiresInDays: remainingDays } : {}),
    })
  }

  async deleteApiKey(id: string): Promise<boolean> {
    return this.repo.deleteApiKey(id)
  }

  // ─── Webhook Management ────────────────────────────────────────────────────
  async listWebhooks(): Promise<WebhookEndpoint[]> {
    return this.repo.listWebhooks()
  }

  async createWebhook(dto: CreateWebhookDto): Promise<WebhookEndpoint> {
    const validatedUrl = this.validateWebhookUrl(dto.url || '')

    const secret = dto.secret && dto.secret.trim().length > 0
      ? dto.secret.trim()
      : `whsec_${crypto.randomBytes(16).toString('hex')}`

    const webhook: WebhookEndpoint = {
      id: `wh-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`,
      url: validatedUrl,
      description: (dto.description || 'Webhook subscriber').trim(),
      secret,
      events: dto.events && dto.events.length > 0 ? dto.events : ['*'],
      status: 'ACTIVE',
      createdAt: new Date().toISOString(),
      lastDeliveredAt: null,
      lastDeliveryStatus: null,
      failureCount: 0,
    }

    return this.repo.saveWebhook(webhook)
  }

  async updateWebhook(id: string, dto: UpdateWebhookDto): Promise<WebhookEndpoint> {
    const existing = await this.repo.findWebhookById(id)
    if (!existing) throw new Error(`Webhook endpoint with ID ${id} not found.`)

    if (dto.url !== undefined) {
      existing.url = this.validateWebhookUrl(dto.url)
    }
    if (dto.description !== undefined) existing.description = dto.description.trim()
    if (dto.events !== undefined) {
      existing.events = dto.events.length > 0 ? dto.events : ['*']
    }
    if (dto.status !== undefined) existing.status = dto.status

    return this.repo.saveWebhook(existing)
  }

  async deleteWebhook(id: string): Promise<boolean> {
    return this.repo.deleteWebhook(id)
  }

  async testWebhook(id: string): Promise<WebhookDeliveryLog> {
    const webhook = await this.repo.findWebhookById(id)
    if (!webhook) throw new Error(`Webhook with ID ${id} not found.`)

    const start = Date.now()
    const deliveryId = `log-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`
    const deliveredAt = new Date().toISOString()
    const testPayload = {
      event: 'system.ping',
      deliveryId,
      webhookId: webhook.id,
      timestamp: deliveredAt,
      service: 'JewelOS ERP Webhook Engine',
      message: 'This is a test notification payload verifying connection health.',
    }
    const payloadString = JSON.stringify(testPayload)
    const hmacHex = crypto
      .createHmac('sha256', webhook.secret)
      .update(`${deliveredAt}.${payloadString}`)
      .digest('hex')
    const signatureHeader = `t=${deliveredAt},v1=${hmacHex}`

    let statusCode = 0
    let status: 'SUCCESS' | 'FAILED' = 'FAILED'
    let errorMessage: string | undefined
    let simulated = false

    const parsedHost = (() => {
      try {
        return new URL(webhook.url).hostname.toLowerCase()
      } catch {
        return ''
      }
    })()

    // Reserved internal/documentation hosts use safe local loopback simulation
    if (
      parsedHost.endsWith('.internal') ||
      parsedHost === 'example.com' ||
      parsedHost.endsWith('.example.com')
    ) {
      statusCode = 200
      status = 'SUCCESS'
      simulated = true
    } else {
      const controller = new AbortController()
      const timeout = setTimeout(() => controller.abort(), 5000)
      try {
        const res = await fetch(webhook.url, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'User-Agent': 'JewelOS-Webhook-Dispatcher/1.0',
            'X-JewelOS-Event': 'system.ping',
            'X-JewelOS-Delivery': deliveryId,
            'X-JewelOS-Signature': signatureHeader,
          },
          body: payloadString,
          signal: controller.signal,
        })
        statusCode = res.status
        if (res.ok) {
          status = 'SUCCESS'
        } else {
          status = 'FAILED'
          errorMessage = `Endpoint returned HTTP ${res.status}${res.statusText ? ` (${res.statusText})` : ''}`
        }
      } catch (err) {
        statusCode = 0
        status = 'FAILED'
        if (err instanceof Error && err.name === 'AbortError') {
          errorMessage = 'Connection timed out after 5000ms'
        } else {
          errorMessage = err instanceof Error ? err.message : 'Unable to reach webhook endpoint'
        }
      } finally {
        clearTimeout(timeout)
      }
    }

    const durationMs = Math.max(1, Date.now() - start)
    const log: WebhookDeliveryLog = {
      id: deliveryId,
      webhookId: webhook.id,
      event: 'system.ping',
      statusCode,
      durationMs,
      payloadPreview: payloadString,
      deliveredAt,
      status,
      signatureHeader,
      ...(simulated ? { simulated: true } : {}),
      ...(errorMessage ? { errorMessage } : {}),
    }

    await this.repo.addDeliveryLog(log)
    return log
  }

  async listDeliveryLogs(): Promise<WebhookDeliveryLog[]> {
    return this.repo.listDeliveryLogs()
  }

  async clearDeliveryLogs(): Promise<number> {
    return this.repo.clearDeliveryLogs()
  }

  // ─── Health & Diagnostics ──────────────────────────────────────────────────
  async getSystemHealth(): Promise<SystemHealthInfo> {
    const dbHealth = await this.repo.getDatabaseHealth()
    const mem = process.memoryUsage()
    const heapTotalMb = Math.round((mem.heapTotal / 1024 / 1024) * 10) / 10
    const heapUsedMb = Math.round((mem.heapUsed / 1024 / 1024) * 10) / 10
    const rssMb = Math.round((mem.rss / 1024 / 1024) * 10) / 10
    const percentUsed = Math.round((mem.heapUsed / mem.heapTotal) * 100)

    const isHealthy = dbHealth.status === 'CONNECTED'

    return {
      service: 'jewelos-backend',
      version: '1.0.0',
      status: isHealthy ? 'HEALTHY' : 'DEGRADED',
      uptimeSeconds: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
      nodeVersion: process.version,
      platform: `${os.type()} (${os.platform()})`,
      arch: os.arch(),
      pid: process.pid,
      memory: {
        heapTotalMb,
        heapUsedMb,
        rssMb,
        percentUsed,
      },
      database: dbHealth,
    }
  }

  async pingDatabase(): Promise<{ status: string; latencyMs: number; timestamp: string }> {
    const dbHealth = await this.repo.getDatabaseHealth()
    return {
      status: dbHealth.status,
      latencyMs: dbHealth.latencyMs,
      timestamp: new Date().toISOString(),
    }
  }

  // ─── Environment Config ────────────────────────────────────────────────────
  getEnvironmentConfig(): EnvironmentConfigInfo {
    const rawDbUrl = process.env.DATABASE_URL || ''
    let maskedDb = 'postgresql://postgres:••••••••@127.0.0.1:5432/jewelos'
    if (rawDbUrl.includes('@')) {
      maskedDb = rawDbUrl.replace(/:\/\/([^:@]+)(:[^@]+)?@/, '://$1:••••••••@')
    }

    const envOrigins = [
      process.env.FRONTEND_ORIGINS,
      process.env.FRONTEND_URL,
      process.env.PUBLIC_URL,
      process.env.VITE_PUBLIC_URL,
    ]
      .filter(Boolean)
      .flatMap(str => str!.split(','))
      .map(origin => origin.trim().replace(/\/+$/, ''))
      .filter(Boolean)

    const configuredOrigins = Array.from(new Set([
      'http://localhost:5173',
      'http://localhost:5174',
      'http://127.0.0.1:5174',
      ...envOrigins,
    ]))

    return {
      nodeEnv: process.env.NODE_ENV || 'development',
      port: Number(process.env.PORT || 3000),
      appVersion: '1.0.0',
      databaseUrlMasked: maskedDb,
      frontendOrigins: configuredOrigins,
      jwtAlgorithm: 'HS256',
      jwtExpiry: process.env.JWT_EXPIRES_IN || '1d',
      storageEngine: 'Local File System (Confidential Uploads)',
      uploadsDir: process.env.UPLOADS_DIR || path.resolve(process.cwd(), 'uploads'),
      features: [
        {
          name: 'Multi-Branch Inventory & Stock Transfers',
          key: 'FEATURE_STOCK_TRANSFERS',
          enabled: process.env.FEATURE_STOCK_TRANSFERS !== 'false',
          description: 'Authorized inter-branch stock movements with vault level reconciliations',
        },
        {
          name: 'Logistics Transit Dispatch Engine',
          key: 'FEATURE_TRANSIT_DISPATCH',
          enabled: process.env.FEATURE_TRANSIT_DISPATCH !== 'false',
          description: 'Courier assignment, e-way bill generation, destination verification',
        },
        {
          name: 'BIS Hallmarking & Official HUID Tracking',
          key: 'FEATURE_HALLMARKING_HUID',
          enabled: process.env.FEATURE_HALLMARKING_HUID !== 'false',
          description: 'Assay center submissions, 6-character HUID verification logs, pass/fail grading',
        },
        {
          name: 'Live 24K / 22K / 18K Precious Metals Board',
          key: 'FEATURE_GOLD_BOARD_RATES',
          enabled: process.env.FEATURE_GOLD_BOARD_RATES !== 'false',
          description: 'Real-time multi-metal bullion board rate synchronization across POS and Invoicing',
        },
        {
          name: 'Enterprise Audit Trail & Security Logs',
          key: 'FEATURE_SECURITY_AUDIT',
          enabled: process.env.FEATURE_SECURITY_AUDIT !== 'false',
          description: 'Cryptographic activity records, session tracking, immutable tamper-evident logs',
        },
        {
          name: 'WhatsApp Customer Notification Webhooks',
          key: 'FEATURE_WHATSAPP_WEBHOOKS',
          enabled: process.env.FEATURE_WHATSAPP_WEBHOOKS !== 'false',
          description: 'Instant digital invoice PDF and payment receipt dispatch via WhatsApp Cloud API',
        },
        {
          name: 'Role-Based Access Control (RBAC)',
          key: 'FEATURE_STRICT_RBAC',
          enabled: process.env.FEATURE_STRICT_RBAC !== 'false',
          description: 'Granular permissions, dual-custody discount limits, and branch scoping',
        },
      ],
    }
  }
}

export const developerService = new DeveloperService()
