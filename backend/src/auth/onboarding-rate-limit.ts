import { createHmac } from 'node:crypto'

const RATE_LIMIT_RECORD_RETENTION_MS = 24 * 60 * 60 * 1000

export interface RateLimitWindowInput {
  scope: string
  keyHash: string
  windowStart: Date
  deleteAfter: Date
}

export interface RateLimitWindowStore {
  increment(input: RateLimitWindowInput): Promise<number>
}

export function rateLimitKeyHash(secret: string, scope: string, identity: string) {
  return createHmac('sha256', secret).update(scope + '\0' + identity).digest('hex')
}

export async function consumeRateLimit(
  store: RateLimitWindowStore,
  secret: string,
  scope: string,
  identity: string,
  limit: number,
  windowMs: number,
  now = new Date(),
) {
  if (Buffer.byteLength(secret, 'utf8') < 32 || !scope || !identity
      || !Number.isInteger(limit) || limit < 1
      || !Number.isSafeInteger(windowMs) || windowMs < 1000
      || !Number.isFinite(now.getTime())) return false

  const windowStart = new Date(Math.floor(now.getTime() / windowMs) * windowMs)
  const input: RateLimitWindowInput = {
    scope,
    keyHash: rateLimitKeyHash(secret, scope, identity),
    windowStart,
    deleteAfter: new Date(windowStart.getTime() + windowMs + RATE_LIMIT_RECORD_RETENTION_MS),
  }

  try {
    const attempts = await store.increment(input)
    return Number.isSafeInteger(attempts) && attempts <= limit
  } catch {
    // A failed distributed counter must never turn into an unlimited request path.
    return false
  }
}
