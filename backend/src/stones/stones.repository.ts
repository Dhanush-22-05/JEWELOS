import { prisma } from '../lib/prisma'
import { Prisma } from '@prisma/client'
import { inventoryRepository } from '../inventory/inventory.repository'
import { reserveItemCode } from '../inventory/item-code'
import { createTagInTransaction } from '../tags/tag-generator'
import { generateSequenceCode } from '../common/utils/sequence'
import { ConflictError, BadRequestError } from '../common/errors/app-error'
import {
  CreateDiamondDto,
  CreateDiamondCertificationDto,
  CreateDiamondGradingDto,
  CreateDiamondReceiptDto,
  CreateDiamondIssueDto,
  CreateGemstoneDto,
  CreateGemstoneReceiptDto,
  CreateGemstoneIssueDto,
  StonePricingParams,
  StonePricingResult,
  CreateReadyMadeDiamondJewelleryDto,
  ReadyMadeDiamondJewelleryBatchResult,
  ReadyMadeDiamondJewelleryPieceResult,
  DiamondOverviewMetrics,
} from './stones.types'

export class StonesRepository {
  public client: any = prisma

  constructor(client: any = prisma) {
    this.client = client
  }

  // Safe backfill for legacy diamonds missing barcodes or inventory items
  async backfillMissingBarcodes(companyId: string) {
    const db = this.client || prisma
    try {
      if (!db.diamondMaster?.findMany) return

      const unbarcoded = await db.diamondMaster.findMany({
        where: { companyId, barcode: null },
        orderBy: { createdAt: 'asc' },
      })

      if (unbarcoded && unbarcoded.length > 0) {
        for (const d of unbarcoded) {
          const runUpdate = async (tx: any) => {
            const fresh = await tx.diamondMaster.findUnique({ where: { id: d.id } })
            if (!fresh || fresh.barcode) return
            const barcode = await generateSequenceCode(
              tx,
              companyId,
              'DMD',
              6,
              async (candidate) => {
                if (typeof tx.diamondMaster?.findFirst === 'function') {
                  const dm = await tx.diamondMaster.findFirst({ where: { barcode: candidate } })
                  if (dm) return true
                }
                if (typeof tx.inventoryItem?.findFirst === 'function') {
                  const inv = await tx.inventoryItem.findFirst({ where: { barcode: candidate } })
                  if (inv) return true
                }
                return false
              }
            )
            await tx.diamondMaster.update({
              where: { id: d.id },
              data: { barcode },
            })
          }

          if (typeof db.$transaction === 'function') {
            await db.$transaction(runUpdate)
          } else {
            await runUpdate(db)
          }
        }
      }
    } catch (err) {
      console.warn('[StonesRepository] Barcode backfill notice:', err)
    }
  }

  // 1. createDiamond (with automatic collision-free barcode generation, inventory item, and ledger entry)
  async createDiamond(dto: CreateDiamondDto, companyId: string, branchId?: string) {
    const db = this.client || prisma

    const execute = async (tx: any) => {
      let barcode = dto.barcode?.trim()

      if (barcode) {
        // Verify unique barcode if manually provided
        const existingBc = await tx.diamondMaster.findFirst({
          where: { barcode },
        })
        if (existingBc) {
          throw new Error(`DUPLICATE_BARCODE: A diamond with barcode '${barcode}' already exists.`)
        }
      } else {
        // Automatically generate unique sequential barcode using standard convention (DMD-XXXXXX)
        barcode = await generateSequenceCode(
          tx,
          companyId,
          'DMD',
          6,
          async (candidate) => {
            if (typeof tx.diamondMaster?.findFirst === 'function') {
              const dm = await tx.diamondMaster.findFirst({ where: { barcode: candidate } })
              if (dm) return true
            }
            if (typeof tx.inventoryItem?.findFirst === 'function') {
              const inv = await tx.inventoryItem.findFirst({ where: { barcode: candidate } })
              if (inv) return true
            }
            return false
          }
        )
      }

      // SKU resolution: Use provided SKU or auto-generate sequential unique SKU (e.g. DIA-000001)
      let diamondSku = dto.sku ? dto.sku.trim() : ''
      if (!diamondSku) {
        diamondSku = `DIA-${barcode.replace(/^DMD-/, '')}`
      }

      // Verify unique SKU globally since sku is marked @unique in schema
      let existingSku = await tx.diamondMaster.findFirst({
        where: { sku: diamondSku },
      })
      if (existingSku) {
        if (dto.sku) {
          throw new Error(`A diamond with SKU '${dto.sku}' already exists.`)
        }
        while (await tx.diamondMaster.findFirst({ where: { sku: diamondSku } })) {
          diamondSku = `DIA-${Math.floor(100000 + Math.random() * 900000)}`
        }
      }

      // Certificate duplicate check & validation
      const cleanCertNum = dto.certificateNumber ? dto.certificateNumber.trim() : ''
      if (cleanCertNum && dto.certificateIssuer && dto.certificateIssuer !== 'NONE') {
        if (tx.diamondCertification?.findFirst) {
          const existingCert = await tx.diamondCertification.findFirst({
            where: {
              companyId,
              certificateNumber: {
                equals: cleanCertNum,
                mode: 'insensitive',
              },
            },
          })
          if (existingCert) {
            throw new Error(`Certificate number "${cleanCertNum}" is already registered for this company.`)
          }
        }
        if (tx.diamondMaster?.findFirst) {
          const existingDm = await tx.diamondMaster.findFirst({
            where: {
              companyId,
              certificateNumber: {
                equals: cleanCertNum,
                mode: 'insensitive',
              },
            },
          })
          if (existingDm) {
            throw new Error(`Certificate number "${cleanCertNum}" is already registered for this company.`)
          }
        }
      }

      const carat = new Prisma.Decimal(dto.carat)
      const stonesCount = Math.max(1, dto.numberOfStones ? Math.floor(dto.numberOfStones) : 1)
      const calcCost = dto.costPrice !== undefined && dto.costPrice > 0
        ? Number(dto.costPrice)
        : (dto.ratePerCarat ? Number((dto.ratePerCarat * Number(dto.carat)).toFixed(2)) : 0)
      const calcSelling = dto.sellingPrice !== undefined && dto.sellingPrice > 0
        ? Number(dto.sellingPrice)
        : (dto.sellingPricePerCarat ? Number((dto.sellingPricePerCarat * Number(dto.carat)).toFixed(2)) : (calcCost > 0 ? Number((calcCost * 1.25).toFixed(2)) : 0))
      const costPrice = new Prisma.Decimal(calcCost)
      const sellingPrice = new Prisma.Decimal(calcSelling)

      const diamond = await tx.diamondMaster.create({
        data: {
          sku: diamondSku,
          barcode,
          shape: dto.shape,
          cut: dto.cut,
          color: dto.color,
          clarity: dto.clarity,
          carat,
          dimensions: dto.dimensions ?? null,
          certificateNumber: cleanCertNum || null,
          certificateIssuer: (cleanCertNum && dto.certificateIssuer !== 'NONE') ? dto.certificateIssuer : null,
          certificateDate: dto.certificateDate ? new Date(dto.certificateDate) : null,
          costPrice,
          sellingPrice,
          status: 'IN_STOCK',
          companyId,
          branchId: branchId || null,
        },
      })

      // If certificate details are provided, persist linked DiamondCertification record atomically
      let diamondCert = null
      if (cleanCertNum && dto.certificateIssuer && dto.certificateIssuer !== 'NONE' && tx.diamondCertification?.create) {
        diamondCert = await tx.diamondCertification.create({
          data: {
            companyId,
            branchId: branchId || null,
            diamondId: diamond.id,
            certificateNumber: cleanCertNum,
            certificateIssuer: dto.certificateIssuer,
            issueDate: dto.certificateDate ? new Date(dto.certificateDate) : new Date(),
            verificationDate: new Date(),
            status: 'ACTIVE',
            laserInscription: dto.laserInscription ?? null,
            certifiedCarat: carat,
            certifiedColor: dto.color,
            certifiedClarity: dto.clarity,
            certifiedCut: dto.cut,
            certifiedPolish: dto.polish ?? null,
            certifiedSymmetry: dto.symmetry ?? null,
            certifiedFluorescence: dto.fluorescence ?? null,
            notes: dto.notes ?? null,
          },
        })
      }

      // Standard gem weight conversion: 1 carat = 0.200 grams
      const caratNumber = Number(dto.carat)
      const weightInGrams = Number((caratNumber * 0.2).toFixed(4))
      const grossWeight = new Prisma.Decimal(weightInGrams)
      const netWeight = grossWeight
      const fineWeight = carat
      const stoneWeight = carat

      // Resolve warehouse if available
      let warehouse = null
      if (dto.warehouseId && tx.warehouse?.findFirst) {
        warehouse = await tx.warehouse.findFirst({
          where: { id: dto.warehouseId, companyId, status: 'ACTIVE' },
        })
      }
      if (!warehouse && tx.warehouse?.findFirst) {
        warehouse = await tx.warehouse.findFirst({
          where: {
            companyId,
            ...(branchId ? { branchId } : {}),
            status: 'ACTIVE',
          },
          orderBy: { createdAt: 'asc' },
        })
        if (!warehouse) {
          warehouse = await tx.warehouse.findFirst({
            where: { companyId, status: 'ACTIVE' },
            orderBy: { createdAt: 'asc' },
          })
        }
      }

      const diamondName = dto.name?.trim() || (stonesCount > 1
        ? `${stonesCount}x ${dto.shape} Diamonds (${caratNumber.toFixed(2)}ct lot)`
        : `${caratNumber.toFixed(2)}ct ${dto.shape} Diamond (${dto.color}/${dto.clarity})`)

      // Create linked InventoryItem for tagging, inventory tracking, and POS resolution
      let invItem = null
      if (tx.inventoryItem?.create) {
        invItem = await tx.inventoryItem.create({
          data: {
            sku: diamondSku,
            barcode,
            itemCode: barcode,
            name: diamondName,
            itemType: 'DIAMOND',
            purity: `${dto.color}/${dto.clarity}`,
            companyId,
            branchId: branchId || null,
            warehouseId: warehouse?.id || null,
            grossWeight,
            netWeight,
            fineWeight,
            stoneWeight,
            quantity: new Prisma.Decimal(stonesCount),
            unit: 'CARAT',
            costPrice,
            sellingPrice,
            status: 'IN_STOCK',
            metadata: {
              diamondId: diamond.id,
              diamondName,
              diamondType: dto.diamondType || 'NATURAL',
              sku: diamondSku,
              barcode,
              shape: dto.shape,
              cut: dto.cut,
              color: dto.color,
              clarity: dto.clarity,
              carat: caratNumber,
              numberOfStones: stonesCount,
              lotNumber: dto.lotNumber ?? null,
              ratePerCarat: dto.ratePerCarat ?? (caratNumber > 0 ? Number((calcCost / caratNumber).toFixed(2)) : null),
              sellingPricePerCarat: dto.sellingPricePerCarat ?? (caratNumber > 0 ? Number((calcSelling / caratNumber).toFixed(2)) : null),
              category: dto.category ?? null,
              designName: dto.designName ?? null,
              brand: dto.brand ?? null,
              description: dto.description ?? null,
              supplierDesignCode: dto.supplierDesignCode ?? null,
              dimensions: dto.dimensions ?? null,
              certificateNumber: dto.certificateNumber ?? null,
              certificateIssuer: dto.certificateIssuer ?? null,
              certificateDate: dto.certificateDate ?? null,
              laserInscription: dto.laserInscription ?? null,
              supplierId: dto.supplierId ?? null,
              supplierName: dto.supplierName ?? null,
              purchaseDate: dto.purchaseDate ?? null,
              purchaseInvoiceNo: dto.purchaseInvoiceNo ?? null,
              taxRate: dto.taxRate ?? null,
              warehouseId: warehouse?.id || null,
              warehouseName: warehouse?.name || null,
              notes: dto.notes ?? null,
            },
          },
        })
      }

      // Record opening inventory movement
      let invLedger = null
      if (tx.inventoryLedger?.create && invItem) {
        const movementNumber = `MOV-${Date.now().toString(36).toUpperCase()}-${Math.floor(1000 + Math.random() * 9000)}`
        invLedger = await tx.inventoryLedger.create({
          data: {
            movementNumber,
            companyId,
            branchId: branchId || null,
            destWarehouseId: warehouse?.id || null,
            inventoryItemId: invItem.id,
            quantity: new Prisma.Decimal(stonesCount),
            unit: 'CARAT',
            grossWeight,
            netWeight,
            fineWeight,
            movementType: 'RECEIPT',
            referenceType: 'DIAMOND_MASTER',
            referenceId: diamond.id,
            reason: `Initial stock registration for diamond ${barcode} (${diamond.sku})`,
          },
        })
      }

      // Record purchase entry in DiamondReceipt if supplier or purchase invoice specified
      let diamondReceipt = null
      if ((dto.supplierId || dto.purchaseInvoiceNo) && tx.diamondReceipt?.create && warehouse?.id) {
        const receiptNumber = `DRCP-${Date.now().toString(36).toUpperCase()}-${Math.floor(1000 + Math.random() * 9000)}`
        diamondReceipt = await tx.diamondReceipt.create({
          data: {
            receiptNumber,
            companyId,
            branchId: branchId || null,
            supplierId: dto.supplierId ?? null,
            purchaseOrderId: null,
            diamondId: diamond.id,
            certificationId: diamondCert?.id || null,
            carat,
            shape: dto.shape ?? null,
            color: dto.color ?? null,
            clarity: dto.clarity ?? null,
            cut: dto.cut ?? null,
            quantity: 1,
            ratePerCarat: caratNumber > 0 ? new Prisma.Decimal(Number(costPrice) / caratNumber) : costPrice,
            totalValue: costPrice,
            taxAmount: dto.taxAmount !== undefined ? new Prisma.Decimal(dto.taxAmount) : new Prisma.Decimal(0),
            taxRate: dto.taxRate !== undefined ? new Prisma.Decimal(dto.taxRate) : new Prisma.Decimal(0),
            warehouseId: warehouse.id,
            locationId: null,
            inventoryItemId: invItem?.id || null,
            notes: dto.purchaseInvoiceNo ? `Supplier Invoice: ${dto.purchaseInvoiceNo}. ${dto.notes || ''}` : (dto.notes ?? null),
          },
        })
      }

      // Record opening / inward inventory entry in StoneGemLedgerReference
      if (tx.stoneGemLedgerReference?.create) {
        await tx.stoneGemLedgerReference.create({
          data: {
            companyId,
            branchId: branchId || null,
            transactionNumber: `TX-${Date.now().toString(36).toUpperCase()}-${Math.floor(Math.random() * 1000)}`,
            transactionType: 'DIAMOND_RECEIPT',
            stoneType: 'DIAMOND',
            referenceType: diamondReceipt ? 'DIAMOND_RECEIPT' : 'DIAMOND_MASTER',
            referenceId: diamondReceipt ? diamondReceipt.id : diamond.id,
            inventoryLedgerId: invLedger?.id || null,
            warehouseId: warehouse?.id || null,
            carat,
            quantity: new Prisma.Decimal(stonesCount),
            creditCarat: carat,
            debitCarat: new Prisma.Decimal(0),
            unitValue: dto.ratePerCarat ? new Prisma.Decimal(dto.ratePerCarat) : (caratNumber > 0 ? new Prisma.Decimal(Number(costPrice) / caratNumber) : costPrice),
            totalValue: costPrice,
            notes: `Stock entry: ${diamondName} (Barcode: ${barcode}, SKU: ${diamondSku})${dto.supplierName ? ` from ${dto.supplierName}` : ''}${dto.purchaseInvoiceNo ? ` [Inv: ${dto.purchaseInvoiceNo}]` : ''}`,
          },
        })
      }

      return {
        ...diamond,
        barcode,
        name: diamondName,
        inventoryItemId: invItem?.id || null,
        diamondReceiptId: diamondReceipt?.id || null,
        diamondCertificationId: diamondCert?.id || null,
        DiamondCertification: diamondCert ? [diamondCert] : [],
      }
    }

    if (typeof db.$transaction === 'function') {
      return db.$transaction(execute)
    }
    return execute(db)
  }

  // 2. findDiamonds
  async findDiamonds(scope: { companyId: string; branchId?: string }, options: any = {}) {
    const db = this.client || prisma
    // 1. Safe backfill: Assign permanent barcode to any legacy diamonds missing one
    await this.backfillMissingBarcodes(scope.companyId)

    const where: any = {
      companyId: scope.companyId,
      ...(scope.branchId && { branchId: scope.branchId }),
    }

    if (options.status && options.status !== 'ALL') {
      where.status = options.status
    }
    if (options.shape && options.shape !== 'ALL') {
      where.shape = { equals: options.shape, mode: 'insensitive' }
    }
    if (options.color && options.color !== 'ALL') {
      where.color = { equals: options.color, mode: 'insensitive' }
    }
    if (options.clarity && options.clarity !== 'ALL') {
      where.clarity = { equals: options.clarity, mode: 'insensitive' }
    }
    if (options.cut && options.cut !== 'ALL') {
      where.cut = { equals: options.cut, mode: 'insensitive' }
    }
    if (options.caratMin !== undefined && options.caratMin !== null && !isNaN(Number(options.caratMin))) {
      where.carat = { ...(where.carat || {}), gte: new Prisma.Decimal(options.caratMin) }
    }
    if (options.caratMax !== undefined && options.caratMax !== null && !isNaN(Number(options.caratMax))) {
      where.carat = { ...(where.carat || {}), lte: new Prisma.Decimal(options.caratMax) }
    }
    if (options.search) {
      const q = String(options.search).trim()
      where.OR = [
        { sku: { contains: q, mode: 'insensitive' } },
        { barcode: { contains: q, mode: 'insensitive' } },
        { certificateNumber: { contains: q, mode: 'insensitive' } },
      ]
    }

    const diamonds = await db.diamondMaster.findMany({
      where,
      include: {
        DiamondCertification: true,
      },
      orderBy: { createdAt: 'desc' },
      take: options.limit ? Number(options.limit) : 250,
    })

    const diamondIds = diamonds.map((d: any) => d.id)
    const barcodes = diamonds.map((d: any) => d.barcode).filter(Boolean)
    const skus = diamonds.map((d: any) => d.sku)

    let invItems: any[] = []
    try {
      invItems = await db.inventoryItem.findMany({
        where: {
          companyId: scope.companyId,
          itemType: 'DIAMOND',
          OR: [
            ...(barcodes.length > 0 ? [{ barcode: { in: barcodes } }] : []),
            ...(skus.length > 0 ? [{ sku: { in: skus } }] : []),
          ],
        },
        include: { warehouse: true },
      })
    } catch {
      invItems = []
    }

    const invMapByBarcode = new Map<string, any>()
    const invMapBySku = new Map<string, any>()

    for (const inv of invItems) {
      if (inv.barcode) invMapByBarcode.set(inv.barcode, inv)
      if (inv.sku) invMapBySku.set(inv.sku, inv)
    }

    const enriched = diamonds.map((d: any) => {
      const inv = (d.barcode ? invMapByBarcode.get(d.barcode) : null) || invMapBySku.get(d.sku)
      const meta = (inv?.metadata as any) || {}
      return {
        id: d.id,
        sku: d.sku,
        barcode: d.barcode,
        name: inv?.name || meta.diamondName || `${Number(d.carat).toFixed(2)}ct ${d.shape} Diamond (${d.color}/${d.clarity})`,
        diamondType: meta.diamondType || 'NATURAL',
        shape: d.shape,
        cut: d.cut,
        color: d.color,
        clarity: d.clarity,
        carat: Number(d.carat),
        numberOfStones: meta.numberOfStones ? Number(meta.numberOfStones) : (inv?.quantity ? Number(inv.quantity) : 1),
        lotNumber: meta.lotNumber || null,
        dimensions: d.dimensions || meta.dimensions || null,
        ratePerCarat: meta.ratePerCarat ? Number(meta.ratePerCarat) : (Number(d.carat) > 0 ? Number((Number(d.costPrice) / Number(d.carat)).toFixed(2)) : 0),
        sellingPricePerCarat: meta.sellingPricePerCarat ? Number(meta.sellingPricePerCarat) : (Number(d.carat) > 0 ? Number((Number(d.sellingPrice) / Number(d.carat)).toFixed(2)) : 0),
        certificateNumber: d.certificateNumber || meta.certificateNumber || null,
        certificateIssuer: d.certificateIssuer || meta.certificateIssuer || null,
        certificateDate: d.certificateDate || meta.certificateDate || null,
        costPrice: Number(d.costPrice),
        sellingPrice: Number(d.sellingPrice),
        status: d.status,
        supplierId: meta.supplierId || null,
        supplierName: meta.supplierName || null,
        purchaseInvoiceNo: meta.purchaseInvoiceNo || null,
        purchaseDate: meta.purchaseDate || null,
        warehouseId: inv?.warehouseId || meta.warehouseId || null,
        warehouseName: inv?.warehouse?.name || meta.warehouseName || null,
        inventoryItemId: inv?.id || null,
        createdAt: d.createdAt,
        updatedAt: d.updatedAt,
        DiamondCertification: d.DiamondCertification,
      }
    })

    // Filter by warehouse if specified in options
    if (options.warehouseId && options.warehouseId !== 'ALL') {
      return enriched.filter((d: any) => d.warehouseId === options.warehouseId)
    }
    // Filter by diamondType if specified in options
    if (options.diamondType && options.diamondType !== 'ALL') {
      return enriched.filter((d: any) => d.diamondType.toUpperCase() === options.diamondType.toUpperCase())
    }

    return enriched
  }

  // 3. findDiamondById
  async findDiamondById(id: string, companyId: string) {
    const db = this.client || prisma
    return db.diamondMaster.findUniqueOrThrow({
      where: { id },
      include: {
        DiamondCertification: true,
      },
    })
  }

  // 3b. findDiamondByBarcode
  async findDiamondByBarcode(code: string, companyId: string) {
    const raw = code.trim()
    const db = this.client || prisma
    return db.diamondMaster.findFirst({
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
  }

  // ─── Ready-Made Diamond Jewellery Stock Entry (Finished Goods) ───────────────
  async createReadyMadeDiamondJewellery(
    dto: CreateReadyMadeDiamondJewelleryDto,
    companyId: string,
    branchId?: string,
    userId?: string
  ): Promise<ReadyMadeDiamondJewelleryBatchResult> {
    const db = this.client || prisma

    const execute = async (tx: any) => {
      // 1. Anti-duplicate submission check
      if (dto.supplierId && dto.purchaseInvoiceNo && dto.sku) {
        const existingReceipt = await tx.inventoryItem.findFirst({
          where: {
            companyId,
            sku: dto.sku.trim(),
            metadata: {
              path: ['purchaseInvoiceNo'],
              equals: dto.purchaseInvoiceNo.trim(),
            },
          },
        })
        if (existingReceipt) {
          throw new ConflictError(
            `DUPLICATE_ENTRY: Finished jewellery with SKU '${dto.sku}' from invoice '${dto.purchaseInvoiceNo}' has already been received into stock.`
          )
        }
      }

      // 2. Resolve active warehouse
      let warehouse = null
      if (dto.warehouseId) {
        warehouse = await tx.warehouse.findFirst({
          where: { id: dto.warehouseId, companyId, status: 'ACTIVE' },
        })
      }
      if (!warehouse) {
        warehouse = await tx.warehouse.findFirst({
          where: {
            companyId,
            ...(branchId ? { branchId } : {}),
            status: 'ACTIVE',
          },
          orderBy: { createdAt: 'asc' },
        })
      }
      if (!warehouse) {
        warehouse = await tx.warehouse.findFirst({
          where: { companyId, status: 'ACTIVE' },
          orderBy: { createdAt: 'asc' },
        })
      }
      if (!warehouse) {
        warehouse = await tx.warehouse.create({
          data: {
            name: 'Showroom Diamond Vault',
            code: `VAULT-${Math.floor(1000 + Math.random() * 9000)}`,
            companyId,
            branchId: branchId || null,
            status: 'ACTIVE',
          },
        })
      }

      // 3. Resolve or create "Diamond Jewellery" ProductCategory
      let category = await tx.productCategory.findFirst({
        where: {
          companyId,
          name: { equals: 'Diamond Jewellery', mode: 'insensitive' },
        },
      })
      if (!category) {
        category = await tx.productCategory.create({
          data: {
            name: 'Diamond Jewellery',
            companyId,
            description: 'Ready-made finished diamond jewellery products purchased from suppliers',
          },
        })
      }

      // 4. Fine weight calculation helper
      const calculateFineWeight = (net: number, metal: string, purity: string): number => {
        const m = (metal || '').toUpperCase()
        const p = (purity || '').toUpperCase()
        if (m.includes('PLATINUM') || p.includes('950')) return Number((net * 0.95).toFixed(4))
        if (m.includes('SILVER') || p.includes('925')) return Number((net * 0.925).toFixed(4))
        if (p.includes('24K') || p.includes('999')) return Number((net * 0.999).toFixed(4))
        if (p.includes('22K') || p.includes('916')) return Number((net * 0.916).toFixed(4))
        if (p.includes('18K') || p.includes('750')) return Number((net * 0.750).toFixed(4))
        if (p.includes('14K') || p.includes('585')) return Number((net * 0.585).toFixed(4))
        if (p.includes('9K') || p.includes('375')) return Number((net * 0.375).toFixed(4))
        return Number((net * 0.75).toFixed(4))
      }

      const fineWeightValue = calculateFineWeight(dto.netWeight, dto.metalType, dto.purity)
      const quantity = Math.max(1, Math.min(1000, Math.floor(dto.quantity || 1)))
      const unitCost = Number(dto.unitCost)
      const unitSellingPrice = Number(dto.sellingPrice || (unitCost * 1.25))

      // 5. Resolve or create Product catalog template
      let product = null
      if (dto.productId) {
        product = await tx.product.findFirst({
          where: {
            id: dto.productId,
            OR: [{ companyId }, { companyId: null }],
          },
        })
      }

      if (!product && dto.sku?.trim()) {
        product = await tx.product.findFirst({
          where: {
            sku: dto.sku.trim(),
            OR: [{ companyId }, { companyId: null }],
          },
        })
      }

      if (!product) {
        let productSku = dto.sku ? dto.sku.trim() : `DJWL-${Math.floor(100000 + Math.random() * 900000)}`
        product = await tx.product.findFirst({
          where: {
            sku: productSku,
            OR: [{ companyId }, { companyId: null }],
          },
        })
        if (!product) {
          while (await tx.product.findUnique({ where: { sku: productSku } })) {
            productSku = `DJWL-${Math.floor(100000 + Math.random() * 900000)}`
          }
          product = await tx.product.create({
            data: {
              sku: productSku,
              name: dto.name.trim(),
              description: dto.description?.trim() || dto.designName?.trim() || `${dto.productType} Ready-Made Diamond Jewellery`,
              productType: 'JEWELLERY',
              categoryId: category.id,
              brand: dto.brand?.trim() || null,
              collection: dto.designName?.trim() || null,
              metalType: dto.metalType.toUpperCase(),
              purity: dto.purity,
              grossWeight: new Prisma.Decimal(dto.grossWeight),
              netWeight: new Prisma.Decimal(dto.netWeight),
              fineWeight: new Prisma.Decimal(fineWeightValue),
              stoneWeight: new Prisma.Decimal(dto.diamondCarat),
              diamondCarat: new Prisma.Decimal(dto.diamondCarat),
              diamondClarity: dto.diamondQuality?.trim() || null,
              certificateIssuer: dto.certificateIssuer && dto.certificateIssuer !== 'NONE' ? dto.certificateIssuer : null,
              certificateNumber: dto.certificateNumber?.trim() || null,
              makingCharge: new Prisma.Decimal(dto.makingCharge || 0),
              wastagePercent: new Prisma.Decimal(dto.wastagePercent || 0),
              taxRate: new Prisma.Decimal(dto.taxRate ?? 3),
              costPrice: new Prisma.Decimal(unitCost),
              sellingPrice: new Prisma.Decimal(unitSellingPrice),
              status: 'ACTIVE',
              companyId,
              branchId: branchId || null,
            },
          })
        }
      }

      const createdItems: ReadyMadeDiamondJewelleryPieceResult[] = []

      // 6. Generate individual inventory items & tags for each physical piece
      for (let i = 0; i < quantity; i++) {
        // Reserve collision-free sequential barcode (JWL-XXXXXX)
        let reserved = await reserveItemCode(tx, companyId, 'JEWELLERY')
        let pieceBarcode = reserved.itemCode
        while (
          (await tx.inventoryItem.findFirst({
            where: {
              OR: [
                { barcode: pieceBarcode },
                { companyId, itemCode: pieceBarcode },
              ],
            },
            select: { id: true },
          })) ||
          (await tx.tag.findUnique({
            where: { tagNumber: pieceBarcode },
            select: { id: true },
          }))
        ) {
          reserved = await reserveItemCode(tx, companyId, 'JEWELLERY')
          pieceBarcode = reserved.itemCode
        }

        // Keep TagCounter synchronized with the highest sequence number
        const seqMatch = pieceBarcode.match(/\d+$/)
        if (seqMatch && typeof tx.$queryRaw === 'function') {
          const numVal = parseInt(seqMatch[0], 10)
          await tx.$queryRaw`
            INSERT INTO "TagCounter" ("companyId", "prefix", "lastValue", "updatedAt")
            VALUES (${companyId}, 'JWL', ${numVal}, CURRENT_TIMESTAMP)
            ON CONFLICT ("companyId", "prefix")
            DO UPDATE SET "lastValue" = GREATEST("TagCounter"."lastValue", ${numVal}), "updatedAt" = CURRENT_TIMESTAMP
          `
        }

        // Generate unique SKU for this physical piece
        let pieceSku = `${product.sku}-${pieceBarcode}`
        while (
          await tx.inventoryItem.findUnique({
            where: { sku: pieceSku },
            select: { id: true },
          })
        ) {
          reserved = await reserveItemCode(tx, companyId, 'JEWELLERY')
          pieceBarcode = reserved.itemCode
          pieceSku = `${product.sku}-${pieceBarcode}`
        }

        const metadata = {
          isReadyMade: true,
          productCategory: 'Diamond Jewellery',
          productType: dto.productType.toUpperCase(),
          designName: dto.designName?.trim() || dto.name.trim(),
          brand: dto.brand?.trim() || null,
          description: dto.description?.trim() || null,
          metalType: dto.metalType.toUpperCase(),
          purity: dto.purity,
          diamondCarat: Number(dto.diamondCarat),
          diamondStoneCount: dto.diamondStoneCount ?? null,
          diamondQuality: dto.diamondQuality?.trim() || null,
          certificateIssuer: dto.certificateIssuer && dto.certificateIssuer !== 'NONE' ? dto.certificateIssuer : null,
          certificateNumber: dto.certificateNumber?.trim() || null,
          certificateDate: dto.certificateDate || null,
          supplierId: dto.supplierId || null,
          supplierName: dto.supplierName?.trim() || null,
          purchaseInvoiceNo: dto.purchaseInvoiceNo?.trim() || null,
          purchaseDate: dto.purchaseDate || new Date().toISOString().split('T')[0],
          purchaseReference: dto.purchaseReference?.trim() || null,
          makingCharge: Number(dto.makingCharge || 0),
          wastagePercent: Number(dto.wastagePercent || 0),
          taxRate: Number(dto.taxRate ?? 3),
          taxAmount: Number(dto.taxAmount || 0),
          unitCost,
          totalCost: Number(unitCost * quantity),
          sellingPrice: unitSellingPrice,
        }

        const invItem = await tx.inventoryItem.create({
          data: {
            sku: pieceSku,
            barcode: pieceBarcode,
            itemCode: pieceBarcode,
            name: dto.name.trim(),
            itemType: 'JEWELLERY',
            productId: product.id,
            categoryId: category.id,
            companyId,
            branchId: branchId || null,
            warehouseId: warehouse.id,
            purity: dto.purity,
            grossWeight: new Prisma.Decimal(dto.grossWeight),
            netWeight: new Prisma.Decimal(dto.netWeight),
            fineWeight: new Prisma.Decimal(fineWeightValue),
            stoneWeight: new Prisma.Decimal(dto.diamondCarat),
            quantity: new Prisma.Decimal(1),
            unit: 'PIECE',
            costPrice: new Prisma.Decimal(unitCost),
            sellingPrice: new Prisma.Decimal(unitSellingPrice),
            status: 'IN_STOCK',
            metadata,
          },
        })

        // Create linked Tag
        let createdTag = null
        try {
          createdTag = await createTagInTransaction(tx, {
            inventoryItemId: invItem.id,
            companyId,
            branchId: branchId || null,
            categoryName: `${dto.productType} (Diamond Jewellery)`,
            metalName: dto.metalType.toUpperCase(),
            purity: dto.purity,
            grossWeight: Number(dto.grossWeight),
            netWeight: Number(dto.netWeight),
            fineWeight: Number(fineWeightValue),
            price: unitSellingPrice,
            prefix: 'JWL',
            customTagNumber: pieceBarcode,
          })
        } catch {
          createdTag = await createTagInTransaction(tx, {
            inventoryItemId: invItem.id,
            companyId,
            branchId: branchId || null,
            categoryName: `${dto.productType} (Diamond Jewellery)`,
            metalName: dto.metalType.toUpperCase(),
            purity: dto.purity,
            grossWeight: Number(dto.grossWeight),
            netWeight: Number(dto.netWeight),
            fineWeight: Number(fineWeightValue),
            price: unitSellingPrice,
            prefix: 'JWL',
          })
        }

        // Record InventoryLedger movement
        let movNumber: string
        try {
          movNumber = await generateSequenceCode(tx, companyId, 'MOV', 6, async (code) => {
            return Boolean(await tx.inventoryLedger.findUnique({ where: { movementNumber: code } }))
          })
        } catch {
          movNumber = `MOV-${Math.floor(100000 + Math.random() * 900000)}`
        }

        await tx.inventoryLedger.create({
          data: {
            movementNumber: movNumber,
            companyId,
            branchId: branchId || null,
            destWarehouseId: warehouse.id,
            productId: product.id,
            inventoryItemId: invItem.id,
            movementType: 'RECEIPT',
            quantity: new Prisma.Decimal(1),
            grossWeight: new Prisma.Decimal(dto.grossWeight),
            netWeight: new Prisma.Decimal(dto.netWeight),
            fineWeight: new Prisma.Decimal(fineWeightValue),
            unit: 'PIECE',
            referenceType: 'SUPPLIER_PURCHASE',
            referenceId: dto.purchaseInvoiceNo?.trim() || movNumber,
            notes: `Ready-Made Diamond Jewellery: ${dto.name} (${dto.productType}) from ${dto.supplierName || 'Supplier'}`,
          },
        })

        // Record in StoneGemLedgerReference for diamond weight auditing
        if (Number(dto.diamondCarat) > 0 && tx.stoneGemLedgerReference?.create) {
          try {
            const sglNumber = `SGL-${Date.now().toString(36).toUpperCase()}-${Math.floor(1000 + Math.random() * 9000)}`
            await tx.stoneGemLedgerReference.create({
              data: {
                transactionNumber: sglNumber,
                companyId,
                branchId: branchId || null,
                stoneType: 'DIAMOND',
                transactionType: 'DIAMOND_RECEIPT',
                referenceType: 'INVENTORY_ITEM',
                referenceId: invItem.id,
                warehouseId: warehouse.id,
                creditCarat: new Prisma.Decimal(dto.diamondCarat),
                debitCarat: new Prisma.Decimal(0),
                carat: new Prisma.Decimal(dto.diamondCarat),
                quantity: new Prisma.Decimal(dto.diamondStoneCount || 1),
                notes: `Ready-made ${dto.productType}: ${dto.name} (${pieceBarcode}) | Stones: ${dto.diamondStoneCount || 1}`,
              },
            })
          } catch {
            // Non-blocking for stone ledger
          }
        }

        createdItems.push({
          id: invItem.id,
          sku: invItem.sku,
          barcode: invItem.barcode || pieceBarcode,
          name: invItem.name,
          productId: product.id,
          productSku: product.sku,
          productType: dto.productType.toUpperCase(),
          metalType: dto.metalType.toUpperCase(),
          purity: dto.purity,
          grossWeight: Number(invItem.grossWeight),
          netWeight: Number(invItem.netWeight),
          diamondCarat: Number(dto.diamondCarat),
          diamondStoneCount: dto.diamondStoneCount ?? null,
          diamondQuality: dto.diamondQuality ?? null,
          certificateNumber: dto.certificateNumber ?? null,
          certificateIssuer: dto.certificateIssuer ?? null,
          costPrice: Number(invItem.costPrice),
          sellingPrice: Number(invItem.sellingPrice),
          status: invItem.status,
          tagId: createdTag?.id,
          tagNumber: createdTag?.tagNumber || pieceBarcode,
          createdAt: invItem.createdAt,
        })
      }

      // Update aggregated StockBalance for warehouse
      if (product?.id && warehouse?.id && tx.stockBalance?.findFirst) {
        try {
          const existingBal = await tx.stockBalance.findFirst({
            where: {
              companyId,
              warehouseId: warehouse.id,
              locationId: null,
              productId: product.id,
            },
          })
          if (existingBal) {
            await tx.stockBalance.update({
              where: { id: existingBal.id },
              data: {
                quantityOnHand: { increment: quantity },
                quantityAvailable: { increment: quantity },
                totalGrossWeight: { increment: Number(dto.grossWeight) * quantity },
                totalNetWeight: { increment: Number(dto.netWeight) * quantity },
                totalFineWeight: { increment: fineWeightValue * quantity },
                lastMovementAt: new Date(),
              },
            })
          } else {
            await tx.stockBalance.create({
              data: {
                companyId,
                branchId: branchId || null,
                warehouseId: warehouse.id,
                locationId: null,
                productId: product.id,
                quantityOnHand: new Prisma.Decimal(quantity),
                quantityReserved: new Prisma.Decimal(0),
                quantityAvailable: new Prisma.Decimal(quantity),
                totalGrossWeight: new Prisma.Decimal(Number(dto.grossWeight) * quantity),
                totalNetWeight: new Prisma.Decimal(Number(dto.netWeight) * quantity),
                totalFineWeight: new Prisma.Decimal(fineWeightValue * quantity),
                lastMovementAt: new Date(),
              },
            })
          }
        } catch {
          // Non-blocking fallback
        }
      }

      return {
        success: true,
        message: `Successfully received ${quantity} piece(s) of ready-made diamond jewellery into inventory.`,
        batchSummary: {
          productId: product.id,
          productSku: product.sku,
          productName: dto.name,
          productType: dto.productType.toUpperCase(),
          totalQuantity: quantity,
          totalPurchaseValue: Number(unitCost * quantity),
          supplierInvoiceNo: dto.purchaseInvoiceNo || null,
          supplierName: dto.supplierName || null,
        },
        items: createdItems,
      }
    }

    if (typeof db.$transaction === 'function') {
      return db.$transaction(execute)
    }
    return execute(db)
  }

  // ─── Find Ready-Made Diamond Jewellery ──────────────────────────────────────
  async findReadyMadeDiamondJewellery(
    scope: { companyId: string; branchId?: string },
    options: any = {}
  ) {
    const db = this.client || prisma
    const where: any = {
      companyId: scope.companyId,
      itemType: 'JEWELLERY',
      OR: [
        { category: { name: { contains: 'Diamond', mode: 'insensitive' } } },
        { metadata: { path: ['productCategory'], equals: 'Diamond Jewellery' } },
        { metadata: { path: ['metalType'], equals: 'DIAMOND' } },
        { metadata: { path: ['isDiamondJewellery'], equals: true } },
      ],
      ...(scope.branchId && { branchId: scope.branchId }),
    }

    if (options.status && options.status !== 'ALL') {
      where.status = options.status
    }

    if (options.productType && options.productType !== 'ALL') {
      where.AND = [
        ...(where.AND || []),
        {
          metadata: {
            path: ['productType'],
            equals: options.productType.toUpperCase(),
          },
        },
      ]
    }

    if (options.search) {
      const q = String(options.search).trim()
      where.AND = [
        {
          OR: [
            { name: { contains: q, mode: 'insensitive' } },
            { sku: { contains: q, mode: 'insensitive' } },
            { barcode: { contains: q, mode: 'insensitive' } },
            { itemCode: { contains: q, mode: 'insensitive' } },
          ],
        },
      ]
    }

    const items = await db.inventoryItem.findMany({
      where,
      include: {
        tag: true,
        warehouse: true,
        product: true,
        category: true,
      },
      orderBy: { createdAt: 'desc' },
      take: options.limit ? Number(options.limit) : 100,
    })

    return items.map((item: any) => {
      const meta = (item.metadata as any) || {}
      return {
        id: item.id,
        sku: item.sku,
        barcode: item.barcode || item.itemCode,
        name: item.name,
        productType: meta.productType || 'JEWELLERY',
        designName: meta.designName || item.name,
        brand: meta.brand || null,
        description: meta.description || item.product?.description || null,
        metalType: meta.metalType || 'GOLD',
        purity: item.purity || meta.purity || '18K',
        grossWeight: Number(item.grossWeight || 0),
        netWeight: Number(item.netWeight || 0),
        diamondCarat: Number(meta.diamondCarat || item.stoneWeight || 0),
        diamondStoneCount: meta.diamondStoneCount || null,
        diamondQuality: meta.diamondQuality || null,
        certificateIssuer: meta.certificateIssuer || null,
        certificateNumber: meta.certificateNumber || null,
        certificateDate: meta.certificateDate || null,
        costPrice: Number(item.costPrice || 0),
        sellingPrice: Number(item.sellingPrice || 0),
        status: item.status,
        supplierId: meta.supplierId || null,
        supplierName: meta.supplierName || null,
        purchaseInvoiceNo: meta.purchaseInvoiceNo || null,
        purchaseDate: meta.purchaseDate || null,
        warehouseId: item.warehouseId || null,
        warehouseName: item.warehouse?.name || 'Main Vault',
        tagNumber: item.tag?.tagNumber || item.barcode,
        tagId: item.tag?.id || null,
        isReadyMade: true,
        createdAt: item.createdAt,
      }
    })
  }


  // 4. createCertification
  async createCertification(dto: CreateDiamondCertificationDto, companyId: string, branchId?: string) {
    const db = this.client || prisma

    // 1. Verify diamond exists and belongs to the authenticated company
    const diamond = await db.diamondMaster.findFirst({
      where: {
        id: dto.diamondId,
        companyId,
      },
    })
    if (!diamond) {
      throw new Error('Selected diamond was not found in inventory.')
    }

    // 2. Prevent duplicate certificate numbers within company
    const cleanCertNum = dto.certificateNumber.trim()
    const existingCert = await db.diamondCertification.findFirst({
      where: {
        companyId,
        certificateNumber: {
          equals: cleanCertNum,
          mode: 'insensitive',
        },
      },
    })
    if (existingCert) {
      throw new Error(`Certificate number "${cleanCertNum}" is already registered for this company.`)
    }

    // 3. Atomically create certificate and link to diamond
    const cert = await db.diamondCertification.create({
      data: {
        companyId,
        branchId: branchId || null,
        diamondId: dto.diamondId,
        certificateNumber: cleanCertNum,
        certificateIssuer: dto.certificateIssuer,
        issueDate: dto.issueDate ? new Date(dto.issueDate) : null,
        verificationDate: dto.verificationDate ? new Date(dto.verificationDate) : null,
        certificateUrl: dto.certificateUrl ?? null,
        laserInscription: dto.laserInscription ?? null,
        certifiedCarat: new Prisma.Decimal(dto.certifiedCarat),
        certifiedColor: dto.certifiedColor,
        certifiedClarity: dto.certifiedClarity,
        certifiedCut: dto.certifiedCut,
        certifiedPolish: dto.certifiedPolish ?? null,
        certifiedSymmetry: dto.certifiedSymmetry ?? null,
        certifiedFluorescence: dto.certifiedFluorescence ?? null,
        notes: dto.notes ?? null,
      },
      include: {
        diamond: true,
      },
    })

    // 4. Update the diamond master's active certificate details
    await db.diamondMaster.update({
      where: { id: dto.diamondId },
      data: {
        certificateNumber: cleanCertNum,
        certificateIssuer: dto.certificateIssuer,
        certificateDate: dto.issueDate ? new Date(dto.issueDate) : new Date(),
      },
    })

    return cert
  }

  // 5. findCertifications
  async findCertifications(scope: { companyId: string; diamondId?: string }) {
    const db = this.client || prisma
    return db.diamondCertification.findMany({
      where: {
        companyId: scope.companyId,
        ...(scope.diamondId && { diamondId: scope.diamondId }),
      },
      include: {
        diamond: true,
      },
      orderBy: { createdAt: 'desc' },
    })
  }

  // 6. createGrading
  async createGrading(dto: CreateDiamondGradingDto, companyId: string, branchId?: string) {
    return prisma.diamondGrading.create({
      data: {
        companyId,
        branchId: branchId || null,
        diamondId: dto.diamondId,
        gradingNumber: `GRD-${Date.now().toString(36).toUpperCase()}`,
        carat: new Prisma.Decimal(dto.carat),
        color: dto.color,
        clarity: dto.clarity,
        cut: dto.cut,
        polish: dto.polish ?? null,
        symmetry: dto.symmetry ?? null,
        fluorescence: dto.fluorescence ?? null,
        measurements: dto.measurements ?? null,
        gradingDate: dto.gradingDate ? new Date(dto.gradingDate) : new Date(),
        graderName: dto.graderName ?? null,
        certificationId: dto.certificationId ?? null,
        notes: dto.notes ?? null,
      },
    })
  }

  // 7. findGradings
  async findGradings(scope: { companyId: string; diamondId?: string }) {
    return prisma.diamondGrading.findMany({
      where: {
        companyId: scope.companyId,
        ...(scope.diamondId && { diamondId: scope.diamondId }),
      },
    })
  }

  // 8. createDiamondReceipt
  async createDiamondReceipt(dto: CreateDiamondReceiptDto, companyId: string, branchId?: string, userId?: string) {
    return prisma.$transaction(async (tx) => {
      let receiptNumber = (dto as any).receiptNumber?.trim()
      if (!receiptNumber) {
        const rows = await tx.$queryRaw<Array<{ lastValue: number }>>`
          INSERT INTO "TagCounter" ("companyId", "prefix", "lastValue", "updatedAt")
          VALUES (${companyId}, 'DRCP', 1, CURRENT_TIMESTAMP)
          ON CONFLICT ("companyId", "prefix")
          DO UPDATE SET "lastValue" = "TagCounter"."lastValue" + 1, "updatedAt" = CURRENT_TIMESTAMP
          RETURNING "lastValue"
        `
        const seq = rows[0]?.lastValue ?? 1
        receiptNumber = `DRCP-${String(seq).padStart(6, '0')}`
      }
      const sku = `DIA-${receiptNumber.replace(/^DRCP-/, '')}`
      const rate = new Prisma.Decimal(dto.ratePerCarat || 0)
      const carat = new Prisma.Decimal(dto.carat)
      const totalValue = carat.mul(rate)
      const taxRate = new Prisma.Decimal(dto.taxRate || 0)
      const taxAmount = totalValue.mul(taxRate).div(100)

      const diamond = await tx.diamondMaster.findUnique({
        where: { id: dto.diamondId },
      })
      if (!diamond) throw new Error('Diamond not found')

      const inventoryItem = await tx.inventoryItem.create({
        data: {
          companyId,
          branchId: branchId || null,
          productId: dto.productId || null,
          itemType: 'DIAMOND',
          sku,
          itemCode: `DIA-${dto.diamondId}`,
          name: `Diamond ${dto.carat}ct ${diamond.color} ${diamond.clarity}`,
          grossWeight: carat.mul(0.2),
          netWeight: carat.mul(0.2),
          fineWeight: carat,
          stoneWeight: carat,
          quantity: dto.quantity || 1,
          unit: 'CARAT',
          costPrice: totalValue,
          sellingPrice: totalValue.mul(1.2),
          warehouseId: dto.warehouseId,
          locationId: dto.locationId ?? null,
          status: 'IN_STOCK',
        },
      })

      const receipt = await tx.diamondReceipt.create({
        data: {
          receiptNumber,
          companyId,
          branchId: branchId || null,
          supplierId: dto.supplierId ?? null,
          purchaseOrderId: dto.purchaseOrderId ?? null,
          diamondId: dto.diamondId,
          certificationId: dto.certificationId ?? null,
          carat,
          shape: dto.shape ?? null,
          color: dto.color ?? null,
          clarity: dto.clarity ?? null,
          cut: dto.cut ?? null,
          quantity: dto.quantity || 1,
          ratePerCarat: rate,
          totalValue,
          taxAmount,
          taxRate,
          warehouseId: dto.warehouseId,
          locationId: dto.locationId ?? null,
          inventoryItemId: inventoryItem.id,
          receivedById: userId || null,
          notes: dto.notes ?? null,
        },
      })

      const ledger = await tx.inventoryLedger.create({
        data: {
          movementNumber: `MOV-${Date.now().toString(36).toUpperCase()}`,
          companyId,
          branchId: branchId || null,
          inventoryItemId: inventoryItem.id,
          productId: dto.productId || null,
          movementType: 'RECEIPT',
          quantity: dto.quantity || 1,
          destWarehouseId: dto.warehouseId,
          destLocationId: dto.locationId ?? null,
          grossWeight: carat,
          netWeight: carat,
          fineWeight: carat,
          referenceType: 'DIAMOND_RECEIPT',
          referenceId: receipt.id,
          performedByUserId: userId || null,
        },
      })

      await tx.stoneGemLedgerReference.create({
        data: {
          companyId,
          branchId: branchId || null,
          transactionNumber: `TX-${Date.now().toString(36).toUpperCase()}`,
          transactionType: 'DIAMOND_RECEIPT',
          stoneType: 'DIAMOND',
          referenceType: 'DIAMOND_RECEIPT',
          referenceId: receipt.id,
          inventoryLedgerId: ledger.id,
          warehouseId: dto.warehouseId,
          carat: carat,
          quantity: dto.quantity || 1,
          creditCarat: carat,
          unitValue: rate,
          totalValue: totalValue,
        },
      })

      // Update StockBalance if product master attached
      if (dto.productId) {
        const gross = carat.mul(0.2)
        const net = carat.mul(0.2)
        const fine = carat
        const qty = new Prisma.Decimal(dto.quantity || 1)
        const existingBalance = await tx.stockBalance.findFirst({
          where: {
            companyId,
            branchId: branchId || null,
            warehouseId: dto.warehouseId,
            productId: dto.productId,
          },
        })

        if (existingBalance) {
          await tx.stockBalance.update({
            where: { id: existingBalance.id },
            data: {
              quantityOnHand: { increment: qty },
              quantityAvailable: { increment: qty },
              totalGrossWeight: { increment: gross },
              totalNetWeight: { increment: net },
              totalFineWeight: { increment: fine },
              lastMovementAt: new Date(),
            },
          })
        } else {
          await tx.stockBalance.create({
            data: {
              companyId,
              branchId: branchId || null,
              warehouseId: dto.warehouseId,
              locationId: dto.locationId ?? null,
              productId: dto.productId,
              quantityOnHand: qty,
              quantityAvailable: qty,
              totalGrossWeight: gross,
              totalNetWeight: net,
              totalFineWeight: fine,
              lastMovementAt: new Date(),
            },
          })
        }
      }

      return receipt
    })
  }

  // 9. findDiamondReceipts
  async findDiamondReceipts(scope: { companyId: string; branchId?: string }) {
    return prisma.diamondReceipt.findMany({
      where: {
        companyId: scope.companyId,
        ...(scope.branchId && { branchId: scope.branchId }),
      },
    })
  }

  // 10. createDiamondIssue
  async createDiamondIssue(dto: CreateDiamondIssueDto, companyId: string, branchId?: string, userId?: string) {
    return prisma.$transaction(async (tx) => {
      const issueNumber = `DISS-${Date.now().toString(36).toUpperCase()}`
      const carat = new Prisma.Decimal(dto.carat)

      const inventoryItem = await tx.inventoryItem.findFirst({
        where: {
          companyId,
          ...(dto.diamondId ? { itemCode: `DIA-${dto.diamondId}` } : {}),
          ...(dto.inventoryItemId ? { id: dto.inventoryItemId } : {}),
          status: 'IN_STOCK',
          warehouseId: dto.sourceWarehouseId,
        },
      })

      if (!inventoryItem) throw new Error('INSUFFICIENT_STOCK: No available diamond found')

      await tx.inventoryItem.update({
        where: { id: inventoryItem.id },
        data: { status: 'IN_PRODUCTION' },
      })

      const issue = await tx.diamondIssue.create({
        data: {
          issueNumber,
          companyId,
          branchId: branchId || null,
          diamondId: dto.diamondId ?? null,
          inventoryItemId: inventoryItem.id,
          carat,
          quantity: dto.quantity || 1,
          sourceWarehouseId: dto.sourceWarehouseId,
          destination: dto.destination,
          recipientName: dto.recipientName ?? null,
          employeeId: dto.employeeId ?? null,
          purpose: dto.purpose ?? null,
          issuedById: userId || null,
          notes: dto.notes ?? null,
        },
      })

      const ledger = await tx.inventoryLedger.create({
        data: {
          movementNumber: `MOV-${Date.now().toString(36).toUpperCase()}`,
          companyId,
          branchId: branchId || null,
          inventoryItemId: inventoryItem.id,
          productId: inventoryItem.productId,
          movementType: 'ISSUE',
          quantity: -(dto.quantity || 1),
          sourceWarehouseId: dto.sourceWarehouseId,
          grossWeight: carat.negated(),
          netWeight: carat.negated(),
          fineWeight: carat.negated(),
          referenceType: 'DIAMOND_ISSUE',
          referenceId: issue.id,
          performedByUserId: userId || null,
        },
      })

      await tx.stoneGemLedgerReference.create({
        data: {
          companyId,
          branchId: branchId || null,
          transactionNumber: `TX-${Date.now().toString(36).toUpperCase()}`,
          transactionType: 'DIAMOND_ISSUE',
          stoneType: 'DIAMOND',
          referenceType: 'DIAMOND_ISSUE',
          referenceId: issue.id,
          inventoryLedgerId: ledger.id,
          warehouseId: dto.sourceWarehouseId,
          carat: carat,
          quantity: dto.quantity || 1,
          debitCarat: carat,
        },
      })

      // Update StockBalance if product master attached
      if (inventoryItem.productId) {
        const gross = carat.mul(0.2)
        const net = carat.mul(0.2)
        const fine = carat
        const qty = new Prisma.Decimal(dto.quantity || 1)
        const existingBalance = await tx.stockBalance.findFirst({
          where: {
            companyId,
            warehouseId: dto.sourceWarehouseId,
            productId: inventoryItem.productId,
          },
        })

        if (existingBalance) {
          await tx.stockBalance.update({
            where: { id: existingBalance.id },
            data: {
              quantityOnHand: { decrement: qty },
              quantityAvailable: { decrement: qty },
              totalGrossWeight: { decrement: gross },
              totalNetWeight: { decrement: net },
              totalFineWeight: { decrement: fine },
              lastMovementAt: new Date(),
            },
          })
        }
      }

      return issue
    })
  }

  // 11. findDiamondIssues
  async findDiamondIssues(scope: { companyId: string; branchId?: string }) {
    return prisma.diamondIssue.findMany({
      where: {
        companyId: scope.companyId,
        ...(scope.branchId && { branchId: scope.branchId }),
      },
    })
  }

  // 12. returnDiamond
  async returnDiamond(issueId: string, companyId: string, returnedQty: number, condition: string, notes: string, userId?: string) {
    return prisma.$transaction(async (tx) => {
      const issue = await tx.diamondIssue.findUnique({ where: { id: issueId } })
      if (!issue || issue.companyId !== companyId) throw new Error('Issue not found')
      if (issue.status !== 'ISSUED' && issue.status !== 'PARTIALLY_RETURNED') throw new Error('Invalid status for return')

      await tx.diamondIssue.update({
        where: { id: issueId },
        data: {
          returnedQuantity: issue.returnedQuantity + returnedQty,
          status: 'RETURNED',
        },
      })

      if (issue.inventoryItemId) {
        const invItem = await tx.inventoryItem.findUnique({ where: { id: issue.inventoryItemId } })
        if (invItem) {
          await tx.inventoryItem.update({
            where: { id: issue.inventoryItemId },
            data: { status: 'IN_STOCK' },
          })

          if (invItem.productId) {
            const retQty = new Prisma.Decimal(returnedQty)
            const gross = invItem.grossWeight
            const net = invItem.netWeight
            const fine = invItem.fineWeight
            const existingBalance = await tx.stockBalance.findFirst({
              where: {
                companyId,
                warehouseId: invItem.warehouseId || issue.sourceWarehouseId,
                productId: invItem.productId,
              },
            })

            if (existingBalance) {
              await tx.stockBalance.update({
                where: { id: existingBalance.id },
                data: {
                  quantityOnHand: { increment: retQty },
                  quantityAvailable: { increment: retQty },
                  totalGrossWeight: { increment: gross },
                  totalNetWeight: { increment: net },
                  totalFineWeight: { increment: fine },
                  lastMovementAt: new Date(),
                },
              })
            }
          }
        }

        await tx.inventoryLedger.create({
          data: {
            movementNumber: `MOV-${Date.now().toString(36).toUpperCase()}`,
            companyId,
            branchId: issue.branchId || null,
            inventoryItemId: issue.inventoryItemId,
            destWarehouseId: issue.sourceWarehouseId,
            movementType: 'RETURN',
            quantity: returnedQty,
            referenceType: 'DIAMOND_RETURN',
            referenceId: issue.id,
            performedByUserId: userId || null,
            reason: condition || 'Diamond returned from issue',
            notes: notes || null,
          },
        })
      }

      return true
    })
  }

  // 13. createGemstone (with automatic collision-free barcode/SKU generation, inventory item, and ledger entry)
  async createGemstone(dto: CreateGemstoneDto, companyId: string, branchId?: string) {
    const db = this.client || prisma

    const execute = async (tx: any) => {
      let code = dto.code?.trim()

      if (code) {
        // Verify unique code if manually provided
        if (tx.gemstoneMaster?.findFirst) {
          const existing = await tx.gemstoneMaster.findFirst({
            where: { code },
          })
          if (existing) {
            throw new Error(`DUPLICATE_CODE: A gemstone with code/SKU '${code}' already exists.`)
          }
        }
      } else {
        // Automatically generate unique sequential code using standard convention (GEM-XXXXXX)
        code = await generateSequenceCode(
          tx,
          companyId,
          'GEM',
          6,
          async (candidate) => {
            if (typeof tx.gemstoneMaster?.findFirst === 'function') {
              const gem = await tx.gemstoneMaster.findFirst({ where: { code: candidate } })
              if (gem) return true
            }
            if (typeof tx.inventoryItem?.findFirst === 'function') {
              const inv = await tx.inventoryItem.findFirst({ where: { barcode: candidate } })
              if (inv) return true
            }
            return false
          }
        )
      }

      // Barcode resolution: defaults to code or verified unique barcode
      let barcode = dto.barcode?.trim() || code
      if (dto.barcode && tx.inventoryItem?.findFirst) {
        const existingBc = await tx.inventoryItem.findFirst({
          where: { barcode },
        })
        if (existingBc) {
          throw new Error(`DUPLICATE_BARCODE: An inventory item with barcode '${barcode}' already exists.`)
        }
      }

      const ratePerUnit = dto.ratePerUnit !== undefined ? new Prisma.Decimal(dto.ratePerUnit) : new Prisma.Decimal(0)
      const carat = dto.carat !== undefined ? new Prisma.Decimal(dto.carat) : new Prisma.Decimal(1)
      const quantity = dto.quantity !== undefined ? new Prisma.Decimal(dto.quantity) : new Prisma.Decimal(1)
      const costPrice =
        dto.costPrice !== undefined
          ? new Prisma.Decimal(dto.costPrice)
          : ratePerUnit.mul(carat).mul(quantity)
      const sellingPrice =
        dto.sellingPrice !== undefined
          ? new Prisma.Decimal(dto.sellingPrice)
          : costPrice.mul(1.2)

      const gemstone = await tx.gemstoneMaster.create({
        data: {
          code,
          name: dto.name,
          variety: dto.variety ?? null,
          color: dto.color ?? null,
          origin: dto.origin ?? null,
          treatment: dto.treatment ?? null,
          qualityGrade: dto.qualityGrade ?? null,
          unit: dto.unit || 'CARAT',
          ratePerUnit,
          status: 'ACTIVE',
          companyId,
        },
      })

      // Resolve warehouse if available
      let warehouse = null
      if (dto.warehouseId && tx.warehouse?.findFirst) {
        warehouse = await tx.warehouse.findFirst({
          where: { id: dto.warehouseId, companyId, status: 'ACTIVE' },
        })
      }
      if (!warehouse && tx.warehouse?.findFirst) {
        warehouse = await tx.warehouse.findFirst({
          where: {
            companyId,
            ...(branchId ? { branchId } : {}),
            status: 'ACTIVE',
          },
          orderBy: { createdAt: 'asc' },
        })
        if (!warehouse) {
          warehouse = await tx.warehouse.findFirst({
            where: { companyId, status: 'ACTIVE' },
            orderBy: { createdAt: 'asc' },
          })
        }
      }

      // Standard gem weight conversion: 1 carat = 0.200 grams (or specified carat)
      const grossWeight = carat.mul(quantity).mul(0.2)
      const netWeight = grossWeight
      const fineWeight = carat.mul(quantity)
      const stoneWeight = carat.mul(quantity)

      // Create linked InventoryItem for tagging, inventory tracking, and POS resolution
      let invItem = null
      if (tx.inventoryItem?.create) {
        invItem = await tx.inventoryItem.create({
          data: {
            sku: code,
            barcode,
            itemCode: barcode,
            name: gemstone.name,
            itemType: 'GEMSTONE',
            purity: gemstone.qualityGrade || gemstone.variety || 'GEMSTONE',
            companyId,
            branchId: branchId || null,
            warehouseId: warehouse?.id || null,
            batchLot: dto.batchLot ?? null,
            grossWeight,
            netWeight,
            fineWeight,
            stoneWeight,
            quantity,
            unit: gemstone.unit,
            costPrice,
            sellingPrice,
            status: 'IN_STOCK',
            metadata: {
              gemstoneId: gemstone.id,
              code,
              barcode,
              variety: gemstone.variety,
              color: gemstone.color,
              origin: gemstone.origin,
              treatment: gemstone.treatment,
              qualityGrade: gemstone.qualityGrade,
              trackingType: dto.trackingType || (Number(quantity) > 1 ? 'BULK_LOT' : 'INDIVIDUAL'),
              carat: Number(carat),
              quantity: Number(quantity),
            },
          },
        })
      }

      // Record opening inventory movement in InventoryLedger
      let invLedger = null
      if (tx.inventoryLedger?.create && invItem) {
        const movementNumber = `MOV-${Date.now().toString(36).toUpperCase()}-${Math.floor(1000 + Math.random() * 9000)}`
        invLedger = await tx.inventoryLedger.create({
          data: {
            movementNumber,
            companyId,
            branchId: branchId || null,
            destWarehouseId: warehouse?.id || null,
            inventoryItemId: invItem.id,
            quantity,
            unit: gemstone.unit,
            grossWeight,
            netWeight,
            fineWeight,
            movementType: 'RECEIPT',
            referenceType: 'GEMSTONE_MASTER',
            referenceId: gemstone.id,
            reason: `Initial stock registration for gemstone ${barcode} (${gemstone.code})`,
          },
        })
      }

      // Record opening inward entry in StoneGemLedgerReference
      if (tx.stoneGemLedgerReference?.create) {
        await tx.stoneGemLedgerReference.create({
          data: {
            companyId,
            branchId: branchId || null,
            transactionNumber: `TX-${Date.now().toString(36).toUpperCase()}-${Math.floor(Math.random() * 1000)}`,
            transactionType: 'GEMSTONE_RECEIPT',
            stoneType: 'GEMSTONE',
            referenceType: 'GEMSTONE_MASTER',
            referenceId: gemstone.id,
            inventoryLedgerId: invLedger?.id || null,
            warehouseId: warehouse?.id || null,
            carat: fineWeight,
            quantity,
            creditCarat: fineWeight,
            debitCarat: new Prisma.Decimal(0),
            unitValue: ratePerUnit,
            totalValue: costPrice,
            notes: `Stock entry: ${gemstone.name} (Barcode: ${barcode}, SKU: ${code})`,
          },
        })
      }

      return {
        ...gemstone,
        barcode,
        sku: code,
        inventoryItemId: invItem?.id || null,
        inventoryItem: invItem || null,
      }
    }

    if (db.$transaction) {
      return db.$transaction(execute)
    }
    return execute(db)
  }

  // 14. findGemstones
  async findGemstones(scope: { companyId: string }, options: any = {}) {
    const db = this.client || prisma
    const gemstones = await db.gemstoneMaster.findMany({
      where: {
        ...(scope.companyId
          ? {
              OR: [
                { companyId: scope.companyId },
                { companyId: null },
              ],
            }
          : {}),
        ...(options.status ? { status: options.status } : {}),
        ...(options.variety ? { variety: { contains: options.variety, mode: 'insensitive' } } : {}),
        ...(options.origin ? { origin: { contains: options.origin, mode: 'insensitive' } } : {}),
      },
      orderBy: { createdAt: 'desc' },
    })

    return gemstones.map((gem: any) => ({
      ...gem,
      barcode: gem.barcode || gem.code,
      sku: gem.code,
    }))
  }

  // 15. findGemstoneById
  async findGemstoneById(id: string, companyId: string) {
    const db = this.client || prisma
    const gem = await db.gemstoneMaster.findUniqueOrThrow({
      where: { id, companyId },
    })
    return {
      ...gem,
      barcode: gem.barcode || gem.code,
      sku: gem.code,
    }
  }

  // 16. createGemstoneReceipt
  async createGemstoneReceipt(dto: CreateGemstoneReceiptDto, companyId: string, branchId?: string, userId?: string) {
    return prisma.$transaction(async (tx) => {
      let receiptNumber = (dto as any).receiptNumber?.trim()
      if (!receiptNumber) {
        const rows = await tx.$queryRaw<Array<{ lastValue: number }>>`
          INSERT INTO "TagCounter" ("companyId", "prefix", "lastValue", "updatedAt")
          VALUES (${companyId}, 'GRCP', 1, CURRENT_TIMESTAMP)
          ON CONFLICT ("companyId", "prefix")
          DO UPDATE SET "lastValue" = "TagCounter"."lastValue" + 1, "updatedAt" = CURRENT_TIMESTAMP
          RETURNING "lastValue"
        `
        const seq = rows[0]?.lastValue ?? 1
        receiptNumber = `GRCP-${String(seq).padStart(6, '0')}`
      }
      const sku = `GEM-${receiptNumber.replace(/^GRCP-/, '')}`
      const rate = new Prisma.Decimal(dto.ratePerCarat || 0)
      const carat = new Prisma.Decimal(dto.carat)
      const quantity = new Prisma.Decimal(dto.quantity || 1)
      const totalValue = carat.mul(quantity).mul(rate)
      const taxRate = new Prisma.Decimal(dto.taxRate || 0)
      const taxAmount = totalValue.mul(taxRate).div(100)

      const inventoryItem = await tx.inventoryItem.create({
        data: {
          companyId,
          branchId: branchId || null,
          productId: dto.productId || null,
          itemType: 'GEMSTONE',
          sku,
          itemCode: `GEM-${dto.gemstoneId}`,
          name: `Gemstone ${dto.carat}ct`,
          grossWeight: carat.mul(quantity).mul(0.2),
          netWeight: carat.mul(quantity).mul(0.2),
          fineWeight: carat.mul(quantity),
          stoneWeight: carat,
          quantity: dto.quantity || 1,
          unit: 'CARAT',
          costPrice: totalValue,
          sellingPrice: totalValue.mul(1.2),
          warehouseId: dto.warehouseId,
          locationId: dto.locationId ?? null,
          status: 'IN_STOCK',
        },
      })

      const receipt = await tx.gemstoneReceipt.create({
        data: {
          receiptNumber,
          companyId,
          branchId: branchId || null,
          supplierId: dto.supplierId ?? null,
          gemstoneId: dto.gemstoneId,
          variety: dto.variety ?? null,
          origin: dto.origin ?? null,
          treatment: dto.treatment ?? null,
          carat,
          quantity,
          ratePerCarat: rate,
          totalValue,
          taxAmount,
          warehouseId: dto.warehouseId,
          locationId: dto.locationId ?? null,
          inventoryItemId: inventoryItem.id,
          receivedById: userId || null,
          notes: dto.notes ?? null,
        },
      })

      const ledger = await tx.inventoryLedger.create({
        data: {
          movementNumber: `MOV-${Date.now().toString(36).toUpperCase()}`,
          companyId,
          branchId: branchId || null,
          inventoryItemId: inventoryItem.id,
          productId: dto.productId || null,
          movementType: 'RECEIPT',
          quantity: dto.quantity || 1,
          destWarehouseId: dto.warehouseId,
          destLocationId: dto.locationId ?? null,
          grossWeight: carat.mul(quantity),
          netWeight: carat.mul(quantity),
          fineWeight: carat.mul(quantity),
          referenceType: 'GEMSTONE_RECEIPT',
          referenceId: receipt.id,
          performedByUserId: userId || null,
        },
      })

      await tx.stoneGemLedgerReference.create({
        data: {
          companyId,
          branchId: branchId || null,
          transactionNumber: `TX-${Date.now().toString(36).toUpperCase()}`,
          transactionType: 'GEMSTONE_RECEIPT',
          stoneType: 'GEMSTONE',
          referenceType: 'GEMSTONE_RECEIPT',
          referenceId: receipt.id,
          inventoryLedgerId: ledger.id,
          warehouseId: dto.warehouseId,
          carat: carat.mul(quantity),
          quantity: quantity,
          creditCarat: carat.mul(quantity),
          unitValue: rate,
          totalValue: totalValue,
        },
      })

      // Update StockBalance if product master attached
      if (dto.productId) {
        const gross = carat.mul(quantity).mul(0.2)
        const net = carat.mul(quantity).mul(0.2)
        const fine = carat.mul(quantity)
        const qty = quantity
        const existingBalance = await tx.stockBalance.findFirst({
          where: {
            companyId,
            branchId: branchId || null,
            warehouseId: dto.warehouseId,
            productId: dto.productId,
          },
        })

        if (existingBalance) {
          await tx.stockBalance.update({
            where: { id: existingBalance.id },
            data: {
              quantityOnHand: { increment: qty },
              quantityAvailable: { increment: qty },
              totalGrossWeight: { increment: gross },
              totalNetWeight: { increment: net },
              totalFineWeight: { increment: fine },
              lastMovementAt: new Date(),
            },
          })
        } else {
          await tx.stockBalance.create({
            data: {
              companyId,
              branchId: branchId || null,
              warehouseId: dto.warehouseId,
              locationId: dto.locationId ?? null,
              productId: dto.productId,
              quantityOnHand: qty,
              quantityAvailable: qty,
              totalGrossWeight: gross,
              totalNetWeight: net,
              totalFineWeight: fine,
              lastMovementAt: new Date(),
            },
          })
        }
      }

      return receipt
    })
  }

  // 17. findGemstoneReceipts
  async findGemstoneReceipts(scope: { companyId: string; branchId?: string }) {
    return prisma.gemstoneReceipt.findMany({
      where: {
        companyId: scope.companyId,
        ...(scope.branchId && { branchId: scope.branchId }),
      },
    })
  }

  // 18. createGemstoneIssue
  async createGemstoneIssue(dto: CreateGemstoneIssueDto, companyId: string, branchId?: string, userId?: string) {
    return prisma.$transaction(async (tx) => {
      const issueNumber = `GISS-${Date.now().toString(36).toUpperCase()}`
      const carat = new Prisma.Decimal(dto.carat)
      const quantity = new Prisma.Decimal(dto.quantity || 1)

      const inventoryItem = await tx.inventoryItem.findFirst({
        where: {
          companyId,
          ...(dto.gemstoneId ? { itemCode: `GEM-${dto.gemstoneId}` } : {}),
          ...(dto.inventoryItemId ? { id: dto.inventoryItemId } : {}),
          status: 'IN_STOCK',
          warehouseId: dto.sourceWarehouseId,
        },
      })

      if (!inventoryItem) throw new Error('INSUFFICIENT_STOCK: No available gemstone found')

      await tx.inventoryItem.update({
        where: { id: inventoryItem.id },
        data: { status: 'IN_PRODUCTION' },
      })

      const issue = await tx.gemstoneIssue.create({
        data: {
          issueNumber,
          companyId,
          branchId: branchId || null,
          gemstoneId: dto.gemstoneId ?? null,
          inventoryItemId: inventoryItem.id,
          carat,
          quantity,
          sourceWarehouseId: dto.sourceWarehouseId,
          destination: dto.destination,
          recipientName: dto.recipientName ?? null,
          employeeId: dto.employeeId ?? null,
          purpose: dto.purpose ?? null,
          issuedById: userId || null,
          notes: dto.notes ?? null,
        },
      })

      const ledger = await tx.inventoryLedger.create({
        data: {
          movementNumber: `MOV-${Date.now().toString(36).toUpperCase()}`,
          companyId,
          branchId: branchId || null,
          inventoryItemId: inventoryItem.id,
          productId: inventoryItem.productId,
          movementType: 'ISSUE',
          quantity: -(dto.quantity || 1),
          sourceWarehouseId: dto.sourceWarehouseId,
          grossWeight: carat.mul(quantity).negated(),
          netWeight: carat.mul(quantity).negated(),
          fineWeight: carat.mul(quantity).negated(),
          referenceType: 'GEMSTONE_ISSUE',
          referenceId: issue.id,
          performedByUserId: userId || null,
        },
      })

      await tx.stoneGemLedgerReference.create({
        data: {
          companyId,
          branchId: branchId || null,
          transactionNumber: `TX-${Date.now().toString(36).toUpperCase()}`,
          transactionType: 'GEMSTONE_ISSUE',
          stoneType: 'GEMSTONE',
          referenceType: 'GEMSTONE_ISSUE',
          referenceId: issue.id,
          inventoryLedgerId: ledger.id,
          warehouseId: dto.sourceWarehouseId,
          carat: carat.mul(quantity),
          quantity: quantity,
          debitCarat: carat.mul(quantity),
        },
      })

      // Update StockBalance if product master attached
      if (inventoryItem.productId) {
        const gross = carat.mul(quantity).mul(0.2)
        const net = carat.mul(quantity).mul(0.2)
        const fine = carat.mul(quantity)
        const qty = quantity
        const existingBalance = await tx.stockBalance.findFirst({
          where: {
            companyId,
            warehouseId: dto.sourceWarehouseId,
            productId: inventoryItem.productId,
          },
        })

        if (existingBalance) {
          await tx.stockBalance.update({
            where: { id: existingBalance.id },
            data: {
              quantityOnHand: { decrement: qty },
              quantityAvailable: { decrement: qty },
              totalGrossWeight: { decrement: gross },
              totalNetWeight: { decrement: net },
              totalFineWeight: { decrement: fine },
              lastMovementAt: new Date(),
            },
          })
        }
      }

      return issue
    })
  }

  // 19. findGemstoneIssues
  async findGemstoneIssues(scope: { companyId: string; branchId?: string }) {
    return prisma.gemstoneIssue.findMany({
      where: {
        companyId: scope.companyId,
        ...(scope.branchId && { branchId: scope.branchId }),
      },
    })
  }

  // 19b. returnGemstone
  async returnGemstone(issueId: string, companyId: string, returnedQty: number, condition: string, notes: string, userId?: string) {
    return prisma.$transaction(async (tx) => {
      const issue = await tx.gemstoneIssue.findUnique({ where: { id: issueId } })
      if (!issue || issue.companyId !== companyId) throw new Error('Issue not found')
      if (issue.status !== 'ISSUED' && issue.status !== 'PARTIALLY_RETURNED') throw new Error('Invalid status for return')

      const newReturned = new Prisma.Decimal(issue.returnedQuantity).add(new Prisma.Decimal(returnedQty))
      await tx.gemstoneIssue.update({
        where: { id: issueId },
        data: {
          returnedQuantity: newReturned,
          status: 'RETURNED',
        },
      })

      if (issue.inventoryItemId) {
        const invItem = await tx.inventoryItem.findUnique({ where: { id: issue.inventoryItemId } })
        if (invItem) {
          await tx.inventoryItem.update({
            where: { id: issue.inventoryItemId },
            data: { status: 'IN_STOCK' },
          })

          if (invItem.productId) {
            const retQty = new Prisma.Decimal(returnedQty)
            const gross = invItem.grossWeight
            const net = invItem.netWeight
            const fine = invItem.fineWeight
            const existingBalance = await tx.stockBalance.findFirst({
              where: {
                companyId,
                warehouseId: invItem.warehouseId || issue.sourceWarehouseId,
                productId: invItem.productId,
              },
            })

            if (existingBalance) {
              await tx.stockBalance.update({
                where: { id: existingBalance.id },
                data: {
                  quantityOnHand: { increment: retQty },
                  quantityAvailable: { increment: retQty },
                  totalGrossWeight: { increment: gross },
                  totalNetWeight: { increment: net },
                  totalFineWeight: { increment: fine },
                  lastMovementAt: new Date(),
                },
              })
            }
          }
        }

        await tx.inventoryLedger.create({
          data: {
            movementNumber: `MOV-${Date.now().toString(36).toUpperCase()}`,
            companyId,
            branchId: issue.branchId || null,
            inventoryItemId: issue.inventoryItemId,
            destWarehouseId: issue.sourceWarehouseId,
            movementType: 'RETURN',
            quantity: returnedQty,
            referenceType: 'GEMSTONE_RETURN',
            referenceId: issue.id,
            performedByUserId: userId || null,
            reason: condition || 'Gemstone returned from issue',
            notes: notes || null,
          },
        })
      }

      return true
    })
  }

  // 20. getStoneLedger
  async getStoneLedger(scope: { companyId: string; branchId?: string; stoneType?: string }) {
    const db = this.client || prisma
    return db.stoneGemLedgerReference.findMany({
      where: {
        companyId: scope.companyId,
        ...(scope.branchId && { branchId: scope.branchId }),
        ...(scope.stoneType && { stoneType: scope.stoneType }),
      },
      orderBy: { createdAt: 'desc' },
    })
  }

  // 21. getDiamondStockSummary
  async getDiamondStockSummary(companyId: string, branchId?: string, warehouseId?: string) {
    return prisma.inventoryItem.groupBy({
      by: ['warehouseId'],
      where: {
        companyId,
        itemType: 'DIAMOND',
        ...(branchId && { branchId }),
        ...(warehouseId && { warehouseId }),
        status: 'IN_STOCK',
      },
      _sum: {
        quantity: true,
        stoneWeight: true,
        costPrice: true,
      },
    })
  }

  // 21b. getDiamondOverviewMetrics
  async getDiamondOverviewMetrics(companyId: string, branchId?: string): Promise<DiamondOverviewMetrics> {
    const db = this.client || prisma

    const looseItems = await db.inventoryItem.findMany({
      where: {
        companyId,
        itemType: 'DIAMOND',
        ...(branchId ? { branchId } : {}),
      },
      include: { warehouse: true },
    })

    const readyMadeItems = await db.inventoryItem.findMany({
      where: {
        companyId,
        itemType: 'JEWELLERY',
        OR: [
          { category: { name: { contains: 'Diamond', mode: 'insensitive' } } },
          { metadata: { path: ['isReadyMade'], equals: true } },
          { metadata: { path: ['productCategory'], equals: 'Diamond Jewellery' } },
        ],
        ...(branchId ? { branchId } : {}),
      },
      include: { warehouse: true },
    })

    const diamondMasters = await db.diamondMaster.findMany({
      where: {
        companyId,
        ...(branchId ? { branchId } : {}),
      },
    })

    let totalLooseCarats = 0
    let totalLoosePieces = 0
    let totalDiamondLots = 0
    let totalLooseValuation = 0

    let availableStock = 0
    let reservedStock = 0
    let soldStock = 0
    let damagedStock = 0
    let inTransitStock = 0

    const warehouseMap = new Map<string, { warehouseId: string; warehouseName: string; looseCarats: number; readyMadePieces: number; valuation: number }>()
    const shapeBreakdown: Record<string, { carats: number; count: number }> = {}
    const qualityBreakdown: Record<string, { carats: number; count: number }> = {}
    const naturalVsLabBreakdown = {
      natural: { carats: 0, count: 0, valuation: 0 },
      labGrown: { carats: 0, count: 0, valuation: 0 },
    }

    if (looseItems.length > 0) {
      for (const item of looseItems) {
        const meta = (item.metadata as any) || {}
        const carats = Number(item.stoneWeight || item.fineWeight || meta.carat || 0)
        const pieces = Number(item.quantity || meta.numberOfStones || 1)
        const cost = Number(item.costPrice || 0)
        const status = item.status

        totalDiamondLots += 1
        if (status === 'IN_STOCK') {
          totalLooseCarats += carats
          totalLoosePieces += pieces
          totalLooseValuation += cost
          availableStock += pieces
        } else if (status === 'RESERVED') {
          reservedStock += pieces
        } else if (status === 'SOLD') {
          soldStock += pieces
        } else if (status === 'DAMAGED' || status === 'REJECTED') {
          damagedStock += pieces
        } else if (status === 'TRANSFERRED' || status === 'IN_TRANSIT') {
          inTransitStock += pieces
        }

        const shape = String(meta.shape || 'ROUND').toUpperCase()
        if (!shapeBreakdown[shape]) shapeBreakdown[shape] = { carats: 0, count: 0 }
        shapeBreakdown[shape]!.carats = Number((shapeBreakdown[shape]!.carats + carats).toFixed(4))
        shapeBreakdown[shape]!.count += pieces

        const qualityKey = `${meta.color || 'G'}-${meta.clarity || 'VS'}`
        if (!qualityBreakdown[qualityKey]) qualityBreakdown[qualityKey] = { carats: 0, count: 0 }
        qualityBreakdown[qualityKey]!.carats = Number((qualityBreakdown[qualityKey]!.carats + carats).toFixed(4))
        qualityBreakdown[qualityKey]!.count += pieces

        const isLab = meta.diamondType === 'LAB_GROWN'
        if (isLab) {
          naturalVsLabBreakdown.labGrown.carats = Number((naturalVsLabBreakdown.labGrown.carats + carats).toFixed(4))
          naturalVsLabBreakdown.labGrown.count += pieces
          naturalVsLabBreakdown.labGrown.valuation += cost
        } else {
          naturalVsLabBreakdown.natural.carats = Number((naturalVsLabBreakdown.natural.carats + carats).toFixed(4))
          naturalVsLabBreakdown.natural.count += pieces
          naturalVsLabBreakdown.natural.valuation += cost
        }

        const whId = item.warehouseId || 'UNASSIGNED'
        const whName = item.warehouse?.name || 'Central Vault'
        const existingWh = warehouseMap.get(whId) || { warehouseId: whId, warehouseName: whName, looseCarats: 0, readyMadePieces: 0, valuation: 0 }
        existingWh.looseCarats = Number((existingWh.looseCarats + carats).toFixed(4))
        existingWh.valuation += cost
        warehouseMap.set(whId, existingWh)
      }
    } else {
      for (const dm of diamondMasters) {
        const carats = Number(dm.carat || 0)
        const cost = Number(dm.costPrice || 0)
        totalDiamondLots += 1
        if (dm.status === 'IN_STOCK') {
          totalLooseCarats += carats
          totalLoosePieces += 1
          totalLooseValuation += cost
          availableStock += 1
        } else if (dm.status === 'RESERVED') {
          reservedStock += 1
        } else if (dm.status === 'SOLD') {
          soldStock += 1
        }

        const shape = String(dm.shape || 'ROUND').toUpperCase()
        if (!shapeBreakdown[shape]) shapeBreakdown[shape] = { carats: 0, count: 0 }
        shapeBreakdown[shape]!.carats = Number((shapeBreakdown[shape]!.carats + carats).toFixed(4))
        shapeBreakdown[shape]!.count += 1

        naturalVsLabBreakdown.natural.carats = Number((naturalVsLabBreakdown.natural.carats + carats).toFixed(4))
        naturalVsLabBreakdown.natural.count += 1
        naturalVsLabBreakdown.natural.valuation += cost
      }
    }

    let totalReadyMadePieces = 0
    let totalReadyMadeValuation = 0

    for (const rm of readyMadeItems) {
      const pieces = Number(rm.quantity || 1)
      const cost = Number(rm.costPrice || 0)
      const status = rm.status

      if (status === 'IN_STOCK') {
        totalReadyMadePieces += pieces
        totalReadyMadeValuation += cost
        availableStock += pieces
      } else if (status === 'RESERVED') {
        reservedStock += pieces
      } else if (status === 'SOLD') {
        soldStock += pieces
      } else if (status === 'DAMAGED' || status === 'REJECTED') {
        damagedStock += pieces
      } else if (status === 'TRANSFERRED' || status === 'IN_TRANSIT') {
        inTransitStock += pieces
      }

      const whId = rm.warehouseId || 'UNASSIGNED'
      const whName = rm.warehouse?.name || 'Showroom Vault'
      const existingWh = warehouseMap.get(whId) || { warehouseId: whId, warehouseName: whName, looseCarats: 0, readyMadePieces: 0, valuation: 0 }
      existingWh.readyMadePieces += pieces
      existingWh.valuation += cost
      warehouseMap.set(whId, existingWh)
    }

    return {
      totalLooseCarats: Number(totalLooseCarats.toFixed(4)),
      totalLoosePieces,
      totalDiamondLots,
      totalReadyMadePieces,
      totalInventoryValuation: Number((totalLooseValuation + totalReadyMadeValuation).toFixed(2)),
      totalLooseValuation: Number(totalLooseValuation.toFixed(2)),
      totalReadyMadeValuation: Number(totalReadyMadeValuation.toFixed(2)),
      availableStock,
      reservedStock,
      soldStock,
      damagedStock,
      inTransitStock,
      warehouseBreakdown: Array.from(warehouseMap.values()),
      shapeBreakdown,
      qualityBreakdown,
      naturalVsLabBreakdown,
    }
  }

  // 21c. getDiamondReports
  async getDiamondReports(companyId: string, branchId?: string) {
    const looseDiamonds = await this.findDiamonds({ companyId, ...(branchId ? { branchId } : {}) })
    const readyMade = await this.findReadyMadeDiamondJewellery({ companyId, ...(branchId ? { branchId } : {}) }, { limit: 500 })
    const ledger = await this.getStoneLedger({ companyId, ...(branchId ? { branchId } : {}), stoneType: 'DIAMOND' })
    const overview = await this.getDiamondOverviewMetrics(companyId, branchId)

    const naturalVsLab = {
      natural: {
        looseCarats: 0,
        looseCount: 0,
        looseCost: 0,
        readyMadePieces: 0,
        readyMadeCost: 0,
      },
      labGrown: {
        looseCarats: 0,
        looseCount: 0,
        looseCost: 0,
        readyMadePieces: 0,
        readyMadeCost: 0,
      },
    }

    for (const d of looseDiamonds) {
      const isLab = (d as any).diamondType === 'LAB_GROWN'
      const bucket = isLab ? naturalVsLab.labGrown : naturalVsLab.natural
      bucket.looseCarats = Number((bucket.looseCarats + (d.carat || 0)).toFixed(4))
      bucket.looseCount += (d as any).numberOfStones || 1
      bucket.looseCost += d.costPrice || 0
    }

    const shapeMap = new Map<string, { shape: string; looseCarats: number; looseCount: number; readyMadePieces: number; totalCost: number }>()
    for (const d of looseDiamonds) {
      const s = (d.shape || 'ROUND').toUpperCase()
      const existing = shapeMap.get(s) || { shape: s, looseCarats: 0, looseCount: 0, readyMadePieces: 0, totalCost: 0 }
      existing.looseCarats = Number((existing.looseCarats + (d.carat || 0)).toFixed(4))
      existing.looseCount += (d as any).numberOfStones || 1
      existing.totalCost += d.costPrice || 0
      shapeMap.set(s, existing)
    }

    const colorClarityMap = new Map<string, { color: string; clarity: string; carats: number; count: number; totalValue: number }>()
    for (const d of looseDiamonds) {
      const c = (d.color || 'G').toUpperCase()
      const cl = (d.clarity || 'VS1').toUpperCase()
      const key = `${c}_${cl}`
      const existing = colorClarityMap.get(key) || { color: c, clarity: cl, carats: 0, count: 0, totalValue: 0 }
      existing.carats = Number((existing.carats + (d.carat || 0)).toFixed(4))
      existing.count += (d as any).numberOfStones || 1
      existing.totalValue += d.costPrice || 0
      colorClarityMap.set(key, existing)
    }

    const caratTiers = [
      { tier: '0.01 - 0.29 ct (Stars & Melee)', min: 0.01, max: 0.29, carats: 0, count: 0, totalValue: 0 },
      { tier: '0.30 - 0.49 ct (Pointers)', min: 0.30, max: 0.49, carats: 0, count: 0, totalValue: 0 },
      { tier: '0.50 - 0.99 ct (Half-Caraters)', min: 0.50, max: 0.99, carats: 0, count: 0, totalValue: 0 },
      { tier: '1.00 - 1.99 ct (Solitaires)', min: 1.00, max: 1.99, carats: 0, count: 0, totalValue: 0 },
      { tier: '2.00+ ct (Important Stones)', min: 2.00, max: 999, carats: 0, count: 0, totalValue: 0 },
    ]
    for (const d of looseDiamonds) {
      const c = d.carat || 0
      const tier = caratTiers.find(t => c >= t.min && c <= t.max) || caratTiers[caratTiers.length - 1]!
      tier.carats = Number((tier.carats + c).toFixed(4))
      tier.count += (d as any).numberOfStones || 1
      tier.totalValue += d.costPrice || 0
    }

    const certMap = new Map<string, { issuer: string; carats: number; count: number; totalValue: number }>()
    for (const d of looseDiamonds) {
      const iss = (d.certificateIssuer || 'UN_CERTIFIED').toUpperCase()
      const existing = certMap.get(iss) || { issuer: iss, carats: 0, count: 0, totalValue: 0 }
      existing.carats = Number((existing.carats + (d.carat || 0)).toFixed(4))
      existing.count += (d as any).numberOfStones || 1
      existing.totalValue += d.costPrice || 0
      certMap.set(iss, existing)
    }

    const supplierMap = new Map<string, { supplierName: string; count: number; carats: number; totalCost: number }>()
    for (const d of looseDiamonds) {
      const sup = (d as any).supplierName || 'Direct Stock Entry'
      const existing = supplierMap.get(sup) || { supplierName: sup, count: 0, carats: 0, totalCost: 0 }
      existing.count += (d as any).numberOfStones || 1
      existing.carats = Number((existing.carats + (d.carat || 0)).toFixed(4))
      existing.totalCost += d.costPrice || 0
      supplierMap.set(sup, existing)
    }

    return {
      overview,
      naturalVsLab,
      shapeBreakdown: Array.from(shapeMap.values()),
      colorClarityDistribution: Array.from(colorClarityMap.values()),
      caratTiers,
      certificateDistribution: Array.from(certMap.values()),
      supplierPurchases: Array.from(supplierMap.values()),
      recentLedger: ledger.slice(0, 50),
    }
  }

  // 22. getGemstoneStockSummary
  async getGemstoneStockSummary(companyId: string, branchId?: string, warehouseId?: string) {
    return prisma.inventoryItem.groupBy({
      by: ['warehouseId'],
      where: {
        companyId,
        itemType: 'GEMSTONE',
        ...(branchId && { branchId }),
        ...(warehouseId && { warehouseId }),
        status: 'IN_STOCK',
      },
      _sum: {
        quantity: true,
        stoneWeight: true,
        costPrice: true,
      },
    })
  }

  // 22b. updateDiamond
  async updateDiamond(
    id: string,
    companyId: string,
    data: {
      costPrice?: number
      sellingPrice?: number
      status?: string
      certificateNumber?: string
      certificateIssuer?: string
      certificateDate?: string | Date
    }
  ) {
    const existing = await prisma.diamondMaster.findFirst({
      where: { id, companyId },
    })
    if (!existing) {
      throw new Error('Diamond not found or unauthorized')
    }

    const cleanCert = data.certificateNumber ? data.certificateNumber.trim() : undefined
    if (cleanCert) {
      const existingCert = await prisma.diamondCertification.findFirst({
        where: {
          companyId,
          diamondId: { not: id },
          certificateNumber: { equals: cleanCert, mode: 'insensitive' },
        },
      })
      if (existingCert) {
        throw new Error(`Certificate number "${cleanCert}" is already registered for this company.`)
      }
      const existingDm = await prisma.diamondMaster.findFirst({
        where: {
          companyId,
          id: { not: id },
          certificateNumber: { equals: cleanCert, mode: 'insensitive' },
        },
      })
      if (existingDm) {
        throw new Error(`Certificate number "${cleanCert}" is already registered for this company.`)
      }
    }

    if (cleanCert && data.certificateIssuer && data.certificateIssuer !== 'NONE') {
      const existingCert = await prisma.diamondCertification.findFirst({
        where: { diamondId: id, companyId },
      })
      if (existingCert) {
        await prisma.diamondCertification.update({
          where: { id: existingCert.id },
          data: {
            certificateNumber: cleanCert,
            certificateIssuer: data.certificateIssuer,
            issueDate: data.certificateDate ? new Date(data.certificateDate) : existingCert.issueDate,
          },
        })
      } else {
        await prisma.diamondCertification.create({
          data: {
            companyId,
            branchId: existing.branchId,
            diamondId: id,
            certificateNumber: cleanCert,
            certificateIssuer: data.certificateIssuer,
            issueDate: data.certificateDate ? new Date(data.certificateDate) : new Date(),
            certifiedCarat: existing.carat,
            certifiedColor: existing.color,
            certifiedClarity: existing.clarity,
            certifiedCut: existing.cut,
          },
        })
      }
    }

    return prisma.diamondMaster.update({
      where: { id },
      data: {
        ...(data.costPrice !== undefined ? { costPrice: new Prisma.Decimal(data.costPrice) } : {}),
        ...(data.sellingPrice !== undefined ? { sellingPrice: new Prisma.Decimal(data.sellingPrice) } : {}),
        ...(data.status ? { status: data.status } : {}),
        ...(cleanCert !== undefined ? { certificateNumber: cleanCert } : {}),
        ...(data.certificateIssuer !== undefined ? { certificateIssuer: data.certificateIssuer } : {}),
        ...(data.certificateDate !== undefined
          ? { certificateDate: data.certificateDate ? new Date(data.certificateDate) : null }
          : {}),
      },
    })
  }

  // 23. calculateStonePricing
  calculateStonePricing(params: StonePricingParams): StonePricingResult {
    let effectiveRate = params.ratePerCarat

    // If ratePerCarat is not explicitly provided, estimate from 4C specs
    if (!effectiveRate || effectiveRate <= 0) {
      const colorUpper = (params.color || 'G').toUpperCase()
      const clarityUpper = (params.clarity || 'VS1').toUpperCase()
      const cutUpper = (params.cut || 'VERY_GOOD').toUpperCase()
      const isLabGrown = params.diamondType === 'LAB_GROWN'
      const caratNum = Number(params.carat || 1)

      // Base rate for 1.0ct Round Brilliant
      let basePerCarat = 180000 // default G-H
      if (['D', 'E', 'F'].some((c) => colorUpper.includes(c))) basePerCarat = 250000
      else if (['G', 'H'].some((c) => colorUpper.includes(c))) basePerCarat = 180000
      else if (['I', 'J'].some((c) => colorUpper.includes(c))) basePerCarat = 120000
      else basePerCarat = 80000 // K-M

      // Clarity multiplier
      let clarityMultiplier = 1.0
      if (['FL', 'IF', 'VVS1', 'VVS2'].some((cl) => clarityUpper.includes(cl))) clarityMultiplier = 1.3
      else if (['VS1', 'VS2'].some((cl) => clarityUpper.includes(cl))) clarityMultiplier = 1.0
      else if (['SI1', 'SI2'].some((cl) => clarityUpper.includes(cl))) clarityMultiplier = 0.75
      else clarityMultiplier = 0.5 // I1-I3

      // Carat weight tier factor
      let sizeFactor = 1.0
      if (caratNum < 0.3) sizeFactor = 0.35
      else if (caratNum < 0.5) sizeFactor = 0.60
      else if (caratNum < 1.0) sizeFactor = 0.85
      else if (caratNum < 1.5) sizeFactor = 1.00
      else if (caratNum < 2.0) sizeFactor = 1.40
      else sizeFactor = 1.85

      // Cut multiplier
      let cutMultiplier = 1.0
      if (cutUpper.includes('EXCELLENT')) cutMultiplier = 1.05
      else if (cutUpper.includes('GOOD')) cutMultiplier = 0.92
      else if (cutUpper.includes('FAIR')) cutMultiplier = 0.85

      // Lab-grown discount (~75% less)
      const labFactor = isLabGrown ? 0.25 : 1.0

      // Certification premium
      const certUpper = (params.certificateIssuer || '').toUpperCase()
      const certMultiplier = ['GIA', 'IGI', 'HRD'].some((ci) => certUpper.includes(ci)) ? 1.05 : 1.0

      effectiveRate = Math.round(basePerCarat * clarityMultiplier * sizeFactor * cutMultiplier * labFactor * certMultiplier)
    }

    const carat = new Prisma.Decimal(params.carat)
    const rate = new Prisma.Decimal(effectiveRate)
    const baseValue = carat.mul(rate)
    const markupAmt = params.markupPercent ? baseValue.mul(params.markupPercent).div(100) : new Prisma.Decimal(0)
    const preGst = baseValue.add(markupAmt)
    const taxAmt = params.taxRate ? preGst.mul(params.taxRate).div(100) : new Prisma.Decimal(0)
    const total = preGst.add(taxAmt)
    return {
      ratePerCarat: rate.toNumber(),
      baseValue: baseValue.toNumber(),
      markupAmount: markupAmt.toNumber(),
      preGstValue: preGst.toNumber(),
      taxAmount: taxAmt.toNumber(),
      totalValue: total.toNumber(),
    }
  }
}

export const stonesRepository = new StonesRepository()
