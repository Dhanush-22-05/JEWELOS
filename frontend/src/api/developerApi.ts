import { apiClient } from './apiClient'

export interface ApiKey {
  id: string
  name: string
  keyPrefix: string
  scopes: string[]
  environment: 'production' | 'test'
  status: 'ACTIVE' | 'REVOKED'
  createdAt: string
  lastUsedAt: string | null
  expiresAt: string | null
}

export interface CreateApiKeyDto {
  name: string
  scopes?: string[]
  environment?: 'production' | 'test'
  expiresInDays?: number
}

export interface WebhookEndpoint {
  id: string
  url: string
  description: string
  secret: string
  events: string[]
  status: 'ACTIVE' | 'PAUSED'
  createdAt: string
  lastDeliveredAt: string | null
  lastDeliveryStatus: number | null
  failureCount: number
}

export interface CreateWebhookDto {
  url: string
  description?: string
  secret?: string
  events: string[]
}

export interface UpdateWebhookDto {
  url?: string
  description?: string
  events?: string[]
  status?: 'ACTIVE' | 'PAUSED'
}

export interface WebhookDeliveryLog {
  id: string
  webhookId: string
  event: string
  statusCode: number
  durationMs: number
  payloadPreview: string
  deliveredAt: string
  status: 'SUCCESS' | 'FAILED'
  errorMessage?: string
  signatureHeader?: string
  simulated?: boolean
}

export interface SystemHealthInfo {
  service: string
  version: string
  status: 'HEALTHY' | 'DEGRADED' | 'DOWN'
  uptimeSeconds: number
  timestamp: string
  nodeVersion: string
  platform: string
  arch: string
  pid: number
  memory: {
    heapTotalMb: number
    heapUsedMb: number
    rssMb: number
    percentUsed: number
  }
  database: {
    status: 'CONNECTED' | 'DISCONNECTED'
    latencyMs: number
    host: string
    port: number
    name: string
    engine: string
    tableStats: Array<{ table: string; count: number }>
  }
}

export interface EnvironmentConfigInfo {
  nodeEnv: string
  port: number
  appVersion: string
  databaseUrlMasked: string
  frontendOrigins: string[]
  jwtAlgorithm: string
  jwtExpiry: string
  storageEngine: string
  uploadsDir: string
  features: Array<{
    name: string
    key: string
    enabled: boolean
    description: string
  }>
}

export const developerApi = {
  // ─── API Keys ─────────────────────────────────────────────────────────────
  async getApiKeys(): Promise<ApiKey[]> {
    const res = await apiClient.get<{ success: boolean; keys: ApiKey[] }>('/developer/keys')
    return res.keys
  },

  async createApiKey(dto: CreateApiKeyDto): Promise<{ apiKey: ApiKey; rawSecret: string }> {
    const res = await apiClient.post<{ success: boolean; apiKey: ApiKey; rawSecret: string }>('/developer/keys', dto)
    return { apiKey: res.apiKey, rawSecret: res.rawSecret }
  },

  async revokeApiKey(id: string): Promise<ApiKey> {
    const res = await apiClient.delete<{ success: boolean; apiKey: ApiKey }>(`/developer/keys/${id}`)
    return res.apiKey
  },

  async regenerateApiKey(id: string): Promise<{ apiKey: ApiKey; rawSecret: string }> {
    const res = await apiClient.post<{ success: boolean; apiKey: ApiKey; rawSecret: string }>(`/developer/keys/${id}/regenerate`)
    return { apiKey: res.apiKey, rawSecret: res.rawSecret }
  },

  async deleteApiKey(id: string): Promise<boolean> {
    const res = await apiClient.delete<{ success: boolean; deleted: boolean }>(`/developer/keys/${id}/permanent`)
    return res.deleted
  },

  // ─── Webhooks ────────────────────────────────────────────────────────────
  async getWebhooks(): Promise<WebhookEndpoint[]> {
    const res = await apiClient.get<{ success: boolean; webhooks: WebhookEndpoint[] }>('/developer/webhooks')
    return res.webhooks
  },

  async createWebhook(dto: CreateWebhookDto): Promise<WebhookEndpoint> {
    const res = await apiClient.post<{ success: boolean; webhook: WebhookEndpoint }>('/developer/webhooks', dto)
    return res.webhook
  },

  async updateWebhook(id: string, dto: UpdateWebhookDto): Promise<WebhookEndpoint> {
    const res = await apiClient.put<{ success: boolean; webhook: WebhookEndpoint }>(`/developer/webhooks/${id}`, dto)
    return res.webhook
  },

  async deleteWebhook(id: string): Promise<boolean> {
    const res = await apiClient.delete<{ success: boolean; deleted: boolean }>(`/developer/webhooks/${id}`)
    return res.deleted
  },

  async testWebhook(id: string): Promise<WebhookDeliveryLog> {
    const res = await apiClient.post<{ success: boolean; log: WebhookDeliveryLog }>(`/developer/webhooks/${id}/test`)
    return res.log
  },

  async getDeliveryLogs(): Promise<WebhookDeliveryLog[]> {
    const res = await apiClient.get<{ success: boolean; logs: WebhookDeliveryLog[] }>('/developer/webhooks/deliveries')
    return res.logs
  },

  async clearDeliveryLogs(): Promise<number> {
    const res = await apiClient.delete<{ success: boolean; clearedCount: number }>('/developer/webhooks/deliveries')
    return res.clearedCount
  },

  // ─── System Health ─────────────────────────────────────────────────────────
  async getSystemHealth(): Promise<SystemHealthInfo> {
    const res = await apiClient.get<{ success: boolean; health: SystemHealthInfo }>('/developer/health')
    return res.health
  },

  async pingDatabase(): Promise<{ status: string; latencyMs: number; timestamp: string }> {
    const res = await apiClient.post<{ success: boolean; status: string; latencyMs: number; timestamp: string }>('/developer/health/ping-db')
    return { status: res.status, latencyMs: res.latencyMs, timestamp: res.timestamp }
  },

  // ─── Environment Config ────────────────────────────────────────────────────
  async getEnvironmentConfig(): Promise<EnvironmentConfigInfo> {
    const res = await apiClient.get<{ success: boolean; config: EnvironmentConfigInfo }>('/developer/env')
    return res.config
  },
}
