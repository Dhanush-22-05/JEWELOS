import assert from 'node:assert/strict'
import { test } from 'node:test'
import { consumeRateLimit, rateLimitKeyHash, type RateLimitWindowInput, type RateLimitWindowStore } from './onboarding-rate-limit'

function memoryStore() {
  const windows = new Map<string, number>()
  const inputs: RateLimitWindowInput[] = []
  const store: RateLimitWindowStore = {
    async increment(input) {
      inputs.push(input)
      const key = [input.scope, input.keyHash, input.windowStart.toISOString()].join('|')
      const attempts = (windows.get(key) ?? 0) + 1
      windows.set(key, attempts)
      return attempts
    },
  }
  return { store, inputs }
}

test('rate limit counters share a fixed window and stop at the configured limit', async () => {
  const { store } = memoryStore()
  const now = new Date('2026-10-04T10:22:00.000Z')
  assert.equal(await consumeRateLimit(store, 'k'.repeat(32), 'activation', '203.0.113.7', 2, 60_000, now), true)
  assert.equal(await consumeRateLimit(store, 'k'.repeat(32), 'activation', '203.0.113.7', 2, 60_000, now), true)
  assert.equal(await consumeRateLimit(store, 'k'.repeat(32), 'activation', '203.0.113.7', 2, 60_000, now), false)
  assert.equal(await consumeRateLimit(store, 'k'.repeat(32), 'activation', '203.0.113.7', 2, 60_000, new Date(now.getTime() + 60_000)), true)
})

test('rate limit keys are scoped HMACs and do not contain the source identity', () => {
  const key = rateLimitKeyHash('k'.repeat(32), 'invite', '203.0.113.7')
  assert.match(key, /^[a-f0-9]{64}$/)
  assert.equal(key.includes('203.0.113.7'), false)
  assert.notEqual(key, rateLimitKeyHash('k'.repeat(32), 'activation', '203.0.113.7'))
})

test('rate limit denies traffic if its shared store or configuration is unavailable', async () => {
  const failingStore: RateLimitWindowStore = { increment: async () => { throw new Error('database unavailable') } }
  assert.equal(await consumeRateLimit(failingStore, 'k'.repeat(32), 'activation', 'client', 5, 60_000), false)
  assert.equal(await consumeRateLimit(failingStore, 'short', 'activation', 'client', 5, 60_000), false)
  assert.equal(await consumeRateLimit(failingStore, 'k'.repeat(32), 'activation', '', 5, 60_000), false)
})
