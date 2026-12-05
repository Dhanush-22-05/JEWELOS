import { Prisma } from '@prisma/client'
import { prisma } from './prisma'

export function isTransientDbError(err: unknown): boolean {
  if (!err) return false
  if (err instanceof Prisma.PrismaClientInitializationError) return true
  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    return ['P1000', 'P1001', 'P1002', 'P1008', 'P1010', 'P1011', 'P1017'].includes(err.code)
  }
  const str = String((err as any)?.message || err)
  return (
    str.includes('ECONNREFUSED') ||
    str.includes('ECONNRESET') ||
    str.includes('ETIMEDOUT') ||
    str.includes("Can't reach database server") ||
    str.includes('Connection closed')
  )
}

export async function withDbRetry<T>(operation: () => Promise<T>, maxRetries = 3): Promise<T> {
  let lastError: unknown
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      return await operation()
    } catch (err) {
      lastError = err
      if (!isTransientDbError(err) || attempt === maxRetries) {
        throw err
      }
      const delay = attempt === 1 ? 500 : attempt === 2 ? 1200 : 2500
      console.warn(`[JewelOS DB] Transient database error on attempt ${attempt}/${maxRetries}. Reconnecting in ${delay}ms...`)
      await new Promise((r) => setTimeout(r, delay))
      try {
        await prisma.$connect()
      } catch {}
    }
  }
  throw lastError
}

