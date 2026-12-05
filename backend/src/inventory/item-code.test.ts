import test from 'node:test'
import assert from 'node:assert/strict'
import type { Prisma } from '@prisma/client'
import {
  claimOrReserveItemCode,
  getItemCodePrefix,
  ITEM_CODE_TYPE_PREFIXES,
  normalizeItemCodeType,
  reserveItemCode,
} from './item-code'
import { BadRequestError } from '../common/errors/app-error'
import { InventoryController } from './inventory.controller'

function createCounterTransaction(existingCodes: string[] = []) {
  const counters = new Map<string, number>()
  const reservations = new Map<string, { id: string; prefix: string; consumedAt: Date | null }>()
  const existing = new Set(existingCodes)
  let reservationNumber = 0

  const tx = {
    $queryRaw: async (_query: TemplateStringsArray, companyId: string, prefix: string) => {
      const key = `${companyId}:${prefix}`
      const value = (counters.get(key) ?? 0) + 1
      counters.set(key, value)
      return [{ lastValue: value }]
    },
        inventoryItem: {
      findFirst: async ({ where }: { where: any }) => {
        let cid = where.companyId;
        let targetCode = where.itemCode;
        if (where.OR) {
          for (const clause of where.OR) {
            if (clause.barcode && Array.from(existing).some(k => k.endsWith(`:${clause.barcode}`))) {
              return { id: 'existing' };
            }
            if (clause.itemCode) targetCode = clause.itemCode;
            if (clause.AND) {
              for (const sub of clause.AND) {
                if (sub.companyId) cid = sub.companyId;
                if (sub.itemCode) targetCode = sub.itemCode;
              }
            }
          }
        }
        if (cid && targetCode && existing.has(`${cid}:${targetCode}`)) {
          return { id: 'existing' };
        }
        return null;
      },
    },
    inventoryItemCodeReservation: {
      findUnique: async ({ where }: { where: { companyId_itemCode: { companyId: string; itemCode: string } } }) =>
        reservations.get(`${where.companyId_itemCode.companyId}:${where.companyId_itemCode.itemCode}`) ?? null,
      create: async ({ data }: { data: { companyId: string; itemCode: string; prefix: string } }) => {
        const id = `reservation-${++reservationNumber}`
        reservations.set(`${data.companyId}:${data.itemCode}`, { id, prefix: data.prefix, consumedAt: null })
        return { id }
      },
      updateMany: async ({ where, data }: {
        where: { id: string; companyId: string; itemCode: string; prefix: string; consumedAt: null }
        data: { consumedAt: Date }
      }) => {
        const reservation = reservations.get(`${where.companyId}:${where.itemCode}`)
        if (!reservation || reservation.id !== where.id || reservation.prefix !== where.prefix || reservation.consumedAt) {
          return { count: 0 }
        }
        reservation.consumedAt = data.consumedAt
        return { count: 1 }
      },
    },
  }

  return tx as unknown as Prisma.TransactionClient
}

test('item code prefixes are unique and cover all supported jewellery and inventory types', () => {
  const prefixes = Object.values(ITEM_CODE_TYPE_PREFIXES).map(({ prefix }) => prefix)
  assert.equal(new Set(prefixes).size, prefixes.length)
  assert.equal(getItemCodePrefix('Ring'), 'RNG')
  assert.equal(getItemCodePrefix('Necklaces'), 'NKL')
  assert.equal(getItemCodePrefix('Silver Bullion'), 'SBL')
  assert.equal(getItemCodePrefix('Other jewellery'), 'OTH')
  assert.equal(normalizeItemCodeType('Rings'), 'RING')
})

test('item code generation advances atomically and isolates sequences by company', async () => {
  const tx = createCounterTransaction()
  const reservations = await Promise.all([
    ...Array.from({ length: 25 }, () => reserveItemCode(tx, 'company-a', 'Ring')),
    reserveItemCode(tx, 'company-b', 'Ring'),
  ])

  const companyACodes = reservations.slice(0, 25).map(({ itemCode }) => itemCode)
  assert.equal(new Set(companyACodes).size, companyACodes.length)
  assert.deepEqual(
    companyACodes.sort(),
    Array.from({ length: 25 }, (_, index) => `RNG-${String(index + 1).padStart(6, '0')}`),
  )
  assert.equal(reservations[25]?.itemCode, 'RNG-000001')
})

test('generation skips existing Item Codes and an untrusted code cannot be claimed without its reservation', async () => {
  const tx = createCounterTransaction(['company-a:RNG-000001'])
  const next = await reserveItemCode(tx, 'company-a', 'RING')
  assert.equal(next.itemCode, 'RNG-000002')

  const generated = await claimOrReserveItemCode(tx, {
    companyId: 'company-a',
    itemType: 'RING',
    itemCode: 'RNG-000999',
    reservationId: 'not-a-reservation',
  })
  assert.equal(generated.itemCode, 'RNG-000003')
})

test('missing and unsupported item types are rejected', () => {
  assert.throws(() => getItemCodePrefix(undefined), BadRequestError)
  assert.throws(() => getItemCodePrefix('Unknown jewellery'), BadRequestError)
})

test('Item Code reservations enforce the authenticated company scope', async () => {
  let receivedCompany = ''
  const controller = new InventoryController({
    reserveNextItemCode: async (companyId: string) => {
      receivedCompany = companyId
      return { itemCode: 'RNG-000001', reservationId: 'reservation-1' }
    },
  } as never)
  const res: { locals: unknown; body?: unknown; json: (value: unknown) => void } = {
    locals: {
      authenticatedUser: {
        id: 'employee-1',
        grants: [{ companyId: 'company-a', permissions: ['inventory:create'] }],
      },
    },
    json(value) {
      this.body = value
    },
  }
  let forbiddenError: unknown
  await controller.nextItemCode(
    { query: { type: 'Ring', companyId: 'company-a' } } as never,
    res as never,
    error => { forbiddenError = error },
  )
  assert.equal(receivedCompany, 'company-a')
  assert.equal(forbiddenError, undefined)
  assert.ok(res.body)

  await controller.nextItemCode(
    { query: { type: 'Ring', companyId: 'company-b' } } as never,
    res as never,
    error => { forbiddenError = error },
  )
  assert.ok(forbiddenError)
  assert.equal(receivedCompany, 'company-a')
})
