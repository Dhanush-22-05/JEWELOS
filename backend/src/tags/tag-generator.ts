import type { Prisma } from '@prisma/client'
import { BadRequestError, ConflictError, NotFoundError } from '../common/errors/app-error'

export const HUID_REGEX = /^[A-Z0-9]{6}$/i

export interface AssignTagHuidParams {
  tagId: string
  companyId: string
  branchId?: string | null | undefined
  huid?: string | null | undefined
  mode?: 'ASSIGN_OFFICIAL' | 'GENERATE_INTERNAL' | undefined
}

export async function assignOrGenerateTagHuid(
  tx: Prisma.TransactionClient,
  params: AssignTagHuidParams
) {
  const { tagId, companyId, branchId, huid, mode } = params

  if (mode === 'GENERATE_INTERNAL') {
    throw new BadRequestError(
      'Internal draft HUID generation has been decommissioned. In accordance with BIS hallmarking compliance, only genuine 6-character BIS Hallmark Unique IDs (HUID) issued by an Assaying and Hallmarking Centre (AHC) may be assigned.'
    )
  }

  const tag = await tx.tag.findFirst({
    where: {
      id: tagId,
      companyId,
      ...(branchId ? { branchId } : {}),
    },
    include: {
      inventoryItem: true,
    },
  })

  if (!tag) {
    throw new NotFoundError(`Tag with ID '${tagId}' was not found in active company branch.`)
  }

  if (!huid || !huid.trim()) {
    throw new BadRequestError('A valid 6-character BIS Hallmark Unique ID (HUID) is required for assignment.')
  }

  const validated = normalizeAndValidateHuid(huid)
  if (!validated) {
    throw new BadRequestError('A valid 6-character alphanumeric BIS HUID is required.')
  }
  const finalHuid = validated

  // Ensure no other tag already has this HUID
  const duplicateTag = await tx.tag.findFirst({
    where: {
      companyId,
      huid: finalHuid,
      id: { not: tagId },
    },
    select: { id: true, tagNumber: true },
  })

  if (duplicateTag) {
    throw new ConflictError(
      `HUID '${finalHuid}' is already registered with Tag '${duplicateTag.tagNumber}'. Duplicate HUIDs are forbidden across jewellery items.`
    )
  }

  // Ensure no other active hallmark log has this HUID
  const duplicateHallmark = await tx.qualityHallmarkLog.findFirst({
    where: {
      companyId,
      huid: finalHuid,
      tagId: { not: tagId },
      status: { not: 'REJECTED' },
    },
    select: { id: true, tagNumber: true, itemName: true },
  })

  if (duplicateHallmark) {
    throw new ConflictError(
      `HUID '${finalHuid}' is already registered with QC Hallmark record for '${duplicateHallmark.itemName || duplicateHallmark.tagNumber}'. Duplicate HUIDs are forbidden.`
    )
  }

  // Update tag record
  const updatedTag = await tx.tag.update({
    where: { id: tagId },
    data: {
      huid: finalHuid,
    },
    include: {
      inventoryItem: {
        include: {
          product: true,
          category: true,
          warehouse: true,
          branch: true,
        },
      },
    },
  })

  return updatedTag
}

export function normalizeAndValidateHuid(huid?: string | null): string | null {
  if (!huid) return null
  const trimmed = huid.trim()
  if (!trimmed) return null
  if (!HUID_REGEX.test(trimmed)) {
    throw new BadRequestError('HUID must be exactly 6 alphanumeric characters (e.g. AB1234).')
  }
  return trimmed.toUpperCase()
}

export async function generateNextTagNumber(
  tx: Prisma.TransactionClient,
  companyId: string,
  prefix = 'TAG'
): Promise<string> {
  if (!companyId || !companyId.trim()) {
    throw new BadRequestError('A company is required to generate a Jewellery Tag Number.')
  }
  const cleanPrefix = (prefix || 'TAG').trim().toUpperCase()

  const MAX_RETRIES = 10
  for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
    const rows = await tx.$queryRaw<Array<{ lastValue: number }>>`
      INSERT INTO "TagCounter" ("companyId", "prefix", "lastValue", "updatedAt")
      VALUES (${companyId}, ${cleanPrefix}, 1, CURRENT_TIMESTAMP)
      ON CONFLICT ("companyId", "prefix")
      DO UPDATE SET "lastValue" = "TagCounter"."lastValue" + 1,
                    "updatedAt" = CURRENT_TIMESTAMP
      RETURNING "lastValue"
    `
    const value = rows[0]?.lastValue
    if (!value || !Number.isSafeInteger(value)) {
      throw new Error('The Tag Counter returned an invalid sequence value.')
    }

    const tagNumber = `${cleanPrefix}-${String(value).padStart(6, '0')}`

    // Ensure no existing tag shares this tagNumber in the database
    const existing = await tx.tag.findUnique({
      where: { tagNumber },
      select: { id: true },
    })

    if (!existing) {
      return tagNumber
    }

    // If collision occurs with an existing tag across the database, fast-forward this company's TagCounter
    try {
      const maxRows = await tx.$queryRaw<Array<{ maxNum: bigint | number }>>`
        SELECT COALESCE(MAX(CAST(NULLIF(regexp_replace("tagNumber", '^' || ${cleanPrefix} || '-', ''), '') AS BIGINT)), 0) as "maxNum"
        FROM "Tag"
        WHERE "tagNumber" ~ ('^' || ${cleanPrefix} || '-[0-9]{1,8}$')
      `
      const rawMax = maxRows[0]?.maxNum
      const maxNum = rawMax != null ? Number(rawMax) : 0
      if (maxNum && Number.isSafeInteger(maxNum) && maxNum >= value) {
        await tx.$queryRaw`
          UPDATE "TagCounter"
          SET "lastValue" = ${maxNum},
              "updatedAt" = CURRENT_TIMESTAMP
          WHERE "companyId" = ${companyId} AND "prefix" = ${cleanPrefix}
        `
      }
    } catch {
      // If query is not supported in mock transaction, continue to next loop iteration
    }
  }

  throw new ConflictError('Unable to allocate a unique Tag Number after multiple attempts. Please retry.')
}

export interface CreateTagTransactionParams {
  inventoryItemId: string
  companyId: string
  branchId?: string | null | undefined
  branchName?: string | null | undefined
  categoryName?: string | null | undefined
  metalName?: string | null | undefined
  purity?: string | null | undefined
  grossWeight: number
  netWeight: number
  fineWeight: number
  price: number
  huid?: string | null | undefined
  customTagNumber?: string | null | undefined
  prefix?: string | undefined
}

export async function createTagInTransaction(
  tx: Prisma.TransactionClient,
  params: CreateTagTransactionParams
) {
  const {
    inventoryItemId,
    companyId,
    branchId,
    branchName,
    categoryName,
    metalName,
    purity,
    grossWeight,
    netWeight,
    fineWeight,
    price,
    huid,
    customTagNumber,
    prefix,
  } = params

  // Verify inventory item doesn't already have a tag
  const existingItemTag = await tx.tag.findFirst({
    where: { inventoryItemId },
    select: { id: true, tagNumber: true },
  })
  if (existingItemTag) {
    throw new ConflictError(
      `Inventory item '${inventoryItemId}' is already linked to Tag '${existingItemTag.tagNumber}'.`
    )
  }

  // Validate HUID if provided
  const validatedHuid = normalizeAndValidateHuid(huid)
  if (validatedHuid) {
    const existingHuid = await tx.tag.findFirst({
      where: {
        companyId,
        huid: validatedHuid,
      },
      select: { id: true, tagNumber: true },
    })
    if (existingHuid) {
      throw new ConflictError(
        `HUID '${validatedHuid}' is already registered with Tag '${existingHuid.tagNumber}'.`
      )
    }
  }

  // Allocate tag number
  let tagNumber: string
  if (customTagNumber && customTagNumber.trim()) {
    tagNumber = customTagNumber.trim().toUpperCase()
    const duplicate = await tx.tag.findUnique({
      where: { tagNumber },
      select: { id: true },
    })
    if (duplicate) {
      throw new ConflictError(`Tag number '${tagNumber}' already exists.`)
    }
  } else {
    tagNumber = await generateNextTagNumber(tx, companyId, prefix || 'TAG')
  }

  // Resolve branch display label
  let branchLabel = branchName?.trim()
  if (!branchLabel && branchId) {
    const branch = await tx.branch.findUnique({
      where: { id: branchId },
      select: { name: true },
    })
    branchLabel = branch?.name || 'Main Branch'
  }
  if (!branchLabel) {
    branchLabel = 'Main Branch'
  }

  const tag = await tx.tag.create({
    data: {
      tagNumber,
      huid: validatedHuid,
      category: categoryName?.trim() || 'JEWELLERY',
      metal: metalName?.trim() || 'GOLD',
      purity: purity?.trim() || '22K',
      grossWeight: Number(grossWeight) || 0,
      netWeight: Number(netWeight) || 0,
      fineWeight: Number(fineWeight) || 0,
      price: Number(price) || 0,
      branch: branchLabel,
      branchId: branchId || null,
      companyId,
      inventoryItemId,
      status: 'IN_STOCK',
    },
  })

  return tag
}
