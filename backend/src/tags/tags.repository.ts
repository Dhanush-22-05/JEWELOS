import { Prisma } from '@prisma/client'
import { prisma } from '../lib/prisma'
import { NotFoundError, ConflictError, BadRequestError } from '../common/errors/app-error'
import { createTagInTransaction, normalizeAndValidateHuid, generateNextTagNumber, assignOrGenerateTagHuid } from './tag-generator'
import type {
  ListTagsQuery,
  GenerateTagInput,
  GenerateBatchTagsInput,
  AssignHuidInput,
  TagWithDetails,
  TagsSummaryDto,
  PrintableTagDto,
  ResolvedTagItem,
} from './tags.types'

const RAW_MATERIAL_ITEM_TYPES = [
  'RAW_MATERIAL',
  'CONSUMABLE',
  'GOLD_BULLION',
  'SILVER_BULLION',
  'PLATINUM_BULLION',
  'BULLION',
  'RAW_METAL',
  'SCRAP',
  'MOLTEN_BAR',
]

const RAW_ITEM_CODE_PREFIXES = [
  'BAR-CODE-MELT-',
  'M-CODE-MRCP-',
  'SCRAP-',
  'REF-CODE-REFINE-',
  'RAW-',
]

const tagInclude = {
  inventoryItem: {
    include: {
      product: true,
      category: true,
      warehouse: true,
      branch: true,
      design: true,
      cadModel: true,
    },
  },
} as const

export function resolveItemMetalAndPurity(item: {
  product?: { metalType?: string | null; purity?: string | null } | null
  itemType?: string | null
  name?: string | null
  purity?: string | null
  category?: { name?: string | null } | null
}): { metal: string; purity: string } {
  const directMetal = item.product?.metalType?.toUpperCase().trim()
  const directPurity = item.purity || item.product?.purity

  const typeStr = (item.itemType || '').toUpperCase().trim()
  const nameStr = (item.name || '').toUpperCase().trim()
  const catStr = (item.category?.name || '').toUpperCase().trim()
  const purityStr = (directPurity || '').toUpperCase().trim()

  let metal = ''

  // 1. Explicit bullion type or diamond/gemstone itemType takes top precedence
  if (typeStr.includes('SILVER') || typeStr === 'SILVER_BULLION') {
    metal = 'SILVER'
  } else if (typeStr.includes('PLATINUM')) {
    metal = 'PLATINUM'
  } else if (typeStr === 'DIAMOND' || typeStr === 'LOOSE_DIAMOND' || typeStr === 'GEMSTONE') {
    metal = 'DIAMOND'
  } else if (typeStr.includes('GOLD') || typeStr === 'GOLD_BULLION') {
    metal = 'GOLD'
  } else if (nameStr.includes('SILVER BULLION') || nameStr.startsWith('SILVER BAR')) {
    metal = 'SILVER'
  } else if (nameStr.includes('GOLD BULLION') || nameStr.startsWith('MOLTEN GOLD')) {
    metal = 'GOLD'
  } else if (purityStr === '925' || purityStr === '900' || purityStr === '800') {
    metal = 'SILVER'
  } else if (purityStr.includes('PT') || purityStr === '950') {
    metal = 'PLATINUM'
  } else if (
    purityStr.includes('K') ||
    purityStr === '916' ||
    purityStr === '750' ||
    purityStr === '585' ||
    purityStr === '375'
  ) {
    metal = 'GOLD'
  } else if (purityStr === '999') {
    metal = nameStr.includes('SILVER') ? 'SILVER' : 'GOLD'
  } else if (directMetal === 'SILVER' || directMetal === 'PLATINUM' || directMetal === 'DIAMOND' || directMetal === 'GOLD') {
    metal = directMetal
  } else if (catStr.includes('SILVER') || nameStr.includes('SILVER')) {
    metal = 'SILVER'
  } else if (catStr.includes('PLATINUM') || nameStr.includes('PLATINUM')) {
    metal = 'PLATINUM'
  } else if (catStr.includes('DIAMOND') || nameStr.includes('DIAMOND')) {
    metal = 'DIAMOND'
  } else {
    metal = directMetal || 'GOLD'
  }

  let finalPurity = directPurity || ''
  if (!finalPurity) {
    if (metal === 'SILVER') finalPurity = '925'
    else if (metal === 'PLATINUM') finalPurity = '950'
    else if (metal === 'DIAMOND') finalPurity = 'DIAMOND'
    else finalPurity = '22K'
  }

  return { metal, purity: finalPurity }
}

export class TagsRepository {
  async findTags(companyId: string, query: ListTagsQuery) {
    const page = Math.max(1, query.page || 1)
    const limit = Math.min(100, Math.max(1, query.limit || 20))
    const skip = (page - 1) * limit

    const search = query.search || query.q

    if (query.status && query.status.trim().toUpperCase() === 'UNTAGGED') {
      const itemWhereAnd: Prisma.InventoryItemWhereInput[] = [
        {
          companyId,
          status: 'IN_STOCK',
          tag: null,
          itemType: { notIn: RAW_MATERIAL_ITEM_TYPES },
          NOT: [
            ...RAW_ITEM_CODE_PREFIXES.map(prefix => ({ itemCode: { startsWith: prefix } })),
            { name: { contains: 'Bullion Bar', mode: 'insensitive' as const } },
            { name: { startsWith: 'Molten ', mode: 'insensitive' as const } },
          ],
        },
      ]

      if (query.branchId && query.branchId.trim()) {
        itemWhereAnd.push({ branchId: query.branchId.trim() })
      }

      if (query.category && query.category.trim()) {
        itemWhereAnd.push({
          OR: [
            { category: { name: { contains: query.category.trim(), mode: 'insensitive' } } },
            { name: { contains: query.category.trim(), mode: 'insensitive' } },
          ],
        })
      }

      if (query.metal && query.metal.trim()) {
        itemWhereAnd.push({
          product: { metalType: { equals: query.metal.trim(), mode: 'insensitive' } },
        })
      }

      if (query.purity && query.purity.trim()) {
        itemWhereAnd.push({
          OR: [
            { purity: { equals: query.purity.trim(), mode: 'insensitive' } },
            { product: { purity: { equals: query.purity.trim(), mode: 'insensitive' } } },
          ],
        })
      }

      if (search && search.trim()) {
        const term = search.trim()
        itemWhereAnd.push({
          OR: [
            { itemCode: { contains: term, mode: 'insensitive' } },
            { sku: { contains: term, mode: 'insensitive' } },
            { barcode: { contains: term, mode: 'insensitive' } },
            { name: { contains: term, mode: 'insensitive' } },
          ],
        })
      }

      const itemWhere: Prisma.InventoryItemWhereInput = { AND: itemWhereAnd }
      const [untaggedItems, totalUntagged] = await Promise.all([
        prisma.inventoryItem.findMany({
          where: itemWhere,
          skip,
          take: limit,
          orderBy: { createdAt: 'desc' },
          include: {
            product: true,
            category: true,
            warehouse: true,
            branch: true,
          },
        }),
        prisma.inventoryItem.count({ where: itemWhere }),
      ])

      const items = untaggedItems.map(item => {
        const resolved = resolveItemMetalAndPurity(item)
        return {
          id: item.id,
          tagNumber: '',
          huid: null,
          category: item.category?.name || item.name,
          metal: resolved.metal,
          purity: resolved.purity,
          grossWeight: Number(item.grossWeight),
          netWeight: Number(item.netWeight),
          fineWeight: Number(item.fineWeight),
          branch: item.branch?.name || '',
          price: Number(item.sellingPrice),
          status: 'UNTAGGED',
          isPrinted: false,
          printedAt: null,
          printCount: 0,
          lastPrintedBy: null,
          createdAt: item.createdAt,
          updatedAt: item.updatedAt,
          companyId: item.companyId,
          branchId: item.branchId,
          inventoryItemId: item.id,
          inventoryItem: item,
        }
      }) as TagWithDetails[]

      return {
        items,
        total: totalUntagged,
        page,
        limit,
        totalPages: Math.ceil(totalUntagged / limit) || 1,
      }
    }

    const whereAnd: Prisma.TagWhereInput[] = [{ companyId }]

    if (query.branchId && query.branchId.trim()) {
      whereAnd.push({ branchId: query.branchId.trim() })
    }

    if (query.category && query.category.trim()) {
      whereAnd.push({ category: { equals: query.category.trim(), mode: 'insensitive' } })
    }

    if (query.metal && query.metal.trim()) {
      whereAnd.push({ metal: { equals: query.metal.trim(), mode: 'insensitive' } })
    }

    if (query.purity && query.purity.trim()) {
      whereAnd.push({ purity: { equals: query.purity.trim(), mode: 'insensitive' } })
    }

    if (query.status && query.status.trim()) {
      whereAnd.push({ status: query.status.trim().toUpperCase() })
    }

    if (query.isPrinted !== undefined) {
      whereAnd.push({ isPrinted: query.isPrinted })
    }

    if (query.startDate || query.endDate) {
      const dateFilter: Prisma.DateTimeFilter = {}
      if (query.startDate) {
        dateFilter.gte = new Date(query.startDate)
      }
      if (query.endDate) {
        const end = new Date(query.endDate)
        end.setHours(23, 59, 59, 999)
        dateFilter.lte = end
      }
      whereAnd.push({ createdAt: dateFilter })
    }

    if (search && search.trim()) {
      const term = search.trim()
      whereAnd.push({
        OR: [
          { tagNumber: { contains: term, mode: 'insensitive' } },
          { huid: { contains: term, mode: 'insensitive' } },
          { category: { contains: term, mode: 'insensitive' } },
          { metal: { contains: term, mode: 'insensitive' } },
          { purity: { contains: term, mode: 'insensitive' } },
          { branch: { contains: term, mode: 'insensitive' } },
          {
            inventoryItem: {
              OR: [
                { itemCode: { contains: term, mode: 'insensitive' } },
                { sku: { contains: term, mode: 'insensitive' } },
                { barcode: { contains: term, mode: 'insensitive' } },
                { name: { contains: term, mode: 'insensitive' } },
                { design: { designNumber: { contains: term, mode: 'insensitive' } } },
                { design: { name: { contains: term, mode: 'insensitive' } } },
              ],
            },
          },
        ],
      })
    }

    const where: Prisma.TagWhereInput = { AND: whereAnd }
    const orderBy: Prisma.TagOrderByWithRelationInput = {
      [query.sortBy || 'createdAt']: query.sortOrder || 'desc',
    }

    const [items, total] = await Promise.all([
      prisma.tag.findMany({
        where,
        skip,
        take: limit,
        orderBy,
        include: tagInclude,
      }),
      prisma.tag.count({ where }),
    ])

    return {
      items,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit) || 1,
    }
  }

  async getTagsSummary(companyId: string, branchId?: string): Promise<TagsSummaryDto> {
    const baseTagWhere: Prisma.TagWhereInput = { companyId }
    const baseItemWhere: Prisma.InventoryItemWhereInput = { companyId }

    if (branchId && branchId.trim()) {
      baseTagWhere.branchId = branchId.trim()
      baseItemWhere.branchId = branchId.trim()
    }

    const startOfToday = new Date()
    startOfToday.setHours(0, 0, 0, 0)

    const [total, active, untagged, printed, unprinted, sold, cancelled, today] = await Promise.all([
      prisma.tag.count({ where: baseTagWhere }),
      prisma.tag.count({ where: { ...baseTagWhere, status: 'IN_STOCK' } }),
      prisma.inventoryItem.count({
        where: {
          ...baseItemWhere,
          status: 'IN_STOCK',
          tag: null,
          itemType: { notIn: RAW_MATERIAL_ITEM_TYPES },
          NOT: [
            ...RAW_ITEM_CODE_PREFIXES.map(prefix => ({ itemCode: { startsWith: prefix } })),
            { name: { contains: 'Bullion Bar', mode: 'insensitive' as const } },
            { name: { startsWith: 'Molten ', mode: 'insensitive' as const } },
          ],
        },
      }),
      prisma.tag.count({ where: { ...baseTagWhere, isPrinted: true } }),
      prisma.tag.count({ where: { ...baseTagWhere, isPrinted: false } }),
      prisma.tag.count({ where: { ...baseTagWhere, status: 'SOLD' } }),
      prisma.tag.count({ where: { ...baseTagWhere, status: { in: ['CANCELLED', 'INACTIVE', 'DAMAGED'] } } }),
      prisma.tag.count({ where: { ...baseTagWhere, createdAt: { gte: startOfToday } } }),
    ])

    return {
      total,
      active,
      untagged,
      printed,
      unprinted,
      sold,
      cancelled,
      today,
    }
  }

  async findTagById(id: string, companyId: string): Promise<TagWithDetails | null> {
    return prisma.tag.findFirst({
      where: { id, companyId },
      include: tagInclude,
    })
  }

  async findTagByTagNumber(tagNumber: string, companyId: string): Promise<TagWithDetails | null> {
    return prisma.tag.findFirst({
      where: {
        tagNumber: { equals: tagNumber.trim(), mode: 'insensitive' },
        companyId,
      },
      include: tagInclude,
    })
  }

  async resolveTagOrItem(code: string, companyId: string, branchId?: string): Promise<ResolvedTagItem | null> {
    const raw = code.trim()
    if (!raw) throw new BadRequestError('Search code is required.')

    // 1. Try finding by Tag Number
    let tag = await prisma.tag.findFirst({
      where: {
        companyId,
        tagNumber: { equals: raw, mode: 'insensitive' },
      },
      include: tagInclude,
    })

    // 2. Try finding by Tag HUID
    if (!tag) {
      tag = await prisma.tag.findFirst({
        where: {
          companyId,
          huid: { equals: raw, mode: 'insensitive' },
        },
        include: tagInclude,
      })
    }

    // 3. Try finding by InventoryItem Barcode, SKU, or ItemCode
    if (!tag) {
      tag = await prisma.tag.findFirst({
        where: {
          companyId,
          inventoryItem: {
            OR: [
              { barcode: { equals: raw, mode: 'insensitive' } },
              { itemCode: { equals: raw, mode: 'insensitive' } },
              { sku: { equals: raw, mode: 'insensitive' } },
            ],
          },
        },
        include: tagInclude,
      })
    }

    if (tag) {
      const invItem = tag.inventoryItem ?? null
      let isEligibleForSale = true
      let ineligibilityReason: string | undefined

      if (tag.status !== 'IN_STOCK') {
        isEligibleForSale = false
        ineligibilityReason = `Tag is in '${tag.status}' status (must be IN_STOCK).`
      } else if (invItem && invItem.status !== 'IN_STOCK') {
        isEligibleForSale = false
        ineligibilityReason = `Linked inventory item is in '${invItem.status}' status.`
      }

      if (branchId && tag.branchId && tag.branchId !== branchId) {
        isEligibleForSale = false
        ineligibilityReason = `Item belongs to another branch (${tag.branch || tag.branchId}).`
      }

      return {
        matchedBy: 'tag',
        tag,
        inventoryItem: invItem,
        isEligibleForSale,
        ...(ineligibilityReason ? { ineligibilityReason } : {}),
      }
    }

    // 4. Check DiamondMaster by Barcode or SKU
    const diamond = await prisma.diamondMaster.findFirst({
      where: {
        companyId,
        OR: [
          { barcode: { equals: raw, mode: 'insensitive' } },
          { sku: { equals: raw, mode: 'insensitive' } },
        ],
      },
      include: {
        DiamondCertification: true,
        branch: true,
      },
    })

    if (diamond) {
      let isEligibleForSale = diamond.status === 'IN_STOCK'
      let ineligibilityReason: string | undefined
      if (!isEligibleForSale) {
        ineligibilityReason = `Diamond '${diamond.sku || diamond.barcode}' is in '${diamond.status}' status (must be IN_STOCK).`
      }
      if (branchId && diamond.branchId && diamond.branchId !== branchId) {
        isEligibleForSale = false
        ineligibilityReason = `Diamond belongs to another branch.`
      }

      return {
        matchedBy: 'diamond',
        tag: null,
        inventoryItem: null,
        diamond: {
          id: diamond.id,
          sku: diamond.sku,
          barcode: diamond.barcode,
          shape: diamond.shape,
          cut: diamond.cut,
          color: diamond.color,
          clarity: diamond.clarity,
          carat: Number(diamond.carat),
          dimensions: diamond.dimensions,
          certificateNumber: diamond.certificateNumber,
          certificateIssuer: diamond.certificateIssuer,
          certificateDate: diamond.certificateDate,
          costPrice: Number(diamond.costPrice),
          sellingPrice: Number(diamond.sellingPrice),
          status: diamond.status,
          companyId: diamond.companyId,
          branchId: diamond.branchId,
          branch: diamond.branch,
          DiamondCertification: diamond.DiamondCertification,
          createdAt: diamond.createdAt,
        },
        isEligibleForSale,
        ...(ineligibilityReason ? { ineligibilityReason } : {}),
      }
    }

    // 5. Fallback: Check if an inventory item exists directly (e.g., untagged piece)
    const inventoryItem = await prisma.inventoryItem.findFirst({
      where: {
        companyId,
        OR: [
          { barcode: { equals: raw, mode: 'insensitive' } },
          { itemCode: { equals: raw, mode: 'insensitive' } },
          { sku: { equals: raw, mode: 'insensitive' } },
        ],
      },
      include: {
        product: true,
        category: true,
        warehouse: true,
        branch: true,
        tag: true,
      },
    })

    if (inventoryItem) {
      let isEligibleForSale = inventoryItem.status === 'IN_STOCK'
      let ineligibilityReason: string | undefined
      if (!isEligibleForSale) {
        ineligibilityReason = `Inventory item is in '${inventoryItem.status}' status.`
      }
      if (branchId && inventoryItem.branchId && inventoryItem.branchId !== branchId) {
        isEligibleForSale = false
        ineligibilityReason = `Item belongs to another branch.`
      }

      return {
        matchedBy: 'inventoryItem',
        tag: inventoryItem.tag ?? null,
        inventoryItem,
        isEligibleForSale,
        ...(ineligibilityReason ? { ineligibilityReason } : {}),
      }
    }

    return null
  }

  async generateTagForItem(companyId: string, callerBranchId: string | undefined, input: GenerateTagInput) {
    return prisma.$transaction(async (tx: Prisma.TransactionClient) => {
      const item = await tx.inventoryItem.findFirst({
        where: { id: input.inventoryItemId, companyId },
        include: {
          product: true,
          category: true,
          branch: true,
        },
      })

      if (!item) {
        throw new NotFoundError(`Inventory item '${input.inventoryItemId}' not found.`)
      }

      if (item.status !== 'IN_STOCK') {
        throw new BadRequestError(`Cannot generate a tag for item '${item.itemCode}' in status '${item.status}'. Only IN_STOCK items are eligible.`)
      }

      // Check if already tagged
      const existingTag = await tx.tag.findFirst({
        where: { inventoryItemId: item.id },
      })
      if (existingTag) {
        throw new ConflictError(`This item is already tagged with tag number '${existingTag.tagNumber}'.`)
      }

      // Calculate fine weight if needed
      const grossWeight = Number(item.grossWeight)
      const netWeight = Number(item.netWeight)
      let fineWeight = Number(item.fineWeight)
      if (!fineWeight && netWeight) {
        fineWeight = netWeight
      }

      // Resolve category and metal name
      const categoryName = item.category?.name || item.itemType || 'JEWELLERY'
      const { metal: metalName, purity } = resolveItemMetalAndPurity(item)
      const price = Number(item.sellingPrice) || 0

      const tag = await createTagInTransaction(tx, {
        inventoryItemId: item.id,
        companyId,
        branchId: item.branchId || callerBranchId || null,
        branchName: item.branch?.name || null,
        categoryName,
        metalName,
        purity,
        grossWeight,
        netWeight,
        fineWeight,
        price,
        huid: input.huid,
        customTagNumber: input.tagNumber,
        prefix: input.prefix || 'TAG',
      })

      return tx.tag.findUnique({
        where: { id: tag.id },
        include: tagInclude,
      })
    })
  }

  async generateTagsBatch(companyId: string, callerBranchId: string | undefined, input: GenerateBatchTagsInput) {
    if (!input.items || input.items.length === 0) {
      throw new BadRequestError('At least one inventory item is required for batch tag generation.')
    }

    return prisma.$transaction(async (tx: Prisma.TransactionClient) => {
      const createdTags: any[] = []

      for (const itemInput of input.items) {
        const item = await tx.inventoryItem.findFirst({
          where: { id: itemInput.inventoryItemId, companyId },
          include: {
            product: true,
            category: true,
            branch: true,
          },
        })

        if (!item) {
          throw new NotFoundError(`Inventory item '${itemInput.inventoryItemId}' not found.`)
        }

        if (item.status !== 'IN_STOCK') {
          throw new BadRequestError(`Cannot generate a tag for item '${item.itemCode}' in status '${item.status}'. Only IN_STOCK items are eligible.`)
        }

        const existingTag = await tx.tag.findFirst({
          where: { inventoryItemId: item.id },
        })
        if (existingTag) {
          throw new ConflictError(`Item '${item.itemCode}' is already tagged with '${existingTag.tagNumber}'.`)
        }

        const grossWeight = Number(item.grossWeight)
        const netWeight = Number(item.netWeight)
        let fineWeight = Number(item.fineWeight)
        if (!fineWeight && netWeight) {
          fineWeight = netWeight
        }

        const categoryName = item.category?.name || item.itemType || 'JEWELLERY'
        const { metal: metalName, purity } = resolveItemMetalAndPurity(item)
        const price = Number(item.sellingPrice) || 0

        const tag = await createTagInTransaction(tx, {
          inventoryItemId: item.id,
          companyId,
          branchId: item.branchId || callerBranchId || null,
          branchName: item.branch?.name || null,
          categoryName,
          metalName,
          purity,
          grossWeight,
          netWeight,
          fineWeight,
          price,
          huid: itemInput.huid,
          customTagNumber: itemInput.tagNumber,
          prefix: itemInput.prefix || input.prefix || 'TAG',
        })

        const detailed = await tx.tag.findUnique({
          where: { id: tag.id },
          include: tagInclude,
        })
        createdTags.push(detailed)
      }

      return createdTags
    })
  }

  async recordTagsPrinted(tagIds: string[], companyId: string, printedBy?: string) {
    if (!tagIds.length) return { count: 0 }

    const now = new Date()
    const result = await prisma.tag.updateMany({
      where: {
        id: { in: tagIds },
        companyId,
      },
      data: {
        isPrinted: true,
        printedAt: now,
        printCount: { increment: 1 },
        lastPrintedBy: printedBy || 'System User',
      },
    })

    return { count: result.count }
  }

  async assignHuidToTag(
    tagId: string,
    companyId: string,
    branchId: string | undefined,
    input: AssignHuidInput
  ) {
    return prisma.$transaction(async (tx) => {
      return assignOrGenerateTagHuid(tx, {
        tagId,
        companyId,
        branchId,
        huid: input.huid,
        mode: input.mode,
      })
    })
  }

  async updateTagStatus(id: string, companyId: string, status: string) {
    const existing = await prisma.tag.findFirst({
      where: { id, companyId },
    })
    if (!existing) {
      throw new NotFoundError(`Tag '${id}' not found.`)
    }

    return prisma.tag.update({
      where: { id },
      data: { status: status.toUpperCase() },
      include: tagInclude,
    })
  }
}

export const tagsRepository = new TagsRepository()
export const tagsRepo = tagsRepository

