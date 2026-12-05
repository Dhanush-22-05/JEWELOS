import { describe, it, after } from 'node:test'
import assert from 'node:assert'
import fs from 'fs'
import os from 'os'
import path from 'path'
import crypto from 'crypto'
import http from 'http'
import { DeveloperService } from './developer.service'
import { DeveloperRepository } from './developer.repository'

const tempFiles: string[] = []

function createIsolatedService(): DeveloperService {
  const storeFile = path.join(os.tmpdir(), `jewelos-dev-test-${Date.now()}-${Math.random().toString(36).slice(2)}.json`)
  tempFiles.push(storeFile)
  const repo = new DeveloperRepository(storeFile)
  return new DeveloperService(repo)
}

describe('Developer & System Service Unit Tests', () => {
  after(() => {
    for (const file of tempFiles) {
      try {
        if (fs.existsSync(file)) fs.unlinkSync(file)
      } catch {}
    }
  })

  it('generates a secure API key with prefix, scopes, and never exposes keyHash', async () => {
    const service = createIsolatedService()

    const result = await service.createApiKey({
      name: 'POS Terminal Test Key',
      scopes: ['pos:write', 'inventory:read'],
      environment: 'production',
      expiresInDays: 30,
    })

    assert.ok(result.apiKey.id)
    assert.strictEqual(result.apiKey.name, 'POS Terminal Test Key')
    assert.ok(result.rawSecret.startsWith('jwl_live_'))
    assert.ok(result.apiKey.keyPrefix.startsWith('jwl_live_'))
    assert.strictEqual((result.apiKey as Record<string, unknown>).keyHash, undefined, 'keyHash must not be exposed')
    assert.strictEqual(result.apiKey.status, 'ACTIVE')
    assert.strictEqual(result.apiKey.environment, 'production')
    assert.deepStrictEqual(result.apiKey.scopes, ['pos:write', 'inventory:read'])
    assert.ok(result.apiKey.expiresAt)

    const listed = await service.listApiKeys()
    assert.ok(listed.every(k => (k as Record<string, unknown>).keyHash === undefined))
  })

  it('revokes, regenerates, and permanently deletes an API key', async () => {
    const service = createIsolatedService()

    const created = await service.createApiKey({
      name: 'Revocable Key',
      environment: 'test',
    })

    const revoked = await service.revokeApiKey(created.apiKey.id)
    assert.strictEqual(revoked.status, 'REVOKED')

    const regenerated = await service.regenerateApiKey(created.apiKey.id)
    assert.ok(regenerated.rawSecret.startsWith('jwl_test_'))
    assert.strictEqual(regenerated.apiKey.status, 'ACTIVE')

    const deleted = await service.deleteApiKey(created.apiKey.id)
    assert.strictEqual(deleted, true)
  })

  it('creates, updates, and lists webhooks with signing secrets', async () => {
    const service = createIsolatedService()

    const wh = await service.createWebhook({
      url: 'https://example.com/webhook/test',
      description: 'Test Webhook Subscriber',
      events: ['sales.invoice_created', 'inventory.stock_updated'],
    })

    assert.ok(wh.id)
    assert.strictEqual(wh.url, 'https://example.com/webhook/test')
    assert.ok(wh.secret.startsWith('whsec_'))
    assert.strictEqual(wh.status, 'ACTIVE')

    const paused = await service.updateWebhook(wh.id, { status: 'PAUSED', description: 'Updated Subscriber' })
    assert.strictEqual(paused.status, 'PAUSED')
    assert.strictEqual(paused.description, 'Updated Subscriber')

    const list = await service.listWebhooks()
    assert.ok(list.some(item => item.id === wh.id))
  })

  it('tests internal loopback webhook dispatch with valid HMAC signature', async () => {
    const service = createIsolatedService()

    const wh = await service.createWebhook({
      url: 'https://api.jewelos-cloud.internal/hooks/test',
      description: 'Internal Loopback Test',
      events: ['*'],
    })

    const delivery = await service.testWebhook(wh.id)
    assert.strictEqual(delivery.webhookId, wh.id)
    assert.strictEqual(delivery.statusCode, 200)
    assert.strictEqual(delivery.status, 'SUCCESS')
    assert.strictEqual(delivery.simulated, true)
    assert.strictEqual(delivery.event, 'system.ping')
    assert.ok(delivery.signatureHeader?.startsWith('t='))

    const sigMatch = delivery.signatureHeader!.match(/^t=([^,]+),v1=([a-f0-9]+)$/)
    assert.ok(sigMatch)
    const expectedHmac = crypto
      .createHmac('sha256', wh.secret)
      .update(`${sigMatch![1]}.${delivery.payloadPreview}`)
      .digest('hex')
    assert.strictEqual(sigMatch![2], expectedHmac)

    const cleared = await service.clearDeliveryLogs()
    assert.ok(cleared >= 1)
    assert.strictEqual((await service.listDeliveryLogs()).length, 0)
  })

  it('reports FAILED with real status when live HTTP webhook endpoint returns error or is unreachable', async () => {
    const service = createIsolatedService()
    const server = http.createServer((_req, res) => {
      res.writeHead(500, 'Internal Failure')
      res.end('fail')
    })
    await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
    const addr = server.address() as { port: number }

    try {
      const wh = await service.createWebhook({
        url: `http://127.0.0.1:${addr.port}/hook`,
        description: 'Local Error Receiver',
        events: ['system.alert'],
      })

      const delivery = await service.testWebhook(wh.id)
      assert.strictEqual(delivery.status, 'FAILED')
      assert.strictEqual(delivery.statusCode, 500)
      assert.ok(delivery.errorMessage?.includes('500'))
    } finally {
      server.close()
    }
  })

  it('retrieves system health and environment config without exposing raw secrets', async () => {
    const service = createIsolatedService()

    const health = await service.getSystemHealth()
    assert.strictEqual(health.service, 'jewelos-backend')
    assert.ok(health.uptimeSeconds >= 0)
    assert.ok(health.memory.heapTotalMb > 0)
    assert.ok(health.memory.heapUsedMb > 0)
    assert.ok(health.nodeVersion.startsWith('v'))

    const env = service.getEnvironmentConfig()
    assert.strictEqual(env.appVersion, '1.0.0')
    assert.ok(env.databaseUrlMasked.includes('••••••••'))
    assert.ok(env.features.length >= 5)
  })
})
