import { randomUUID } from 'node:crypto'
import { Prisma } from '@prisma/client'
import { prisma } from '../lib/prisma'
import { ConflictError, NotFoundError } from '../common/errors/app-error'
import {
  type CreateProductDto,
  type UpdateProductDto,
  type CreateCategoryDto,
  type UpdateCategoryDto,
  type ProductRecord,
  type CategoryRecord,
  type ProductListOptions,
  type AuditContext,
  type ProductUsageRecord,
  STANDARD_ARTICLE_TYPES,
} from './products.types'

const categoryInclude = {
  parentCategory: { select: { id: true, name: true } },
  subCategories: { select: { id: true, name: true } },
  _count: { select: { products: true } },
} as const

const productInclude = {
  category: { select: { id: true, name: true } },
  company: { select: { id: true, name: true } },
  branch: { select: { id: true, name: true } },
  _count: { select: { inventoryItems: true } },
} as const

const DEFAULT_CATEGORIES = [
  { name: 'Gold Jewellery', description: 'Finished gold necklaces, rings, bangles, chains, etc.' },
  { name: 'Silver Jewellery', description: 'Finished silver necklaces, rings, anklets, bangles, etc.' },
  { name: 'Diamond Jewellery', description: 'Finished diamond rings, necklaces, earrings, bracelets, etc.' },
  { name: 'Gold Coins & Bars', description: 'Minted gold coins and investment bullion bars' },
  { name: 'Silver Coins & Bars', description: 'Minted silver coins, utensils, and bars' },
  { name: 'Other Jewellery', description: 'Platinum and miscellaneous precious jewellery' },
  { name: 'Rings', description: 'Finger rings, engagement rings, wedding bands' },
  { name: 'Necklaces', description: 'Chokers, bridal necklaces, collar necklaces' },
  { name: 'Earrings', description: 'Studs, jhumkas, drops, hoops' },
  { name: 'Bangles & Bracelets', description: 'Traditional bangles, kadas, tennis bracelets' },
  { name: 'Pendants', description: 'Solitaire, floral, religious, alphabet pendants' },
  { name: 'Chains', description: 'Gold, silver and platinum chains' },
  { name: 'Coins & Bullion', description: 'Gold and silver minted coins and bars' },
  { name: 'Mangalsutra', description: 'Traditional and contemporary mangalsutras' },
  { name: 'Nose Pins', description: 'Nose studs, rings, and clip-ons' },
]

export class ProductsRepository {
  // ─── Categories ────────────────────────────────────────────────────────────
  async ensureDefaultCategories(companyId?: string | null): Promise<void> {
    for (const cat of DEFAULT_CATEGORIES) {
      const existing = await prisma.productCategory.findFirst({
        where: {
          name: { equals: cat.name, mode: 'insensitive' },
          ...(companyId ? { OR: [{ companyId }, { companyId: null }] } : {}),
        },
        select: { id: true },
      })
      if (!existing) {
        await prisma.productCategory.create({
          data: {
            name: cat.name,
            description: cat.description,
            status: 'ACTIVE',
            companyId: companyId || null,
          },
        }).catch(() => {})
      }
    }
  }

  async findCategories(whereScope: Prisma.ProductCategoryWhereInput): Promise<CategoryRecord[]> {
    await this.ensureDefaultCategories(whereScope.companyId as string | undefined)

    return prisma.productCategory.findMany({
      where: whereScope,
      include: categoryInclude,
      orderBy: { name: 'asc' },
    })
  }

  async findCategoryById(id: string): Promise<CategoryRecord | null> {
    return prisma.productCategory.findUnique({
      where: { id },
      include: categoryInclude,
    })
  }

  async createCategory(dto: CreateCategoryDto): Promise<CategoryRecord> {
    return prisma.productCategory.create({
      data: {
        name: dto.name.trim(),
        description: dto.description?.trim() || null,
        status: dto.status || 'ACTIVE',
        companyId: dto.companyId || null,
        parentCategoryId: dto.parentCategoryId || null,
      },
      include: categoryInclude,
    })
  }

  async updateCategory(id: string, dto: UpdateCategoryDto): Promise<CategoryRecord> {
    return prisma.productCategory.update({
      where: { id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.description !== undefined ? { description: dto.description?.trim() || null } : {}),
        ...(dto.status !== undefined ? { status: dto.status } : {}),
        ...(dto.parentCategoryId !== undefined ? { parentCategoryId: dto.parentCategoryId || null } : {}),
      },
      include: categoryInclude,
    })
  }

  // ─── Products ──────────────────────────────────────────────────────────────
  async findManyProducts(
    whereScope: Prisma.ProductWhereInput,
    options: ProductListOptions = {}
  ): Promise<{ records: ProductRecord[]; total: number }> {
    const andConditions: Prisma.ProductWhereInput[] = [{ ...whereScope }]

    if (options.categoryId) {
      andConditions.push({ categoryId: options.categoryId })
    }

    if (options.status) {
      andConditions.push({ status: options.status })
    }

    if (options.metalType) {
      andConditions.push({ metalType: { equals: options.metalType, mode: 'insensitive' } })
    }

    if (options.purity) {
      andConditions.push({ purity: { equals: options.purity, mode: 'insensitive' } })
    }

    const RAW_MATERIAL_PRODUCT_TYPES = [
      'GOLD_BULLION',
      'SILVER_BULLION',
      'PLATINUM_BULLION',
      'DIAMOND',
      'GEMSTONE',
      'RAW_MATERIAL',
      'CONSUMABLE',
    ]

    if (options.masterType === 'MATERIAL') {
      if (options.productType) {
        andConditions.push({ productType: options.productType })
      } else {
        andConditions.push({ productType: { in: RAW_MATERIAL_PRODUCT_TYPES } })
      }
    } else if (options.masterType === 'PRODUCT') {
      if (options.productType) {
        andConditions.push({ productType: options.productType })
      } else {
        andConditions.push({ productType: { notIn: RAW_MATERIAL_PRODUCT_TYPES } })
      }
    } else if (options.productType) {
      andConditions.push({ productType: options.productType })
    }

    if (options.search) {
      const q = options.search.trim()
      andConditions.push({
        OR: [
          { name: { contains: q, mode: 'insensitive' } },
          { sku: { contains: q, mode: 'insensitive' } },
          { barcode: { contains: q, mode: 'insensitive' } },
          { collection: { contains: q, mode: 'insensitive' } },
          { brand: { contains: q, mode: 'insensitive' } },
          { hsnCode: { contains: q, mode: 'insensitive' } },
        ],
      })
    }

    const where: Prisma.ProductWhereInput = andConditions.length > 1 ? { AND: andConditions } : andConditions[0] || {}

    // Sort column & order
    const sortBy = options.sortBy || 'createdAt'
    const sortOrder = options.sortOrder || 'desc'
    const orderBy: Prisma.ProductOrderByWithRelationInput = {
      [sortBy]: sortOrder,
    }

    const [total, records] = await Promise.all([
      prisma.product.count({ where }),
      prisma.product.findMany({
        where,
        include: productInclude,
        orderBy,
        ...(options.skip !== undefined ? { skip: options.skip } : {}),
        ...(options.take !== undefined ? { take: options.take } : {}),
      }),
    ])

    return { records, total }
  }

  async findProductById(id: string, whereScope: Prisma.ProductWhereInput = {}): Promise<ProductRecord | null> {
    return prisma.product.findFirst({
      where: { id, ...whereScope },
      include: productInclude,
    })
  }

  async createProduct(dto: CreateProductDto, auditContext?: AuditContext): Promise<ProductRecord> {
    const sku = dto.sku?.trim() || `SKU-${Date.now().toString().slice(-6)}-${randomUUID().replace(/-/g, '').slice(0, 8).toUpperCase()}`
    const barcode = dto.barcode?.trim() || null

    // Explicit check for existing SKU
    const existingSku = await prisma.product.findUnique({
      where: { sku },
      select: { id: true, sku: true },
    })
    if (existingSku) {
      throw new ConflictError(`A product with SKU '${sku}' already exists. Please choose a unique SKU.`)
    }

    try {
      const product = await prisma.product.create({
        data: {
          sku,
          barcode,
          name: dto.name.trim(),
          description: dto.description?.trim() || null,
          productType: dto.productType || 'JEWELLERY',
          categoryId: dto.categoryId || null,
          collection: dto.collection?.trim() || null,
          brand: dto.brand?.trim() || null,
          metalType: dto.metalType?.toUpperCase() || 'GOLD',
          purity: dto.purity || '22K',
          grossWeight: new Prisma.Decimal(dto.grossWeight ?? 0),
          netWeight: new Prisma.Decimal(dto.netWeight ?? 0),
          fineWeight:
            dto.fineWeight !== undefined
              ? new Prisma.Decimal(dto.fineWeight)
              : new Prisma.Decimal(((dto.netWeight ?? 0) * 0.916).toFixed(4)),
          stoneWeight: dto.stoneWeight !== undefined ? new Prisma.Decimal(dto.stoneWeight) : new Prisma.Decimal(0),
          makingCharge: dto.makingCharge !== undefined ? new Prisma.Decimal(dto.makingCharge) : new Prisma.Decimal(0),
          makingChargeType: dto.makingChargeType || 'PER_GRAM',
          labourCharge: dto.labourCharge !== undefined ? new Prisma.Decimal(dto.labourCharge) : new Prisma.Decimal(0),
          wastagePercent: dto.wastagePercent !== undefined ? new Prisma.Decimal(dto.wastagePercent) : new Prisma.Decimal(0),
          taxRate: dto.taxRate !== undefined ? new Prisma.Decimal(dto.taxRate) : new Prisma.Decimal(3.0),
          hsnCode: dto.hsnCode?.trim() || '7113',
          costPrice: dto.costPrice !== undefined ? new Prisma.Decimal(dto.costPrice) : new Prisma.Decimal(0),
          sellingPrice: dto.sellingPrice !== undefined ? new Prisma.Decimal(dto.sellingPrice) : new Prisma.Decimal(0),
          status: dto.status || 'ACTIVE',
          unit: dto.unit?.trim() || 'PIECE',
          diamondClarity: dto.diamondClarity?.trim() || null,
          diamondColor: dto.diamondColor?.trim() || null,
          diamondCut: dto.diamondCut?.trim() || null,
          diamondShape: dto.diamondShape?.trim() || null,
          diamondCarat: dto.diamondCarat !== undefined && dto.diamondCarat !== null ? new Prisma.Decimal(dto.diamondCarat) : null,
          gemstoneType: dto.gemstoneType?.trim() || null,
          certificateNumber: dto.certificateNumber?.trim() || null,
          certificateIssuer: dto.certificateIssuer?.trim() || null,
          metadata: dto.metadata ? (dto.metadata as Prisma.InputJsonValue) : Prisma.JsonNull,
          companyId: dto.companyId || null,
          branchId: dto.branchId || null,
        },
        include: productInclude,
      })

      // Security audit event
      if (auditContext?.userId) {
        await prisma.securityAuditEvent.create({
          data: {
            userId: auditContext.userId,
            actor: auditContext.actor || auditContext.userId,
            action: 'PRODUCT_CREATED',
            targetType: 'PRODUCT',
            targetId: product.id,
            details: {
              sku: product.sku,
              name: product.name,
              metalType: product.metalType,
              purity: product.purity,
              grossWeight: product.grossWeight.toString(),
              clientIp: auditContext.clientIp || null,
            },
          },
        }).catch((auditErr) => {
          console.error('[ProductsRepository] Audit log creation failed:', auditErr)
        })
      }

      return product
    } catch (err: unknown) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        throw new ConflictError(`A product with SKU '${sku}' or barcode '${barcode}' already exists.`)
      }
      throw err
    }
  }

  async updateProduct(
    id: string,
    dto: UpdateProductDto,
    whereScope: Prisma.ProductWhereInput = {},
    auditContext?: AuditContext
  ): Promise<ProductRecord> {
    const existing = await this.findProductById(id, whereScope)
    if (!existing) {
      throw new NotFoundError(`Product with ID '${id}' was not found.`)
    }

    // Check SKU if changing
    if (dto.sku && dto.sku.trim() !== existing.sku) {
      const skuConflict = await prisma.product.findUnique({
        where: { sku: dto.sku.trim() },
        select: { id: true },
      })
      if (skuConflict && skuConflict.id !== id) {
        throw new ConflictError(`A product with SKU '${dto.sku.trim()}' already exists.`)
      }
    }

    try {
      const updated = await prisma.product.update({
        where: { id },
        data: {
          ...(dto.sku !== undefined ? { sku: dto.sku.trim() } : {}),
          ...(dto.barcode !== undefined ? { barcode: dto.barcode?.trim() || null } : {}),
          ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
          ...(dto.description !== undefined ? { description: dto.description?.trim() || null } : {}),
          ...(dto.productType !== undefined ? { productType: dto.productType } : {}),
          ...(dto.categoryId !== undefined ? { categoryId: dto.categoryId || null } : {}),
          ...(dto.collection !== undefined ? { collection: dto.collection?.trim() || null } : {}),
          ...(dto.brand !== undefined ? { brand: dto.brand?.trim() || null } : {}),
          ...(dto.metalType !== undefined ? { metalType: dto.metalType.toUpperCase() } : {}),
          ...(dto.purity !== undefined ? { purity: dto.purity } : {}),
          ...(dto.grossWeight !== undefined ? { grossWeight: new Prisma.Decimal(dto.grossWeight) } : {}),
          ...(dto.netWeight !== undefined ? { netWeight: new Prisma.Decimal(dto.netWeight) } : {}),
          ...(dto.fineWeight !== undefined ? { fineWeight: new Prisma.Decimal(dto.fineWeight) } : {}),
          ...(dto.stoneWeight !== undefined ? { stoneWeight: new Prisma.Decimal(dto.stoneWeight) } : {}),
          ...(dto.makingCharge !== undefined ? { makingCharge: new Prisma.Decimal(dto.makingCharge) } : {}),
          ...(dto.makingChargeType !== undefined ? { makingChargeType: dto.makingChargeType } : {}),
          ...(dto.labourCharge !== undefined ? { labourCharge: new Prisma.Decimal(dto.labourCharge) } : {}),
          ...(dto.wastagePercent !== undefined ? { wastagePercent: new Prisma.Decimal(dto.wastagePercent) } : {}),
          ...(dto.taxRate !== undefined ? { taxRate: new Prisma.Decimal(dto.taxRate) } : {}),
          ...(dto.hsnCode !== undefined ? { hsnCode: dto.hsnCode?.trim() || null } : {}),
          ...(dto.costPrice !== undefined ? { costPrice: new Prisma.Decimal(dto.costPrice) } : {}),
          ...(dto.sellingPrice !== undefined ? { sellingPrice: new Prisma.Decimal(dto.sellingPrice) } : {}),
          ...(dto.status !== undefined ? { status: dto.status } : {}),
          ...(dto.unit !== undefined ? { unit: dto.unit.trim() } : {}),
          ...(dto.diamondClarity !== undefined ? { diamondClarity: dto.diamondClarity?.trim() || null } : {}),
          ...(dto.diamondColor !== undefined ? { diamondColor: dto.diamondColor?.trim() || null } : {}),
          ...(dto.diamondCut !== undefined ? { diamondCut: dto.diamondCut?.trim() || null } : {}),
          ...(dto.diamondShape !== undefined ? { diamondShape: dto.diamondShape?.trim() || null } : {}),
          ...(dto.diamondCarat !== undefined
            ? { diamondCarat: dto.diamondCarat !== null ? new Prisma.Decimal(dto.diamondCarat) : null }
            : {}),
          ...(dto.gemstoneType !== undefined ? { gemstoneType: dto.gemstoneType?.trim() || null } : {}),
          ...(dto.certificateNumber !== undefined ? { certificateNumber: dto.certificateNumber?.trim() || null } : {}),
          ...(dto.certificateIssuer !== undefined ? { certificateIssuer: dto.certificateIssuer?.trim() || null } : {}),
          ...(dto.metadata !== undefined
            ? { metadata: dto.metadata ? (dto.metadata as Prisma.InputJsonValue) : Prisma.JsonNull }
            : {}),
        },
        include: productInclude,
      })

      // Security audit event
      if (auditContext?.userId) {
        await prisma.securityAuditEvent.create({
          data: {
            userId: auditContext.userId,
            actor: auditContext.actor || auditContext.userId,
            action: dto.status !== undefined && Object.keys(dto).length === 1 ? 'PRODUCT_STATUS_TOGGLED' : 'PRODUCT_UPDATED',
            targetType: 'PRODUCT',
            targetId: updated.id,
            details: {
              sku: updated.sku,
              name: updated.name,
              status: updated.status,
              changes: JSON.parse(JSON.stringify(dto)),
              clientIp: auditContext.clientIp || null,
            },
          },
        }).catch((auditErr) => {
          console.error('[ProductsRepository] Audit log update failed:', auditErr)
        })
      }

      return updated
    } catch (err: unknown) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        throw new ConflictError(`A product with SKU '${dto.sku || existing.sku}' already exists.`)
      }
      throw err
    }
  }

  // ─── Article Types Master Config ───────────────────────────────────────────
  async getArticleTypes(metal?: string): Promise<Record<string, string[]> | string[]> {
    if (metal) {
      const upper = metal.trim().toUpperCase()
      return STANDARD_ARTICLE_TYPES[upper] || STANDARD_ARTICLE_TYPES.GOLD || []
    }
    return STANDARD_ARTICLE_TYPES
  }

  // ─── Product Usage & References ───────────────────────────────────────────
  async getProductUsage(id: string, whereScope: Prisma.ProductWhereInput = {}): Promise<ProductUsageRecord> {
    const product = await this.findProductById(id, whereScope)
    if (!product) {
      throw new NotFoundError(`Product with ID '${id}' was not found.`)
    }

    const [inventoryItems, salesItemsCount, orderItemsCount, ledgerCount] = await Promise.all([
      prisma.inventoryItem.findMany({
        where: { productId: id },
        select: { status: true, grossWeight: true, netWeight: true, quantity: true },
      }),
      prisma.salesInvoiceItem.count({ where: { productId: id } }),
      prisma.salesOrderItem.count({ where: { productId: id } }),
      prisma.inventoryLedger.count({ where: { productId: id } }),
    ])

    const inStockItems = inventoryItems.filter((it) => it.status === 'IN_STOCK')
    const soldItems = inventoryItems.filter((it) => it.status === 'SOLD')

    const totalGrossWeightInStock = inStockItems.reduce((sum, it) => sum + Number(it.grossWeight || 0), 0)
    const totalNetWeightInStock = inStockItems.reduce((sum, it) => sum + Number(it.netWeight || 0), 0)

    const isReferencedInTransactions = salesItemsCount > 0 || orderItemsCount > 0 || ledgerCount > 0

    return {
      product,
      inventoryItemsCount: inventoryItems.length,
      inStockCount: inStockItems.length,
      soldCount: soldItems.length,
      totalGrossWeightInStock: Number(totalGrossWeightInStock.toFixed(4)),
      totalNetWeightInStock: Number(totalNetWeightInStock.toFixed(4)),
      isReferencedInTransactions,
    }
  }

  // ─── Historical-Safe Deletion Guard ───────────────────────────────────────
  async deleteProduct(id: string, whereScope: Prisma.ProductWhereInput = {}, auditContext?: AuditContext): Promise<ProductRecord> {
    const usage = await this.getProductUsage(id, whereScope)
    if (usage.inventoryItemsCount > 0 || usage.isReferencedInTransactions) {
      throw new ConflictError(
        `Product '${usage.product.name}' (SKU: ${usage.product.sku}) cannot be deleted because it is referenced in ${usage.inventoryItemsCount} inventory item(s) or historical transaction records. Please deactivate or discontinue it instead.`
      )
    }

    const deleted = await prisma.product.delete({
      where: { id },
      include: productInclude,
    })

    if (auditContext?.userId) {
      await prisma.securityAuditEvent.create({
        data: {
          userId: auditContext.userId,
          actor: auditContext.actor || auditContext.userId,
          action: 'PRODUCT_DELETED',
          targetType: 'PRODUCT',
          targetId: deleted.id,
          details: {
            sku: deleted.sku,
            name: deleted.name,
            clientIp: auditContext.clientIp || null,
          },
        },
      }).catch((auditErr) => {
        console.error('[ProductsRepository] Audit log delete failed:', auditErr)
      })
    }

    return deleted
  }
}

export const productsRepository = new ProductsRepository()
