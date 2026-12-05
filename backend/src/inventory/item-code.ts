import type { Prisma } from '@prisma/client'
import { BadRequestError } from '../common/errors/app-error'

export const ITEM_CODE_TYPE_PREFIXES = {
  JEWELLERY: { prefix: 'JWL', label: 'General jewellery' },
  RING: { prefix: 'RNG', label: 'Ring' },
  NECKLACE: { prefix: 'NKL', label: 'Necklace' },
  BANGLE: { prefix: 'BGL', label: 'Bangle' },
  CHAIN: { prefix: 'CHN', label: 'Chain' },
  EARRINGS: { prefix: 'EAR', label: 'Earrings' },
  BRACELET: { prefix: 'BRC', label: 'Bracelet' },
  PENDANT: { prefix: 'PND', label: 'Pendant' },
  ANKLET: { prefix: 'ANK', label: 'Anklet' },
  MANGALSUTRA: { prefix: 'MGS', label: 'Mangalsutra' },
  NOSE_PIN: { prefix: 'NSP', label: 'Nose pin' },
  TOE_RING: { prefix: 'TOR', label: 'Toe ring' },
  COIN: { prefix: 'CNI', label: 'Coin' },
  GOLD_BULLION: { prefix: 'GBL', label: 'Gold bullion' },
  SILVER_BULLION: { prefix: 'SBL', label: 'Silver bullion' },
  PLATINUM_BULLION: { prefix: 'PBL', label: 'Platinum bullion' },
  DIAMOND: { prefix: 'DMD', label: 'Diamond' },
  GEMSTONE: { prefix: 'GEM', label: 'Gemstone' },
  RAW_MATERIAL: { prefix: 'RMT', label: 'Raw material' },
  CONSUMABLE: { prefix: 'CNS', label: 'Consumable' },
  OTHER: { prefix: 'OTH', label: 'Other jewellery' },
} as const

type ItemCodeType = keyof typeof ITEM_CODE_TYPE_PREFIXES

const TYPE_ALIASES: Record<string, ItemCodeType> = {
  BULLION: 'GOLD_BULLION',
  GOLD: 'GOLD_BULLION',
  GOLD_BAR: 'GOLD_BULLION',
  SILVER: 'SILVER_BULLION',
  PLATINUM: 'PLATINUM_BULLION',
  FINISHED_JEWELLERY: 'JEWELLERY',
  'FINISHED JEWELLERY': 'JEWELLERY',
  RAW_MATERIALS: 'RAW_MATERIAL',
  'RAW MATERIAL': 'RAW_MATERIAL',
  DIAMONDS: 'DIAMOND',
  GEMSTONES: 'GEMSTONE',
  CONSUMABLES: 'CONSUMABLE',
  RINGS: 'RING',
  NECKLACES: 'NECKLACE',
  BANGLES: 'BANGLE',
  'BANGLES_&_BRACELETS': 'BANGLE',
  'BANGLES_AND_BRACELETS': 'BANGLE',
  CHAINS: 'CHAIN',
  EARRING: 'EARRINGS',
  BRACELETS: 'BRACELET',
  PENDANTS: 'PENDANT',
  ANKLETS: 'ANKLET',
  NOSEPIN: 'NOSE_PIN',
  'NOSE PIN': 'NOSE_PIN',
  'TOE RING': 'TOE_RING',
  COINS: 'COIN',
  OTHER_JEWELLERY: 'OTHER',
  'OTHER JEWELLERY': 'OTHER',
  OTHERS: 'OTHER',
}

export function normalizeItemCodeType(value: string | undefined): ItemCodeType {
  const normalized = value?.trim().toUpperCase().replace(/[\s-]+/g, '_')
  if (!normalized) throw new BadRequestError('An item type is required to generate an Item Code.')

  const type = TYPE_ALIASES[normalized] ?? TYPE_ALIASES[normalized.replace(/_/g, ' ')] ?? normalized
  if (!(type in ITEM_CODE_TYPE_PREFIXES)) {
    throw new BadRequestError(`Unsupported item type '${value}'.`)
  }
  return type as ItemCodeType
}

export function getItemCodePrefix(value: string | undefined): string {
  return ITEM_CODE_TYPE_PREFIXES[normalizeItemCodeType(value)].prefix
}

export interface ReservedItemCode {
  itemCode: string
  reservationId: string
}

export async function reserveItemCode(
  tx: Prisma.TransactionClient,
  companyId: string,
  itemType: string | undefined,
): Promise<ReservedItemCode> {
  if (!companyId.trim()) throw new BadRequestError('A company is required to generate an Item Code.')
  const codeType = normalizeItemCodeType(itemType)
  const prefix = getItemCodePrefix(codeType)

  let nextNumber = 1
  if ((tx as any).inventoryItemCodeCounter?.upsert) {
    const counter = await (tx as any).inventoryItemCodeCounter.upsert({
      where: { companyId_prefix: { companyId, prefix } },
      update: { lastValue: { increment: 1 } },
      create: { companyId, prefix, lastValue: 1 },
    })
    nextNumber = counter.lastValue
  } else if (typeof tx.$queryRaw === 'function') {
    const rows = await (tx.$queryRaw as any)`
      INSERT INTO "InventoryItemCodeCounter" ("companyId", "prefix", "lastValue", "updatedAt")
      VALUES (${companyId}, ${prefix}, 1, NOW())
      ON CONFLICT ("companyId", "prefix")
      DO UPDATE SET "lastValue" = "InventoryItemCodeCounter"."lastValue" + 1, "updatedAt" = NOW()
      RETURNING "lastValue"
    `
    nextNumber = Number(rows?.[0]?.lastValue ?? 1)
  }

  const lastValue = nextNumber
  while (true) {
    const candidateCode = `${prefix}-${nextNumber.toString().padStart(6, '0')}`
    const existing = await tx.inventoryItem.findFirst({
      where: {
        OR: [
          { companyId, itemCode: candidateCode },
          { barcode: candidateCode },
        ],
      },
      select: { id: true },
    })
    const existingTag = existing ? null : (tx.tag?.findUnique ? await tx.tag.findUnique({
      where: { tagNumber: candidateCode },
      select: { id: true },
    }) : null)
    const existingReservation = (existing || existingTag)
      ? null
      : ((tx as any).inventoryItemCodeReservation?.findUnique
          ? await (tx as any).inventoryItemCodeReservation.findUnique({
              where: { companyId_itemCode: { companyId, itemCode: candidateCode } },
              select: { id: true },
            })
          : null)

    if (!existing && !existingTag && !existingReservation) {
      let reservationId = ''
      if ((tx as any).inventoryItemCodeReservation?.create) {
        const reservation = await (tx as any).inventoryItemCodeReservation.create({
          data: {
            companyId,
            prefix,
            itemCode: candidateCode,
          },
        })
        reservationId = reservation.id
      }

      if (nextNumber > lastValue) {
        if ((tx as any).inventoryItemCodeCounter?.update) {
          await (tx as any).inventoryItemCodeCounter.update({
            where: { companyId_prefix: { companyId, prefix } },
            data: { lastValue: nextNumber },
          })
        } else if (typeof tx.$queryRaw === 'function') {
          for (let i = lastValue; i < nextNumber; i++) {
            await (tx.$queryRaw as any)`SELECT ${companyId}, ${prefix}`
          }
        }
      }

      return {
        itemCode: candidateCode,
        reservationId,
      }
    }

    nextNumber += 1
  }
}

export interface ClaimItemCodeInput {
  companyId: string
  itemType: string | undefined
  itemCode?: string | undefined
  reservationId?: string | undefined
}

export async function claimOrReserveItemCode(
  tx: Prisma.TransactionClient,
  input: ClaimItemCodeInput,
): Promise<ReservedItemCode> {
  const codeType = normalizeItemCodeType(input.itemType)
  const prefix = getItemCodePrefix(codeType)

  if (input.itemCode && input.reservationId) {
    if ((tx as any).inventoryItemCodeReservation) {
      const reservation = await (tx as any).inventoryItemCodeReservation.findUnique({
        where: {
          companyId_itemCode: {
            companyId: input.companyId,
            itemCode: input.itemCode,
          },
        },
      })

      if (reservation && reservation.id === input.reservationId && !reservation.consumedAt) {
        if ((tx as any).inventoryItemCodeReservation.updateMany) {
          const updated = await (tx as any).inventoryItemCodeReservation.updateMany({
            where: {
              id: input.reservationId,
              companyId: input.companyId,
              itemCode: input.itemCode,
              prefix,
              consumedAt: null,
            },
            data: { consumedAt: new Date() },
          })
          if (updated.count > 0) {
            return { itemCode: input.itemCode, reservationId: input.reservationId }
          }
        } else if ((tx as any).inventoryItemCodeReservation.update) {
          await (tx as any).inventoryItemCodeReservation.update({
            where: { id: input.reservationId },
            data: { consumedAt: new Date() },
          })
          return { itemCode: input.itemCode, reservationId: input.reservationId }
        }
      }
    }
  }

  const generated = await reserveItemCode(tx, input.companyId, codeType)
  if (generated.reservationId && (tx as any).inventoryItemCodeReservation) {
    if ((tx as any).inventoryItemCodeReservation.updateMany) {
      await (tx as any).inventoryItemCodeReservation.updateMany({
        where: {
          id: generated.reservationId,
          companyId: input.companyId,
          itemCode: generated.itemCode,
          prefix,
          consumedAt: null,
        },
        data: { consumedAt: new Date() },
      })
    } else if ((tx as any).inventoryItemCodeReservation.update) {
      await (tx as any).inventoryItemCodeReservation.update({
        where: { id: generated.reservationId },
        data: { consumedAt: new Date() },
      })
    }
  }

  return generated
}
