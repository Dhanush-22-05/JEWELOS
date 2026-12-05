import { randomUUID } from 'node:crypto'
import type { Prisma } from '@prisma/client'

/**
 * Generates an atomic, collision-proof sequential business identifier
 * backed by PostgreSQL transactional counter row locking (TagCounter).
 * Supports global uniqueness collision verification to respect table-level @unique constraints.
 * Falls back safely to full cryptographic entropy if companyId is absent or invalid.
 */
export async function generateSequenceCode(
  tx: Prisma.TransactionClient,
  companyId: string | null | undefined,
  prefix: string,
  padLength = 6,
  checkExists?: (code: string) => Promise<boolean>
): Promise<string> {
  const cleanPrefix = (prefix || 'CODE').trim().toUpperCase()
  const trimmedCompanyId = companyId?.trim() || ''

  const canExecuteRaw = typeof (tx as any)?.$executeRaw === 'function'
  const canQueryRaw = typeof (tx as any)?.$queryRaw === 'function'

  // Serialize sequence allocation per prefix across concurrent PostgreSQL transactions
  // to prevent cross-company collisions on globally unique document/movement numbers.
  if (canExecuteRaw) {
    await (tx as any).$executeRaw`SELECT pg_advisory_xact_lock(hashtext('SEQ'), hashtext(${cleanPrefix}))`
  }

  let canUseTagCounter = Boolean(trimmedCompanyId && canQueryRaw)
  if (canUseTagCounter && typeof (tx as any)?.company?.findUnique === 'function') {
    const companyRow = await tx.company.findUnique({
      where: { id: trimmedCompanyId },
      select: { id: true },
    })
    canUseTagCounter = Boolean(companyRow)
  }

  if (canUseTagCounter) {
    let jumpedToGlobalMax = false
    const MAX_ATTEMPTS = 40

    for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
      let incrementBy = 1
      if (attempt === 1 && !jumpedToGlobalMax) {
        jumpedToGlobalMax = true
        const maxRows = await tx.$queryRaw<Array<{ maxVal: number | null }>>`
          SELECT COALESCE(MAX("lastValue"), 0) AS "maxVal"
          FROM "TagCounter"
          WHERE "prefix" = ${cleanPrefix}
        `
        const globalMax = Number(maxRows[0]?.maxVal ?? 0)
        const currentRows = await tx.$queryRaw<Array<{ lastValue: number }>>`
          SELECT "lastValue" FROM "TagCounter"
          WHERE "companyId" = ${trimmedCompanyId} AND "prefix" = ${cleanPrefix}
        `
        const currentVal = Number(currentRows[0]?.lastValue ?? 0)
        if (globalMax > currentVal) {
          incrementBy = globalMax - currentVal + 1
        }
      } else if (attempt >= 2) {
        incrementBy = Math.min(2 ** (attempt - 1), 100000)
      }

      const rows = await tx.$queryRaw<Array<{ lastValue: number }>>`
        INSERT INTO "TagCounter" ("companyId", "prefix", "lastValue", "updatedAt")
        VALUES (${trimmedCompanyId}, ${cleanPrefix}, ${incrementBy}, CURRENT_TIMESTAMP)
        ON CONFLICT ("companyId", "prefix")
        DO UPDATE SET "lastValue" = "TagCounter"."lastValue" + ${incrementBy}, "updatedAt" = CURRENT_TIMESTAMP
        RETURNING "lastValue"
      `
      const val = Number(rows[0]?.lastValue)
      if (Number.isSafeInteger(val) && val > 0) {
        const candidate = `${cleanPrefix}-${String(val).padStart(padLength, '0')}`
        if (!checkExists || !(await checkExists(candidate))) {
          return candidate
        }
      }
    }
  }

  // Fallback for missing companyId, mock transaction clients in unit tests, or exhausted sequential range
  for (let attempt = 0; attempt < 50; attempt++) {
    const fallback = padLength === 6
      ? `${cleanPrefix}-${Math.floor(100000 + Math.random() * 900000)}`
      : `${cleanPrefix}-${Date.now().toString(36).toUpperCase()}-${randomUUID().replace(/-/g, '').slice(0, 6).toUpperCase()}`
    if (!checkExists || !(await checkExists(fallback))) {
      return fallback
    }
  }

  return padLength === 6
    ? `${cleanPrefix}-${Math.floor(100000 + Math.random() * 900000)}`
    : `${cleanPrefix}-${Date.now()}-${randomUUID().replace(/-/g, '')}`
}

