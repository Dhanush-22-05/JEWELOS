import { randomUUID } from 'node:crypto'
import { prisma } from '../lib/prisma'
import { Prisma } from '@prisma/client'
import { reserveItemCode, normalizeItemCodeType } from '../inventory/item-code'
import { generateSequenceCode } from '../common/utils/sequence'
import { calculatePurchaseGst, isInterStateTransaction, roundCurrency } from './gst-calculation.service'
import { calculateFineWeight } from '../inventory/inventory.repository'
import { BadRequestError, NotFoundError } from '../common/errors/app-error'
import { accountingEngine } from '../accounting/accounting-engine.service'
import {
  createOperationalStockFromPurchaseItem,
  decrementSingleInventoryItemForReturn,
  resolveInStockPiecesForReturn,
  resolvePurchaseStockClassification,
} from './purchase-operational-stock.helper'

function safeItemCodeType(itemType?: string | null): string {
  try {
    return normalizeItemCodeType(itemType || 'JEWELLERY')
  } catch {
    return 'JEWELLERY'
  }
}
import type {
  CreatePurchaseRequestDto,
  CreatePurchaseOrderDto,
  UpdatePurchaseOrderDto,
  CancelPurchaseOrderDto,
  ApprovePurchaseOrderDto,
  CreateGoodsReceiptDto,
  CreatePurchaseInvoiceDto,
  CreateSupplierPaymentDto,
  CreatePurchaseReturnDto,
  UpdatePurchaseReturnDto,
  ApprovePurchaseReturnDto,
  RejectPurchaseReturnDto,
  CancelPurchaseReturnDto,
  PostPurchaseReturnDto,
  AdjustReturnCreditDto,
  RefundReturnCreditDto,
} from './purchases.types'

const CANONICAL_SUPPLIERS_BACKEND = [
  { id: 's-stc', name: 'State Trading Corporation (STC)', phone: '+91 11 2331 3000', supplierType: 'BULLION_DEALER', gstin: '07AAACS1234F1Z1', city: 'New Delhi' },
  { id: 's-1', name: 'Manoj Jewellers Ltd', phone: '+91 98765 11111', supplierType: 'MANUFACTURER', gstin: '27AABCM5678G1Z2', city: 'Mumbai' },
  { id: 's-2', name: 'Kundan House', phone: '+91 98765 22222', supplierType: 'MANUFACTURER', gstin: '08AAACK9012H1Z3', city: 'Jaipur' },
  { id: 's-3', name: 'Zaveri & Co.', phone: '+91 98765 33333', supplierType: 'BULLION_DEALER', gstin: '24AABCZ3456I1Z4', city: 'Ahmedabad' },
  { id: 's-4', name: 'MMTC-PAMP India Ltd', phone: '+91 124 496 7777', supplierType: 'BULLION_DEALER', gstin: '06AAACM7890J1Z5', city: 'Gurugram' },
  { id: 's-5', name: 'Diamond & Gems Co', phone: '+91 22 2654 8888', supplierType: 'DIAMOND_MERCHANT', gstin: '27AABCD4321K1Z6', city: 'Surat' },
  { id: 's-6', name: 'Gold Consortium India', phone: '+91 44 2829 4444', supplierType: 'BULLION_DEALER', gstin: '33AABCG8765L1Z7', city: 'Chennai' },
  { id: 's-7', name: 'Shree Ram Findings & Castings', phone: '+91 22 2341 9999', supplierType: 'WHOLESALER', gstin: '27AABCS6543M1Z8', city: 'Mumbai' },
  { id: 's-8', name: 'Apex Bullion Suppliers', phone: '+91 98765 43210', supplierType: 'BULLION_DEALER', gstin: '27AABCA2198N1Z9', city: 'Mumbai' },
  { id: 's-9', name: 'Kundana Bullion Refinery', phone: '+91 80 2222 5555', supplierType: 'BULLION_DEALER', gstin: '29AAACK3210P1Z0', city: 'Bengaluru' },
]

async function resolveOrCreateSupplier(
  client: any,
  supplierId: string,
  companyId: string,
  branchId?: string | null
): Promise<string> {
  if (!supplierId) return supplierId
  try {
    const existing = await client.supplier.findUnique({ where: { id: supplierId } })
    if (existing) return existing.id

    const matched = CANONICAL_SUPPLIERS_BACKEND.find(s => s.id === supplierId)
    const nameToSearch = matched?.name || supplierId
    const existingByName = await client.supplier.findFirst({
      where: { name: { equals: nameToSearch, mode: 'insensitive' } },
    })
    if (existingByName) return existingByName.id

    const created = await client.supplier.create({
      data: {
        name: matched?.name || (supplierId.startsWith('s-') ? `Supplier ${supplierId}` : supplierId),
        phone: matched?.phone || '+91 98765 00000',
        supplierType: matched?.supplierType || 'WHOLESALER',
        gstin: matched?.gstin || null,
        city: matched?.city || 'Mumbai',
        status: 'ACTIVE',
        companyId,
        branchId: branchId ?? null,
      },
    })
    return created.id
  } catch {
    return supplierId
  }
}

async function writePurchaseAuditLog(
  tx: any,
  entry: {
    companyId: string
    branchId?: string | null
    entityType: string
    entityId: string
    action: string
    performedByUserId: string
    details?: Record<string, any> | null
  }
): Promise<void> {
  if (!tx.purchaseAuditLog?.create || !entry.companyId) return
  await tx.purchaseAuditLog.create({
    data: {
      companyId: entry.companyId,
      branchId: entry.branchId ?? null,
      entityType: entry.entityType,
      entityId: entry.entityId,
      action: entry.action,
      performedByUserId: entry.performedByUserId || 'SYSTEM',
      details: entry.details ?? undefined,
    },
  })
}

async function appendSupplierLedgerEntry(
  tx: any,
  params: {
    companyId: string
    branchId?: string | null
    supplierId: string
    transactionType: string
    referenceType: string
    referenceId: string
    debitAmount: number
    creditAmount: number
    transactionDate?: Date
    notes: string
  }
) {
  const lastLedger = await tx.supplierLedger.findFirst({
    where: {
      supplierId: params.supplierId,
      ...(params.companyId ? { companyId: params.companyId } : {}),
    },
    orderBy: [{ transactionDate: 'desc' }, { createdAt: 'desc' }],
  })
  const prevBalance = lastLedger ? Number(lastLedger.balanceAmount) : 0
  const newBalance = roundCurrency(prevBalance + params.creditAmount - params.debitAmount)

  const txnNum = await generateSequenceCode(
    tx,
    params.companyId,
    'SLG',
    6,
    async (code) => Boolean(await (tx.supplierLedger as any)?.findUnique?.({ where: { transactionNumber: code }, select: { id: true } }))
  )

  return tx.supplierLedger.create({
    data: {
      transactionNumber: txnNum,
      companyId: params.companyId,
      branchId: params.branchId ?? null,
      supplierId: params.supplierId,
      transactionType: params.transactionType,
      referenceType: params.referenceType,
      referenceId: params.referenceId,
      transactionDate: params.transactionDate ?? new Date(),
      debitAmount: roundCurrency(params.debitAmount),
      creditAmount: roundCurrency(params.creditAmount),
      balanceAmount: newBalance,
      notes: params.notes,
    },
  })
}

async function upsertStockBalanceDelta(
  tx: any,
  params: {
    companyId: string
    branchId?: string | null
    warehouseId: string
    locationId?: string | null
    productId: string
    qtyDelta: number
    grossDelta: number
    netDelta: number
    fineDelta: number
  }
) {
  const existingBal = await tx.stockBalance.findFirst({
    where: {
      warehouseId: params.warehouseId,
      locationId: params.locationId ?? null,
      productId: params.productId,
    },
  })

  if (existingBal) {
    return tx.stockBalance.update({
      where: { id: existingBal.id },
      data: {
        quantityOnHand: { increment: params.qtyDelta },
        quantityAvailable: { increment: params.qtyDelta },
        totalGrossWeight: { increment: params.grossDelta },
        totalNetWeight: { increment: params.netDelta },
        totalFineWeight: { increment: params.fineDelta },
        lastMovementAt: new Date(),
      },
    })
  }

  if (params.qtyDelta < 0) return null

  return tx.stockBalance.create({
    data: {
      companyId: params.companyId,
      branchId: params.branchId ?? null,
      warehouseId: params.warehouseId,
      locationId: params.locationId ?? null,
      productId: params.productId,
      quantityOnHand: params.qtyDelta,
      quantityAvailable: params.qtyDelta,
      totalGrossWeight: params.grossDelta,
      totalNetWeight: params.netDelta,
      totalFineWeight: params.fineDelta,
    },
  })
}

export function roundWeight(val: number): number {
  return Math.round((Number(val) + Number.EPSILON) * 10000) / 10000
}

export function enrichPoItemReceiptStats<T extends Record<string, any>>(item: T) {
  const orderedQuantity = Number(item.quantity) || 0
  const orderedGrossWeight = Number(item.grossWeight) || 0
  const grnItems = Array.isArray(item.grnItems) ? item.grnItems : null

  const alreadyReceivedQuantity = grnItems && grnItems.length > 0
    ? grnItems.reduce((sum: number, g: any) => sum + (Number(g.acceptedQuantity ?? g.receivedQuantity) || 0), 0)
    : (Number(item.receivedQuantity) || 0)

  const alreadyReceivedGrossWeight = grnItems && grnItems.length > 0
    ? grnItems.reduce((sum: number, g: any) => sum + (Number(g.receivedGrossWeight) || 0), 0)
    : (Number(item.receivedGrossWeight) || 0)

  const remainingQuantity = Math.max(0, roundWeight(orderedQuantity - alreadyReceivedQuantity))
  const remainingGrossWeight = Math.max(0, roundWeight(orderedGrossWeight - alreadyReceivedGrossWeight))

  return {
    ...item,
    orderedQuantity,
    orderedGrossWeight,
    alreadyReceivedQuantity,
    alreadyReceivedAcceptedQuantity: alreadyReceivedQuantity,
    alreadyReceivedGrossWeight,
    remainingQuantity,
    remainingGrossWeight,
  }
}

export class PurchasesRepository {
  // ─── Purchase Requests ──────────────────────────────────────────────────
  async createRequest(dto: CreatePurchaseRequestDto) {
    return prisma.$transaction(async (tx) => {
      let requestNumber = (dto as any).requestNumber?.trim()
      if (!requestNumber) {
        requestNumber = await generateSequenceCode(
          tx,
          dto.companyId,
          'PR',
          6,
          async (candidate) => Boolean(await tx.purchaseRequest?.findUnique?.({ where: { requestNumber: candidate }, select: { id: true } }))
        )
      }
      return tx.purchaseRequest.create({
        data: {
          requestNumber,
          companyId: dto.companyId,
          branchId: dto.branchId ?? null,
          requestedByUserId: dto.requestedByUserId,
          departmentId: dto.departmentId ?? null,
          status: 'SUBMITTED',
          priority: dto.priority || 'NORMAL',
          requiredByDate: dto.requiredByDate ? new Date(dto.requiredByDate) : null,
          notes: dto.notes ?? null,
          items: {
            create: dto.items.map(item => ({
              productId: item.productId ?? null,
              description: item.description,
              itemType: item.itemType || 'JEWELLERY',
              purity: item.purity ?? null,
              expectedGrossWeight: item.expectedGrossWeight || 0,
              expectedNetWeight: item.expectedNetWeight || 0,
              expectedFineWeight: item.expectedFineWeight || 0,
              quantity: item.quantity || 1,
              unit: item.unit || 'PIECE',
              estimatedRate: item.estimatedRate || 0,
              estimatedAmount: item.estimatedAmount || ((item.quantity || 1) * (item.estimatedRate || 0)),
            })),
          },
        },
        include: {
          items: true,
          company: { select: { id: true, name: true } },
          branch: { select: { id: true, name: true } },
        },
      })
    })
  }

  async findRequests(scope: Prisma.PurchaseRequestWhereInput) {
    return prisma.purchaseRequest.findMany({
      where: scope,
      include: {
        items: { include: { product: { select: { id: true, name: true, sku: true } } } },
        company: { select: { id: true, name: true } },
        branch: { select: { id: true, name: true } },
      },
      orderBy: { createdAt: 'desc' },
    })
  }

  async findRequestById(id: string, scope: Prisma.PurchaseRequestWhereInput = {}) {
    return prisma.purchaseRequest.findFirst({
      where: { id, ...scope },
      include: {
        items: { include: { product: { select: { id: true, name: true, sku: true } } } },
        company: { select: { id: true, name: true } },
        branch: { select: { id: true, name: true } },
      },
    })
  }

  // ─── Purchase Orders ────────────────────────────────────────────────────
  async createOrder(dto: CreatePurchaseOrderDto, requestedByUserId: string) {
    return prisma.$transaction(async (tx) => {
      let poNumber = (dto as any).poNumber?.trim()
      if (!poNumber) {
        poNumber = await generateSequenceCode(
          tx,
          dto.companyId,
          'PO',
          6,
          async (candidate) => Boolean(await tx.purchaseOrder?.findUnique?.({ where: { poNumber: candidate }, select: { id: true } }))
        )
      }

      const resolvedSupplierId = await resolveOrCreateSupplier(tx, dto.supplierId, dto.companyId, dto.branchId)
      const supplier = await tx.supplier.findUnique({ where: { id: resolvedSupplierId } })
      const isInterState = isInterStateTransaction(supplier, null, dto.isInterState)

      const gstSummary = calculatePurchaseGst({
        items: dto.items.map(item => ({
          description: item.description,
          hsnCode: item.hsnCode || '7113',
          quantity: item.quantity || 1,
          unitRate: item.unitRate || 0,
          grossWeight: item.grossWeight || 0,
          netWeight: item.netWeight || 0,
          fineWeight: item.fineWeight || 0,
          discountAmount: item.discountAmount || 0,
          taxRate: item.taxRate !== undefined ? item.taxRate : (dto.taxRate !== undefined ? dto.taxRate : 3.0),
        })),
        isInterState,
      })

      let totalGrossWeight = 0
      let totalNetWeight = 0
      let totalFineWeight = 0

      const itemsData = dto.items.map((item, idx) => {
        const calculated = gstSummary.items[idx]!
        const gross = item.grossWeight || 0
        const net = item.netWeight || 0
        const fine = item.fineWeight || 0

        totalGrossWeight = roundCurrency(totalGrossWeight + gross)
        totalNetWeight = roundCurrency(totalNetWeight + net)
        totalFineWeight = roundCurrency(totalFineWeight + fine)

        return {
          productId: item.productId ?? null,
          sku: item.sku ?? null,
          description: item.description,
          itemType: item.itemType || 'JEWELLERY',
          metalType: item.metalType ?? null,
          purity: item.purity ?? null,
          grossWeight: gross,
          netWeight: net,
          fineWeight: fine,
          stoneWeight: item.stoneWeight || 0,
          quantity: calculated.quantity,
          unit: item.unit || 'PIECE',
          unitRate: calculated.unitPrice,
          metalRate: item.metalRate || 0,
          makingCharge: item.makingCharge || 0,
          wastagePercent: item.wastagePercent || 0,
          diamondCarat: item.diamondCarat || 0,
          diamondRate: item.diamondRate || 0,
          hsnCode: calculated.hsnCode,
          taxRate: calculated.taxRate,
          discountAmount: calculated.discountAmount,
          taxableAmount: calculated.taxableAmount,
          taxAmount: calculated.totalTaxAmount,
          totalAmount: calculated.totalAmount,
        }
      })

      const initialStatus = dto.saveAsDraft || dto.status === 'DRAFT' ? 'DRAFT' : 'PENDING_APPROVAL'

      const order = await tx.purchaseOrder.create({
        data: {
          poNumber,
          companyId: dto.companyId,
          branchId: dto.branchId ?? null,
          supplierId: resolvedSupplierId,
          purchaseRequestId: dto.purchaseRequestId ?? null,
          expectedDeliveryDate: dto.expectedDeliveryDate ? new Date(dto.expectedDeliveryDate) : null,
          status: initialStatus,
          workflow: dto.workflow || 'PO_GRN_INVOICE',
          targetWarehouseId: dto.targetWarehouseId ?? null,
          requestedByUserId,
          ...(initialStatus === 'PENDING_APPROVAL'
            ? { submittedAt: new Date(), submittedByUserId: requestedByUserId }
            : {}),
          paymentTerms: dto.paymentTerms ?? null,
          deliveryTerms: dto.deliveryTerms ?? null,
          totalGrossWeight,
          totalNetWeight,
          totalFineWeight,
          subtotalAmount: gstSummary.subtotalAmount,
          discountAmount: gstSummary.discountAmount,
          taxableAmount: gstSummary.taxableAmount,
          cgstAmount: gstSummary.cgstAmount,
          sgstAmount: gstSummary.sgstAmount,
          igstAmount: gstSummary.igstAmount,
          totalTaxAmount: gstSummary.totalTaxAmount,
          totalAmount: gstSummary.totalAmount,
          notes: dto.notes ?? null,
          items: { create: itemsData },
        },
        include: {
          items: { include: { product: { select: { id: true, name: true, sku: true } } } },
          supplier: { select: { id: true, name: true, phone: true } },
          company: { select: { id: true, name: true } },
          branch: { select: { id: true, name: true } },
        },
      })

      await writePurchaseAuditLog(tx, {
        companyId: dto.companyId,
        branchId: dto.branchId ?? null,
        entityType: 'PURCHASE_ORDER',
        entityId: order.id,
        action: 'CREATE',
        performedByUserId: requestedByUserId,
        details: { poNumber: order.poNumber, status: order.status, totalAmount: Number(order.totalAmount) },
      })

      return order
    })
  }

  async findOrders(scope: Prisma.PurchaseOrderWhereInput) {
    const orders = await prisma.purchaseOrder.findMany({
      where: scope,
      include: {
        items: {
          include: {
            product: { select: { id: true, name: true, sku: true } },
            grnItems: {
              where: { goodsReceipt: { status: { not: 'CANCELLED' } } },
              select: { id: true, acceptedQuantity: true, receivedQuantity: true, receivedGrossWeight: true },
            },
          },
        },
        supplier: { select: { id: true, name: true, phone: true } },
        company: { select: { id: true, name: true } },
        branch: { select: { id: true, name: true } },
        goodsReceipts: { select: { id: true, grnNumber: true, status: true, receiptDate: true } },
        purchaseInvoices: { select: { id: true, invoiceNumber: true, status: true, totalAmount: true } },
      },
      orderBy: { createdAt: 'desc' },
    })
    return orders.map(order => ({
      ...order,
      items: (order.items || []).map(enrichPoItemReceiptStats),
    }))
  }

  async findOrderById(id: string, scope: Prisma.PurchaseOrderWhereInput = {}) {
    const order = await prisma.purchaseOrder.findFirst({
      where: {
        OR: [{ id }, { poNumber: id }],
        ...scope,
      },
      include: {
        items: {
          include: {
            product: { select: { id: true, name: true, sku: true } },
            grnItems: {
              where: { goodsReceipt: { status: { not: 'CANCELLED' } } },
              select: { id: true, acceptedQuantity: true, receivedQuantity: true, receivedGrossWeight: true },
            },
          },
        },
        supplier: { select: { id: true, name: true, phone: true, gstin: true } },
        company: { select: { id: true, name: true } },
        branch: { select: { id: true, name: true } },
        goodsReceipts: { select: { id: true, grnNumber: true, status: true, receiptDate: true } },
        purchaseInvoices: { select: { id: true, invoiceNumber: true, status: true, totalAmount: true } },
      },
    })
    if (!order) return null
    return {
      ...order,
      items: (order.items || []).map(enrichPoItemReceiptStats),
    }
  }

  async findOrderItems(orderId: string, scope: Prisma.PurchaseOrderWhereInput = {}) {
    const order = await this.findOrderById(orderId, scope)
    if (!order) return null
    return order.items
  }

  async updateOrder(id: string, dto: UpdatePurchaseOrderDto, updatedByUserId: string, scope: Prisma.PurchaseOrderWhereInput = {}) {
    return prisma.$transaction(async (tx) => {
      const existing = await tx.purchaseOrder.findFirst({
        where: {
          OR: [{ id }, { poNumber: id }],
          ...scope,
        },
        include: { items: true },
      })
      if (!existing) throw new NotFoundError(`Purchase order '${id}' was not found.`)

      if (!['DRAFT', 'PENDING_APPROVAL', 'REJECTED'].includes(existing.status)) {
        throw new BadRequestError(`Purchase order '${existing.poNumber}' cannot be edited while in '${existing.status}' status.`)
      }

      const resolvedSupplierId = dto.supplierId
        ? await resolveOrCreateSupplier(tx, dto.supplierId, existing.companyId, dto.branchId ?? existing.branchId)
        : existing.supplierId
      const supplier = await tx.supplier.findUnique({ where: { id: resolvedSupplierId } })
      const isInterState = isInterStateTransaction(supplier, null, dto.isInterState)

      const nextItemsSource = dto.items
      let headerUpdate: any = {
        supplierId: resolvedSupplierId,
        ...(dto.branchId !== undefined ? { branchId: dto.branchId || null } : {}),
        ...(dto.expectedDeliveryDate !== undefined
          ? { expectedDeliveryDate: dto.expectedDeliveryDate ? new Date(dto.expectedDeliveryDate) : null }
          : {}),
        ...(dto.paymentTerms !== undefined ? { paymentTerms: dto.paymentTerms ?? null } : {}),
        ...(dto.deliveryTerms !== undefined ? { deliveryTerms: dto.deliveryTerms ?? null } : {}),
        ...(dto.workflow !== undefined ? { workflow: dto.workflow } : {}),
        ...(dto.targetWarehouseId !== undefined ? { targetWarehouseId: dto.targetWarehouseId || null } : {}),
        ...(dto.notes !== undefined ? { notes: dto.notes ?? null } : {}),
      }

      if (nextItemsSource && nextItemsSource.length > 0) {
        const gstSummary = calculatePurchaseGst({
          items: nextItemsSource.map(item => ({
            description: item.description,
            hsnCode: item.hsnCode || '7113',
            quantity: item.quantity || 1,
            unitRate: item.unitRate || 0,
            grossWeight: item.grossWeight || 0,
            netWeight: item.netWeight || 0,
            fineWeight: item.fineWeight || 0,
            discountAmount: item.discountAmount || 0,
            taxRate: item.taxRate !== undefined ? item.taxRate : (dto.taxRate !== undefined ? dto.taxRate : 3.0),
          })),
          isInterState,
        })

        let totalGrossWeight = 0
        let totalNetWeight = 0
        let totalFineWeight = 0

        const itemsData = nextItemsSource.map((item, idx) => {
          const calculated = gstSummary.items[idx]!
          const gross = item.grossWeight || 0
          const net = item.netWeight || 0
          const fine = item.fineWeight || 0
          totalGrossWeight = roundCurrency(totalGrossWeight + gross)
          totalNetWeight = roundCurrency(totalNetWeight + net)
          totalFineWeight = roundCurrency(totalFineWeight + fine)

          return {
            productId: item.productId ?? null,
            sku: item.sku ?? null,
            description: item.description,
            itemType: item.itemType || 'JEWELLERY',
            metalType: item.metalType ?? null,
            purity: item.purity ?? null,
            grossWeight: gross,
            netWeight: net,
            fineWeight: fine,
            stoneWeight: item.stoneWeight || 0,
            quantity: calculated.quantity,
            unit: item.unit || 'PIECE',
            unitRate: calculated.unitPrice,
            metalRate: item.metalRate || 0,
            makingCharge: item.makingCharge || 0,
            wastagePercent: item.wastagePercent || 0,
            diamondCarat: item.diamondCarat || 0,
            diamondRate: item.diamondRate || 0,
            hsnCode: calculated.hsnCode,
            taxRate: calculated.taxRate,
            discountAmount: calculated.discountAmount,
            taxableAmount: calculated.taxableAmount,
            taxAmount: calculated.totalTaxAmount,
            totalAmount: calculated.totalAmount,
          }
        })

        await tx.purchaseOrderItem.deleteMany({ where: { purchaseOrderId: existing.id } })
        headerUpdate = {
          ...headerUpdate,
          totalGrossWeight,
          totalNetWeight,
          totalFineWeight,
          subtotalAmount: gstSummary.subtotalAmount,
          discountAmount: gstSummary.discountAmount,
          taxableAmount: gstSummary.taxableAmount,
          cgstAmount: gstSummary.cgstAmount,
          sgstAmount: gstSummary.sgstAmount,
          igstAmount: gstSummary.igstAmount,
          totalTaxAmount: gstSummary.totalTaxAmount,
          totalAmount: gstSummary.totalAmount,
          items: { create: itemsData },
        }
      }

      if (existing.status === 'REJECTED') {
        headerUpdate.status = 'DRAFT'
        headerUpdate.rejectionReason = null
      }

      const updated = await tx.purchaseOrder.update({
        where: { id: existing.id },
        data: headerUpdate,
        include: {
          items: { include: { product: { select: { id: true, name: true, sku: true } } } },
          supplier: { select: { id: true, name: true, phone: true } },
          company: { select: { id: true, name: true } },
          branch: { select: { id: true, name: true } },
        },
      })

      await writePurchaseAuditLog(tx, {
        companyId: existing.companyId,
        branchId: updated.branchId,
        entityType: 'PURCHASE_ORDER',
        entityId: existing.id,
        action: 'UPDATE',
        performedByUserId: updatedByUserId,
        details: { poNumber: updated.poNumber, totalAmount: Number(updated.totalAmount) },
      })

      return updated
    })
  }

  async submitOrder(id: string, submittedByUserId: string, scope: Prisma.PurchaseOrderWhereInput = {}) {
    return prisma.$transaction(async (tx) => {
      const existing = await tx.purchaseOrder.findFirst({
        where: {
          OR: [{ id }, { poNumber: id }],
          ...scope,
        },
      })
      if (!existing) throw new NotFoundError(`Purchase order '${id}' was not found.`)
      if (existing.status !== 'DRAFT' && existing.status !== 'REJECTED') {
        throw new BadRequestError(`Only DRAFT or REJECTED purchase orders can be submitted for approval (current status: ${existing.status}).`)
      }

      const updated = await tx.purchaseOrder.update({
        where: { id: existing.id },
        data: {
          status: 'PENDING_APPROVAL',
          submittedAt: new Date(),
          submittedByUserId,
          rejectionReason: null,
        },
        include: {
          items: true,
          supplier: { select: { id: true, name: true, phone: true } },
          branch: { select: { id: true, name: true } },
        },
      })

      await writePurchaseAuditLog(tx, {
        companyId: existing.companyId,
        branchId: existing.branchId,
        entityType: 'PURCHASE_ORDER',
        entityId: existing.id,
        action: 'SUBMIT',
        performedByUserId: submittedByUserId,
        details: { poNumber: existing.poNumber },
      })

      return updated
    })
  }

  async approveOrder(id: string, dto: ApprovePurchaseOrderDto, scope: Prisma.PurchaseOrderWhereInput = {}) {
    const existing = await this.findOrderById(id, scope)
    if (!existing) throw new Error('ORDER_NOT_FOUND')

    if (existing.status !== 'PENDING_APPROVAL' && existing.status !== 'DRAFT') {
      throw new Error(`INVALID_ORDER_STATUS: Order is in status '${existing.status}'`)
    }

    const newStatus = dto.approved ? 'APPROVED' : 'REJECTED'

    return prisma.$transaction(async (tx) => {
      const updated = await tx.purchaseOrder.update({
        where: { id: existing.id },
        data: {
          status: newStatus,
          approvedByUserId: dto.approvedByUserId,
          approvedAt: new Date(),
          rejectionReason: dto.approved ? null : (dto.rejectionReason ?? null),
        },
        include: {
          items: true,
          supplier: { select: { id: true, name: true } },
        },
      })

      await writePurchaseAuditLog(tx, {
        companyId: existing.companyId,
        branchId: existing.branchId,
        entityType: 'PURCHASE_ORDER',
        entityId: existing.id,
        action: dto.approved ? 'APPROVE' : 'REJECT',
        performedByUserId: dto.approvedByUserId,
        details: { poNumber: existing.poNumber, rejectionReason: dto.rejectionReason ?? null },
      })

      return updated
    })
  }

  async cancelOrder(id: string, dto: CancelPurchaseOrderDto, scope: Prisma.PurchaseOrderWhereInput = {}) {
    return prisma.$transaction(async (tx) => {
      const existing = await tx.purchaseOrder.findFirst({
        where: {
          OR: [{ id }, { poNumber: id }],
          ...scope,
        },
        include: {
          goodsReceipts: { where: { status: { not: 'CANCELLED' } }, select: { id: true, grnNumber: true } },
          purchaseInvoices: { where: { status: { not: 'CANCELLED' } }, select: { id: true, invoiceNumber: true } },
        },
      })
      if (!existing) throw new NotFoundError(`Purchase order '${id}' was not found.`)

      if (existing.status === 'CANCELLED') {
        throw new BadRequestError(`Purchase order '${existing.poNumber}' is already cancelled.`)
      }
      if (['PARTIALLY_RECEIVED', 'RECEIVED', 'COMPLETED'].includes(existing.status) || existing.goodsReceipts.length > 0 || existing.purchaseInvoices.length > 0) {
        throw new BadRequestError(`Purchase order '${existing.poNumber}' cannot be cancelled after goods receipt or invoicing has started.`)
      }

      await tx.purchaseOrderItem.updateMany({
        where: { purchaseOrderId: existing.id },
        data: { status: 'CANCELLED' },
      })

      const updated = await tx.purchaseOrder.update({
        where: { id: existing.id },
        data: {
          status: 'CANCELLED',
          cancelledAt: new Date(),
          cancelledByUserId: dto.cancelledByUserId,
          cancellationReason: dto.reason,
        },
        include: {
          items: true,
          supplier: { select: { id: true, name: true } },
        },
      })

      await writePurchaseAuditLog(tx, {
        companyId: existing.companyId,
        branchId: existing.branchId,
        entityType: 'PURCHASE_ORDER',
        entityId: existing.id,
        action: 'CANCEL',
        performedByUserId: dto.cancelledByUserId,
        details: { poNumber: existing.poNumber, reason: dto.reason },
      })

      return updated
    })
  }

  // ─── Goods Receipt Note (GRN) + Transactional Inventory Receipt ────────
  async createGoodsReceipt(dto: CreateGoodsReceiptDto, receivedByUserId: string) {
    return prisma.$transaction(async (tx) => {
      let grnNumber = (dto as any).grnNumber?.trim()
      if (!grnNumber) {
        grnNumber = await generateSequenceCode(
          tx,
          dto.companyId,
          'GRN',
          6,
          async (candidate) => Boolean(await tx.goodsReceipt.findUnique({ where: { grnNumber: candidate }, select: { id: true } }))
        )
      }

      const resolvedSupplierId = await resolveOrCreateSupplier(tx, dto.supplierId, dto.companyId, dto.branchId)

      // Validate linked Purchase Order if provided (must be approved/open and match supplier)
      let linkedPo: any = null
      const poItemAcceptedQtyMap = new Map<string, number>()
      const poItemReceivedGrossMap = new Map<string, number>()
      if (dto.purchaseOrderId) {
        linkedPo = await tx.purchaseOrder.findFirst({
          where: {
            OR: [
              { id: dto.purchaseOrderId },
              { poNumber: dto.purchaseOrderId },
            ],
            companyId: dto.companyId,
          },
          include: {
            items: {
              include: {
                grnItems: {
                  where: { goodsReceipt: { status: { not: 'CANCELLED' } } },
                  select: { acceptedQuantity: true, receivedQuantity: true, receivedGrossWeight: true },
                },
              },
            },
          },
        })
        if (!linkedPo) {
          throw new NotFoundError(`Linked Purchase Order '${dto.purchaseOrderId}' not found.`)
        }
        if (linkedPo.supplierId !== resolvedSupplierId) {
          throw new BadRequestError('GRN supplier must match the linked Purchase Order supplier.')
        }
        const allowedPoStatuses = dto.allowOverReceipt
          ? ['APPROVED', 'ORDERED', 'PARTIALLY_RECEIVED', 'RECEIVED']
          : ['APPROVED', 'ORDERED', 'PARTIALLY_RECEIVED']
        if (!allowedPoStatuses.includes(linkedPo.status)) {
          throw new BadRequestError(`Purchase Order '${linkedPo.poNumber}' cannot receive goods in '${linkedPo.status}' status. Approve the order first.`)
        }
        for (const pi of linkedPo.items || []) {
          const stats = enrichPoItemReceiptStats(pi)
          poItemAcceptedQtyMap.set(pi.id, stats.alreadyReceivedQuantity)
          poItemReceivedGrossMap.set(pi.id, stats.alreadyReceivedGrossWeight)
        }
      }

      // Duplicate chalan check per supplier
      if (dto.chalanNumber?.trim()) {
        const existingGrn = await tx.goodsReceipt.findFirst({
          where: {
            companyId: dto.companyId,
            supplierId: resolvedSupplierId,
            chalanNumber: dto.chalanNumber.trim(),
          },
        })
        if (existingGrn) {
          throw new BadRequestError(`Duplicate GRN: Chalan '${dto.chalanNumber.trim()}' has already been posted for this supplier (GRN #${existingGrn.grnNumber}).`)
        }
      }

      const grn = await tx.goodsReceipt.create({
        data: {
          grnNumber,
          companyId: dto.companyId,
          branchId: dto.branchId ?? null,
          warehouseId: dto.warehouseId,
          supplierId: resolvedSupplierId,
          purchaseOrderId: linkedPo ? linkedPo.id : (dto.purchaseOrderId ?? null),
          receiptDate: dto.receiptDate ? new Date(dto.receiptDate) : new Date(),
          chalanNumber: dto.chalanNumber ?? null,
          chalanDate: dto.chalanDate ? new Date(dto.chalanDate) : null,
          status: 'POSTED',
          receivedByUserId,
          inspectedByUserId: dto.inspectorName ? receivedByUserId : null,
          inspectorName: dto.inspectorName ?? null,
          verificationNotes: dto.verificationNotes ?? null,
          remarks: dto.remarks ?? null,
        },
      })

      const grnItemsCreated = []

      for (const itemDto of dto.items) {
        const receivedQty = Number(itemDto.receivedQuantity) || 0
        const rejectionQty = Number(itemDto.rejectionQuantity) || 0
        const damagedQty = Number(itemDto.damagedQuantity) || 0
        if (rejectionQty + damagedQty > receivedQty + 0.0001) {
          throw new BadRequestError(`Rejected (${rejectionQty}) + damaged (${damagedQty}) quantity cannot exceed received quantity (${receivedQty}) for '${itemDto.name}'.`)
        }
        const acceptedQty = itemDto.acceptedQuantity !== undefined
          ? Number(itemDto.acceptedQuantity)
          : Math.max(0, receivedQty - rejectionQty - damagedQty)

        const rawFineWeight = Number(itemDto.receivedFineWeight) || 0
        const netWeight = Number(itemDto.receivedNetWeight) || Number(itemDto.receivedGrossWeight) || 0
        const grossWeight = Number(itemDto.receivedGrossWeight) || 0
        const calculatedFineWeight = rawFineWeight > 0 ? roundWeight(rawFineWeight) : calculateFineWeight(netWeight, itemDto.purity)

        if (linkedPo && (linkedPo.items || []).length > 0 && !itemDto.poItemId && !dto.allowOverReceipt) {
          throw new BadRequestError(`Each item on a PO-linked GRN must reference a valid Purchase Order item ('${itemDto.name}').`)
        }
        if (linkedPo && itemDto.poItemId) {
          const matchedPoItem = (linkedPo.items || []).find((i: any) => i.id === itemDto.poItemId)
          if (!matchedPoItem) {
            throw new BadRequestError(`PO item '${itemDto.poItemId}' does not belong to Purchase Order '${linkedPo.poNumber}'.`)
          }
          const alreadyAccepted = poItemAcceptedQtyMap.get(itemDto.poItemId) ?? Number(matchedPoItem.receivedQuantity)
          const remainingQty = Math.max(0, roundWeight(Number(matchedPoItem.quantity) - alreadyAccepted))
          if (receivedQty > remainingQty + 0.0001 && !dto.allowOverReceipt) {
            throw new BadRequestError(
              `Received quantity (${receivedQty}) exceeds remaining PO quantity (${remainingQty}) for '${itemDto.name}'. Over-receipt requires explicit authorization.`
            )
          }
          const orderedGrossWeight = Number(matchedPoItem.grossWeight) || 0
          if (orderedGrossWeight > 0) {
            const alreadyReceivedGross = poItemReceivedGrossMap.get(itemDto.poItemId) ?? Number(matchedPoItem.receivedGrossWeight || 0)
            const remainingGrossWeight = Math.max(0, roundWeight(orderedGrossWeight - alreadyReceivedGross))
            if (grossWeight > remainingGrossWeight + 0.0001 && !dto.allowOverReceipt) {
              throw new BadRequestError(
                `Received gross weight (${grossWeight}g) exceeds remaining PO gross weight (${remainingGrossWeight}g) for '${itemDto.name}'. Over-receipt requires explicit authorization.`
              )
            }
            poItemReceivedGrossMap.set(itemDto.poItemId, roundWeight(alreadyReceivedGross + grossWeight))
          }
          poItemAcceptedQtyMap.set(itemDto.poItemId, roundWeight(alreadyAccepted + acceptedQty))
        }

        const entropy = randomUUID().slice(0, 8).toUpperCase()
        let itemCode = `ITEM-GRN-${Date.now().toString(36).toUpperCase()}-${entropy}`
        if (dto.companyId) {
          const normalizedType = safeItemCodeType(itemDto.itemType)
          const reserved = await reserveItemCode(tx, dto.companyId, normalizedType)
          itemCode = reserved.itemCode
        }
        const barcode = itemDto.barcode?.trim() || `${itemCode}-${entropy}`
        const sku = itemDto.sku?.trim() || `${itemCode}-${entropy}`
        const totalCost = roundCurrency((itemDto.receivedQuantity || 1) * (itemDto.unitCost || 0))

        let createdInventoryItem: any = null
        let operationalGrnResult: any = null

        // 1. If accepted items exist, create available inventory item
        if (acceptedQty > 0) {
          const acceptedRatio = receivedQty > 0 ? acceptedQty / receivedQty : 1
          const acceptedGross = roundWeight(grossWeight * acceptedRatio)
          const acceptedNet = roundWeight(netWeight * acceptedRatio)
          const acceptedFine = roundWeight(calculatedFineWeight * acceptedRatio)

          const grnClassification = resolvePurchaseStockClassification({
            itemType: itemDto.itemType,
            metalType: itemDto.metalType,
            stockCategory: itemDto.stockCategory,
            productType: itemDto.productType,
            purity: itemDto.purity,
            description: itemDto.name,
            diamondCarat: itemDto.diamondCarat,
          })
          const useOperationalGrnRoute =
            !itemDto.productId ||
            grnClassification.isExplicitOperational ||
            Boolean(itemDto.stockCategory) ||
            Boolean(itemDto.metalType) ||
            (Boolean(itemDto.itemType) && itemDto.itemType?.toUpperCase() !== 'JEWELLERY')

          if (useOperationalGrnRoute) {
            const acceptedTaxable = roundCurrency(acceptedQty * (itemDto.unitCost || 0))
            const grnSupplier = await tx.supplier.findUnique({ where: { id: resolvedSupplierId }, select: { name: true } })
            operationalGrnResult = await createOperationalStockFromPurchaseItem(tx, {
              companyId: dto.companyId,
              branchId: dto.branchId ?? null,
              warehouseId: dto.warehouseId,
              locationId: itemDto.warehouseLocationId ?? null,
              supplierId: resolvedSupplierId,
              supplierName: grnSupplier?.name || null,
              purchaseInvoiceNo: grnNumber,
              purchaseDate: dto.receiptDate ? new Date(dto.receiptDate) : new Date(),
              userId: receivedByUserId,
              quantity: acceptedQty,
              grossWeight: acceptedGross,
              netWeight: acceptedNet,
              fineWeight: acceptedFine,
              stoneWeight: Number(itemDto.receivedStoneWeight) || 0,
              unitCost: itemDto.unitCost || 0,
              taxRate: 3,
              taxAmount: 0,
              taxableAmount: acceptedTaxable,
              totalAmount: acceptedTaxable,
              item: {
                productId: itemDto.productId ?? null,
                name: itemDto.name,
                unit: itemDto.unit,
                itemType: itemDto.itemType,
                metalType: itemDto.metalType,
                stockCategory: itemDto.stockCategory,
                productType: itemDto.productType,
                purity: itemDto.purity,
                huid: itemDto.huid,
                diamondCarat: itemDto.diamondCarat,
                diamondStoneCount: itemDto.diamondStoneCount,
                diamondQuality: itemDto.diamondQuality,
                diamondType: itemDto.diamondType,
                shape: itemDto.shape,
                cut: itemDto.cut,
                color: itemDto.color,
                clarity: itemDto.clarity,
                lotNumber: itemDto.lotNumber,
                certificateNumber: itemDto.certificateNumber,
                certificateIssuer: itemDto.certificateIssuer,
                certificateDate: itemDto.certificateDate,
                makingCharge: itemDto.makingCharge,
                wastagePercent: itemDto.wastagePercent,
                sellingPrice: itemDto.sellingPrice,
              },
            })
            if (operationalGrnResult.inventoryItemId) {
              createdInventoryItem = await tx.inventoryItem.findUnique({
                where: { id: operationalGrnResult.inventoryItemId },
              })
            }
          } else {
            createdInventoryItem = await tx.inventoryItem.create({
              data: {
                sku,
                barcode,
                itemCode,
                name: itemDto.name,
                itemType: itemDto.itemType || 'JEWELLERY',
                productId: itemDto.productId ?? null,
                companyId: dto.companyId,
                branchId: dto.branchId ?? null,
                warehouseId: dto.warehouseId,
                locationId: itemDto.warehouseLocationId ?? null,
                purity: itemDto.purity ?? null,
                grossWeight: acceptedGross,
                netWeight: acceptedNet,
                fineWeight: acceptedFine,
                stoneWeight: Number(itemDto.receivedStoneWeight) || 0,
                quantity: acceptedQty,
                unit: itemDto.unit || 'PIECE',
                costPrice: itemDto.unitCost || 0,
                sellingPrice: (itemDto.unitCost || 0) * 1.25,
                status: 'IN_STOCK',
              },
            })

            // Create Immutable InventoryLedger Entry for Accepted Stock
            const movementNumber = await generateSequenceCode(tx, dto.companyId, 'MOV', 6, async (code) => !!(await tx.inventoryLedger.findUnique({ where: { movementNumber: code } })))
            await tx.inventoryLedger.create({
              data: {
                movementNumber,
                companyId: dto.companyId,
                branchId: dto.branchId ?? null,
                destWarehouseId: dto.warehouseId,
                destLocationId: itemDto.warehouseLocationId ?? null,
                inventoryItemId: createdInventoryItem.id,
                productId: itemDto.productId ?? null,
                quantity: acceptedQty,
                unit: itemDto.unit || 'PIECE',
                grossWeight: acceptedGross,
                netWeight: acceptedNet,
                fineWeight: acceptedFine,
                movementType: 'PURCHASE_RECEIPT',
                referenceType: 'GOODS_RECEIPT',
                referenceId: grn.id,
                performedByUserId: receivedByUserId,
                reason: 'Purchase Goods Receipt Intake',
              },
            })

            // Update StockBalance only for accepted goods
            if (itemDto.productId) {
              await upsertStockBalanceDelta(tx, {
                companyId: dto.companyId,
                branchId: dto.branchId ?? null,
                warehouseId: dto.warehouseId,
                locationId: itemDto.warehouseLocationId ?? null,
                productId: itemDto.productId,
                qtyDelta: acceptedQty,
                grossDelta: acceptedGross,
                netDelta: acceptedNet,
                fineDelta: acceptedFine,
              })
            }
          }
        }

        // If rejection exists, create segregated REJECTED record (does not increase available stock)
        let rejectedInventoryItem: any = null
        if (rejectionQty > 0) {
          const rejectedRatio = receivedQty > 0 ? rejectionQty / receivedQty : 1
          const rejectedGross = roundWeight(grossWeight * rejectedRatio)
          const rejectedNet = roundWeight(netWeight * rejectedRatio)
          const rejectedFine = roundWeight(calculatedFineWeight * rejectedRatio)

          rejectedInventoryItem = await tx.inventoryItem.create({
            data: {
              sku: `${sku}-REJ`,
              barcode: `${barcode}-REJ`,
              itemCode: `${itemCode}-REJ`,
              name: `[REJECTED] ${itemDto.name}`,
              itemType: itemDto.itemType || 'JEWELLERY',
              productId: itemDto.productId ?? null,
              companyId: dto.companyId,
              branchId: dto.branchId ?? null,
              warehouseId: dto.warehouseId,
              locationId: itemDto.warehouseLocationId ?? null,
              purity: itemDto.purity ?? null,
              grossWeight: rejectedGross,
              netWeight: rejectedNet,
              fineWeight: rejectedFine,
              stoneWeight: 0,
              quantity: rejectionQty,
              unit: itemDto.unit || 'PIECE',
              costPrice: itemDto.unitCost || 0,
              sellingPrice: 0,
              status: 'REJECTED',
              metadata: {
                rejectionReason: itemDto.rejectionReason || 'Quality check failure',
                originalGrn: grnNumber,
              },
            },
          })

          const rejMovementNumber = await generateSequenceCode(tx, dto.companyId, 'MOV', 6, async (code) => !!(await tx.inventoryLedger.findUnique({ where: { movementNumber: code } })))
          await tx.inventoryLedger.create({
            data: {
              movementNumber: rejMovementNumber,
              companyId: dto.companyId,
              branchId: dto.branchId ?? null,
              destWarehouseId: dto.warehouseId,
              destLocationId: itemDto.warehouseLocationId ?? null,
              inventoryItemId: rejectedInventoryItem.id,
              productId: itemDto.productId ?? null,
              quantity: rejectionQty,
              unit: itemDto.unit || 'PIECE',
              grossWeight: rejectedGross,
              netWeight: rejectedNet,
              fineWeight: rejectedFine,
              movementType: 'STOCK_ADJUSTMENT',
              referenceType: 'GOODS_RECEIPT_REJECT',
              referenceId: grn.id,
              performedByUserId: receivedByUserId,
              reason: itemDto.rejectionReason || 'QC Rejection at Intake',
            },
          })
        }

        // If damaged goods exist, create segregated DAMAGED record (does not increase available stock)
        let damagedInventoryItem: any = null
        if (damagedQty > 0) {
          const dmgRatio = receivedQty > 0 ? damagedQty / receivedQty : 1
          const dmgGross = roundWeight(grossWeight * dmgRatio)
          const dmgNet = roundWeight(netWeight * dmgRatio)
          const dmgFine = roundWeight(calculatedFineWeight * dmgRatio)

          damagedInventoryItem = await tx.inventoryItem.create({
            data: {
              sku: `${sku}-DMG`,
              barcode: `${barcode}-DMG`,
              itemCode: `${itemCode}-DMG`,
              name: `[DAMAGED] ${itemDto.name}`,
              itemType: itemDto.itemType || 'JEWELLERY',
              productId: itemDto.productId ?? null,
              companyId: dto.companyId,
              branchId: dto.branchId ?? null,
              warehouseId: dto.warehouseId,
              locationId: itemDto.warehouseLocationId ?? null,
              purity: itemDto.purity ?? null,
              grossWeight: dmgGross,
              netWeight: dmgNet,
              fineWeight: dmgFine,
              stoneWeight: 0,
              quantity: damagedQty,
              unit: itemDto.unit || 'PIECE',
              costPrice: itemDto.unitCost || 0,
              sellingPrice: 0,
              status: 'DAMAGED',
              metadata: {
                damagedReason: itemDto.damagedReason || 'Damaged in transit / packaging',
                originalGrn: grnNumber,
              },
            },
          })

          const dmgMovementNumber = await generateSequenceCode(tx, dto.companyId, 'MOV', 6, async (code) => !!(await tx.inventoryLedger.findUnique({ where: { movementNumber: code } })))
          await tx.inventoryLedger.create({
            data: {
              movementNumber: dmgMovementNumber,
              companyId: dto.companyId,
              branchId: dto.branchId ?? null,
              destWarehouseId: dto.warehouseId,
              destLocationId: itemDto.warehouseLocationId ?? null,
              inventoryItemId: damagedInventoryItem.id,
              productId: itemDto.productId ?? null,
              quantity: damagedQty,
              unit: itemDto.unit || 'PIECE',
              grossWeight: dmgGross,
              netWeight: dmgNet,
              fineWeight: dmgFine,
              movementType: 'STOCK_ADJUSTMENT',
              referenceType: 'GOODS_RECEIPT_DAMAGED',
              referenceId: grn.id,
              performedByUserId: receivedByUserId,
              reason: itemDto.damagedReason || 'Damaged Material at GRN Intake',
            },
          })
        }

        // 2. Create GoodsReceiptItem
        const itemStatus =
          rejectionQty === 0 && damagedQty === 0
            ? 'ACCEPTED'
            : acceptedQty > 0
              ? 'PARTIALLY_ACCEPTED'
              : damagedQty > 0 && rejectionQty === 0
                ? 'DAMAGED'
                : 'REJECTED'

        const grnItem = await tx.goodsReceiptItem.create({
          data: {
            goodsReceiptId: grn.id,
            poItemId: itemDto.poItemId ?? null,
            productId: operationalGrnResult?.productId ?? itemDto.productId ?? null,
            inventoryItemId: createdInventoryItem?.id ?? rejectedInventoryItem?.id ?? damagedInventoryItem?.id ?? null,
            warehouseLocationId: itemDto.warehouseLocationId ?? null,
            sku,
            barcode,
            name: itemDto.name,
            itemType: itemDto.itemType || 'JEWELLERY',
            metalType: operationalGrnResult?.metalType ?? itemDto.metalType ?? null,
            purity: operationalGrnResult?.purity ?? itemDto.purity ?? null,
            stockCategory: operationalGrnResult?.stockCategory ?? itemDto.stockCategory ?? null,
            metadata: operationalGrnResult?.metadata ?? undefined,
            receivedQuantity: itemDto.receivedQuantity,
            acceptedQuantity: acceptedQty,
            receivedGrossWeight: grossWeight,
            receivedNetWeight: netWeight,
            receivedFineWeight: calculatedFineWeight,
            receivedStoneWeight: itemDto.receivedStoneWeight || 0,
            unit: itemDto.unit || 'PIECE',
            unitCost: itemDto.unitCost || 0,
            totalCost,
            rejectionQuantity: rejectionQty,
            rejectionReason: itemDto.rejectionReason ?? null,
            damagedQuantity: damagedQty,
            damagedReason: itemDto.damagedReason ?? null,
            purityVerified: itemDto.purityVerified ?? true,
            qualityNotes: itemDto.qualityNotes ?? null,
            status: itemStatus,
          },
        })

        // 3. Update PO Item received counts if linked (store accepted qty against remaining calculation)
        if (itemDto.poItemId) {
          const poItem = await tx.purchaseOrderItem.findUnique({ where: { id: itemDto.poItemId } })
          if (poItem) {
            const cumAccepted = roundWeight(Number(poItem.receivedQuantity) + acceptedQty)
            const poItemStatus =
              cumAccepted >= Number(poItem.quantity) - 0.0001
                ? 'RECEIVED'
                : cumAccepted > 0
                  ? 'PARTIAL'
                  : 'PENDING'
            await tx.purchaseOrderItem.update({
              where: { id: itemDto.poItemId },
              data: {
                receivedQuantity: { increment: acceptedQty },
                receivedGrossWeight: { increment: grossWeight },
                status: poItemStatus,
              },
            })
          }
        }

        grnItemsCreated.push(grnItem)
      }

      // Update PO status if linked (never mark fully received while remaining accepted quantity exists)
      if (dto.purchaseOrderId) {
        const allPoItems = await tx.purchaseOrderItem.findMany({
          where: { purchaseOrderId: dto.purchaseOrderId },
        })
        const allFullyReceived =
          allPoItems.length > 0 &&
          allPoItems.every(i => Number(i.receivedQuantity) >= Number(i.quantity) - 0.0001)
        const anyAccepted = allPoItems.some(i => Number(i.receivedQuantity) > 0)
        const anyPhysicalReceipt = allPoItems.some(i => Number(i.receivedGrossWeight) > 0) || anyAccepted
        const poStatus = allFullyReceived
          ? 'RECEIVED'
          : anyAccepted || anyPhysicalReceipt
            ? 'PARTIALLY_RECEIVED'
            : (linkedPo?.status === 'ORDERED' ? 'ORDERED' : 'APPROVED')

        await tx.purchaseOrder.update({
          where: { id: dto.purchaseOrderId },
          data: { status: poStatus },
        })
      }

      await writePurchaseAuditLog(tx, {
        companyId: dto.companyId,
        branchId: dto.branchId ?? null,
        entityType: 'GOODS_RECEIPT',
        entityId: grn.id,
        action: 'POST',
        performedByUserId: receivedByUserId,
        details: { grnNumber: grn.grnNumber, purchaseOrderId: dto.purchaseOrderId ?? null, itemCount: grnItemsCreated.length },
      })

      return { grn, items: grnItemsCreated }
    })
  }

  async findGoodsReceipts(scope: Prisma.GoodsReceiptWhereInput) {
    return prisma.goodsReceipt.findMany({
      where: scope,
      include: {
        items: {
          include: {
            poItem: { select: { id: true, metalType: true, purity: true, makingCharge: true, taxRate: true, hsnCode: true } },
          },
        },
        supplier: { select: { id: true, name: true, phone: true, supplierType: true, gstin: true, state: true } },
        warehouse: { select: { id: true, name: true } },
        branch: { select: { id: true, name: true } },
        purchaseOrder: { select: { id: true, poNumber: true, status: true } },
        purchaseInvoices: { select: { id: true, invoiceNumber: true, supplierInvoiceNo: true, status: true, totalAmount: true } },
        purchaseReturns: {
          where: { status: { notIn: ['CANCELLED', 'REJECTED'] } },
          include: { items: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    })
  }

  async findGoodsReceiptById(id: string, scope: Prisma.GoodsReceiptWhereInput = {}) {
    return prisma.goodsReceipt.findFirst({
      where: { id, ...scope },
      include: {
        items: {
          include: {
            poItem: { select: { id: true, metalType: true, purity: true, makingCharge: true, taxRate: true, hsnCode: true } },
          },
        },
        supplier: { select: { id: true, name: true, phone: true, supplierType: true, gstin: true, state: true } },
        warehouse: { select: { id: true, name: true } },
        branch: { select: { id: true, name: true } },
        purchaseOrder: { select: { id: true, poNumber: true, status: true } },
        purchaseInvoices: { select: { id: true, invoiceNumber: true, supplierInvoiceNo: true, status: true, totalAmount: true } },
        purchaseReturns: {
          where: { status: { notIn: ['CANCELLED', 'REJECTED'] } },
          include: { items: true },
        },
      },
    })
  }

  // ─── Purchase Invoices + Supplier Ledger Integration ──────────────────
  async createPurchaseInvoice(dto: CreatePurchaseInvoiceDto, createdByUserId = 'SYSTEM') {
    return prisma.$transaction(async (tx) => {
      const invoiceNumber = await generateSequenceCode(tx, dto.companyId, 'PI', 6, async (code) => !!(await tx.purchaseInvoice.findUnique({ where: { invoiceNumber: code } })))
      const resolvedSupplierId = await resolveOrCreateSupplier(tx, dto.supplierId, dto.companyId, dto.branchId)
      const supplier = await tx.supplier.findUnique({ where: { id: resolvedSupplierId } })
      const trimmedSupplierInvNo = dto.supplierInvoiceNo?.trim() || null

      // Prevent duplicate supplier invoice number for the same company + supplier
      if (trimmedSupplierInvNo) {
        const duplicateInv = await tx.purchaseInvoice.findFirst({
          where: {
            companyId: dto.companyId,
            supplierId: resolvedSupplierId,
            supplierInvoiceNo: trimmedSupplierInvNo,
            status: { not: 'CANCELLED' },
          },
          select: { id: true, invoiceNumber: true },
        })
        if (duplicateInv) {
          throw new BadRequestError(`Duplicate supplier invoice number '${trimmedSupplierInvNo}' already recorded on ${duplicateInv.invoiceNumber}.`)
        }
      }

      // Validate linked GRN & remaining invoiceable quantities BEFORE creating the invoice
      let linkedGrn: any = null
      if (dto.goodsReceiptId && tx.goodsReceipt?.findFirst) {
        linkedGrn = await tx.goodsReceipt.findFirst({
          where: { id: dto.goodsReceiptId, companyId: dto.companyId },
          include: { items: true },
        })
        if (!linkedGrn) {
          throw new NotFoundError(`Linked Goods Receipt '${dto.goodsReceiptId}' not found.`)
        }
        if (linkedGrn.supplierId !== resolvedSupplierId) {
          throw new BadRequestError('Purchase Invoice supplier must match the linked Goods Receipt supplier.')
        }
      }

      const grnItemRemaining = new Map<string, number>()
      const resolvedGrnItems = new Map<string, any>()
      for (const itemDto of dto.items) {
        if (itemDto.grnItemId && tx.goodsReceiptItem?.findUnique) {
          const grnItem = await tx.goodsReceiptItem.findUnique({ where: { id: itemDto.grnItemId } })
          if (!grnItem) {
            throw new NotFoundError(`Linked GRN item '${itemDto.grnItemId}' not found.`)
          }
          if (dto.goodsReceiptId && grnItem.goodsReceiptId !== dto.goodsReceiptId) {
            throw new BadRequestError(`GRN item '${itemDto.grnItemId}' does not belong to selected Goods Receipt.`)
          }
          resolvedGrnItems.set(itemDto.grnItemId, grnItem)
          const baseAccepted =
            Number(grnItem.acceptedQuantity) > 0
              ? Number(grnItem.acceptedQuantity)
              : Math.max(0, Number(grnItem.receivedQuantity) - Number(grnItem.rejectionQuantity) - Number(grnItem.damagedQuantity || 0))
          const prevInvoiced = Number(grnItem.invoicedQuantity || 0)
          const remaining = grnItemRemaining.has(itemDto.grnItemId)
            ? grnItemRemaining.get(itemDto.grnItemId)!
            : Math.max(0, baseAccepted - prevInvoiced)
          if (itemDto.quantity > remaining + 0.0001) {
            throw new BadRequestError(`Invoiced quantity (${itemDto.quantity}) exceeds uninvoiced GRN accepted quantity (${remaining}) for '${itemDto.description}'.`)
          }
          grnItemRemaining.set(itemDto.grnItemId, remaining - itemDto.quantity)
        }
      }

      // Header-level partial/over-invoicing guard when GRN items weren't explicitly mapped by grnItemId
      if (linkedGrn && !dto.items.some(i => Boolean(i.grnItemId)) && linkedGrn.items?.length > 0 && tx.purchaseInvoice?.findMany) {
        const totalAcceptedQty = linkedGrn.items.reduce((sum: number, gi: any) => {
          const acc = Number(gi.acceptedQuantity) > 0
            ? Number(gi.acceptedQuantity)
            : Math.max(0, Number(gi.receivedQuantity) - Number(gi.rejectionQuantity) - Number(gi.damagedQuantity || 0))
          return sum + acc
        }, 0)
        const priorInvoices = await tx.purchaseInvoice.findMany({
          where: { goodsReceiptId: linkedGrn.id, status: { not: 'CANCELLED' } },
          include: { items: true },
        })
        const prevBilledQty = priorInvoices.reduce(
          (sum: number, inv: any) => sum + inv.items.reduce((s: number, it: any) => s + Number(it.quantity), 0),
          0
        )
        const reqTotalQty = dto.items.reduce((sum, it) => sum + Number(it.quantity || 1), 0)
        if (totalAcceptedQty > 0 && prevBilledQty + reqTotalQty > totalAcceptedQty + 0.0001) {
          throw new BadRequestError(`Invoiced quantity (${prevBilledQty + reqTotalQty}) exceeds accepted GRN quantity (${totalAcceptedQty}).`)
        }
      }

      const effectivePoId = dto.purchaseOrderId ?? linkedGrn?.purchaseOrderId ?? null
      const isInterState = isInterStateTransaction(supplier, null, dto.isInterState)

      // Resolve linked GRN when purchaseOrderId is provided but goodsReceiptId was not
      let resolvedGrnId = dto.goodsReceiptId ?? null
      if (effectivePoId && !resolvedGrnId && tx.goodsReceipt?.findFirst) {
        const matchingGrn = await tx.goodsReceipt.findFirst({
          where: { purchaseOrderId: effectivePoId, companyId: dto.companyId, status: { not: 'CANCELLED' } },
          select: { id: true },
          orderBy: { createdAt: 'desc' },
        })
        if (matchingGrn) {
          resolvedGrnId = matchingGrn.id
        }
      }

      const gstSummary = calculatePurchaseGst({
        items: dto.items.map(item => ({
          description: item.description,
          hsnCode: item.hsnCode || '7113',
          quantity: item.quantity || 1,
          unitPrice: item.unitPrice || 0,
          grossWeight: item.grossWeight || 0,
          netWeight: item.netWeight || 0,
          fineWeight: item.fineWeight || 0,
          taxRate: item.taxRate !== undefined ? item.taxRate : (dto.taxRate !== undefined ? dto.taxRate : 3.0),
        })),
        discountAmount: dto.discountAmount,
        isInterState,
      })

      const itemsData = dto.items.map((item, idx) => {
        const calculated = gstSummary.items[idx]!
        const linkedGrnItem = item.grnItemId ? resolvedGrnItems.get(item.grnItemId) : null
        return {
          poItemId: item.poItemId ?? linkedGrnItem?.poItemId ?? null,
          grnItemId: item.grnItemId ?? null,
          inventoryItemId: linkedGrnItem?.inventoryItemId ?? null,
          productId: item.productId ?? linkedGrnItem?.productId ?? null,
          description: item.description,
          hsnCode: calculated.hsnCode,
          itemType: item.itemType ?? linkedGrnItem?.itemType ?? null,
          metalType: item.metalType ?? linkedGrnItem?.metalType ?? null,
          purity: item.purity ?? linkedGrnItem?.purity ?? null,
          stockCategory: item.stockCategory ?? linkedGrnItem?.stockCategory ?? null,
          metadata: linkedGrnItem?.metadata ?? undefined,
          quantity: calculated.quantity,
          unit: item.unit || 'PIECE',
          grossWeight: calculated.grossWeight,
          netWeight: calculated.netWeight,
          fineWeight: calculated.fineWeight,
          unitPrice: calculated.unitPrice,
          taxableAmount: calculated.taxableAmount,
          taxRate: calculated.taxRate,
          taxAmount: calculated.totalTaxAmount,
          totalAmount: calculated.totalAmount,
        }
      })

      // 1. Create Purchase Invoice with accurate calculated totals
      const invoice = await tx.purchaseInvoice.create({
        data: {
          invoiceNumber,
          supplierInvoiceNo: trimmedSupplierInvNo,
          companyId: dto.companyId,
          branchId: dto.branchId ?? null,
          supplierId: resolvedSupplierId,
          purchaseOrderId: effectivePoId,
          goodsReceiptId: resolvedGrnId,
          invoiceDate: dto.invoiceDate ? new Date(dto.invoiceDate) : new Date(),
          dueDate: dto.dueDate ? new Date(dto.dueDate) : null,
          status: 'APPROVED',
          workflow: dto.workflow || (resolvedGrnId ? 'INVOICE_LINKED_GRN' : (dto.directPurchase ? 'DIRECT_INVOICE' : (effectivePoId ? 'PO_GRN_INVOICE' : 'DIRECT_INVOICE'))),
          targetWarehouseId: (dto as any).targetWarehouseId || dto.warehouseId || null,
          subtotalAmount: gstSummary.subtotalAmount,
          discountAmount: gstSummary.discountAmount,
          taxableAmount: gstSummary.taxableAmount,
          cgstAmount: gstSummary.cgstAmount,
          sgstAmount: gstSummary.sgstAmount,
          igstAmount: gstSummary.igstAmount,
          totalTaxAmount: gstSummary.totalTaxAmount,
          totalAmount: gstSummary.totalAmount,
          paidAmount: 0,
          balanceAmount: gstSummary.totalAmount,
          notes: dto.notes ?? null,
          items: { create: itemsData },
        },
        include: { items: true },
      })

      // Track invoiced quantities on linked GRN & PO items
      for (const createdItem of invoice.items) {
        if (createdItem.grnItemId && tx.goodsReceiptItem?.update) {
          await tx.goodsReceiptItem.update({
            where: { id: createdItem.grnItemId },
            data: { invoicedQuantity: { increment: Number(createdItem.quantity) } },
          })
        }
        if (createdItem.poItemId && tx.purchaseOrderItem?.update) {
          await tx.purchaseOrderItem.update({
            where: { id: createdItem.poItemId },
            data: { invoicedQuantity: { increment: Number(createdItem.quantity) } },
          })
        }
      }

      // 2. Direct Purchase Invoice (No GRN/PO linked): Take items into inventory without duplicating
      const hasLinkedGrn = Boolean(resolvedGrnId || dto.goodsReceiptId || dto.items.some(i => Boolean(i.grnItemId)))
      const isPoLinked = Boolean(effectivePoId || dto.workflow === 'PO_GRN_INVOICE')
      const isDirectWorkflow = dto.workflow === 'DIRECT_INVOICE' || dto.directPurchase === true
      const shouldIntakeStock = (isDirectWorkflow || (!hasLinkedGrn && !isPoLinked && !dto.workflow)) && !hasLinkedGrn
      if (shouldIntakeStock) {
        let targetWarehouseId: string | null = dto.warehouseId ?? null
        if (!targetWarehouseId) {
          const defaultWh =
            (await tx.warehouse.findFirst({
              where: {
                companyId: dto.companyId,
                ...(dto.branchId ? { branchId: dto.branchId } : {}),
                status: 'ACTIVE',
              },
              orderBy: { createdAt: 'asc' },
            })) ||
            (await tx.warehouse.findFirst({
              where: {
                companyId: dto.companyId,
                status: 'ACTIVE',
              },
              orderBy: { createdAt: 'asc' },
            }))
          targetWarehouseId = defaultWh?.id ?? null
        }

        for (let idx = 0; idx < dto.items.length; idx++) {
          const itemDto = dto.items[idx]!
          const createdInvItemRow = invoice.items[idx]
          const calcRow = gstSummary.items[idx]!
          const itemType = itemDto.itemType || 'JEWELLERY'

          const qty = Number(itemDto.quantity) || 1
          const gross = Number(itemDto.grossWeight) || 0
          const net = Number(itemDto.netWeight) || gross
          const fine = itemDto.fineWeight && Number(itemDto.fineWeight) > 0 ? Number(itemDto.fineWeight) : calculateFineWeight(net, itemDto.purity)

          const classification = resolvePurchaseStockClassification({
            itemType: itemDto.itemType,
            metalType: itemDto.metalType,
            stockCategory: itemDto.stockCategory,
            productType: itemDto.productType,
            purity: itemDto.purity,
            description: itemDto.description,
            diamondCarat: itemDto.diamondCarat,
          })

          const useOperationalDirectRoute =
            Boolean(targetWarehouseId) &&
            (!itemDto.productId ||
              classification.isExplicitOperational ||
              Boolean(itemDto.stockCategory) ||
              Boolean(itemDto.metalType) ||
              (Boolean(itemDto.itemType) && itemDto.itemType?.toUpperCase() !== 'JEWELLERY'))

          if (useOperationalDirectRoute && targetWarehouseId) {
            const opResult = await createOperationalStockFromPurchaseItem(tx, {
              companyId: dto.companyId,
              branchId: dto.branchId ?? null,
              warehouseId: targetWarehouseId,
              supplierId: resolvedSupplierId,
              supplierName: supplier?.name || null,
              purchaseInvoiceNo: invoice.invoiceNumber,
              purchaseDate: dto.invoiceDate ? new Date(dto.invoiceDate) : new Date(),
              userId: createdByUserId !== 'SYSTEM' ? createdByUserId : undefined,
              quantity: qty,
              grossWeight: gross,
              netWeight: net,
              fineWeight: fine,
              unitCost: itemDto.unitPrice || 0,
              taxRate: calcRow.taxRate,
              taxAmount: calcRow.totalTaxAmount,
              taxableAmount: calcRow.taxableAmount,
              totalAmount: calcRow.totalAmount,
              item: {
                productId: itemDto.productId ?? null,
                name: itemDto.description,
                unit: itemDto.unit,
                itemType: itemDto.itemType,
                metalType: itemDto.metalType,
                stockCategory: itemDto.stockCategory,
                productType: itemDto.productType,
                purity: itemDto.purity,
                huid: itemDto.huid,
                diamondCarat: itemDto.diamondCarat,
                diamondStoneCount: itemDto.diamondStoneCount,
                diamondQuality: itemDto.diamondQuality,
                diamondType: itemDto.diamondType,
                shape: itemDto.shape,
                cut: itemDto.cut,
                color: itemDto.color,
                clarity: itemDto.clarity,
                lotNumber: itemDto.lotNumber,
                certificateNumber: itemDto.certificateNumber,
                certificateIssuer: itemDto.certificateIssuer,
                certificateDate: itemDto.certificateDate,
                makingCharge: itemDto.makingCharge,
                wastagePercent: itemDto.wastagePercent,
                sellingPrice: itemDto.sellingPrice,
              },
            })

            if (createdInvItemRow && tx.purchaseInvoiceItem?.update) {
              await tx.purchaseInvoiceItem.update({
                where: { id: createdInvItemRow.id },
                data: {
                  inventoryItemId: opResult.inventoryItemId,
                  productId: opResult.productId ?? createdInvItemRow.productId,
                  metalType: opResult.metalType,
                  stockCategory: opResult.stockCategory,
                  purity: opResult.purity,
                  metadata: opResult.metadata,
                },
              })
              createdInvItemRow.inventoryItemId = opResult.inventoryItemId
              if (opResult.productId) createdInvItemRow.productId = opResult.productId
              ;(createdInvItemRow as any).metalType = opResult.metalType
              ;(createdInvItemRow as any).stockCategory = opResult.stockCategory
              ;(createdInvItemRow as any).metadata = opResult.metadata
            }
          } else {
            const entropy = randomUUID().slice(0, 8).toUpperCase()
            let itemCode = `ITEM-PI-${Date.now().toString(36).toUpperCase()}-${entropy}`
            if (dto.companyId) {
              const reserved = await reserveItemCode(tx, dto.companyId, safeItemCodeType(itemType))
              itemCode = reserved.itemCode
            }
            const sku = `${itemCode}-${entropy}`
            const barcode = `${itemCode}-${entropy}`

            const invItem = await tx.inventoryItem.create({
              data: {
                sku,
                barcode,
                itemCode,
                name: itemDto.description,
                itemType,
                productId: itemDto.productId ?? null,
                companyId: dto.companyId,
                branchId: dto.branchId ?? null,
                warehouseId: targetWarehouseId,
                purity: itemDto.purity ?? null,
                grossWeight: gross,
                netWeight: net,
                fineWeight: fine,
                stoneWeight: 0,
                quantity: qty,
                unit: itemDto.unit || 'PIECE',
                costPrice: itemDto.unitPrice || 0,
                sellingPrice: (itemDto.unitPrice || 0) * 1.25,
                status: 'IN_STOCK',
              },
            })

            if (createdInvItemRow && tx.purchaseInvoiceItem?.update) {
              await tx.purchaseInvoiceItem.update({
                where: { id: createdInvItemRow.id },
                data: { inventoryItemId: invItem.id },
              })
              createdInvItemRow.inventoryItemId = invItem.id
            }

            const movNumber = await generateSequenceCode(tx, dto.companyId, 'MOV', 6, async (code) => !!(await tx.inventoryLedger.findUnique({ where: { movementNumber: code } })))
            await tx.inventoryLedger.create({
              data: {
                movementNumber: movNumber,
                companyId: dto.companyId,
                branchId: dto.branchId ?? null,
                destWarehouseId: targetWarehouseId,
                inventoryItemId: invItem.id,
                productId: itemDto.productId ?? null,
                quantity: qty,
                unit: itemDto.unit || 'PIECE',
                grossWeight: gross,
                netWeight: net,
                fineWeight: fine,
                movementType: 'PURCHASE_RECEIPT',
                referenceType: 'PURCHASE_INVOICE',
                referenceId: invoice.id,
                performedByUserId: createdByUserId !== 'SYSTEM' ? createdByUserId : null,
                reason: 'Direct Purchase Invoice Stock Intake',
              },
            })

            if (itemDto.productId && targetWarehouseId) {
              await upsertStockBalanceDelta(tx, {
                companyId: dto.companyId,
                branchId: dto.branchId ?? null,
                warehouseId: targetWarehouseId,
                productId: itemDto.productId,
                qtyDelta: qty,
                grossDelta: gross,
                netDelta: net,
                fineDelta: fine,
              })
            }
          }
        }
      }

      // Transition fully invoiced PO (with physical receipt) to COMPLETED
      if (effectivePoId && tx.purchaseOrderItem?.findMany && tx.purchaseOrder?.update) {
        const poItems = await tx.purchaseOrderItem.findMany({ where: { purchaseOrderId: effectivePoId } })
        if (
          poItems.length > 0 &&
          poItems.every(pi => Number(pi.invoicedQuantity) >= Number(pi.quantity) && Number(pi.receivedQuantity) > 0)
        ) {
          await tx.purchaseOrder.update({
            where: { id: effectivePoId },
            data: { status: 'COMPLETED' },
          })
        }
      }

      // 3. Add Supplier Ledger Credit Entry (Increases payable liability)
      await appendSupplierLedgerEntry(tx, {
        companyId: dto.companyId,
        branchId: dto.branchId ?? null,
        supplierId: resolvedSupplierId,
        transactionType: 'PURCHASE_INVOICE',
        referenceType: 'PURCHASE_INVOICE',
        referenceId: invoice.id,
        debitAmount: 0,
        creditAmount: gstSummary.totalAmount,
        transactionDate: dto.invoiceDate ? new Date(dto.invoiceDate) : new Date(),
        notes: `Purchase Invoice ${invoice.invoiceNumber}${trimmedSupplierInvNo ? ` (${trimmedSupplierInvNo})` : ''}`,
      })

      await writePurchaseAuditLog(tx, {
        companyId: dto.companyId,
        branchId: dto.branchId ?? null,
        entityType: 'PURCHASE_INVOICE',
        entityId: invoice.id,
        action: 'POST',
        performedByUserId: createdByUserId,
        details: { invoiceNumber: invoice.invoiceNumber, supplierInvoiceNo: trimmedSupplierInvNo, totalAmount: gstSummary.totalAmount },
      })

      // Automatic Double-Entry Accounting
      await accountingEngine.postPurchaseInvoice(
        {
          id: invoice.id,
          companyId: dto.companyId,
          branchId: dto.branchId,
          invoiceNumber: invoice.invoiceNumber,
          supplierId: resolvedSupplierId,
          taxableAmount: Number(invoice.taxableAmount),
          cgstAmount: Number(invoice.cgstAmount),
          sgstAmount: Number(invoice.sgstAmount),
          igstAmount: Number(invoice.igstAmount),
          totalAmount: Number(invoice.totalAmount),
          itemType: dto.items?.[0]?.itemType,
        },
        tx
      )

      return invoice
    })
  }

  async findInvoices(scope: Prisma.PurchaseInvoiceWhereInput) {
    return prisma.purchaseInvoice.findMany({
      where: scope,
      include: {
        items: {
          include: {
            poItem: { select: { id: true, metalType: true, purity: true, makingCharge: true } },
            grnItem: { select: { id: true, metalType: true, purity: true } },
          },
        },
        supplier: { select: { id: true, name: true, phone: true, supplierType: true, gstin: true, state: true } },
        payments: { orderBy: { createdAt: 'desc' } },
        goodsReceipt: { select: { id: true, grnNumber: true, chalanNumber: true, warehouseId: true } },
        purchaseOrder: { select: { id: true, poNumber: true } },
        returns: {
          where: { status: { notIn: ['CANCELLED', 'REJECTED'] } },
          include: { items: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    })
  }

  async findInvoiceById(id: string, scope: Prisma.PurchaseInvoiceWhereInput = {}) {
    return prisma.purchaseInvoice.findFirst({
      where: {
        OR: [{ id }, { invoiceNumber: id }],
        ...scope,
      },
      include: {
        items: {
          include: {
            poItem: { select: { id: true, metalType: true, purity: true, makingCharge: true } },
            grnItem: { select: { id: true, metalType: true, purity: true } },
          },
        },
        supplier: { select: { id: true, name: true, phone: true, supplierType: true, gstin: true, state: true } },
        branch: { select: { id: true, name: true } },
        payments: { orderBy: { createdAt: 'desc' } },
        goodsReceipt: { select: { id: true, grnNumber: true, chalanNumber: true, warehouseId: true } },
        purchaseOrder: { select: { id: true, poNumber: true } },
        returns: {
          where: { status: { notIn: ['CANCELLED', 'REJECTED'] } },
          include: { items: true },
        },
      },
    })
  }

  // ─── Supplier Payments + Ledger Update ─────────────────────────────────
  async createSupplierPayment(dto: CreateSupplierPaymentDto, paidByUserId: string) {
    const netAmount = roundCurrency(dto.amount + (dto.tdsAmount || 0) + (dto.discountReceived || 0))
    if (dto.paymentMode === 'SPLIT') {
      const splitLines = dto.splitLines || []
      const splitTotal = roundCurrency(splitLines.reduce((acc, l) => acc + (Number(l.amount) || 0), 0))
      if (splitLines.length === 0 || Math.abs(splitTotal - dto.amount) > 0.01) {
        throw new BadRequestError('Split payment lines total must equal the payment amount.')
      }
    }

    return prisma.$transaction(async (tx) => {
      const paymentNumber = await generateSequenceCode(tx, dto.companyId, 'PAY', 6, async (code) => !!(await tx.supplierPayment.findUnique({ where: { paymentNumber: code } })))

      let linkedInv: any = null
      if (dto.purchaseInvoiceId && !dto.isAdvance) {
        linkedInv = await tx.purchaseInvoice.findFirst({
          where: {
            OR: [
              { id: dto.purchaseInvoiceId },
              { invoiceNumber: dto.purchaseInvoiceId },
            ],
            companyId: dto.companyId,
          },
          include: {
            supplier: { select: { id: true, name: true } },
          },
        })
        if (!linkedInv) {
          throw new NotFoundError(`Purchase invoice '${dto.purchaseInvoiceId}' not found.`)
        }
      }

      const inputSupplierId = dto.supplierId || linkedInv?.supplierId
      if (!inputSupplierId) {
        throw new BadRequestError('Supplier ID is required for supplier payment.')
      }

      const resolvedSupplierId = await resolveOrCreateSupplier(tx, inputSupplierId, dto.companyId, dto.branchId)

      let unappliedSettlement = netAmount
      if (linkedInv) {
        if (linkedInv.supplierId !== resolvedSupplierId && linkedInv.supplierId !== inputSupplierId) {
          throw new BadRequestError('Payment supplier must match the Purchase Invoice supplier.')
        }
        if (linkedInv.status === 'CANCELLED') {
          throw new BadRequestError(`Cannot record payment against cancelled invoice '${linkedInv.invoiceNumber}'.`)
        }
        const remainingBalance = roundCurrency(Number(linkedInv.balanceAmount))
        if (!dto.isAdvance && remainingBalance <= 0.005) {
          throw new BadRequestError(`Purchase invoice '${linkedInv.invoiceNumber}' is already fully paid (₹0.00 outstanding).`)
        }
        if (!dto.isAdvance && netAmount > remainingBalance + 0.01) {
          throw new BadRequestError(`Payment settlement (₹${netAmount.toFixed(2)}) exceeds remaining invoice balance (₹${remainingBalance.toFixed(2)}). Mark as Advance Payment to record excess credit.`)
        }
      } else if (!dto.isAdvance) {
        const [lastLedger, openInvoices] = await Promise.all([
          tx.supplierLedger.findFirst({
            where: { supplierId: resolvedSupplierId, companyId: dto.companyId },
            orderBy: [{ transactionDate: 'desc' }, { createdAt: 'desc' }],
          }),
          tx.purchaseInvoice.findMany({
            where: {
              supplierId: resolvedSupplierId,
              companyId: dto.companyId,
              status: { not: 'CANCELLED' },
              balanceAmount: { gt: 0.005 },
            },
            orderBy: { invoiceDate: 'asc' },
          }),
        ])
        const invoiceOutstanding = roundCurrency(openInvoices.reduce((acc: number, inv: any) => acc + Number(inv.balanceAmount), 0))
        const ledgerBalance = lastLedger ? roundCurrency(Number(lastLedger.balanceAmount)) : invoiceOutstanding
        const outstandingPayable = invoiceOutstanding

        if (outstandingPayable <= 0.005 || openInvoices.length === 0) {
          throw new BadRequestError('Supplier has no outstanding invoices (₹0.00 balance). Please choose Supplier Advance Payment to record advance credit.')
        }
        if (netAmount > outstandingPayable + 0.01) {
          throw new BadRequestError(`Payment settlement (₹${netAmount.toFixed(2)}) exceeds supplier outstanding balance (₹${outstandingPayable.toFixed(2)}). Mark as Advance Payment to record excess credit.`)
        }

        // Apply on-account settlement FIFO across open invoices
        for (const inv of openInvoices) {
          if (unappliedSettlement <= 0.005) break
          const invBalance = roundCurrency(Number(inv.balanceAmount))
          const payForThis = Math.min(invBalance, unappliedSettlement)
          const newPaid = roundCurrency(Number(inv.paidAmount) + payForThis)
          const newBal = Math.max(0, roundCurrency(invBalance - payForThis))
          const newStatus = newBal <= 0.005 ? 'PAID' : 'PARTIALLY_PAID'

          await tx.purchaseInvoice.update({
            where: { id: inv.id },
            data: {
              paidAmount: newPaid,
              balanceAmount: newBal,
              status: newStatus,
            },
          })
          unappliedSettlement = roundCurrency(unappliedSettlement - payForThis)
        }
      }

      // 1. Create Supplier Payment (stores canonical database invoice ID, or null if advance)
      const payment = await tx.supplierPayment.create({
        data: {
          paymentNumber,
          companyId: dto.companyId,
          branchId: dto.branchId ?? null,
          supplierId: resolvedSupplierId,
          purchaseInvoiceId: (dto.isAdvance || !linkedInv) ? null : linkedInv.id,
          paymentDate: dto.paymentDate ? new Date(dto.paymentDate) : new Date(),
          paymentMode: dto.paymentMode || 'BANK_TRANSFER',
          referenceNo: dto.referenceNo ?? null,
          accountName: dto.accountName ?? null,
          amount: roundCurrency(dto.amount),
          tdsAmount: roundCurrency(dto.tdsAmount || 0),
          discountReceived: roundCurrency(dto.discountReceived || 0),
          netAmount,
          isAdvance: Boolean(dto.isAdvance),
          splitDetails: dto.paymentMode === 'SPLIT' && dto.splitLines ? (dto.splitLines as any) : Prisma.JsonNull,
          status: 'COMPLETED',
          paidByUserId,
          notes: dto.notes ?? null,
        },
        include: {
          supplier: { select: { id: true, name: true } },
          purchaseInvoice: { select: { id: true, invoiceNumber: true, totalAmount: true } },
        },
      })

      // 2. If tied to a specific invoice, update invoice paid and balance amounts
      if (linkedInv && !dto.isAdvance) {
        const remaining = roundCurrency(Number(linkedInv.balanceAmount))
        const applied = Math.min(remaining, netAmount)
        const newPaid = roundCurrency(Number(linkedInv.paidAmount) + applied)
        const newBalance = Math.max(0, roundCurrency(remaining - applied))
        const newStatus = newBalance <= 0.005 ? 'PAID' : 'PARTIALLY_PAID'

        await tx.purchaseInvoice.update({
          where: { id: linkedInv.id },
          data: {
            paidAmount: newPaid,
            balanceAmount: newBalance,
            status: newStatus,
          },
        })
      }

      // 3. Add Supplier Ledger Debit Entry (Decreases payable liability)
      const ledgerNotes = dto.isAdvance
        ? `Supplier Advance Payment ${payment.paymentNumber}${dto.accountName ? ` via ${dto.accountName}` : ''}`
        : `Supplier Payment ${payment.paymentNumber}${linkedInv ? ` against ${linkedInv.invoiceNumber}` : ' (On-Account)'}${dto.accountName ? ` via ${dto.accountName}` : ''}`

      await appendSupplierLedgerEntry(tx, {
        companyId: dto.companyId,
        branchId: dto.branchId ?? null,
        supplierId: resolvedSupplierId,
        transactionType: 'SUPPLIER_PAYMENT',
        referenceType: 'SUPPLIER_PAYMENT',
        referenceId: payment.id,
        debitAmount: netAmount,
        creditAmount: 0,
        transactionDate: dto.paymentDate ? new Date(dto.paymentDate) : new Date(),
        notes: ledgerNotes,
      })

      await writePurchaseAuditLog(tx, {
        companyId: dto.companyId,
        branchId: dto.branchId ?? null,
        entityType: 'SUPPLIER_PAYMENT',
        entityId: payment.id,
        action: 'PAYMENT',
        performedByUserId: paidByUserId,
        details: {
          paymentNumber: payment.paymentNumber,
          paymentMode: payment.paymentMode,
          netAmount,
          purchaseInvoiceId: (dto.isAdvance || !linkedInv) ? null : linkedInv.id,
          isAdvance: Boolean(dto.isAdvance),
          accountName: dto.accountName ?? null,
        },
      })

      // Automatic Double-Entry Accounting
      await accountingEngine.postSupplierPayment(
        {
          id: payment.id,
          companyId: dto.companyId,
          branchId: dto.branchId,
          paymentNumber: payment.paymentNumber,
          supplierId: resolvedSupplierId,
          amount: Number(netAmount),
          paymentMode: payment.paymentMode,
          tdsAmount: dto.tdsAmount ? Number(dto.tdsAmount) : undefined,
        },
        tx
      )

      return payment
    })
  }

  async findPayments(scope: Prisma.SupplierPaymentWhereInput) {
    return prisma.supplierPayment.findMany({
      where: scope,
      include: {
        supplier: { select: { id: true, name: true, phone: true } },
        purchaseInvoice: { select: { id: true, invoiceNumber: true, supplierInvoiceNo: true, totalAmount: true, balanceAmount: true } },
        branch: { select: { id: true, name: true } },
      },
      orderBy: { createdAt: 'desc' },
    })
  }

  async getSupplierPayableSummary(supplierId: string, scope: Prisma.PurchaseInvoiceWhereInput = {}) {
    const resolvedSupplier = await prisma.supplier.findUnique({ where: { id: supplierId } })
      || (CANONICAL_SUPPLIERS_BACKEND.find(s => s.id === supplierId)
          ? await prisma.supplier.findFirst({
              where: { name: { equals: CANONICAL_SUPPLIERS_BACKEND.find(s => s.id === supplierId)!.name, mode: 'insensitive' } },
            })
          : null)
    const supplierIds = Array.from(new Set([supplierId, resolvedSupplier?.id].filter((id): id is string => Boolean(id))))
    const supplierFilter: string | Prisma.StringFilter = supplierIds.length === 1
      ? supplierIds[0]!
      : { in: supplierIds }

    const [invoices, payments, returns, lastLedger] = await Promise.all([
      prisma.purchaseInvoice.findMany({
        where: {
          ...scope,
          supplierId: supplierFilter,
          status: { not: 'CANCELLED' },
        },
        orderBy: { invoiceDate: 'asc' },
        select: {
          id: true,
          invoiceNumber: true,
          supplierInvoiceNo: true,
          invoiceDate: true,
          dueDate: true,
          status: true,
          totalAmount: true,
          paidAmount: true,
          balanceAmount: true,
        },
      }),
      prisma.supplierPayment.findMany({
        where: {
          ...scope,
          supplierId: supplierFilter,
          status: { not: 'CANCELLED' },
        } as any,
        select: { netAmount: true, isAdvance: true },
      }),
      prisma.purchaseReturn.findMany({
        where: {
          ...scope,
          supplierId: supplierFilter,
          status: { in: ['POSTED', 'COMPLETED'] },
        } as any,
        select: { id: true, returnNumber: true, debitNoteNumber: true, totalAmount: true, supplierCreditAmount: true, adjustedAmount: true, refundedAmount: true },
      }),
      prisma.supplierLedger.findFirst({
        where: {
          ...((scope as any).companyId ? { companyId: (scope as any).companyId } : {}),
          supplierId: supplierFilter,
        },
        orderBy: [{ transactionDate: 'desc' }, { createdAt: 'desc' }],
      }),
    ])

    const totalInvoiced = roundCurrency(invoices.reduce((s, inv) => s + Number(inv.totalAmount), 0))
    const totalPaid = roundCurrency(payments.reduce((s, p) => s + Number(p.netAmount), 0))
    const totalAdvance = roundCurrency(payments.filter(p => p.isAdvance).reduce((s, p) => s + Number(p.netAmount), 0))
    const totalReturned = roundCurrency(returns.reduce((s, r) => s + Number(r.totalAmount), 0))
    const invoiceOutstanding = roundCurrency(invoices.reduce((s, inv) => s + Number(inv.balanceAmount), 0))
    const ledgerBalance = lastLedger ? roundCurrency(Number(lastLedger.balanceAmount)) : roundCurrency(totalInvoiced - totalPaid - totalReturned)
    const totalReturnCredit = roundCurrency(returns.reduce((s, r) => s + Number((r as any).supplierCreditAmount || 0), 0))
    const totalAdjustedCredit = roundCurrency(returns.reduce((s, r) => s + Number((r as any).adjustedAmount || 0), 0))
    const totalRefundedCredit = roundCurrency(returns.reduce((s, r) => s + Number((r as any).refundedAmount || 0), 0))
    const existingSupplierCredit = Math.max(0, roundCurrency(totalReturnCredit - totalAdjustedCredit - totalRefundedCredit))
    const availableAdvanceCredit = totalAdvance
    const outstandingBalance = invoiceOutstanding

    return {
      supplierId: resolvedSupplier?.id || supplierId,
      supplierName: resolvedSupplier?.name || undefined,
      totalInvoiced,
      totalPaid,
      outstandingBalance,
      existingSupplierCredit,
      availableAdvanceCredit,
      totalAdvance,
      totalReturned,
      totalReturnCredit,
      totalAdjustedCredit,
      totalRefundedCredit,
      invoiceOutstanding,
      netPayableBalance: Math.max(0, ledgerBalance),
      creditBalance: Math.max(0, roundCurrency(-ledgerBalance)),
      ledgerBalance,
      openInvoices: invoices.filter(inv => Number(inv.balanceAmount) > 0.005),
    }
  }

  // ─── Purchase Returns + Ledger Update ──────────────────────────────────
  private async prepareReturnPayload(
    tx: any,
    dto: {
      companyId: string
      branchId?: string | undefined
      warehouseId?: string | undefined
      supplierId?: string | undefined
      purchaseInvoiceId?: string | undefined
      goodsReceiptId?: string | undefined
      returnDate?: string | Date | undefined
      reason: string
      isInterState?: boolean | undefined
      taxRate?: number | undefined
      items: Array<any>
    },
    excludeReturnId?: string
  ) {
    if (!dto.purchaseInvoiceId && !dto.goodsReceiptId) {
      throw new BadRequestError('An original Purchase Invoice or Goods Receipt (GRN) must be selected for purchase returns.')
    }

    // Lock source rows when running against real PostgreSQL to prevent concurrent over-returns
    if (typeof tx.$queryRaw === 'function') {
      if (dto.purchaseInvoiceId) {
        try {
          await tx.$queryRaw(Prisma.sql`SELECT id FROM "PurchaseInvoice" WHERE id = ${dto.purchaseInvoiceId} FOR UPDATE`)
        } catch {}
      }
      if (dto.goodsReceiptId) {
        try {
          await tx.$queryRaw(Prisma.sql`SELECT id FROM "GoodsReceipt" WHERE id = ${dto.goodsReceiptId} FOR UPDATE`)
        } catch {}
      }
    }

    let linkedInvoice: any = null
    let linkedGrn: any = null
    let originalSupplierId = ''

    if (dto.purchaseInvoiceId) {
      linkedInvoice = await tx.purchaseInvoice.findUnique({
        where: { id: dto.purchaseInvoiceId },
        include: {
          items: {
            include: {
              poItem: { select: { id: true, metalType: true, purity: true, makingCharge: true } },
              grnItem: { select: { id: true, metalType: true, purity: true } },
            },
          },
          supplier: true,
        },
      })
      if (!linkedInvoice) {
        throw new NotFoundError(`Original purchase invoice '${dto.purchaseInvoiceId}' not found.`)
      }
      if (linkedInvoice.status === 'CANCELLED') {
        throw new BadRequestError(`Purchase invoice '${linkedInvoice.invoiceNumber}' is cancelled and cannot be returned.`)
      }
      if (dto.companyId && linkedInvoice.companyId !== dto.companyId) {
        throw new BadRequestError('Tenant mismatch: Purchase invoice does not belong to the current company.')
      }
      if (dto.branchId && linkedInvoice.branchId && dto.branchId !== linkedInvoice.branchId) {
        throw new BadRequestError('Branch mismatch: Purchase invoice belongs to a different branch.')
      }
      originalSupplierId = linkedInvoice.supplierId
    }

    if (dto.goodsReceiptId) {
      linkedGrn = await tx.goodsReceipt.findUnique({
        where: { id: dto.goodsReceiptId },
        include: {
          items: {
            include: {
              poItem: { select: { id: true, metalType: true, purity: true, makingCharge: true, taxRate: true, hsnCode: true } },
            },
          },
          supplier: true,
        },
      })
      if (!linkedGrn) {
        throw new NotFoundError(`Original Goods Receipt (GRN) '${dto.goodsReceiptId}' not found.`)
      }
      if (linkedGrn.status === 'CANCELLED' || linkedGrn.status === 'REJECTED') {
        throw new BadRequestError(`Goods Receipt '${linkedGrn.grnNumber}' has status '${linkedGrn.status}' and is not eligible for return.`)
      }
      if (dto.companyId && linkedGrn.companyId !== dto.companyId) {
        throw new BadRequestError('Tenant mismatch: GRN does not belong to the current company.')
      }
      if (dto.branchId && linkedGrn.branchId && dto.branchId !== linkedGrn.branchId) {
        throw new BadRequestError('Branch mismatch: GRN belongs to a different branch.')
      }
      if (originalSupplierId && originalSupplierId !== linkedGrn.supplierId) {
        throw new BadRequestError('Selected purchase invoice and GRN have different suppliers.')
      }
      originalSupplierId = linkedGrn.supplierId
    }

    // Validate return supplier matches original transaction supplier
    if (dto.supplierId && dto.supplierId !== originalSupplierId) {
      const resolvedProvided = await resolveOrCreateSupplier(tx, dto.supplierId, dto.companyId, dto.branchId)
      if (resolvedProvided !== originalSupplierId) {
        throw new BadRequestError('Return supplier must match the original transaction supplier.')
      }
    }

    const resolvedSupplierId = originalSupplierId
    const supplier = await tx.supplier.findUnique({ where: { id: resolvedSupplierId } })
    const company = tx.company?.findUnique
      ? await tx.company.findUnique({ where: { id: dto.companyId }, select: { gstin: true, state: true } }).catch(() => null)
      : null

    let maxAllowedQty = 0
    let maxAllowedGrossWt = 0
    let maxAllowedNetWt = 0
    let maxAllowedTotal = 0
    let maxAllowedGrnPreTax = 0

    if (linkedInvoice && linkedInvoice.items?.length > 0) {
      maxAllowedQty = linkedInvoice.items.reduce((s: number, it: any) => s + Number(it.quantity), 0)
      maxAllowedGrossWt = linkedInvoice.items.reduce((s: number, it: any) => s + Number(it.grossWeight), 0)
      maxAllowedNetWt = linkedInvoice.items.reduce((s: number, it: any) => s + Number(it.netWeight || 0), 0)
      maxAllowedTotal = Number(linkedInvoice.totalAmount || 0)
    } else if (linkedInvoice) {
      maxAllowedGrossWt = Number(linkedInvoice.totalGrossWeight || 0)
      maxAllowedNetWt = Number(linkedInvoice.totalNetWeight || 0)
      maxAllowedTotal = Number(linkedInvoice.totalAmount || 0)
    } else if (linkedGrn && linkedGrn.items?.length > 0) {
      for (const gi of linkedGrn.items) {
        if (gi.status === 'REJECTED') continue
        const accQty = Number(gi.acceptedQuantity) > 0
          ? Number(gi.acceptedQuantity)
          : Math.max(0, Number(gi.receivedQuantity) - Number(gi.rejectionQuantity || 0) - Number(gi.damagedQuantity || 0))
        maxAllowedQty += accQty
        maxAllowedGrossWt += Number(gi.receivedGrossWeight || 0)
        maxAllowedNetWt += Number(gi.receivedNetWeight || 0)
        maxAllowedGrnPreTax = roundCurrency(maxAllowedGrnPreTax + Number(gi.totalCost || 0))
      }
    }

    // Fetch cumulative active returns (exclude CANCELLED and REJECTED) against this invoice or GRN
    const existingReturns = await tx.purchaseReturn.findMany({
      where: {
        OR: [
          dto.purchaseInvoiceId ? { purchaseInvoiceId: dto.purchaseInvoiceId } : undefined,
          dto.goodsReceiptId ? { goodsReceiptId: dto.goodsReceiptId } : undefined,
        ].filter(Boolean) as any,
        status: { notIn: ['CANCELLED', 'REJECTED'] },
        ...(excludeReturnId ? { id: { not: excludeReturnId } } : {}),
      },
      include: { items: true },
    })

    let prevReturnedQty = 0
    let prevReturnedGrossWt = 0
    let prevReturnedNetWt = 0
    let prevReturnedTaxable = 0
    let prevReturnedTotalAmt = 0
    const returnedByInvoiceItem = new Map<string, { qty: number; grossWt: number; netWt: number; taxable: number; tax: number; total: number }>()
    const returnedByGrnItem = new Map<string, { qty: number; grossWt: number; netWt: number; taxable: number; tax: number; total: number }>()

    for (const prevRet of existingReturns) {
      prevReturnedTaxable = roundCurrency(prevReturnedTaxable + Number(prevRet.taxableAmount || prevRet.subtotalAmount || 0))
      prevReturnedTotalAmt = roundCurrency(prevReturnedTotalAmt + Number(prevRet.totalAmount || 0))
      for (const it of prevRet.items) {
        const qty = Number(it.quantity)
        const gw = Number(it.grossWeight || 0)
        const nw = Number(it.netWeight || 0)
        const txbl = Number(it.taxableAmount || 0)
        const txAmt = Number(it.taxAmount || 0)
        const tot = Number(it.totalAmount || 0)
        prevReturnedQty += qty
        prevReturnedGrossWt += gw
        prevReturnedNetWt += nw
        if (it.invoiceItemId) {
          const cur = returnedByInvoiceItem.get(it.invoiceItemId) || { qty: 0, grossWt: 0, netWt: 0, taxable: 0, tax: 0, total: 0 }
          returnedByInvoiceItem.set(it.invoiceItemId, {
            qty: cur.qty + qty,
            grossWt: cur.grossWt + gw,
            netWt: cur.netWt + nw,
            taxable: roundCurrency(cur.taxable + txbl),
            tax: roundCurrency(cur.tax + txAmt),
            total: roundCurrency(cur.total + tot),
          })
        }
        if (it.grnItemId) {
          const cur = returnedByGrnItem.get(it.grnItemId) || { qty: 0, grossWt: 0, netWt: 0, taxable: 0, tax: 0, total: 0 }
          returnedByGrnItem.set(it.grnItemId, {
            qty: cur.qty + qty,
            grossWt: cur.grossWt + gw,
            netWt: cur.netWt + nw,
            taxable: roundCurrency(cur.taxable + txbl),
            tax: roundCurrency(cur.tax + txAmt),
            total: roundCurrency(cur.total + tot),
          })
        }
      }
    }

    const reqTotalQty = dto.items.reduce((s, it) => s + (Number(it.quantity) || 1), 0)
    const reqTotalGrossWt = dto.items.reduce((s, it) => s + (Number(it.grossWeight) || 0), 0)
    const reqTotalNetWt = dto.items.reduce((s, it) => s + (Number(it.netWeight) || 0), 0)

    if (maxAllowedQty > 0 && (prevReturnedQty + reqTotalQty) > (maxAllowedQty + 0.0001)) {
      throw new BadRequestError(`Return quantity (${prevReturnedQty + reqTotalQty}) exceeds original received quantity (${maxAllowedQty}).`)
    }
    if (maxAllowedGrossWt > 0 && (prevReturnedGrossWt + reqTotalGrossWt) > (maxAllowedGrossWt + 0.0001)) {
      throw new BadRequestError(`Return gross weight (${(prevReturnedGrossWt + reqTotalGrossWt).toFixed(3)}g) exceeds original received weight (${maxAllowedGrossWt.toFixed(3)}g).`)
    }
    if (maxAllowedNetWt > 0 && reqTotalNetWt > 0 && (prevReturnedNetWt + reqTotalNetWt) > (maxAllowedNetWt + 0.0001)) {
      throw new BadRequestError(`Return net weight (${(prevReturnedNetWt + reqTotalNetWt).toFixed(3)}g) exceeds original net weight (${maxAllowedNetWt.toFixed(3)}g).`)
    }

    const isInterState = isInterStateTransaction(
      supplier,
      company,
      dto.isInterState !== undefined
        ? dto.isInterState
        : (linkedInvoice ? Number(linkedInvoice.igstAmount) > 0 : undefined)
    )

    const defaultRate = dto.taxRate !== undefined
      ? dto.taxRate
      : (linkedInvoice && linkedInvoice.items?.length > 0 && linkedInvoice.items[0]?.taxRate !== undefined
          ? Number(linkedInvoice.items[0].taxRate)
          : 3.0)

    // Compute invoice header discount scaling factor when invoice has global header discount
    const sumInvItemsTaxable = linkedInvoice?.items?.length > 0
      ? linkedInvoice.items.reduce((s: number, it: any) => s + (Number(it.taxableAmount) > 0 ? Number(it.taxableAmount) : roundCurrency(Number(it.unitPrice || 0) * Number(it.quantity || 1))), 0)
      : 0
    const invDiscountScale =
      linkedInvoice && Number(linkedInvoice.discountAmount || 0) > 0 && sumInvItemsTaxable > 0 && Number(linkedInvoice.taxableAmount || 0) > 0 && sumInvItemsTaxable > Number(linkedInvoice.taxableAmount) + 0.01
        ? Number(linkedInvoice.taxableAmount) / sumInvItemsTaxable
        : 1

    const processedItems: Array<any> = []

    for (let idx = 0; idx < dto.items.length; idx++) {
      const item = dto.items[idx]!
      const reqQty = Number(item.quantity) || 1
      const reqGross = Number(item.grossWeight) || 0
      const reqNet = Number(item.netWeight) || 0
      const reqFine = Number(item.fineWeight) || 0

      if (reqQty <= 0) {
        throw new BadRequestError(`Return quantity must be greater than 0 on line ${idx + 1}.`)
      }
      if (reqGross < 0 || reqNet < 0 || reqFine < 0) {
        throw new BadRequestError(`Weights cannot be negative on line ${idx + 1}.`)
      }
      if (reqGross > 0 && reqNet > reqGross + 0.0001) {
        throw new BadRequestError(`Net weight (${reqNet}g) cannot exceed gross weight (${reqGross}g) on line ${idx + 1}.`)
      }
      if (reqNet > 0 && reqFine > reqNet + 0.0001) {
        throw new BadRequestError(`Fine weight (${reqFine}g) cannot exceed net weight (${reqNet}g) on line ${idx + 1}.`)
      }

      let invItemId: string | null = item.inventoryItemId ?? null
      let grnItemId: string | null = item.grnItemId ?? null
      let productId: string | null = item.productId ?? null

      const matchedInvItemRow = item.invoiceItemId
        ? (linkedInvoice?.items?.find((li: any) => li.id === item.invoiceItemId) || null)
        : (invItemId && linkedInvoice?.items?.find((li: any) => li.inventoryItemId === invItemId)) ||
          (productId && linkedInvoice?.items?.find((li: any) => li.productId === productId)) ||
          linkedInvoice?.items?.[idx] ||
          linkedInvoice?.items?.[0] ||
          null

      if (item.invoiceItemId && linkedInvoice && !matchedInvItemRow) {
        throw new BadRequestError(`Invoice item '${item.invoiceItemId}' does not belong to selected Purchase Invoice.`)
      }

      if (matchedInvItemRow) {
        if (!grnItemId && matchedInvItemRow.grnItemId) grnItemId = matchedInvItemRow.grnItemId
        if (!invItemId && matchedInvItemRow.inventoryItemId) invItemId = matchedInvItemRow.inventoryItemId
        if (!productId && matchedInvItemRow.productId) productId = matchedInvItemRow.productId
      }

      let matchedGrnItemRow: any = grnItemId
        ? (linkedGrn?.items?.find((gi: any) => gi.id === grnItemId) || null)
        : (invItemId && linkedGrn?.items?.find((gi: any) => gi.inventoryItemId === invItemId)) ||
          (productId && linkedGrn?.items?.find((gi: any) => gi.productId === productId)) ||
          linkedGrn?.items?.[idx] ||
          linkedGrn?.items?.[0] ||
          null

      if (!matchedGrnItemRow && grnItemId && tx.goodsReceiptItem?.findUnique) {
        matchedGrnItemRow = await tx.goodsReceiptItem.findUnique({
          where: { id: grnItemId },
          include: { poItem: { select: { id: true, metalType: true, purity: true, makingCharge: true, taxRate: true, hsnCode: true } } },
        })
      }
      if (!matchedGrnItemRow && linkedInvoice?.goodsReceiptId && tx.goodsReceiptItem?.findMany) {
        const candidateGrnItems = await tx.goodsReceiptItem.findMany({
          where: { goodsReceiptId: linkedInvoice.goodsReceiptId },
          include: { poItem: { select: { id: true, metalType: true, purity: true, makingCharge: true, taxRate: true, hsnCode: true } } },
        })
        matchedGrnItemRow =
          (invItemId ? candidateGrnItems.find((gi: any) => gi.inventoryItemId === invItemId) : null) ||
          (productId ? candidateGrnItems.find((gi: any) => gi.productId === productId) : null) ||
          (candidateGrnItems.length === 1 ? candidateGrnItems[0] : null)
      }

      if (matchedGrnItemRow) {
        if (!grnItemId) grnItemId = matchedGrnItemRow.id
        if (!invItemId && matchedGrnItemRow.inventoryItemId) invItemId = matchedGrnItemRow.inventoryItemId
        if (!productId && matchedGrnItemRow.productId) productId = matchedGrnItemRow.productId
      }

      // Per-line cumulative qty & weight cap enforcement
      if (item.invoiceItemId && matchedInvItemRow) {
        const prev = returnedByInvoiceItem.get(item.invoiceItemId) || { qty: 0, grossWt: 0, netWt: 0, taxable: 0, tax: 0, total: 0 }
        const maxLineQty = Number(matchedInvItemRow.quantity)
        const maxLineGross = Number(matchedInvItemRow.grossWeight || 0)
        if (prev.qty + reqQty > maxLineQty + 0.0001) {
          throw new BadRequestError(`Return quantity (${prev.qty + reqQty}) exceeds invoiced quantity (${maxLineQty}) for '${matchedInvItemRow.description}'.`)
        }
        if (maxLineGross > 0 && prev.grossWt + reqGross > maxLineGross + 0.001) {
          throw new BadRequestError(`Return gross weight (${(prev.grossWt + reqGross).toFixed(3)}g) exceeds invoiced weight (${maxLineGross.toFixed(3)}g) for '${matchedInvItemRow.description}'.`)
        }
      }

      if (grnItemId && matchedGrnItemRow) {
        const prevGrn = returnedByGrnItem.get(grnItemId) || { qty: 0, grossWt: 0, netWt: 0, taxable: 0, tax: 0, total: 0 }
        const acceptedQty = Number(matchedGrnItemRow.acceptedQuantity) > 0
          ? Number(matchedGrnItemRow.acceptedQuantity)
          : Math.max(0, Number(matchedGrnItemRow.receivedQuantity) - Number(matchedGrnItemRow.rejectionQuantity || 0) - Number(matchedGrnItemRow.damagedQuantity || 0))
        if (prevGrn.qty + reqQty > acceptedQty + 0.0001) {
          throw new BadRequestError(`Return quantity (${prevGrn.qty + reqQty}) exceeds accepted GRN quantity (${acceptedQty}) for '${matchedGrnItemRow.name}'.`)
        }
        const maxGrnWt = Number(matchedGrnItemRow.receivedGrossWeight || 0)
        if (maxGrnWt > 0 && prevGrn.grossWt + reqGross > maxGrnWt + 0.001) {
          throw new BadRequestError(`Return gross weight (${(prevGrn.grossWt + reqGross).toFixed(3)}g) exceeds received GRN weight (${maxGrnWt.toFixed(3)}g) for '${matchedGrnItemRow.name}'.`)
        }
      }

      if (!invItemId && linkedInvoice && tx.inventoryLedger?.findMany) {
        const recMovements = await tx.inventoryLedger.findMany({
          where: {
            companyId: dto.companyId,
            referenceType: 'PURCHASE_INVOICE',
            referenceId: linkedInvoice.id,
            movementType: 'PURCHASE_RECEIPT',
            ...(productId ? { productId } : {}),
          },
          orderBy: { createdAt: 'asc' },
        })
        const movMatch = recMovements[idx] || (recMovements.length === 1 ? recMovements[0] : null)
        if (movMatch?.inventoryItemId) {
          invItemId = movMatch.inventoryItemId
        }
      }

      // Resolve authoritative pre-tax pricing and preserve historical tax rate (no double GST!)
      const lineTaxRate = matchedInvItemRow && matchedInvItemRow.taxRate !== undefined && item.taxRate === undefined
        ? Number(matchedInvItemRow.taxRate)
        : (item.taxRate !== undefined
            ? Number(item.taxRate)
            : (matchedInvItemRow?.taxRate !== undefined ? Number(matchedInvItemRow.taxRate) : defaultRate))

      let unitCost = Number(item.unitCost) || 0
      let exactLineTaxableOverride: number | null = null
      let exactLineTaxOverride: number | null = null

      if (matchedInvItemRow) {
        const origQty = Math.max(0.0001, Number(matchedInvItemRow.quantity) || 1)
        const origGrossWt = Number(matchedInvItemRow.grossWeight || 0)
        const rawLineTaxable = Number(matchedInvItemRow.taxableAmount || 0) > 0
          ? Number(matchedInvItemRow.taxableAmount)
          : roundCurrency(Number(matchedInvItemRow.unitPrice || 0) * origQty)
        const origLineTaxable = roundCurrency(rawLineTaxable * invDiscountScale)
        const origLineTax = matchedInvItemRow.taxAmount !== undefined
          ? roundCurrency(Number(matchedInvItemRow.taxAmount) * invDiscountScale)
          : roundCurrency((origLineTaxable * lineTaxRate) / 100)

        const prevRet = item.invoiceItemId ? (returnedByInvoiceItem.get(item.invoiceItemId) || { qty: 0, grossWt: 0, netWt: 0, taxable: 0, tax: 0, total: 0 }) : { qty: 0, grossWt: 0, netWt: 0, taxable: 0, tax: 0, total: 0 }
        const remainingLineTaxable = Math.max(0, roundCurrency(origLineTaxable - prevRet.taxable))
        const remainingLineTax = Math.max(0, roundCurrency(origLineTax - prevRet.tax))

        const remQty = origQty - prevRet.qty
        const remWt = origGrossWt - prevRet.grossWt
        const isFullRemainingQty = Math.abs(reqQty - remQty) < 0.0001
        const isFullRemainingWt = origGrossWt <= 0 || reqGross <= 0 || Math.abs(reqGross - remWt) < 0.001

        let proportion = Math.min(1, reqQty / origQty)
        if (origGrossWt > 0 && reqGross > 0) {
          if (Math.abs(reqQty - origQty) < 0.0001 && reqGross < origGrossWt - 0.0001) {
            proportion = reqGross / origGrossWt
          } else if (reqQty < origQty) {
            const qtyRatio = reqQty / origQty
            const wtRatio = reqGross / origGrossWt
            proportion = Math.abs(wtRatio - qtyRatio) < 0.01 ? qtyRatio : Math.min(qtyRatio, wtRatio)
          }
        }

        const derivedTaxable = (isFullRemainingQty && isFullRemainingWt)
          ? remainingLineTaxable
          : Math.min(remainingLineTaxable, roundCurrency(origLineTaxable * proportion))

        if (unitCost > 0) {
          const reqLineTaxable = roundCurrency(unitCost * reqQty)
          if (reqLineTaxable > remainingLineTaxable + 1.00) {
            throw new BadRequestError(
              `Return line pre-tax value (₹${reqLineTaxable.toLocaleString('en-IN')}) exceeds remaining eligible pre-tax invoice value (₹${remainingLineTaxable.toLocaleString('en-IN')}) for '${matchedInvItemRow.description}'. Ensure unit cost is pre-tax.`
            )
          }
          if (isFullRemainingQty && isFullRemainingWt && Math.abs(reqLineTaxable - remainingLineTaxable) <= 1.00) {
            exactLineTaxableOverride = remainingLineTaxable
            exactLineTaxOverride = remainingLineTax
            unitCost = roundCurrency(remainingLineTaxable / reqQty)
          }
        } else {
          unitCost = roundCurrency(derivedTaxable / reqQty)
          exactLineTaxableOverride = derivedTaxable
          if (isFullRemainingQty && isFullRemainingWt) {
            exactLineTaxOverride = remainingLineTax
          }
        }
      } else if (unitCost <= 0) {
        if (linkedInvoice && Number(linkedInvoice.totalGrossWeight) > 0 && reqGross > 0) {
          const preTaxHeader = Number(linkedInvoice.taxableAmount || linkedInvoice.subtotalAmount || 0)
          unitCost = roundCurrency((preTaxHeader / Number(linkedInvoice.totalGrossWeight)) * reqGross / reqQty)
        } else if (matchedGrnItemRow && Number(matchedGrnItemRow.unitCost) > 0) {
          const grnQty = Math.max(0.0001, Number(matchedGrnItemRow.receivedQuantity) || 1)
          const grnGross = Number(matchedGrnItemRow.receivedGrossWeight || 0)
          if (grnGross > 0 && reqGross > 0 && Math.abs(reqQty - grnQty) < 0.0001 && reqGross < grnGross - 0.0001) {
            unitCost = roundCurrency((Number(matchedGrnItemRow.unitCost) * grnQty * (reqGross / grnGross)) / reqQty)
          } else {
            unitCost = Number(matchedGrnItemRow.unitCost)
          }
        }
      }

      if (matchedInvItemRow && item.invoiceItemId) {
        const cur = returnedByInvoiceItem.get(item.invoiceItemId) || { qty: 0, grossWt: 0, netWt: 0, taxable: 0, tax: 0, total: 0 }
        returnedByInvoiceItem.set(item.invoiceItemId, {
          ...cur,
          qty: cur.qty + reqQty,
          grossWt: cur.grossWt + reqGross,
          netWt: cur.netWt + reqNet,
        })
      }
      if (grnItemId && matchedGrnItemRow) {
        const cur = returnedByGrnItem.get(grnItemId) || { qty: 0, grossWt: 0, netWt: 0, taxable: 0, tax: 0, total: 0 }
        returnedByGrnItem.set(grnItemId, {
          ...cur,
          qty: cur.qty + reqQty,
          grossWt: cur.grossWt + reqGross,
          netWt: cur.netWt + reqNet,
        })
      }

      const poItemRow = matchedInvItemRow?.poItem || matchedGrnItemRow?.poItem || null
      const origPoQty = Math.max(1, Number(matchedInvItemRow?.quantity || matchedGrnItemRow?.receivedQuantity || 1))
      const derivedMakingCharge = item.makingCharge !== undefined
        ? roundCurrency(Number(item.makingCharge))
        : (poItemRow && Number(poItemRow.makingCharge || 0) > 0
            ? roundCurrency(Number(poItemRow.makingCharge) * (reqQty / origPoQty))
            : 0)

      const sourceMeta = ((matchedInvItemRow?.metadata || matchedGrnItemRow?.metadata || null) as Record<string, any> | null)
      const createdIds: string[] = Array.isArray(sourceMeta?.createdInventoryItemIds)
        ? sourceMeta!.createdInventoryItemIds
        : []

      processedItems.push({
        ...item,
        description: item.description || matchedInvItemRow?.description || matchedGrnItemRow?.name || 'Return Item',
        hsnCode: item.hsnCode || matchedInvItemRow?.hsnCode || poItemRow?.hsnCode || '7113',
        unit: item.unit || matchedInvItemRow?.unit || matchedGrnItemRow?.unit || 'PIECE',
        metalType: item.metalType || matchedInvItemRow?.metalType || matchedGrnItemRow?.metalType || matchedInvItemRow?.grnItem?.metalType || poItemRow?.metalType || null,
        purity: item.purity || matchedInvItemRow?.purity || matchedGrnItemRow?.purity || matchedInvItemRow?.grnItem?.purity || poItemRow?.purity || null,
        quantity: reqQty,
        grossWeight: reqGross,
        netWeight: reqNet,
        fineWeight: reqFine,
        makingCharge: derivedMakingCharge,
        taxRate: lineTaxRate,
        inventoryItemId: invItemId ?? undefined,
        grnItemId: grnItemId ?? undefined,
        productId: productId ?? undefined,
        resolvedInventoryItemId: invItemId,
        resolvedCreatedInventoryItemIds: createdIds,
        resolvedGrnItemId: grnItemId,
        resolvedProductId: productId,
        unitCost,
        exactLineTaxableOverride,
        exactLineTaxOverride,
      })
    }

    const gstSummary = calculatePurchaseGst({
      items: processedItems.map(item => ({
        description: item.description,
        hsnCode: item.hsnCode || '7113',
        quantity: item.quantity || 1,
        unitPrice: item.unitCost || 0,
        grossWeight: item.grossWeight || 0,
        netWeight: item.netWeight || 0,
        fineWeight: item.fineWeight || 0,
        taxRate: item.taxRate !== undefined ? item.taxRate : defaultRate,
      })),
      isInterState,
    })

    // Reconcile exact paise when full original invoice lines are returned
    let totalSubtotal = 0
    let totalTaxable = 0
    let totalCgst = 0
    let totalSgst = 0
    let totalIgst = 0
    let totalTax = 0
    let totalGross = 0
    let totalNet = 0
    let totalFine = 0
    let totalMakingReversed = 0

    const itemsData = processedItems.map((item, idx) => {
      const calc = gstSummary.items[idx]!
      const lineTaxable = item.exactLineTaxableOverride !== null ? roundCurrency(item.exactLineTaxableOverride) : calc.taxableAmount
      let lineCgst = calc.cgstAmount
      let lineSgst = calc.sgstAmount
      let lineIgst = calc.igstAmount
      let lineTax = calc.totalTaxAmount

      if (item.exactLineTaxOverride !== null) {
        lineTax = roundCurrency(item.exactLineTaxOverride)
        if (isInterState) {
          lineIgst = lineTax
          lineCgst = 0
          lineSgst = 0
        } else {
          lineCgst = roundCurrency(lineTax / 2)
          lineSgst = roundCurrency(lineTax - lineCgst)
          lineIgst = 0
        }
      } else if (item.exactLineTaxableOverride !== null) {
        if (isInterState) {
          lineIgst = roundCurrency((lineTaxable * calc.taxRate) / 100)
          lineTax = lineIgst
          lineCgst = 0
          lineSgst = 0
        } else {
          lineCgst = roundCurrency((lineTaxable * calc.cgstRate) / 100)
          lineSgst = roundCurrency((lineTaxable * calc.sgstRate) / 100)
          lineTax = roundCurrency(lineCgst + lineSgst)
          lineIgst = 0
        }
      }

      const lineTotal = roundCurrency(lineTaxable + lineTax)
      const gross = item.grossWeight || 0
      const net = item.netWeight || 0
      const fine = item.fineWeight || 0

      totalSubtotal = roundCurrency(totalSubtotal + lineTaxable)
      totalTaxable = roundCurrency(totalTaxable + lineTaxable)
      totalCgst = roundCurrency(totalCgst + lineCgst)
      totalSgst = roundCurrency(totalSgst + lineSgst)
      totalIgst = roundCurrency(totalIgst + lineIgst)
      totalTax = roundCurrency(totalTax + lineTax)
      totalGross = roundCurrency(totalGross + gross)
      totalNet = roundCurrency(totalNet + net)
      totalFine = roundCurrency(totalFine + fine)
      totalMakingReversed = roundCurrency(totalMakingReversed + (item.makingCharge || 0))

      return {
        invoiceItemId: item.invoiceItemId ?? null,
        grnItemId: item.resolvedGrnItemId ?? null,
        inventoryItemId: item.resolvedInventoryItemId ?? null,
        productId: item.resolvedProductId ?? null,
        description: item.description,
        hsnCode: calc.hsnCode,
        unit: item.unit || 'PIECE',
        metalType: item.metalType ?? null,
        purity: item.purity ?? null,
        quantity: calc.quantity,
        grossWeight: gross,
        netWeight: net,
        fineWeight: fine,
        unitCost: calc.unitPrice,
        makingCharge: item.makingCharge || 0,
        taxableAmount: lineTaxable,
        taxRate: calc.taxRate,
        cgstRate: calc.cgstRate,
        sgstRate: calc.sgstRate,
        igstRate: calc.igstRate,
        cgstAmount: lineCgst,
        sgstAmount: lineSgst,
        igstAmount: lineIgst,
        taxAmount: lineTax,
        totalAmount: lineTotal,
        reason: item.reason ?? null,
      }
    })

    const grandTotal = roundCurrency(totalTaxable + totalTax)

    // Pre-validate that resolved inventory items exist and are IN_STOCK with sufficient quantity & weight FIRST
    for (const itemDto of processedItems) {
      const multiIds: string[] = Array.isArray(itemDto.resolvedCreatedInventoryItemIds)
        ? itemDto.resolvedCreatedInventoryItemIds
        : []
      if (multiIds.length > 1) {
        const inStockPieces = await resolveInStockPiecesForReturn(tx, dto.companyId, multiIds, itemDto.inventoryItemId)
        const neededCount = Math.max(1, Math.round(itemDto.quantity || 1))
        if (inStockPieces.length < neededCount) {
          throw new BadRequestError(
            `Insufficient in-stock pieces to return for '${itemDto.description}': available ${inStockPieces.length}, requested ${neededCount}.`
          )
        }
      } else if (itemDto.resolvedInventoryItemId) {
        const invItem = await tx.inventoryItem.findFirst({
          where: { id: itemDto.resolvedInventoryItemId, companyId: dto.companyId },
        })
        if (!invItem) {
          throw new NotFoundError(`Inventory item '${itemDto.resolvedInventoryItemId}' not found.`)
        }
        if (invItem.status !== 'IN_STOCK') {
          throw new BadRequestError(`Inventory item '${invItem.sku || itemDto.resolvedInventoryItemId}' is not available for return (status: ${invItem.status}). Only items in stock can be returned.`)
        }
        if (Number(invItem.quantity) < (itemDto.quantity || 1)) {
          throw new BadRequestError(`Insufficient quantity to return for item '${invItem.sku}': available ${invItem.quantity}, requested ${itemDto.quantity}.`)
        }
        if (Number(invItem.grossWeight) > 0 && Number(itemDto.grossWeight) > Number(invItem.grossWeight) + 0.001) {
          throw new BadRequestError(`Return gross weight (${itemDto.grossWeight}g) exceeds available item weight (${invItem.grossWeight}g) for '${invItem.sku}'.`)
        }
      }
    }

    if (linkedInvoice && maxAllowedTotal > 0 && (prevReturnedTotalAmt + grandTotal) > (maxAllowedTotal + 1.00)) {
      throw new BadRequestError(
        `Cumulative return value (₹${(prevReturnedTotalAmt + grandTotal).toLocaleString('en-IN')}) exceeds original invoice total (₹${maxAllowedTotal.toLocaleString('en-IN')}).`
      )
    }
    if (!linkedInvoice && maxAllowedGrnPreTax > 0 && (prevReturnedTaxable + totalTaxable) > (maxAllowedGrnPreTax + 1.00)) {
      throw new BadRequestError(
        `Cumulative pre-tax return value (₹${(prevReturnedTaxable + totalTaxable).toLocaleString('en-IN')}) exceeds original GRN cost (₹${maxAllowedGrnPreTax.toLocaleString('en-IN')}).`
      )
    }

    const effectiveWarehouseId = dto.warehouseId ?? linkedGrn?.warehouseId ?? linkedInvoice?.goodsReceipt?.warehouseId ?? null

    return {
      linkedInvoice,
      linkedGrn,
      supplier,
      resolvedSupplierId,
      effectiveWarehouseId,
      isInterState,
      defaultRate,
      totalGross,
      totalNet,
      totalFine,
      totalSubtotal,
      totalTaxable,
      totalCgst,
      totalSgst,
      totalIgst,
      totalTax,
      totalMakingReversed,
      grandTotal,
      processedItems,
      itemsData,
    }
  }

  async createPurchaseReturn(dto: CreatePurchaseReturnDto, createdById?: string) {
    if (!dto.purchaseInvoiceId && !dto.goodsReceiptId) {
      throw new BadRequestError('An original Purchase Invoice or Goods Receipt (GRN) must be selected for purchase returns.')
    }

    return prisma.$transaction(async (tx) => {
      const prep = await this.prepareReturnPayload(tx, dto)
      const returnNumber = await generateSequenceCode(tx, dto.companyId, 'PRET', 6, async (code) => Boolean(await (tx.purchaseReturn as any)?.findUnique?.({ where: { returnNumber: code } })))
      const returnStatus = dto.status || 'COMPLETED'
      const willPostImmediately = returnStatus === 'POSTED' || returnStatus === 'COMPLETED'
      const debitNoteNumber = willPostImmediately
        ? await generateSequenceCode(tx, dto.companyId, 'DN', 6, async (code) => Boolean(await (tx.purchaseReturn as any)?.findUnique?.({ where: { debitNoteNumber: code } })))
        : null

      const now = new Date()
      const resolvedBranchId = dto.branchId ?? prep.linkedInvoice?.branchId ?? prep.linkedGrn?.branchId ?? null

      const pReturn = await tx.purchaseReturn.create({
        data: {
          returnNumber,
          debitNoteNumber,
          companyId: dto.companyId,
          branchId: resolvedBranchId,
          warehouseId: prep.effectiveWarehouseId,
          supplierId: prep.resolvedSupplierId,
          purchaseInvoiceId: dto.purchaseInvoiceId ?? null,
          goodsReceiptId: dto.goodsReceiptId ?? null,
          returnDate: dto.returnDate ? new Date(dto.returnDate) : now,
          reason: dto.reason,
          status: returnStatus,
          isInterState: prep.isInterState,
          taxRate: prep.defaultRate,
          totalGrossWeight: prep.totalGross,
          totalNetWeight: prep.totalNet,
          totalFineWeight: prep.totalFine,
          subtotalAmount: prep.totalSubtotal,
          makingChargesReversed: prep.totalMakingReversed,
          taxableAmount: prep.totalTaxable,
          cgstAmount: prep.totalCgst,
          sgstAmount: prep.totalSgst,
          igstAmount: prep.totalIgst,
          totalTaxAmount: prep.totalTax,
          totalAmount: prep.grandTotal,
          courierName: dto.courierName ?? null,
          trackingNumber: dto.trackingNumber ?? null,
          gatePassNo: dto.gatePassNo ?? null,
          rmaReference: dto.rmaReference ?? null,
          dispatchedAt: dto.courierName || dto.trackingNumber ? now : null,
          createdById: createdById ?? null,
          submittedAt: returnStatus !== 'DRAFT' ? now : null,
          submittedByUserId: returnStatus !== 'DRAFT' ? (createdById ?? null) : null,
          approvedAt: returnStatus === 'APPROVED' || willPostImmediately ? now : null,
          approvedByUserId: returnStatus === 'APPROVED' || willPostImmediately ? (createdById ?? null) : null,
          postedAt: willPostImmediately ? now : null,
          postedByUserId: willPostImmediately ? (createdById ?? null) : null,
          notes: dto.notes ?? null,
          items: { create: prep.itemsData },
        },
        include: { items: true },
      })

      if (willPostImmediately) {
        await this.applyPurchaseReturnEffects(
          tx,
          pReturn,
          prep.processedItems,
          prep.linkedInvoice,
          prep.linkedGrn,
          prep.supplier,
          prep.resolvedSupplierId,
          { ...dto, branchId: resolvedBranchId ?? undefined },
          createdById
        )
      } else {
        await writePurchaseAuditLog(tx, {
          companyId: dto.companyId,
          branchId: resolvedBranchId,
          entityType: 'PURCHASE_RETURN',
          entityId: pReturn.id,
          action: returnStatus === 'SUBMITTED' ? 'SUBMIT' : 'CREATE',
          performedByUserId: createdById || 'SYSTEM',
          details: { returnNumber: pReturn.returnNumber, status: returnStatus, totalAmount: prep.grandTotal },
        })
      }

      return tx.purchaseReturn.findUnique
        ? (await tx.purchaseReturn.findUnique({ where: { id: pReturn.id }, include: { items: true, supplier: true, purchaseInvoice: true, goodsReceipt: true } })) || pReturn
        : pReturn
    })
  }

  async updatePurchaseReturn(
    id: string,
    dto: UpdatePurchaseReturnDto,
    updatedByUserId: string,
    scope: Prisma.PurchaseReturnWhereInput = {}
  ) {
    return prisma.$transaction(async (tx) => {
      const existing = await tx.purchaseReturn.findFirst({
        where: { id, ...scope },
        include: { items: true },
      })
      if (!existing) throw new NotFoundError(`Purchase return '${id}' was not found.`)
      if (existing.status !== 'DRAFT') {
        throw new BadRequestError(`Only DRAFT purchase returns can be edited (current status: '${existing.status}').`)
      }

      const mergedDto = {
        companyId: existing.companyId,
        branchId: existing.branchId ?? undefined,
        warehouseId: dto.warehouseId !== undefined ? dto.warehouseId : (existing.warehouseId ?? undefined),
        supplierId: existing.supplierId,
        purchaseInvoiceId: existing.purchaseInvoiceId ?? undefined,
        goodsReceiptId: existing.goodsReceiptId ?? undefined,
        returnDate: dto.returnDate ?? existing.returnDate,
        reason: dto.reason ?? existing.reason,
        isInterState: dto.isInterState !== undefined ? dto.isInterState : existing.isInterState,
        taxRate: dto.taxRate !== undefined ? dto.taxRate : Number(existing.taxRate),
        items: dto.items ?? existing.items.map((it: any) => ({
          invoiceItemId: it.invoiceItemId ?? undefined,
          grnItemId: it.grnItemId ?? undefined,
          inventoryItemId: it.inventoryItemId ?? undefined,
          productId: it.productId ?? undefined,
          description: it.description ?? undefined,
          hsnCode: it.hsnCode ?? undefined,
          unit: it.unit ?? undefined,
          metalType: it.metalType ?? undefined,
          purity: it.purity ?? undefined,
          quantity: Number(it.quantity),
          grossWeight: Number(it.grossWeight),
          netWeight: Number(it.netWeight),
          fineWeight: Number(it.fineWeight),
          unitCost: Number(it.unitCost),
          makingCharge: Number(it.makingCharge || 0),
          taxRate: Number(it.taxRate),
          reason: it.reason ?? undefined,
        })),
      }

      const prep = await this.prepareReturnPayload(tx, mergedDto, existing.id)

      await tx.purchaseReturnItem.deleteMany({ where: { purchaseReturnId: id } })
      const updated = await tx.purchaseReturn.update({
        where: { id },
        data: {
          warehouseId: prep.effectiveWarehouseId,
          returnDate: dto.returnDate ? new Date(dto.returnDate) : existing.returnDate,
          reason: mergedDto.reason,
          isInterState: prep.isInterState,
          taxRate: prep.defaultRate,
          totalGrossWeight: prep.totalGross,
          totalNetWeight: prep.totalNet,
          totalFineWeight: prep.totalFine,
          subtotalAmount: prep.totalSubtotal,
          makingChargesReversed: prep.totalMakingReversed,
          taxableAmount: prep.totalTaxable,
          cgstAmount: prep.totalCgst,
          sgstAmount: prep.totalSgst,
          igstAmount: prep.totalIgst,
          totalTaxAmount: prep.totalTax,
          totalAmount: prep.grandTotal,
          courierName: dto.courierName !== undefined ? dto.courierName : existing.courierName,
          trackingNumber: dto.trackingNumber !== undefined ? dto.trackingNumber : existing.trackingNumber,
          gatePassNo: dto.gatePassNo !== undefined ? dto.gatePassNo : existing.gatePassNo,
          rmaReference: dto.rmaReference !== undefined ? dto.rmaReference : existing.rmaReference,
          notes: dto.notes !== undefined ? dto.notes : existing.notes,
          items: { create: prep.itemsData },
        },
        include: { items: true, supplier: true, purchaseInvoice: true, goodsReceipt: true },
      })

      await writePurchaseAuditLog(tx, {
        companyId: existing.companyId,
        branchId: existing.branchId,
        entityType: 'PURCHASE_RETURN',
        entityId: id,
        action: 'UPDATE',
        performedByUserId: updatedByUserId || 'SYSTEM',
        details: { returnNumber: existing.returnNumber, totalAmount: prep.grandTotal },
      })

      return updated
    })
  }

  private async applyPurchaseReturnEffects(
    tx: any,
    pReturn: any,
    processedItems: any[],
    linkedInvoice: any,
    linkedGrn: any,
    supplier: any,
    resolvedSupplierId: string,
    dto: { companyId: string; branchId?: string | undefined; warehouseId?: string | undefined; reason: string; returnDate?: string | Date | undefined },
    performedByUserId?: string
  ) {
    // Idempotency check: prevent duplicate ledger / inventory effects for the same return ID
    if (tx.supplierLedger?.findFirst) {
      const existingLedger = await tx.supplierLedger.findFirst({
        where: { companyId: dto.companyId, referenceType: 'PURCHASE_RETURN', referenceId: pReturn.id },
      })
      if (existingLedger && (existingLedger as any).referenceId === pReturn.id) {
        throw new BadRequestError(`Purchase return '${pReturn.returnNumber}' has already been posted to supplier ledger.`)
      }
    }

    const preferredWarehouseId = dto.warehouseId ?? pReturn.warehouseId ?? linkedGrn?.warehouseId ?? null

    // 2. Remove items from inventory / operational ledgers, validate non-negative stock & record immutable ledger
    for (const itemDto of processedItems) {
      const multiIds: string[] = Array.isArray(itemDto.resolvedCreatedInventoryItemIds)
        ? itemDto.resolvedCreatedInventoryItemIds
        : []
      const targetInvId = itemDto.resolvedInventoryItemId ?? itemDto.inventoryItemId
      if (multiIds.length > 1) {
        const neededCount = Math.max(1, Math.round(itemDto.quantity || 1))
        const inStockPieces = await resolveInStockPiecesForReturn(tx, dto.companyId, multiIds, itemDto.inventoryItemId)
        if (inStockPieces.length < neededCount) {
          throw new BadRequestError(
            `Insufficient in-stock pieces to return for '${itemDto.description}': available ${inStockPieces.length}, requested ${neededCount}.`
          )
        }
        for (const piece of inStockPieces.slice(0, neededCount)) {
          await decrementSingleInventoryItemForReturn(tx, {
            companyId: dto.companyId,
            branchId: dto.branchId ?? null,
            invItem: piece,
            pReturn,
            preferredWarehouseId,
            quantity: 1,
            grossWeight: Number(piece.grossWeight) || 0,
            netWeight: Number(piece.netWeight) || 0,
            fineWeight: Number(piece.fineWeight) || 0,
            unitCost: itemDto.unitCost || 0,
            reason: dto.reason,
            performedByUserId,
            supplierName: supplier?.name || resolvedSupplierId,
            itemMetalType: itemDto.metalType,
            itemPurity: itemDto.purity,
            upsertStockBalanceDelta,
          })
        }
      } else if (targetInvId) {
        const invItem = await tx.inventoryItem.findFirst({
          where: { id: targetInvId, companyId: dto.companyId },
        })
        if (!invItem) {
          throw new NotFoundError(`Inventory item '${targetInvId}' not found.`)
        }
        await decrementSingleInventoryItemForReturn(tx, {
          companyId: dto.companyId,
          branchId: dto.branchId ?? null,
          invItem,
          pReturn,
          preferredWarehouseId,
          quantity: itemDto.quantity,
          grossWeight: itemDto.grossWeight,
          netWeight: itemDto.netWeight,
          fineWeight: itemDto.fineWeight,
          unitCost: itemDto.unitCost || 0,
          reason: dto.reason,
          performedByUserId,
          supplierName: supplier?.name || resolvedSupplierId,
          itemMetalType: itemDto.metalType,
          itemPurity: itemDto.purity,
          upsertStockBalanceDelta,
        })
      } else if (itemDto.productId) {
        const bal = await tx.stockBalance.findFirst({
          where: {
            productId: itemDto.productId,
            companyId: dto.companyId,
            ...(preferredWarehouseId ? { warehouseId: preferredWarehouseId } : {}),
          },
        })
        if (!bal || Number(bal.quantityAvailable) < itemDto.quantity - 0.0001 || Number(bal.quantityOnHand) < itemDto.quantity - 0.0001) {
          throw new BadRequestError(`Insufficient stock balance to return product ID '${itemDto.productId}'. Negative stock is not allowed.`)
        }
        await tx.stockBalance.update({
          where: { id: bal.id },
          data: {
            quantityOnHand: { decrement: itemDto.quantity },
            quantityAvailable: { decrement: itemDto.quantity },
            totalGrossWeight: { decrement: Math.min(Number(bal.totalGrossWeight || 0), Number(itemDto.grossWeight || 0)) },
            totalNetWeight: { decrement: Math.min(Number(bal.totalNetWeight || 0), Number(itemDto.netWeight || 0)) },
            totalFineWeight: { decrement: Math.min(Number(bal.totalFineWeight || 0), Number(itemDto.fineWeight || 0)) },
            lastMovementAt: new Date(),
          },
        })

        const movNumber = await generateSequenceCode(tx, dto.companyId, 'MOV', 6, async (code) => Boolean(await (tx.inventoryLedger as any)?.findUnique?.({ where: { movementNumber: code } })))
        await tx.inventoryLedger.create({
          data: {
            movementNumber: movNumber,
            companyId: dto.companyId,
            branchId: dto.branchId ?? null,
            sourceWarehouseId: bal.warehouseId,
            productId: itemDto.productId,
            quantity: itemDto.quantity,
            unit: itemDto.unit || 'PIECE',
            grossWeight: itemDto.grossWeight || 0,
            netWeight: itemDto.netWeight || 0,
            fineWeight: itemDto.fineWeight || 0,
            movementType: 'PURCHASE_RETURN',
            referenceType: 'PURCHASE_RETURN',
            referenceId: pReturn.id,
            performedByUserId: performedByUserId ?? null,
            reason: dto.reason || `Purchase Return ${pReturn.returnNumber}`,
            notes: pReturn.debitNoteNumber ? `Debit Note ${pReturn.debitNoteNumber}` : undefined,
          },
        })
      } else {
        const movNumber = await generateSequenceCode(tx, dto.companyId, 'MOV', 6, async (code) => !!(await tx.inventoryLedger.findUnique({ where: { movementNumber: code } })))
        await tx.inventoryLedger.create({
          data: {
            movementNumber: movNumber,
            companyId: dto.companyId,
            branchId: dto.branchId ?? null,
            sourceWarehouseId: preferredWarehouseId ?? null,
            quantity: itemDto.quantity || 1,
            unit: itemDto.unit || 'PIECE',
            grossWeight: itemDto.grossWeight || 0,
            netWeight: itemDto.netWeight || itemDto.grossWeight || 0,
            fineWeight: itemDto.fineWeight || 0,
            movementType: 'PURCHASE_RETURN',
            referenceType: 'PURCHASE_RETURN',
            referenceId: pReturn.id,
            performedByUserId: performedByUserId ?? null,
            reason: dto.reason || `Purchase Return ${pReturn.returnNumber}`,
            notes: `Returned to original supplier ${supplier?.name || resolvedSupplierId}${pReturn.debitNoteNumber ? ` | Debit Note ${pReturn.debitNoteNumber}` : ''}`,
          },
        })
      }
    }

    // 3. Add Supplier Ledger Debit Entry (Decreases payable liability or creates supplier credit balance)
    const totalReturnAmt = roundCurrency(Number(pReturn.totalAmount))
    await appendSupplierLedgerEntry(tx, {
      companyId: dto.companyId,
      branchId: dto.branchId ?? null,
      supplierId: resolvedSupplierId,
      transactionType: 'PURCHASE_RETURN',
      referenceType: 'PURCHASE_RETURN',
      referenceId: pReturn.id,
      debitAmount: totalReturnAmt,
      creditAmount: 0,
      transactionDate: dto.returnDate ? new Date(dto.returnDate) : new Date(),
      notes: `Purchase Return ${pReturn.returnNumber}${pReturn.debitNoteNumber ? ` / ${pReturn.debitNoteNumber}` : ''} (GST Reversed: ₹${Number(pReturn.totalTaxAmount)})`,
    })

    // 4. Reduce open balance on linked invoice & track excess supplier credit on return
    const currentInvBal = linkedInvoice ? Math.max(0, roundCurrency(Number(linkedInvoice.balanceAmount))) : 0
    const appliedToInvoice = linkedInvoice ? Math.min(currentInvBal, totalReturnAmt) : 0
    const generatedCredit = roundCurrency(totalReturnAmt - appliedToInvoice)

    if (linkedInvoice && currentInvBal > 0) {
      const newInvoiceBalance = roundCurrency(currentInvBal - appliedToInvoice)
      await tx.purchaseInvoice.update({
        where: { id: linkedInvoice.id },
        data: {
          balanceAmount: newInvoiceBalance,
          status: newInvoiceBalance === 0 ? 'PAID' : linkedInvoice.status,
        },
      })
    }

    if (generatedCredit > 0 && typeof tx.purchaseReturn?.update === 'function') {
      await tx.purchaseReturn.update({
        where: { id: pReturn.id },
        data: { supplierCreditAmount: generatedCredit },
      })
    }

    await writePurchaseAuditLog(tx, {
      companyId: dto.companyId,
      branchId: dto.branchId ?? null,
      entityType: 'PURCHASE_RETURN',
      entityId: pReturn.id,
      action: 'POST_RETURN',
      performedByUserId: performedByUserId || 'SYSTEM',
      details: {
        returnNumber: pReturn.returnNumber,
        debitNoteNumber: pReturn.debitNoteNumber ?? null,
        totalAmount: totalReturnAmt,
        appliedToInvoice,
        supplierCreditGenerated: generatedCredit,
        purchaseInvoiceId: pReturn.purchaseInvoiceId ?? null,
        goodsReceiptId: pReturn.goodsReceiptId ?? null,
      },
    })
  }

  async submitPurchaseReturn(id: string, submittedByUserId: string, scope: Prisma.PurchaseReturnWhereInput = {}) {
    return prisma.$transaction(async (tx) => {
      const existing = await tx.purchaseReturn.findFirst({ where: { id, ...scope }, include: { items: true } })
      if (!existing) throw new NotFoundError(`Purchase return '${id}' was not found.`)
      if (existing.status !== 'DRAFT') {
        throw new BadRequestError(`Only DRAFT purchase returns can be submitted (current status: '${existing.status}').`)
      }

      const updated = await tx.purchaseReturn.update({
        where: { id },
        data: {
          status: 'SUBMITTED',
          submittedAt: new Date(),
          submittedByUserId,
        },
        include: { items: true, supplier: true, purchaseInvoice: true, goodsReceipt: true },
      })

      await writePurchaseAuditLog(tx, {
        companyId: existing.companyId,
        branchId: existing.branchId,
        entityType: 'PURCHASE_RETURN',
        entityId: id,
        action: 'SUBMIT',
        performedByUserId: submittedByUserId || 'SYSTEM',
        details: { returnNumber: existing.returnNumber },
      })

      return updated
    })
  }

  async approvePurchaseReturn(
    id: string,
    approvedByUserId: string,
    scope: Prisma.PurchaseReturnWhereInput = {},
    options: ApprovePurchaseReturnDto = {}
  ) {
    return prisma.$transaction(async (tx) => {
      const existing = await tx.purchaseReturn.findFirst({
        where: {
          OR: [{ id }, { returnNumber: id }, { debitNoteNumber: id }],
          ...scope,
        },
        include: { items: true, supplier: true, purchaseInvoice: true, goodsReceipt: true },
      })
      if (!existing) throw new NotFoundError(`Purchase return '${id}' was not found.`)
      if (existing.status !== 'DRAFT' && existing.status !== 'SUBMITTED') {
        throw new BadRequestError(`Purchase return '${existing.returnNumber}' in '${existing.status}' status cannot be approved.`)
      }

      if (typeof tx.$queryRaw === 'function') {
        try {
          await tx.$queryRaw(Prisma.sql`SELECT id FROM "PurchaseReturn" WHERE id = ${existing.id} FOR UPDATE`)
        } catch {}
      }

      const postImmediately = options.postImmediately !== undefined ? options.postImmediately : true
      const now = new Date()

      if (!postImmediately) {
        const approvedOnly = await tx.purchaseReturn.update({
          where: { id: existing.id },
          data: {
            status: 'APPROVED',
            approvedAt: now,
            approvedByUserId,
            ...(options.notes ? { notes: options.notes } : {}),
          },
          include: { items: true, supplier: true, purchaseInvoice: true, goodsReceipt: true },
        })
        await writePurchaseAuditLog(tx, {
          companyId: existing.companyId,
          branchId: existing.branchId,
          entityType: 'PURCHASE_RETURN',
          entityId: existing.id,
          action: 'APPROVE',
          performedByUserId: approvedByUserId || 'SYSTEM',
          details: { returnNumber: existing.returnNumber, status: 'APPROVED' },
        })
        return approvedOnly
      }

      const debitNoteNumber = existing.debitNoteNumber || await generateSequenceCode(tx, existing.companyId, 'DN', 6, async (code) => Boolean(await (tx.purchaseReturn as any)?.findUnique?.({ where: { debitNoteNumber: code } })))

      const updated = await tx.purchaseReturn.update({
        where: { id: existing.id },
        data: {
          status: 'COMPLETED',
          debitNoteNumber,
          approvedAt: existing.approvedAt ?? now,
          approvedByUserId: existing.approvedByUserId ?? approvedByUserId,
          postedAt: now,
          postedByUserId: approvedByUserId,
          ...(options.notes ? { notes: options.notes } : {}),
        },
        include: { items: true },
      })

      await this.applyPurchaseReturnEffects(
        tx,
        updated,
        existing.items.map(it => ({
          ...it,
          quantity: Number(it.quantity),
          grossWeight: Number(it.grossWeight),
          netWeight: Number(it.netWeight),
          fineWeight: Number(it.fineWeight),
          resolvedInventoryItemId: it.inventoryItemId,
        })),
        existing.purchaseInvoice,
        existing.goodsReceipt,
        existing.supplier,
        existing.supplierId,
        {
          companyId: existing.companyId,
          branchId: existing.branchId ?? undefined,
          warehouseId: existing.warehouseId ?? undefined,
          reason: existing.reason,
          returnDate: existing.returnDate,
        },
        approvedByUserId
      )

      return tx.purchaseReturn.findUnique
        ? (await tx.purchaseReturn.findUnique({ where: { id }, include: { items: true, supplier: true, purchaseInvoice: true, goodsReceipt: true } })) || updated
        : updated
    })
  }

  async rejectPurchaseReturn(
    id: string,
    rejectedByUserId: string,
    dto: RejectPurchaseReturnDto,
    scope: Prisma.PurchaseReturnWhereInput = {}
  ) {
    return prisma.$transaction(async (tx) => {
      const existing = await tx.purchaseReturn.findFirst({
        where: {
          OR: [{ id }, { returnNumber: id }, { debitNoteNumber: id }],
          ...scope,
        },
      })
      if (!existing) throw new NotFoundError(`Purchase return '${id}' was not found.`)
      if (existing.status === 'POSTED' || existing.status === 'COMPLETED' || existing.status === 'CANCELLED') {
        throw new BadRequestError(`Purchase return '${existing.returnNumber}' in '${existing.status}' status cannot be rejected.`)
      }

      const updated = await tx.purchaseReturn.update({
        where: { id: existing.id },
        data: {
          status: 'REJECTED',
          rejectedAt: new Date(),
          rejectedByUserId,
          rejectionReason: dto.rejectionReason,
        },
        include: { items: true, supplier: true, purchaseInvoice: true, goodsReceipt: true },
      })

      await writePurchaseAuditLog(tx, {
        companyId: existing.companyId,
        branchId: existing.branchId,
        entityType: 'PURCHASE_RETURN',
        entityId: existing.id,
        action: 'REJECT',
        performedByUserId: rejectedByUserId || 'SYSTEM',
        details: { returnNumber: existing.returnNumber, rejectionReason: dto.rejectionReason },
      })

      return updated
    })
  }

  async postPurchaseReturn(
    id: string,
    postedByUserId: string,
    dto: PostPurchaseReturnDto = {},
    scope: Prisma.PurchaseReturnWhereInput = {}
  ) {
    return prisma.$transaction(async (tx) => {
      const existing = await tx.purchaseReturn.findFirst({
        where: {
          OR: [{ id }, { returnNumber: id }, { debitNoteNumber: id }],
          ...scope,
        },
        include: { items: true, supplier: true, purchaseInvoice: true, goodsReceipt: true },
      })
      if (!existing) throw new NotFoundError(`Purchase return '${id}' was not found.`)
      if (existing.status === 'POSTED' || existing.status === 'COMPLETED') {
        throw new BadRequestError(`Purchase return '${existing.returnNumber}' is already posted (duplicate posting blocked).`)
      }
      if (existing.status === 'CANCELLED' || existing.status === 'REJECTED') {
        throw new BadRequestError(`Cannot post a '${existing.status}' purchase return.`)
      }

      if (typeof tx.$queryRaw === 'function') {
        try {
          await tx.$queryRaw(Prisma.sql`SELECT id FROM "PurchaseReturn" WHERE id = ${existing.id} FOR UPDATE`)
        } catch {}
      }

      const now = new Date()
      const debitNoteNumber = existing.debitNoteNumber || await generateSequenceCode(tx, existing.companyId, 'DN', 6, async (code) => Boolean(await (tx.purchaseReturn as any)?.findUnique?.({ where: { debitNoteNumber: code } })))

      const updated = await tx.purchaseReturn.update({
        where: { id: existing.id },
        data: {
          status: 'POSTED',
          debitNoteNumber,
          approvedAt: existing.approvedAt ?? now,
          approvedByUserId: existing.approvedByUserId ?? postedByUserId,
          postedAt: now,
          postedByUserId,
          ...(dto.courierName ? { courierName: dto.courierName } : {}),
          ...(dto.trackingNumber ? { trackingNumber: dto.trackingNumber } : {}),
          ...(dto.gatePassNo ? { gatePassNo: dto.gatePassNo } : {}),
          ...(dto.rmaReference ? { rmaReference: dto.rmaReference } : {}),
          ...(dto.courierName || dto.trackingNumber ? { dispatchedAt: existing.dispatchedAt ?? now } : {}),
          ...(dto.notes ? { notes: dto.notes } : {}),
        },
        include: { items: true },
      })

      await this.applyPurchaseReturnEffects(
        tx,
        updated,
        existing.items.map(it => ({
          ...it,
          quantity: Number(it.quantity),
          grossWeight: Number(it.grossWeight),
          netWeight: Number(it.netWeight),
          fineWeight: Number(it.fineWeight),
          resolvedInventoryItemId: it.inventoryItemId,
        })),
        existing.purchaseInvoice,
        existing.goodsReceipt,
        existing.supplier,
        existing.supplierId,
        {
          companyId: existing.companyId,
          branchId: existing.branchId ?? undefined,
          warehouseId: existing.warehouseId ?? undefined,
          reason: existing.reason,
          returnDate: existing.returnDate,
        },
        postedByUserId
      )

      // Automatic Double-Entry Accounting
      await accountingEngine.postPurchaseReturn(
        {
          id: existing.id,
          companyId: existing.companyId,
          branchId: existing.branchId,
          returnNumber: existing.returnNumber,
          supplierId: existing.supplierId,
          taxableAmount: Number(existing.taxableAmount || existing.totalAmount),
          cgstAmount: Number(existing.cgstAmount || 0),
          sgstAmount: Number(existing.sgstAmount || 0),
          igstAmount: Number(existing.igstAmount || 0),
          totalAmount: Number(existing.totalAmount),
        },
        tx
      )

      return tx.purchaseReturn.findUnique
        ? (await tx.purchaseReturn.findUnique({ where: { id }, include: { items: true, supplier: true, purchaseInvoice: true, goodsReceipt: true } })) || updated
        : updated
    })
  }

  async completePurchaseReturn(
    id: string,
    completedByUserId: string,
    dto: PostPurchaseReturnDto = {},
    scope: Prisma.PurchaseReturnWhereInput = {}
  ) {
    return prisma.$transaction(async (tx) => {
      const existing = await tx.purchaseReturn.findFirst({
        where: {
          OR: [{ id }, { returnNumber: id }, { debitNoteNumber: id }],
          ...scope,
        },
      })
      if (!existing) throw new NotFoundError(`Purchase return '${id}' was not found.`)
      if (existing.status !== 'POSTED') {
        throw new BadRequestError(`Only POSTED purchase returns can be marked COMPLETED (current status: '${existing.status}').`)
      }

      const now = new Date()
      const updated = await tx.purchaseReturn.update({
        where: { id: existing.id },
        data: {
          status: 'COMPLETED',
          ...(dto.courierName ? { courierName: dto.courierName } : {}),
          ...(dto.trackingNumber ? { trackingNumber: dto.trackingNumber } : {}),
          ...(dto.gatePassNo ? { gatePassNo: dto.gatePassNo } : {}),
          ...(dto.rmaReference ? { rmaReference: dto.rmaReference } : {}),
          ...(dto.courierName || dto.trackingNumber ? { dispatchedAt: existing.dispatchedAt ?? now } : {}),
          ...(dto.notes ? { notes: dto.notes } : {}),
        },
        include: { items: true, supplier: true, purchaseInvoice: true, goodsReceipt: true },
      })

      await writePurchaseAuditLog(tx, {
        companyId: existing.companyId,
        branchId: existing.branchId,
        entityType: 'PURCHASE_RETURN',
        entityId: existing.id,
        action: 'COMPLETE',
        performedByUserId: completedByUserId || 'SYSTEM',
        details: { returnNumber: existing.returnNumber, courierName: dto.courierName, trackingNumber: dto.trackingNumber },
      })

      return updated
    })
  }

  async cancelPurchaseReturn(
    id: string,
    cancelledByUserId: string,
    dto: CancelPurchaseReturnDto = {},
    scope: Prisma.PurchaseReturnWhereInput = {}
  ) {
    return prisma.$transaction(async (tx) => {
      const existing = await tx.purchaseReturn.findFirst({
        where: {
          OR: [{ id }, { returnNumber: id }, { debitNoteNumber: id }],
          ...scope,
        },
      })
      if (!existing) throw new NotFoundError(`Purchase return '${id}' was not found.`)
      if (existing.status === 'POSTED' || existing.status === 'COMPLETED') {
        throw new BadRequestError(`Posted/completed purchase return '${existing.returnNumber}' cannot be cancelled.`)
      }
      if (existing.status === 'CANCELLED') {
        throw new BadRequestError(`Purchase return '${existing.returnNumber}' is already cancelled.`)
      }

      const reasonText = dto.cancellationReason || dto.reason || 'Cancelled before posting'
      const updated = await tx.purchaseReturn.update({
        where: { id: existing.id },
        data: {
          status: 'CANCELLED',
          cancelledAt: new Date(),
          cancelledByUserId,
          cancellationReason: reasonText,
        },
        include: { items: true, supplier: true, purchaseInvoice: true, goodsReceipt: true },
      })

      await writePurchaseAuditLog(tx, {
        companyId: existing.companyId,
        branchId: existing.branchId,
        entityType: 'PURCHASE_RETURN',
        entityId: existing.id,
        action: 'CANCEL',
        performedByUserId: cancelledByUserId || 'SYSTEM',
        details: { returnNumber: existing.returnNumber, cancellationReason: reasonText },
      })

      return updated
    })
  }

  async adjustReturnCredit(
    id: string,
    userId: string,
    dto: AdjustReturnCreditDto,
    scope: Prisma.PurchaseReturnWhereInput = {}
  ) {
    return prisma.$transaction(async (tx) => {
      const pReturn = await tx.purchaseReturn.findFirst({
        where: {
          OR: [{ id }, { returnNumber: id }, { debitNoteNumber: id }],
          ...scope,
        },
      })
      if (!pReturn) throw new NotFoundError(`Purchase return '${id}' was not found.`)
      if (pReturn.status !== 'POSTED' && pReturn.status !== 'COMPLETED') {
        throw new BadRequestError('Only posted or completed purchase returns can adjust supplier credit.')
      }

      const availableCredit = roundCurrency(
        Number(pReturn.supplierCreditAmount) - Number(pReturn.adjustedAmount) - Number(pReturn.refundedAmount)
      )
      if (dto.amount > availableCredit + 0.01) {
        throw new BadRequestError(`Adjustment amount (₹${dto.amount}) exceeds available supplier credit (₹${availableCredit}).`)
      }

      const targetInvoice = await tx.purchaseInvoice.findFirst({
        where: { id: dto.targetInvoiceId, companyId: pReturn.companyId },
      })
      if (!targetInvoice) throw new NotFoundError(`Target invoice '${dto.targetInvoiceId}' not found.`)
      if (targetInvoice.status === 'CANCELLED') {
        throw new BadRequestError('Cannot adjust credit against a cancelled invoice.')
      }
      if (targetInvoice.supplierId !== pReturn.supplierId) {
        throw new BadRequestError('Target invoice must belong to the same supplier as the purchase return.')
      }
      const invBal = roundCurrency(Number(targetInvoice.balanceAmount))
      if (dto.amount > invBal + 0.01) {
        throw new BadRequestError(`Adjustment amount (₹${dto.amount}) exceeds invoice '${targetInvoice.invoiceNumber}' balance (₹${invBal}).`)
      }

      const applied = Math.min(invBal, roundCurrency(dto.amount))
      const newInvBal = roundCurrency(invBal - applied)
      const newInvPaid = roundCurrency(Number(targetInvoice.paidAmount) + applied)

      await tx.purchaseInvoice.update({
        where: { id: targetInvoice.id },
        data: {
          paidAmount: newInvPaid,
          balanceAmount: newInvBal,
          status: newInvBal <= 0.005 ? 'PAID' : 'PARTIALLY_PAID',
        },
      })

      const updatedReturn = await tx.purchaseReturn.update({
        where: { id: pReturn.id },
        data: {
          adjustedAmount: roundCurrency(Number(pReturn.adjustedAmount) + applied),
        },
        include: { items: true, supplier: true, purchaseInvoice: true, goodsReceipt: true },
      })

      // Informational zero-balance-delta entry in ledger so invoice cross-reference is visible without double-debiting supplier
      await appendSupplierLedgerEntry(tx, {
        companyId: pReturn.companyId,
        branchId: pReturn.branchId,
        supplierId: pReturn.supplierId,
        transactionType: 'CREDIT_ADJUSTMENT',
        referenceType: 'PURCHASE_RETURN',
        referenceId: pReturn.id,
        debitAmount: 0,
        creditAmount: 0,
        notes: `Adjusted ₹${applied} credit from ${pReturn.debitNoteNumber || pReturn.returnNumber} onto ${targetInvoice.invoiceNumber}${dto.notes ? ` (${dto.notes})` : ''}`,
      })

      await writePurchaseAuditLog(tx, {
        companyId: pReturn.companyId,
        branchId: pReturn.branchId,
        entityType: 'PURCHASE_RETURN',
        entityId: pReturn.id,
        action: 'ADJUST_CREDIT',
        performedByUserId: userId || 'SYSTEM',
        details: { targetInvoiceId: targetInvoice.id, invoiceNumber: targetInvoice.invoiceNumber, amount: applied },
      })

      return updatedReturn
    })
  }

  async refundReturnCredit(
    id: string,
    userId: string,
    dto: RefundReturnCreditDto,
    scope: Prisma.PurchaseReturnWhereInput = {}
  ) {
    return prisma.$transaction(async (tx) => {
      const pReturn = await tx.purchaseReturn.findFirst({
        where: {
          OR: [{ id }, { returnNumber: id }, { debitNoteNumber: id }],
          ...scope,
        },
      })
      if (!pReturn) throw new NotFoundError(`Purchase return '${id}' was not found.`)
      if (pReturn.status !== 'POSTED' && pReturn.status !== 'COMPLETED') {
        throw new BadRequestError('Only posted or completed purchase returns can record supplier refunds.')
      }

      const availableCredit = roundCurrency(
        Number(pReturn.supplierCreditAmount) - Number(pReturn.adjustedAmount) - Number(pReturn.refundedAmount)
      )
      if (dto.amount > availableCredit + 0.01) {
        throw new BadRequestError(`Refund amount (₹${dto.amount}) exceeds available supplier credit (₹${availableCredit}).`)
      }

      const refundAmt = roundCurrency(dto.amount)
      const updatedReturn = await tx.purchaseReturn.update({
        where: { id: pReturn.id },
        data: {
          refundedAmount: roundCurrency(Number(pReturn.refundedAmount) + refundAmt),
        },
        include: { items: true, supplier: true, purchaseInvoice: true, goodsReceipt: true },
      })

      // Refund received from supplier moves supplier balance back toward 0 (creditAmount offsets negative credit balance)
      await appendSupplierLedgerEntry(tx, {
        companyId: pReturn.companyId,
        branchId: pReturn.branchId,
        supplierId: pReturn.supplierId,
        transactionType: 'SUPPLIER_REFUND',
        referenceType: 'PURCHASE_RETURN',
        referenceId: pReturn.id,
        debitAmount: 0,
        creditAmount: refundAmt,
        transactionDate: dto.refundDate ? new Date(dto.refundDate) : new Date(),
        notes: `Supplier refund via ${dto.paymentMode || 'BANK_TRANSFER'}${dto.referenceNo ? ` (Ref: ${dto.referenceNo})` : ''} against ${pReturn.debitNoteNumber || pReturn.returnNumber}`,
      })

      await writePurchaseAuditLog(tx, {
        companyId: pReturn.companyId,
        branchId: pReturn.branchId,
        entityType: 'PURCHASE_RETURN',
        entityId: pReturn.id,
        action: 'REFUND_CREDIT',
        performedByUserId: userId || 'SYSTEM',
        details: { amount: refundAmt, paymentMode: dto.paymentMode, referenceNo: dto.referenceNo },
      })

      return updatedReturn
    })
  }

  async findPurchaseReturns(scope: Prisma.PurchaseReturnWhereInput) {
    return prisma.purchaseReturn.findMany({
      where: scope,
      include: {
        items: true,
        supplier: { select: { id: true, name: true, phone: true, supplierType: true, gstin: true, state: true, city: true } },
        purchaseInvoice: { select: { id: true, invoiceNumber: true, supplierInvoiceNo: true, invoiceDate: true, totalAmount: true, taxableAmount: true, totalTaxAmount: true, paidAmount: true, balanceAmount: true, status: true } },
        goodsReceipt: { select: { id: true, grnNumber: true, receiptDate: true } },
        warehouse: { select: { id: true, name: true } },
        branch: { select: { id: true, name: true } },
      },
      orderBy: { createdAt: 'desc' },
    })
  }

  async findReturnById(id: string, scope: Prisma.PurchaseReturnWhereInput = {}) {
    return prisma.purchaseReturn.findFirst({
      where: {
        OR: [{ id }, { returnNumber: id }, { debitNoteNumber: id }],
        ...scope,
      },
      include: {
        items: true,
        supplier: { select: { id: true, name: true, phone: true, supplierType: true, gstin: true, state: true, city: true } },
        purchaseInvoice: { select: { id: true, invoiceNumber: true, supplierInvoiceNo: true, invoiceDate: true, totalAmount: true, taxableAmount: true, totalTaxAmount: true, paidAmount: true, balanceAmount: true, status: true } },
        goodsReceipt: { select: { id: true, grnNumber: true, receiptDate: true } },
        warehouse: { select: { id: true, name: true } },
        branch: { select: { id: true, name: true } },
      },
    })
  }

  // ─── Supplier Ledger & Audit Queries ────────────────────────────────────
  async findSupplierLedger(supplierId: string, scope: Prisma.SupplierLedgerWhereInput = {}) {
    return prisma.supplierLedger.findMany({
      where: { supplierId, ...scope },
      orderBy: [{ transactionDate: 'asc' }, { createdAt: 'asc' }],
    })
  }

  async findAuditLogs(scope: Prisma.PurchaseAuditLogWhereInput) {
    return prisma.purchaseAuditLog.findMany({
      where: scope,
      orderBy: { createdAt: 'desc' },
      take: 100,
    })
  }
}

export const purchasesRepository = new PurchasesRepository()
