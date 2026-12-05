import { randomUUID } from 'node:crypto'
import { prisma } from '../lib/prisma'
import { Prisma } from '@prisma/client'
import { generateSequenceCode } from '../common/utils/sequence'
import { BadRequestError, NotFoundError, ConflictError, ForbiddenError } from '../common/errors/app-error'
import { calculatePurchaseLoyaltyPoints } from './loyalty-points'
import { customerTierService } from './customer-tier.service'
import { accountingEngine } from '../accounting/accounting-engine.service'
import {
  validateProductCategoryMatch,
  type CreateQuotationDto,
  type CreateSalesOrderDto,
  type CreateCustomerAdvanceDto,
  type UpdateCustomerAdvanceDto,
  type ApplyCustomerAdvanceDto,
  type CreateSalesInvoiceDto,
  type CreateSalesPaymentDto,
  type CreateSalesReturnDto,
  type CreateJewelleryExchangeDto,
  type CreateDeliveryNoteDto,
  type CreateStandaloneOldGoldReceiptDto,
} from './sales.types'
import type { GenerateBomFromSalesOrderDto } from './sales.validator'
import { syncSalesOrderStatusFromManufacturing } from './sales-manufacturing-sync'
import { serializeOrderBespokeNotes } from '../manufacturing/manufacturing.repository'
import type {
  SalesOrderManufacturingSummary,
  SalesOrderItemManufacturingTracking,
  CreateOrderFromSalesOrderDto,
} from '../manufacturing/manufacturing.types'

export class SalesRepository {
  // ─── Quotations ────────────────────────────────────────────────────────
  async createQuotation(dto: CreateQuotationDto, createdById?: string) {
    const quotationNumber = await generateSequenceCode(
      prisma,
      dto.companyId,
      'QT',
      6,
      async (candidate) => {
        if (typeof prisma.quotation?.findUnique === 'function') {
          return Boolean(await prisma.quotation.findUnique({ where: { quotationNumber: candidate }, select: { id: true } }))
        }
        return false
      }
    )

    let subtotal = 0
    let totalTaxable = 0
    let totalTax = 0

    const itemsData = dto.items.map(item => {
      const qty = item.quantity || 1
      const rate = item.unitRate || 0
      const lineSubtotal = qty * rate
      const taxable = lineSubtotal - (item.discountAmount || 0)
      const taxRate = item.taxRate !== undefined ? item.taxRate : 3.0
      const tax = (taxable * taxRate) / 100
      const lineTotal = taxable + tax

      subtotal += lineSubtotal
      totalTaxable += taxable
      totalTax += tax

      return {
        productId: item.productId ?? null,
        inventoryItemId: item.inventoryItemId ?? null,
        description: item.description,
        itemType: item.itemType || 'JEWELLERY',
        purity: item.purity ?? null,
        quantity: qty,
        unit: item.unit || 'PIECE',
        grossWeight: item.grossWeight || 0,
        netWeight: item.netWeight || 0,
        fineWeight: item.fineWeight || 0,
        stoneWeight: item.stoneWeight || 0,
        unitRate: rate,
        makingCharge: item.makingCharge || 0,
        wastagePercent: item.wastagePercent || 0,
        wastageWeight: item.wastageWeight || 0,
        stoneCharge: item.stoneCharge || 0,
        discountAmount: item.discountAmount || 0,
        taxableAmount: taxable,
        taxRate,
        taxAmount: tax,
        totalAmount: lineTotal,
      }
    })

    const grandTotal = totalTaxable + totalTax

    return prisma.quotation.create({
      data: {
        quotationNumber,
        companyId: dto.companyId,
        branchId: dto.branchId ?? null,
        customerId: dto.customerId ?? null,
        customerName: dto.customerName ?? null,
        customerPhone: dto.customerPhone ?? null,
        validityDate: dto.validityDate ? new Date(dto.validityDate) : null,
        status: 'DRAFT',
        subtotalAmount: subtotal,
        discountAmount: 0,
        taxableAmount: totalTaxable,
        cgstAmount: totalTax / 2,
        sgstAmount: totalTax / 2,
        igstAmount: 0,
        totalAmount: grandTotal,
        notes: dto.notes ?? null,
        createdById: createdById ?? null,
        items: { create: itemsData },
      },
      include: {
        items: true,
        customer: { select: { id: true, firstName: true, lastName: true, mobile: true } },
      },
    })
  }

  async findQuotations(scope: Prisma.QuotationWhereInput) {
    return prisma.quotation.findMany({
      where: scope,
      include: {
        items: true,
        customer: { select: { id: true, firstName: true, lastName: true, mobile: true } },
      },
      orderBy: { createdAt: 'desc' },
    })
  }

  async findQuotationById(id: string, scope: Prisma.QuotationWhereInput = {}) {
    return prisma.quotation.findFirst({
      where: { id, ...scope },
      include: {
        items: true,
        customer: { select: { id: true, firstName: true, lastName: true, mobile: true } },
      },
    })
  }

  // ─── Sales Orders ──────────────────────────────────────────────────────
  async createSalesOrder(dto: CreateSalesOrderDto, createdById?: string) {
    const orderNumber = await generateSequenceCode(
      prisma,
      dto.companyId,
      'SO',
      6,
      async (candidate) => {
        if (typeof prisma.salesOrder?.findUnique === 'function') {
          return Boolean(await prisma.salesOrder.findUnique({ where: { orderNumber: candidate }, select: { id: true } }))
        }
        return false
      }
    )

    let subtotal = 0
    let totalTaxable = 0
    let totalTax = 0

    const itemsData = dto.items.map(item => {
      const qty = item.quantity || 1
      const rate = item.unitRate || 0
      const lineSubtotal = qty * rate
      const taxable = lineSubtotal - (item.discountAmount || 0)
      const taxRate = item.taxRate !== undefined ? item.taxRate : 3.0
      const tax = (taxable * taxRate) / 100
      const lineTotal = taxable + tax

      subtotal += lineSubtotal
      totalTaxable += taxable
      totalTax += tax

      return {
        productId: item.productId ?? null,
        inventoryItemId: item.inventoryItemId ?? null,
        designId: item.designId ?? null,
        cadModelId: item.cadModelId ?? null,
        size: item.size ?? null,
        customization: item.customization ?? null,
        sku: item.sku ?? null,
        description: item.description,
        itemType: item.itemType || 'JEWELLERY',
        purity: item.purity ?? null,
        quantity: qty,
        unit: item.unit || 'PIECE',
        grossWeight: item.grossWeight || 0,
        netWeight: item.netWeight || 0,
        fineWeight: item.fineWeight || 0,
        stoneWeight: item.stoneWeight || 0,
        unitRate: rate,
        makingCharge: item.makingCharge || 0,
        wastagePercent: item.wastagePercent || 0,
        stoneCharge: item.stoneCharge || 0,
        discountAmount: item.discountAmount || 0,
        taxableAmount: taxable,
        taxRate,
        taxAmount: tax,
        totalAmount: lineTotal,
        status: 'PENDING',
      }
    })

    const grandTotal = totalTaxable + totalTax
    const advance = dto.advanceAmount || 0
    const balance = Math.max(0, grandTotal - advance)

    return prisma.salesOrder.create({
      data: {
        orderNumber,
        companyId: dto.companyId,
        branchId: dto.branchId ?? null,
        customerId: dto.customerId,
        quotationId: dto.quotationId ?? null,
        orderDate: dto.orderDate ? new Date(dto.orderDate) : new Date(),
        expectedDeliveryDate: dto.expectedDeliveryDate ? new Date(dto.expectedDeliveryDate) : null,
        status: 'CONFIRMED',
        advanceAmount: advance,
        balanceAmount: balance,
        subtotalAmount: subtotal,
        discountAmount: 0,
        taxableAmount: totalTaxable,
        cgstAmount: totalTax / 2,
        sgstAmount: totalTax / 2,
        igstAmount: 0,
        totalAmount: grandTotal,
        notes: dto.notes ?? null,
        createdById: createdById ?? null,
        items: { create: itemsData },
      },
      include: {
        items: true,
        customer: { select: { id: true, firstName: true, lastName: true, mobile: true } },
      },
    })
  }

  async findSalesOrders(scope: Prisma.SalesOrderWhereInput) {
    return prisma.salesOrder.findMany({
      where: scope,
      include: {
        items: {
          include: {
            product: { select: { id: true, name: true, sku: true, productType: true } },
            inventoryItem: { select: { id: true, productId: true } },
            design: {
              select: {
                id: true,
                designNumber: true,
                name: true,
                category: true,
                metal: true,
                purity: true,
                mainImage: true,
                cadModels: {
                  select: { id: true, cadNumber: true, name: true, version: true, status: true, previewUrl: true },
                },
              },
            },
            cadModel: {
              select: { id: true, cadNumber: true, name: true, version: true, status: true, previewUrl: true },
            },
            manufacturingOrders: {
              where: { status: { not: 'CANCELLED' } },
              select: { id: true, orderNumber: true, status: true, quantity: true },
            },
          },
        },
        customer: { select: { id: true, firstName: true, lastName: true, mobile: true } },
        manufacturingOrders: {
          where: { status: { not: 'CANCELLED' } },
          select: { id: true, orderNumber: true, status: true, quantity: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    })
  }

  async findSalesOrderById(id: string, scope: Prisma.SalesOrderWhereInput = {}) {
    return prisma.salesOrder.findFirst({
      where: { id, ...scope },
      include: {
        items: {
          include: {
            product: { select: { id: true, name: true, sku: true, productType: true } },
            inventoryItem: { select: { id: true, productId: true } },
            design: {
              select: {
                id: true,
                designNumber: true,
                name: true,
                category: true,
                metal: true,
                purity: true,
                mainImage: true,
                cadModels: {
                  select: { id: true, cadNumber: true, name: true, version: true, status: true, previewUrl: true },
                },
              },
            },
            cadModel: {
              select: { id: true, cadNumber: true, name: true, version: true, status: true, previewUrl: true },
            },
            manufacturingOrders: {
              where: { status: { not: 'CANCELLED' } },
              select: { id: true, orderNumber: true, status: true, quantity: true },
            },
          },
        },
        customer: { select: { id: true, firstName: true, lastName: true, mobile: true } },
        customerAdvances: true,
        salesInvoices: true,
        manufacturingOrders: {
          where: { status: { not: 'CANCELLED' } },
          include: {
            bom: { select: { id: true, bomNumber: true, name: true } },
            product: { select: { id: true, name: true, sku: true } },
            jobCards: { select: { id: true, status: true } },
          },
          orderBy: { createdAt: 'desc' },
        },
      },
    })
  }

  async deleteSalesOrder(id: string, companyId: string, branchId?: string) {
    const order = await prisma.salesOrder.findFirstOrThrow({
      where: {
        id,
        companyId,
        ...(branchId ? { OR: [{ branchId }, { branchId: null }] } : {}),
      },
      include: {
        manufacturingOrders: true,
      },
    })

    // Unlink any manufacturing orders
    if (order.manufacturingOrders && order.manufacturingOrders.length > 0) {
      await prisma.manufacturingOrder.updateMany({
        where: { salesOrderId: order.id },
        data: { salesOrderId: null, salesOrderItemId: null },
      })
    }

    // Delete items and the order
    await prisma.salesOrderItem.deleteMany({
      where: { salesOrderId: order.id },
    })

    return prisma.salesOrder.delete({
      where: { id: order.id },
    })
  }

  // ─── Customer Advances ─────────────────────────────────────────────────
  async createCustomerAdvance(dto: CreateCustomerAdvanceDto, receivedById?: string) {
    const cleanBranchId = dto.branchId?.trim()
    if (!cleanBranchId) {
      throw new BadRequestError('A valid authorized branchId is required to record a customer advance.')
    }
    const cleanAmount = Math.round(Number(dto.amount) * 100) / 100
    if (!Number.isFinite(cleanAmount) || cleanAmount <= 0) {
      throw new BadRequestError('Advance amount must be greater than zero.')
    }

    return prisma.$transaction(async (tx) => {
      // Verify customer exists within the authenticated company scope
      const customer = await tx.customer.findFirst({
        where: {
          id: dto.customerId,
          companyId: dto.companyId,
        },
        select: { id: true },
      })
      if (!customer) {
        throw new NotFoundError('CUSTOMER_NOT_FOUND: Customer was not found in your company scope.')
      }

      // Verify branch exists and belongs to the authenticated company scope
      const branch = await tx.branch.findFirst({
        where: {
          id: cleanBranchId,
          companyId: dto.companyId,
          status: 'ACTIVE',
        },
        select: { id: true },
      })
      if (!branch) {
        throw new ForbiddenError('BRANCH_NOT_AUTHORIZED: Target branch does not belong to your company or is inactive.')
      }

      const advanceNumber = await generateSequenceCode(
        tx,
        dto.companyId,
        'ADV',
        6,
        async (candidate) => {
          if (typeof tx.customerAdvance?.findUnique === 'function') {
            return Boolean(await tx.customerAdvance.findUnique({ where: { advanceNumber: candidate }, select: { id: true } }))
          }
          return false
        }
      )
      // Validate product category compatibility if a product is linked
      let resolvedProductId: string | null = null
      if (dto.productId) {
        const product = await tx.product.findFirst({
          where: {
            OR: [
              { id: dto.productId },
              { sku: dto.productId },
            ],
            ...(dto.companyId ? { companyId: dto.companyId } : {}),
          },
          include: { category: true },
        })
        if (!product) {
          throw new BadRequestError(`Linked catalogue product '${dto.productId}' was not found.`)
        }
        validateProductCategoryMatch(dto.category || 'NOT_SPECIFIED', product)
        resolvedProductId = product.id
      }

      const advance = await tx.customerAdvance.create({
        data: {
          advanceNumber,
          companyId: dto.companyId,
          branchId: branch.id,
          customerId: dto.customerId,
          salesOrderId: dto.salesOrderId ?? null,
          advanceDate: dto.advanceDate ? new Date(dto.advanceDate) : new Date(),
          amount: cleanAmount,
          category: dto.category || 'NOT_SPECIFIED',
          productId: resolvedProductId,
          itemDescription: dto.itemDescription ?? null,
          paymentMode: dto.paymentMode || 'CASH',
          referenceNo: dto.referenceNo ?? null,
          status: 'FULLY_PAID',
          adjustedAmount: 0,
          notes: dto.notes ?? null,
          receivedById: receivedById ?? null,
        },
        include: {
          customer: { select: { id: true, firstName: true, lastName: true, mobile: true, email: true, city: true } },
          product: { select: { id: true, sku: true, name: true, metalType: true, productType: true, purity: true, sellingPrice: true } },
        },
      })

      // Add Customer Ledger Credit Entry (Decreases balance customer owes / records store liability to customer)
      const lastLedger = await tx.customerLedger.findFirst({
        where: { customerId: dto.customerId },
        orderBy: { createdAt: 'desc' },
      })
      const prevBalance = lastLedger ? Number(lastLedger.balanceAmount) : 0
      const newBalance = Math.round((prevBalance - cleanAmount) * 100) / 100

      const txnNum = `TXN-ADV-${Date.now().toString(36).toUpperCase()}-${Math.floor(1000 + Math.random() * 9000)}`
      await tx.customerLedger.create({
        data: {
          transactionNumber: txnNum,
          companyId: dto.companyId,
          branchId: branch.id,
          customerId: dto.customerId,
          transactionType: 'ADVANCE_RECEIPT',
          referenceType: 'CUSTOMER_ADVANCE',
          referenceId: advance.id,
          debitAmount: 0,
          creditAmount: cleanAmount,
          balanceAmount: newBalance,
          notes: `Customer Advance ${advance.advanceNumber}${dto.category && dto.category !== 'NOT_SPECIFIED' ? ` [${dto.category}]` : ''}`,
        },
      })

      // Record Security Audit Event
      let validUserId: string | null = null
      if (receivedById) {
        const userExists = await tx.user.findUnique({ where: { id: receivedById } })
        if (userExists) validUserId = receivedById
      }
      await tx.securityAuditEvent.create({
        data: {
          userId: validUserId,
          action: 'CUSTOMER_ADVANCE_RECORDED',
          actor: receivedById || 'SYSTEM',
          targetType: 'CustomerAdvance',
          targetId: advance.id,
          details: {
            advanceNumber,
            companyId: dto.companyId,
            branchId: branch.id,
            customerId: dto.customerId,
            amount: cleanAmount,
            category: dto.category || 'NOT_SPECIFIED',
            productId: dto.productId || null,
          },
        },
      })

      // Automatic Double-Entry Accounting
      await accountingEngine.postCustomerAdvance(
        {
          id: advance.id,
          companyId: dto.companyId,
          branchId: branch.id,
          advanceNumber: advance.advanceNumber,
          customerId: dto.customerId,
          paymentMode: advance.paymentMode,
          amount: cleanAmount,
        },
        tx
      )

      return advance
    })
  }

  async findCustomerAdvances(scope: Prisma.CustomerAdvanceWhereInput) {
    return prisma.customerAdvance.findMany({
      where: scope,
      include: {
        customer: { select: { id: true, firstName: true, lastName: true, mobile: true, email: true, city: true } },
        product: { select: { id: true, sku: true, name: true, metalType: true, productType: true, purity: true, sellingPrice: true } },
        invoice: { select: { id: true, invoiceNumber: true, invoiceDate: true, grandTotal: true, paidAmount: true, balanceAmount: true, status: true } },
      },
      orderBy: { createdAt: 'desc' },
    })
  }

  async findCustomerAdvanceById(id: string, scope: Prisma.CustomerAdvanceWhereInput = {}) {
    return prisma.customerAdvance.findFirst({
      where: { id, ...scope },
      include: {
        customer: { select: { id: true, firstName: true, lastName: true, mobile: true, email: true, city: true } },
        product: { select: { id: true, sku: true, name: true, metalType: true, productType: true, purity: true, sellingPrice: true } },
        invoice: { select: { id: true, invoiceNumber: true, invoiceDate: true, grandTotal: true, paidAmount: true, balanceAmount: true, status: true } },
      },
    })
  }

  async updateCustomerAdvance(id: string, dto: UpdateCustomerAdvanceDto, updatedById?: string, scope: Prisma.CustomerAdvanceWhereInput = {}) {
    return prisma.$transaction(async (tx) => {
      const existing = await tx.customerAdvance.findFirst({
        where: { id, ...scope },
        include: { product: { include: { category: true } } },
      })
      if (!existing) {
        throw new NotFoundError('ADVANCE_NOT_FOUND: Customer advance record not found.')
      }
      if (existing.status === 'CANCELLED' || existing.status === 'REFUNDED') {
        throw new BadRequestError(`INVALID_ADVANCE_STATUS: Cannot update a ${existing.status} customer advance.`)
      }

      const targetCategory = dto.category || existing.category
      const targetProductId = dto.productId !== undefined ? dto.productId : existing.productId
      let resolvedProductId: string | null | undefined = undefined

      if (targetProductId) {
        const product = await tx.product.findFirst({
          where: {
            OR: [
              { id: targetProductId },
              { sku: targetProductId },
            ],
            companyId: existing.companyId,
          },
          include: { category: true },
        })
        if (!product) {
          throw new BadRequestError(`Linked catalogue product '${targetProductId}' was not found.`)
        }
        validateProductCategoryMatch(targetCategory, product)
        resolvedProductId = product.id
      } else if (dto.productId === null) {
        resolvedProductId = null
      }

      const updated = await tx.customerAdvance.update({
        where: { id },
        data: {
          ...(dto.category ? { category: dto.category } : {}),
          ...(resolvedProductId !== undefined ? { productId: resolvedProductId } : {}),
          ...(dto.itemDescription !== undefined ? { itemDescription: dto.itemDescription } : {}),
          ...(dto.notes !== undefined ? { notes: dto.notes } : {}),
        },
        include: {
          customer: { select: { id: true, firstName: true, lastName: true, mobile: true, email: true, city: true } },
          product: { select: { id: true, sku: true, name: true, metalType: true, productType: true, purity: true, sellingPrice: true } },
          invoice: { select: { id: true, invoiceNumber: true, invoiceDate: true, grandTotal: true, paidAmount: true, balanceAmount: true, status: true } },
        },
      })

      let validUserId: string | null = null
      if (updatedById) {
        const userExists = await tx.user.findUnique({ where: { id: updatedById } })
        if (userExists) validUserId = updatedById
      }
      await tx.securityAuditEvent.create({
        data: {
          userId: validUserId,
          action: 'CUSTOMER_ADVANCE_INTENDED_ITEM_UPDATED',
          actor: updatedById || 'SYSTEM',
          targetType: 'CustomerAdvance',
          targetId: id,
          details: {
            advanceNumber: existing.advanceNumber,
            previousCategory: existing.category,
            newCategory: dto.category || existing.category,
            previousProductId: existing.productId,
            newProductId: dto.productId !== undefined ? dto.productId : existing.productId,
            previousDescription: existing.itemDescription,
            newDescription: dto.itemDescription !== undefined ? dto.itemDescription : existing.itemDescription,
          },
        },
      })

      return updated
    })
  }

  async deleteCustomerAdvance(
    id: string,
    deletedById?: string,
    scope: Prisma.CustomerAdvanceWhereInput = {}
  ) {
    return prisma.$transaction(async (tx) => {
      if (typeof (tx as any).$executeRaw === 'function') {
        await (tx as any).$executeRaw`SELECT id FROM "CustomerAdvance" WHERE id = ${id} FOR UPDATE`
      }

      const existing = await tx.customerAdvance.findFirst({
        where: { id, ...scope },
        include: {
          customer: { select: { id: true, firstName: true, lastName: true, mobile: true, email: true, city: true } },
          product: { select: { id: true, sku: true, name: true, metalType: true, productType: true, purity: true, sellingPrice: true } },
          invoice: { select: { id: true, invoiceNumber: true, invoiceDate: true, grandTotal: true, paidAmount: true, balanceAmount: true, status: true } },
        },
      })
      if (!existing) {
        throw new NotFoundError('ADVANCE_NOT_FOUND: Customer advance record not found.')
      }

      if (existing.status === 'CANCELLED' || existing.status === 'REFUNDED') {
        throw new BadRequestError(`ADVANCE_ALREADY_CANCELLED: Customer advance ${existing.advanceNumber} is already ${existing.status}.`)
      }

      const adjustedAmt = Math.round(Number(existing.adjustedAmount || 0) * 100) / 100
      if (adjustedAmt > 0 || existing.status === 'CONVERTED') {
        throw new BadRequestError('ADVANCE_ALREADY_ADJUSTED: Cannot cancel or delete an advance that has already been adjusted against a sales invoice.')
      }

      const advanceAmount = Math.round(Number(existing.amount || 0) * 100) / 100

      const cancelled = await tx.customerAdvance.update({
        where: { id: existing.id },
        data: {
          status: 'CANCELLED',
        },
        include: {
          customer: { select: { id: true, firstName: true, lastName: true, mobile: true, email: true, city: true } },
          product: { select: { id: true, sku: true, name: true, metalType: true, productType: true, purity: true, sellingPrice: true } },
          invoice: { select: { id: true, invoiceNumber: true, invoiceDate: true, grandTotal: true, paidAmount: true, balanceAmount: true, status: true } },
        },
      })

      // Reverse associated GL journal entry cleanly (updates account balances as well)
      await accountingEngine.reverseJournalEntry(
        {
          companyId: existing.companyId,
          sourceTransactionType: 'CUSTOMER_ADVANCE',
          sourceTransactionId: existing.id,
          reason: `Customer advance ${existing.advanceNumber} cancelled`,
          ...(deletedById ? { userId: deletedById } : {}),
        },
        tx
      )

      // Post compensating Customer Ledger entry to restore running balance
      const lastLedger = await tx.customerLedger.findFirst({
        where: { customerId: existing.customerId },
        orderBy: { createdAt: 'desc' },
      })
      const prevBalance = lastLedger ? Number(lastLedger.balanceAmount) : 0
      const restoredBalance = Math.round((prevBalance + advanceAmount) * 100) / 100

      const txnNum = `TXN-ADV-REV-${Date.now().toString(36).toUpperCase()}-${Math.floor(1000 + Math.random() * 9000)}`
      await tx.customerLedger.create({
        data: {
          transactionNumber: txnNum,
          companyId: existing.companyId,
          branchId: existing.branchId ?? null,
          customerId: existing.customerId,
          transactionType: 'ADVANCE_REVERSAL',
          referenceType: 'CUSTOMER_ADVANCE',
          referenceId: existing.id,
          debitAmount: advanceAmount,
          creditAmount: 0,
          balanceAmount: restoredBalance,
          notes: `Reversal for cancelled Customer Advance ${existing.advanceNumber}`,
        },
      })

      let validUserId: string | null = null
      if (deletedById) {
        const userExists = await tx.user.findUnique({ where: { id: deletedById } })
        if (userExists) validUserId = deletedById
      }
      await tx.securityAuditEvent.create({
        data: {
          userId: validUserId,
          action: 'CUSTOMER_ADVANCE_CANCELLED',
          actor: deletedById || 'SYSTEM',
          targetType: 'CustomerAdvance',
          targetId: existing.id,
          details: {
            advanceNumber: existing.advanceNumber,
            companyId: existing.companyId,
            branchId: existing.branchId,
            amount: advanceAmount,
            previousStatus: existing.status,
            newStatus: 'CANCELLED',
          },
        },
      })

      return cancelled
    })
  }

  async applyCustomerAdvanceToInvoice(
    advanceId: string,
    dto: ApplyCustomerAdvanceDto,
    userId?: string,
    scope: Prisma.CustomerAdvanceWhereInput = {}
  ) {
    return prisma.$transaction(async (tx) => {
      // Acquire row-level locks to prevent concurrent double-adjustment race conditions
      if (typeof (tx as any).$executeRaw === 'function') {
        await (tx as any).$executeRaw`SELECT id FROM "CustomerAdvance" WHERE id = ${advanceId} FOR UPDATE`
        await (tx as any).$executeRaw`SELECT id FROM "SalesInvoice" WHERE id = ${dto.invoiceId} FOR UPDATE`
      }

      const advance = await tx.customerAdvance.findFirst({
        where: { id: advanceId, ...scope },
        include: { customer: true, product: true },
      })
      if (!advance) {
        throw new NotFoundError('ADVANCE_NOT_FOUND: Customer advance record not found.')
      }
      if (advance.status === 'REFUNDED' || advance.status === 'CANCELLED') {
        throw new BadRequestError(`INVALID_ADVANCE_STATUS: Advance is already ${advance.status} and cannot be applied.`)
      }

      const totalAdvance = Math.round(Number(advance.amount) * 100) / 100
      const currentAdjusted = Math.round(Number(advance.adjustedAmount) * 100) / 100
      const remainingAdvance = Math.max(0, Math.round((totalAdvance - currentAdjusted) * 100) / 100)

      if (remainingAdvance <= 0) {
        throw new BadRequestError('ADVANCE_EXHAUSTED: This advance has already been fully applied.')
      }

      const invoice = await tx.salesInvoice.findUnique({
        where: { id: dto.invoiceId },
        include: { customer: true },
      })
      if (!invoice) {
        throw new NotFoundError('INVOICE_NOT_FOUND: Sales invoice not found.')
      }

      // Check customer match
      if (invoice.customerId !== advance.customerId) {
        throw new BadRequestError('CUSTOMER_MISMATCH: Advance customer does not match the invoice customer.')
      }

      // Check tenant/company scope match
      if (invoice.companyId !== advance.companyId) {
        throw new ForbiddenError('COMPANY_MISMATCH: Advance company scope does not match the invoice company.')
      }

      // Check branch isolation between advance and invoice
      if (advance.branchId && invoice.branchId && advance.branchId !== invoice.branchId) {
        throw new ForbiddenError('BRANCH_MISMATCH: Advance branch does not match the sales invoice branch.')
      }

      if (invoice.status === 'CANCELLED' || invoice.status === 'RETURNED') {
        throw new BadRequestError(`INVALID_INVOICE_STATUS: Cannot apply advance to invoice with status ${invoice.status}.`)
      }

      const invoiceBalance = Math.round(Number(invoice.balanceAmount) * 100) / 100
      if (invoiceBalance <= 0) {
        throw new BadRequestError('INVOICE_ALREADY_PAID: The specified invoice has no outstanding balance.')
      }

      // Prevent duplicate adjustment of the same advance against the same invoice
      const existingAdjustment = await tx.salesPayment.findFirst({
        where: {
          salesInvoiceId: invoice.id,
          paymentMode: 'CUSTOMER_ADVANCE',
          referenceNo: advance.advanceNumber,
        },
        select: { id: true, paymentNumber: true, amount: true },
      })
      if (existingAdjustment) {
        throw new ConflictError(
          `DUPLICATE_ADVANCE_ADJUSTMENT: Advance ${advance.advanceNumber} has already been adjusted against invoice ${invoice.invoiceNumber} (Payment ${existingAdjustment.paymentNumber}).`
        )
      }

      // Amount to apply
      let amountToApply = Math.min(remainingAdvance, invoiceBalance)
      if (dto.amount !== undefined) {
        const requestedAmt = Math.round(Number(dto.amount) * 100) / 100
        if (!Number.isFinite(requestedAmt) || requestedAmt <= 0) {
          throw new BadRequestError('INVALID_AMOUNT: Applied amount must be greater than zero.')
        }
        if (requestedAmt > remainingAdvance) {
          throw new BadRequestError(`EXCEEDS_ADVANCE_BALANCE: Cannot apply ${requestedAmt}, only ${remainingAdvance} available in advance.`)
        }
        if (requestedAmt > invoiceBalance) {
          throw new BadRequestError(`EXCEEDS_INVOICE_BALANCE: Cannot apply ${requestedAmt}, invoice balance is ${invoiceBalance}.`)
        }
        amountToApply = requestedAmt
      }

      // Update SalesInvoice paid and balance amounts
      const newPaidAmount = Math.round((Number(invoice.paidAmount) + amountToApply) * 100) / 100
      const newBalanceAmount = Math.max(0, Math.round((Number(invoice.grandTotal) - newPaidAmount) * 100) / 100)
      const newInvoiceStatus = newBalanceAmount === 0 ? 'PAID' : 'PARTIALLY_PAID'

      await tx.salesInvoice.update({
        where: { id: invoice.id },
        data: {
          paidAmount: newPaidAmount,
          balanceAmount: newBalanceAmount,
          status: newInvoiceStatus,
        },
      })

      // Update CustomerAdvance
      const newAdjustedAmount = Math.round((currentAdjusted + amountToApply) * 100) / 100
      const newRemainingAdvance = Math.max(0, Math.round((totalAdvance - newAdjustedAmount) * 100) / 100)
      const newAdvanceStatus = newRemainingAdvance === 0 ? 'CONVERTED' : 'PARTIALLY_PAID'

      const updatedAdvance = await tx.customerAdvance.update({
        where: { id: advance.id },
        data: {
          adjustedAmount: newAdjustedAmount,
          invoiceId: invoice.id,
          status: newAdvanceStatus,
        },
        include: {
          customer: { select: { id: true, firstName: true, lastName: true, mobile: true, email: true, city: true } },
          product: { select: { id: true, sku: true, name: true, metalType: true, productType: true, purity: true, sellingPrice: true } },
          invoice: { select: { id: true, invoiceNumber: true, invoiceDate: true, grandTotal: true, paidAmount: true, balanceAmount: true, status: true } },
        },
      })

      // Create SalesPayment against the invoice
      const paymentNumber = await generateSequenceCode(
        tx,
        invoice.companyId,
        'PAY',
        6,
        async (candidate) => {
          if (typeof tx.salesPayment?.findUnique === 'function') {
            return Boolean(await tx.salesPayment.findUnique({ where: { paymentNumber: candidate }, select: { id: true } }))
          }
          return false
        }
      )
      await tx.salesPayment.create({
        data: {
          paymentNumber,
          companyId: invoice.companyId,
          branchId: invoice.branchId ?? advance.branchId ?? null,
          customerId: invoice.customerId,
          salesInvoiceId: invoice.id,
          paymentMode: 'CUSTOMER_ADVANCE',
          referenceNo: advance.advanceNumber,
          amount: amountToApply,
          receivedById: userId ?? null,
          notes: `Adjusted from Customer Advance ${advance.advanceNumber}`,
        },
      })

      // Add Customer Ledger Entry representing the adjustment
      const lastLedger = await tx.customerLedger.findFirst({
        where: { customerId: advance.customerId },
        orderBy: { createdAt: 'desc' },
      })
      const currentLedgerBalance = lastLedger ? Number(lastLedger.balanceAmount) : 0

      const txnNum = `TXN-ADJ-${Date.now().toString(36).toUpperCase()}-${Math.floor(1000 + Math.random() * 9000)}`
      await tx.customerLedger.create({
        data: {
          transactionNumber: txnNum,
          companyId: advance.companyId,
          branchId: advance.branchId ?? invoice.branchId ?? null,
          customerId: advance.customerId,
          transactionType: 'ADVANCE_ADJUSTMENT',
          referenceType: 'SALES_INVOICE',
          referenceId: invoice.id,
          debitAmount: 0,
          creditAmount: 0,
          balanceAmount: currentLedgerBalance,
          notes: `Adjusted advance ${advance.advanceNumber} (Rs. ${amountToApply}) against invoice ${invoice.invoiceNumber}`,
        },
      })

      // Audit Log
      let validUserId: string | null = null
      if (userId) {
        const userExists = await tx.user.findUnique({ where: { id: userId } })
        if (userExists) validUserId = userId
      }
      await tx.securityAuditEvent.create({
        data: {
          userId: validUserId,
          action: 'CUSTOMER_ADVANCE_APPLIED_TO_INVOICE',
          actor: userId || 'SYSTEM',
          targetType: 'CustomerAdvance',
          targetId: advance.id,
          details: {
            advanceNumber: advance.advanceNumber,
            invoiceId: invoice.id,
            invoiceNumber: invoice.invoiceNumber,
            amountApplied: amountToApply,
            newAdjustedAmount,
            remainingAdvance: newRemainingAdvance,
            invoicePaidAmount: newPaidAmount,
            invoiceBalanceAmount: newBalanceAmount,
          },
        },
      })

      // Automatic Double-Entry Accounting (deterministic idempotency ID prevents duplicate GL entries)
      await accountingEngine.postCustomerAdvanceAdjustment(
        {
          id: `ADJ-${advance.id}-${invoice.id}`,
          companyId: advance.companyId,
          branchId: advance.branchId ?? invoice.branchId,
          advanceId: advance.id,
          salesInvoiceId: invoice.id,
          customerId: advance.customerId,
          amount: amountToApply,
          referenceNo: `${advance.advanceNumber}->${invoice.invoiceNumber}`,
        },
        tx
      )

      return {
        advance: updatedAdvance,
        appliedAmount: amountToApply,
        remainingAdvance: newRemainingAdvance,
        invoiceNumber: invoice.invoiceNumber,
        invoiceBalanceRemaining: newBalanceAmount,
      }
    })
  }

  // ─── POS Billing / Sales Invoice Posting (Transaction Safe) ─────────────
  async createSalesInvoice(dto: CreateSalesInvoiceDto, createdById?: string) {
    const db = (this as any).client || prisma

    const execute = async (tx: any) => {
      let invoiceNumber = (dto as any).invoiceNumber?.trim()
      if (!invoiceNumber) {
        invoiceNumber = await generateSequenceCode(
          tx,
          dto.companyId,
          'INV',
          6,
          async (code) => {
            if (typeof tx.salesInvoice?.findUnique === 'function') {
              return !!(await tx.salesInvoice.findUnique({ where: { invoiceNumber: code }, select: { id: true } }))
            }
            return false
          }
        )
      }
      // 1. Resolve Customer (support Walk-in customers seamlessly)
      let resolvedCustomerId = dto.customerId
      let customer = resolvedCustomerId && tx.customer?.findUnique ? await tx.customer.findUnique({ where: { id: resolvedCustomerId } }) : null
      if (!customer && tx.customer?.findFirst) {
        // Fallback or find Walk-in customer for this company
        customer = await tx.customer.findFirst({
          where: {
            companyId: dto.companyId,
            mobile: '9999999999',
          },
        })
        if (!customer && tx.customer?.create) {
          customer = await tx.customer.create({
            data: {
              companyId: dto.companyId,
              firstName: 'Walk-in',
              lastName: 'Customer',
              mobile: '9999999999',
              status: 'ACTIVE',
            },
          })
        }
      }
      const finalCustomerId: string = customer ? customer.id : (resolvedCustomerId || 'cust-walk-in-default')

      // 2. Validate Inventory Availability & Stock Controls
      for (const item of dto.items) {
        if (!item.quantity || item.quantity <= 0) {
          throw new BadRequestError('Item quantity must be greater than 0.')
        }

        // Diamond stock & status check
        let matchedDiamond = null
        if ((item as any).diamondId) {
          matchedDiamond = await tx.diamondMaster.findFirst({
            where: { id: (item as any).diamondId, companyId: dto.companyId },
          })
        } else if (item.barcode) {
          matchedDiamond = await tx.diamondMaster.findFirst({
            where: { barcode: item.barcode, companyId: dto.companyId },
          })
        } else if (item.sku && !item.inventoryItemId && !item.productId) {
          matchedDiamond = await tx.diamondMaster.findFirst({
            where: { sku: item.sku, companyId: dto.companyId },
          })
        }

        if (matchedDiamond) {
          if (matchedDiamond.status !== 'IN_STOCK') {
            throw new BadRequestError(`Diamond '${matchedDiamond.sku || matchedDiamond.barcode}' is no longer available for sale (status: ${matchedDiamond.status}).`)
          }
          if (dto.branchId && matchedDiamond.branchId && matchedDiamond.branchId !== dto.branchId) {
            throw new BadRequestError(`Diamond '${matchedDiamond.sku}' belongs to another branch.`)
          }
        }

        if (item.inventoryItemId) {
          const invItem = await tx.inventoryItem.findUnique({ where: { id: item.inventoryItemId } })
          if (!invItem) {
            throw new NotFoundError(`Inventory item '${item.inventoryItemId}' not found.`)
          }
          if (invItem.status !== 'IN_STOCK') {
            throw new BadRequestError(`Item '${invItem.sku || item.inventoryItemId}' is not available for sale (status: ${invItem.status}).`)
          }
          if (Number(invItem.quantity) < item.quantity) {
            throw new BadRequestError(`Insufficient stock for item '${invItem.sku}': available ${invItem.quantity}, requested ${item.quantity}.`)
          }
        } else if (item.productId && dto.warehouseId) {
          const balance = await tx.stockBalance.findFirst({
            where: {
              productId: item.productId,
              warehouseId: dto.warehouseId,
            },
          })
          const available = balance ? Number(balance.quantityAvailable) : 0
          if (available < item.quantity) {
            throw new BadRequestError(`Insufficient stock for product ID ${item.productId}: available ${available}, requested ${item.quantity}.`)
          }
        }
      }

      // 3. Compute Totals using Decimal precision
      let totalGrossWeight = 0
      let totalNetWeight = 0
      let totalFineWeight = 0
      let subtotalAmount = 0
      let totalTaxable = 0
      let totalTax = 0

      const itemsData = dto.items.map(item => {
        const qty = item.quantity
        const gross = item.grossWeight || 0
        const net = item.netWeight || 0
        const fine = item.fineWeight || 0
        const stone = item.stoneWeight || 0
        const rate = item.unitRate
        const making = item.makingCharge || 0
        const wastagePct = item.wastagePercent || 0
        const wastageWt = (net * wastagePct) / 100
        const stoneChg = item.stoneCharge || 0
        const diamondVal = item.diamondValue !== undefined ? item.diamondValue : (item.itemType === 'DIAMOND' ? rate * qty : 0)
        const metalVal = item.metalValue !== undefined ? item.metalValue : (item.itemType === 'DIAMOND' ? 0 : (net + wastageWt) * rate)
        const lineSubtotal = metalVal + making + stoneChg + diamondVal
        const discount = item.discountAmount || 0
        const taxable = Math.max(0, lineSubtotal - discount)
        const taxRate = item.taxRate !== undefined ? item.taxRate : 3.0
        const tax = (taxable * taxRate) / 100
        const lineTotal = taxable + tax

        totalGrossWeight += gross
        totalNetWeight += net
        totalFineWeight += fine
        subtotalAmount += lineSubtotal
        totalTaxable += taxable
        totalTax += tax

        return {
          salesOrderItemId: item.salesOrderItemId ?? null,
          productId: item.productId ?? null,
          inventoryItemId: item.inventoryItemId ?? null,
          designId: item.designId ?? null,
          sku: item.sku ?? null,
          barcode: item.barcode ?? null,
          name: item.name,
          itemType: item.itemType || 'JEWELLERY',
          purity: item.purity ?? null,
          quantity: qty,
          unit: item.unit || 'PIECE',
          grossWeight: gross,
          netWeight: net,
          fineWeight: fine,
          stoneWeight: stone,
          unitRate: rate,
          metalRate: item.metalRate || rate,
          metalValue: metalVal,
          makingCharge: making,
          makingChargeType: item.makingChargeType || 'PER_GRAM',
          wastagePercent: wastagePct,
          wastageWeight: wastageWt,
          stoneCharge: stoneChg,
          diamondValue: diamondVal,
          discountAmount: discount,
          taxableAmount: taxable,
          taxRate,
          taxAmount: tax,
          totalAmount: lineTotal,
        }
      })

      const invoiceDiscount = dto.discountAmount || 0
      const finalTaxable = Math.max(0, totalTaxable - invoiceDiscount)
      const grandTotal = Math.round(finalTaxable + totalTax)

      // 4. Create SalesInvoice
      const invoice = await tx.salesInvoice.create({
        data: {
          invoiceNumber,
          companyId: dto.companyId,
          branchId: dto.branchId ?? null,
          customerId: finalCustomerId,
          salesOrderId: dto.salesOrderId ?? null,
          quotationId: dto.quotationId ?? null,
          status: 'POSTED',
          totalGrossWeight,
          totalNetWeight,
          totalFineWeight,
          subtotalAmount,
          discountAmount: invoiceDiscount,
          taxableAmount: finalTaxable,
          cgstAmount: totalTax / 2,
          sgstAmount: totalTax / 2,
          igstAmount: 0,
          totalTaxAmount: totalTax,
          roundOffAmount: grandTotal - (finalTaxable + totalTax),
          grandTotal,
          paidAmount: 0,
          balanceAmount: grandTotal,
          notes: dto.notes ?? null,
          createdById: createdById ?? null,
          items: { create: itemsData },
        },
        include: { items: true },
      })

      // 5. Update Inventory items and StockBalance, & record InventoryLedger SALE
      for (const itemDto of dto.items) {
        let currentItem: {
          id: string
          sku: string
          barcode?: string | null
          itemType?: string | null
          quantity: any
          status: string
          warehouseId: string | null
          productId: string | null
          fineWeight?: any
          stoneWeight?: any
          metadata?: any
        } | null = null

        if (itemDto.inventoryItemId) {
          currentItem = await tx.inventoryItem.findFirst({
            where: {
              id: itemDto.inventoryItemId,
              companyId: dto.companyId,
              ...(dto.warehouseId ? { warehouseId: dto.warehouseId } : {}),
            },
            select: {
              id: true,
              sku: true,
              barcode: true,
              itemType: true,
              quantity: true,
              status: true,
              warehouseId: true,
              productId: true,
              fineWeight: true,
              stoneWeight: true,
              metadata: true,
            },
          })
          if (!currentItem || currentItem.status !== 'IN_STOCK') {
            throw new BadRequestError(`Inventory item '${itemDto.inventoryItemId}' is no longer available for sale.`)
          }
          const remainingQuantity = currentItem.quantity.minus(itemDto.quantity)
          const claimed = await tx.inventoryItem.updateMany({
            where: {
              id: currentItem.id,
              companyId: dto.companyId,
              ...(dto.warehouseId ? { warehouseId: dto.warehouseId } : {}),
              status: 'IN_STOCK',
              quantity: { gte: itemDto.quantity },
            },
            data: {
              quantity: remainingQuantity,
              status: remainingQuantity.isZero() ? 'SOLD' : 'IN_STOCK',
            },
          })
          if (claimed.count !== 1) {
            throw new ConflictError(`Inventory item '${currentItem.sku}' changed before sale posting.`)
          }
          if (remainingQuantity.isZero()) {
            await tx.tag.updateMany({
              where: {
                inventoryItemId: currentItem.id,
                companyId: dto.companyId,
              },
              data: {
                status: 'SOLD',
              },
            })

            // If item is a Diamond, update linked DiamondMaster status to SOLD
            const linkedDiamondId = (currentItem.metadata as any)?.diamondId
            if (linkedDiamondId) {
              await tx.diamondMaster.updateMany({
                where: {
                  id: linkedDiamondId,
                  companyId: dto.companyId,
                  status: { not: 'SOLD' },
                },
                data: { status: 'SOLD' },
              })
            } else if (currentItem.barcode || currentItem.sku) {
              await tx.diamondMaster.updateMany({
                where: {
                  companyId: dto.companyId,
                  OR: [
                    ...(currentItem.barcode ? [{ barcode: currentItem.barcode }] : []),
                    ...(currentItem.sku ? [{ sku: currentItem.sku }] : []),
                  ],
                  status: { not: 'SOLD' },
                },
                data: { status: 'SOLD' },
              })
            }
          }
        }

        // Direct diamond matching (e.g., if sold directly via diamond barcode/SKU, diamondId, or linked inventoryItem)
        let directDiamond: any = null
        const directDiamondId = (itemDto as any).diamondId || (currentItem?.metadata as any)?.diamondId
        if (directDiamondId) {
          directDiamond = await tx.diamondMaster.findFirst({
            where: { id: directDiamondId, companyId: dto.companyId, status: 'IN_STOCK' },
          })
        } else if (itemDto.barcode || (itemDto.itemType === 'DIAMOND' && currentItem?.barcode)) {
          const bc = itemDto.barcode || currentItem?.barcode
          directDiamond = await tx.diamondMaster.findFirst({
            where: { barcode: bc, companyId: dto.companyId, status: 'IN_STOCK' },
          })
        } else if (itemDto.sku || (itemDto.itemType === 'DIAMOND' && currentItem?.sku)) {
          const skuCode = itemDto.sku || currentItem?.sku
          directDiamond = await tx.diamondMaster.findFirst({
            where: { sku: skuCode, companyId: dto.companyId, status: 'IN_STOCK' },
          })
        }

        if (directDiamond) {
          const claim = await tx.diamondMaster.updateMany({
            where: { id: directDiamond.id, companyId: dto.companyId, status: 'IN_STOCK' },
            data: { status: 'SOLD' },
          })
          if (claim.count !== 1) {
            throw new ConflictError(`Diamond '${directDiamond.sku || directDiamond.barcode}' was sold in a concurrent transaction or is no longer available.`)
          }
          if (tx.inventoryItem?.updateMany) {
            await tx.inventoryItem.updateMany({
              where: {
                companyId: dto.companyId,
                OR: [
                  { barcode: directDiamond.barcode },
                  { sku: directDiamond.sku },
                ],
              },
              data: { status: 'SOLD' },
            })
          }
        }

        const effectiveWarehouseId = dto.warehouseId || currentItem?.warehouseId || null
        const movementNumber = await generateSequenceCode(
          tx,
          dto.companyId,
          'MOV',
          6,
          async (candidate) => Boolean(await tx.inventoryLedger.findUnique({ where: { movementNumber: candidate }, select: { id: true } }))
        )
        const invLedger = await tx.inventoryLedger.create({
          data: {
            movementNumber,
            companyId: dto.companyId,
            branchId: dto.branchId ?? null,
            sourceWarehouseId: effectiveWarehouseId,
            inventoryItemId: itemDto.inventoryItemId ?? null,
            productId: itemDto.productId ?? currentItem?.productId ?? null,
            quantity: itemDto.quantity,
            unit: itemDto.unit || 'PIECE',
            grossWeight: itemDto.grossWeight || 0,
            netWeight: itemDto.netWeight || 0,
            fineWeight: itemDto.fineWeight || 0,
            movementType: 'SALE',
            referenceType: 'SALES_INVOICE',
            referenceId: invoice.id,
            performedByUserId: createdById ?? null,
            reason: `Sales Invoice ${invoice.invoiceNumber}`,
          },
        })

        // Stone Ledger Entry for sold diamonds (linked to sales invoice)
        const isDiamond =
          currentItem?.itemType === 'DIAMOND' ||
          itemDto.itemType === 'DIAMOND' ||
          Boolean((currentItem?.metadata as any)?.diamondId) ||
          Boolean(directDiamond)

        if (isDiamond && tx.stoneGemLedgerReference?.create) {
          const rawCarats =
            directDiamond?.carat ??
            itemDto.stoneWeight ??
            currentItem?.stoneWeight ??
            (itemDto.fineWeight && Number(itemDto.fineWeight) > 0 ? itemDto.fineWeight : undefined) ??
            (currentItem?.fineWeight && Number(currentItem.fineWeight) > 0 ? currentItem.fineWeight : undefined) ??
            0
          const carats = new Prisma.Decimal(rawCarats)
          const txNumber = `TX-${Date.now().toString(36).toUpperCase()}-${Math.floor(1000 + Math.random() * 9000)}`
          const lineVal = itemDto.diamondValue || (Number(itemDto.quantity || 1) * Number(itemDto.unitRate || 0)) || (directDiamond ? Number(directDiamond.sellingPrice) : 0)

          await tx.stoneGemLedgerReference.create({
            data: {
              companyId: dto.companyId,
              branchId: dto.branchId ?? null,
              transactionNumber: txNumber,
              transactionType: 'DIAMOND_SALE',
              stoneType: 'DIAMOND',
              referenceType: 'SALES_INVOICE',
              referenceId: invoice.id,
              inventoryLedgerId: invLedger.id,
              warehouseId: effectiveWarehouseId,
              carat: carats,
              quantity: new Prisma.Decimal(itemDto.quantity || 1),
              debitCarat: carats,
              creditCarat: new Prisma.Decimal(0),
              unitValue: new Prisma.Decimal(itemDto.unitRate || (directDiamond ? Number(directDiamond.sellingPrice) : 0)),
              totalValue: new Prisma.Decimal(lineVal),
              notes: `Sold via Sales Invoice ${invoice.invoiceNumber} (Barcode: ${directDiamond?.barcode || directDiamond?.sku || currentItem?.sku || itemDto.sku || 'DIAMOND'})`,
            },
          })
        }

        const targetProductId = itemDto.productId || currentItem?.productId
        if (targetProductId && effectiveWarehouseId) {
          const balance = await tx.stockBalance.findFirst({
            where: {
              productId: targetProductId,
              warehouseId: effectiveWarehouseId,
            },
          })
          if (balance) {
            await tx.stockBalance.update({
              where: { id: balance.id },
              data: {
                quantityOnHand: { decrement: itemDto.quantity },
                quantityAvailable: { decrement: itemDto.quantity },
                totalGrossWeight: { decrement: itemDto.grossWeight || 0 },
                totalNetWeight: { decrement: itemDto.netWeight || 0 },
                totalFineWeight: { decrement: itemDto.fineWeight || 0 },
                lastMovementAt: new Date(),
              },
            })
          }
        }
      }

      // 6. Record Customer Ledger Debit Entry (Increases amount customer owes)
      const lastLedger = await tx.customerLedger.findFirst({
        where: { customerId: finalCustomerId },
        orderBy: { createdAt: 'desc' },
      })
      let currentBalance = (lastLedger ? Number(lastLedger.balanceAmount) : 0) + grandTotal

      const txnNumInv = `TXN-INV-${Date.now().toString(36).toUpperCase()}`
      await tx.customerLedger.create({
        data: {
          transactionNumber: txnNumInv,
          companyId: dto.companyId,
          branchId: dto.branchId ?? null,
          customerId: finalCustomerId,
          transactionType: 'SALES_INVOICE',
          referenceType: 'SALES_INVOICE',
          referenceId: invoice.id,
          debitAmount: grandTotal,
          creditAmount: 0,
          balanceAmount: currentBalance,
          notes: `Sales Invoice ${invoice.invoiceNumber}`,
        },
      })

      const purchaseCount = await tx.salesInvoice.count({
        where: { customerId: finalCustomerId, status: { not: 'CANCELLED' } },
      })
      const itemQuantity = dto.items.reduce((total, item) => total + item.quantity, 0)
      const loyaltyPointsEarned = calculatePurchaseLoyaltyPoints(grandTotal, itemQuantity, purchaseCount)

      // 7. Process Split Payments if provided
      let totalPaid = 0
      if (dto.payments && dto.payments.length > 0) {
        for (const p of dto.payments) {
          const payNum = await generateSequenceCode(
            tx,
            dto.companyId,
            'PAY',
            6,
            async (candidate) => Boolean(await tx.salesPayment.findUnique({ where: { paymentNumber: candidate }, select: { id: true } }))
          )
          await tx.salesPayment.create({
            data: {
              paymentNumber: payNum,
              companyId: dto.companyId,
              branchId: dto.branchId ?? null,
              customerId: finalCustomerId,
              salesInvoiceId: invoice.id,
              paymentMode: p.paymentMode,
              referenceNo: p.referenceNo ?? null,
              amount: p.amount,
              receivedById: createdById ?? null,
            },
          })
          totalPaid += p.amount
        }

        currentBalance -= totalPaid
        const txnNumPay = `TXN-PAY-${Date.now().toString(36).toUpperCase()}`
        await tx.customerLedger.create({
          data: {
            transactionNumber: txnNumPay,
            companyId: dto.companyId,
            branchId: dto.branchId ?? null,
            customerId: finalCustomerId,
            transactionType: 'CUSTOMER_PAYMENT',
            referenceType: 'SALES_INVOICE',
            referenceId: invoice.id,
            debitAmount: 0,
            creditAmount: totalPaid,
            balanceAmount: currentBalance,
            notes: `POS Payment for Invoice ${invoice.invoiceNumber}`,
          },
        })
      }

      // Update Customer outstanding balance & last purchase date
      // Check if loyalty points already awarded for this invoice to prevent duplicate points
      let existingEarnedTxn: any = null
      if (tx.loyaltyTransaction?.findUnique) {
        existingEarnedTxn = await tx.loyaltyTransaction.findUnique({
          where: {
            companyId_salesInvoiceId_transactionType: {
              companyId: dto.companyId,
              salesInvoiceId: invoice.id,
              transactionType: 'EARNED',
            },
          },
        })
      }

      if (!existingEarnedTxn && loyaltyPointsEarned > 0) {
        const currentCust = tx.customer?.findUnique
          ? await tx.customer.findUnique({
              where: { id: finalCustomerId },
              select: { loyaltyPoints: true },
            })
          : null
        const curPoints = currentCust?.loyaltyPoints ?? 0
        const newPoints = curPoints + loyaltyPointsEarned

        if (tx.loyaltyTransaction?.create) {
          await tx.loyaltyTransaction.create({
            data: {
              companyId: dto.companyId,
              branchId: dto.branchId ?? null,
              customerId: finalCustomerId,
              salesInvoiceId: invoice.id,
              transactionType: 'EARNED',
              points: loyaltyPointsEarned,
              balanceAfter: newPoints,
              referenceNo: invoice.invoiceNumber,
              reason: `Loyalty points earned on Invoice ${invoice.invoiceNumber}`,
              performedById: createdById ?? null,
            },
          })
        }

        if (tx.customer?.update) {
          await tx.customer.update({
            where: { id: finalCustomerId },
            data: {
              outstanding: currentBalance,
              lastPurchase: new Date(),
              loyaltyPoints: newPoints,
            },
          })
        }
      } else if (tx.customer?.update) {
        await tx.customer.update({
          where: { id: finalCustomerId },
          data: {
            outstanding: currentBalance,
            lastPurchase: new Date(),
          },
        })
      }

      // 8. Update Invoice status
      const newPaid = totalPaid
      const newBal = Math.max(0, grandTotal - newPaid)
      const invStatus = newBal === 0 ? 'PAID' : (newPaid > 0 ? 'PARTIALLY_PAID' : 'POSTED')

      const updatedInvoice = await tx.salesInvoice.update({
        where: { id: invoice.id },
        data: {
          paidAmount: newPaid,
          balanceAmount: newBal,
          status: invStatus,
        },
        include: { items: true, payments: true },
      })

      // 9. Record Security Audit Event
      if (tx.securityAuditEvent?.create) {
        let validUserId: string | null = null
        if (createdById && tx.user?.findUnique) {
          const userExists = await tx.user.findUnique({ where: { id: createdById } })
          if (userExists) validUserId = createdById
        }

        await tx.securityAuditEvent.create({
          data: {
            userId: validUserId,
            action: 'SALES_INVOICE_POSTED',
            actor: createdById || 'SYSTEM',
            targetType: 'SalesInvoice',
            targetId: invoice.id,
            details: { invoiceNumber, grandTotal, paidAmount: newPaid, status: invStatus },
          },
        })
      }

      // Automatic Double-Entry Accounting
      await accountingEngine.postSalesInvoice(
        {
          id: invoice.id,
          companyId: dto.companyId,
          branchId: dto.branchId,
          invoiceNumber: invoice.invoiceNumber,
          customerId: finalCustomerId,
          taxableAmount: Number(invoice.taxableAmount),
          cgstAmount: Number(invoice.cgstAmount),
          sgstAmount: Number(invoice.sgstAmount),
          igstAmount: Number(invoice.igstAmount),
          grandTotal: Number(invoice.grandTotal),
          totalTaxAmount: Number(invoice.totalTaxAmount),
          discountAmount: Number(invoice.discountAmount || 0),
          roundOffAmount: Number(invoice.roundOffAmount || 0),
          items: invoice.items,
        },
        tx
      )

      if (dto.payments && dto.payments.length > 0 && updatedInvoice.payments) {
        for (const p of updatedInvoice.payments) {
          await accountingEngine.postSalesPayment(
            {
              id: p.id,
              companyId: dto.companyId,
              branchId: dto.branchId,
              paymentNumber: p.paymentNumber,
              salesInvoiceId: invoice.id,
              customerId: finalCustomerId,
              paymentMode: p.paymentMode,
              amount: Number(p.amount),
              referenceNo: p.referenceNo,
            },
            tx
          )
        }
      }

      if (finalCustomerId) {
        await customerTierService.recalculateCustomerTier(finalCustomerId, tx)
      }

      return updatedInvoice
    }

    if (typeof db.$transaction === 'function') {
      return db.$transaction(execute, { timeout: 20000 })
    }
    return execute(db)
  }

  async findInvoices(scope: Prisma.SalesInvoiceWhereInput) {
    return prisma.salesInvoice.findMany({
      where: scope,
      include: {
        items: true,
        customer: { select: { id: true, firstName: true, lastName: true, mobile: true } },
        payments: true,
      },
      orderBy: { createdAt: 'desc' },
    })
  }

  async findInvoiceById(id: string, scope: Prisma.SalesInvoiceWhereInput = {}) {
    return prisma.salesInvoice.findFirst({
      where: { id, ...scope },
      include: {
        items: true,
        customer: { select: { id: true, firstName: true, lastName: true, mobile: true } },
        payments: true,
        returns: true,
      },
    })
  }

  async cancelSalesInvoice(id: string, reason: string, cancelledById?: string) {
    return prisma.$transaction(async (tx) => {
      const invoice = await tx.salesInvoice.findUnique({
        where: { id },
        include: {
          items: true,
          payments: true,
          returns: true,
        },
      })

      if (!invoice) {
        throw new NotFoundError(`Sales Invoice '${id}' not found.`)
      }

      if (invoice.status === 'CANCELLED') {
        throw new BadRequestError(`Sales Invoice '${invoice.invoiceNumber}' is already CANCELLED.`)
      }

      if (invoice.returns && invoice.returns.length > 0) {
        throw new BadRequestError(`Cannot cancel Sales Invoice '${invoice.invoiceNumber}' because sales returns have already been processed against it.`)
      }

      // 1. Mark Invoice as CANCELLED
      const cancelledInvoice = await tx.salesInvoice.update({
        where: { id },
        data: {
          status: 'CANCELLED',
          notes: [invoice.notes, `Cancelled: ${reason}`].filter(Boolean).join(' | '),
        },
        include: { items: true, payments: true },
      })

      // 2. Restock items back into inventory
      for (const item of invoice.items) {
        if (item.inventoryItemId) {
          const invItem = await tx.inventoryItem.findUnique({
            where: { id: item.inventoryItemId },
          })
          if (invItem) {
            await tx.inventoryItem.update({
              where: { id: item.inventoryItemId },
              data: {
                status: 'IN_STOCK',
                quantity: { increment: item.quantity },
              },
            })
            await tx.tag.updateMany({
              where: { inventoryItemId: item.inventoryItemId, companyId: invoice.companyId },
              data: { status: 'IN_STOCK' },
            })
            if (invItem.productId && invItem.warehouseId) {
              await tx.stockBalance.updateMany({
                where: {
                  productId: invItem.productId,
                  warehouseId: invItem.warehouseId,
                  companyId: invoice.companyId,
                },
                data: {
                  quantityOnHand: { increment: item.quantity },
                  quantityAvailable: { increment: item.quantity },
                  totalGrossWeight: { increment: Number(item.grossWeight || 0) },
                  totalNetWeight: { increment: Number(item.netWeight || 0) },
                  totalFineWeight: { increment: Number(item.fineWeight || 0) },
                  lastMovementAt: new Date(),
                },
              })
            }
          }
        }

        // Generate movement ledger for cancel
        const movementNumber = await generateSequenceCode(
          tx,
          invoice.companyId,
          'MOV',
          6,
          async (candidate) => Boolean(await tx.inventoryLedger.findUnique({ where: { movementNumber: candidate }, select: { id: true } }))
        )
        await tx.inventoryLedger.create({
          data: {
            movementNumber,
            companyId: invoice.companyId,
            branchId: invoice.branchId ?? null,
            inventoryItemId: item.inventoryItemId ?? null,
            productId: item.productId ?? null,
            quantity: item.quantity,
            unit: 'PIECE',
            grossWeight: Number(item.grossWeight || 0),
            netWeight: Number(item.netWeight || 0),
            fineWeight: Number(item.fineWeight || 0),
            movementType: 'SALE_CANCEL',
            referenceType: 'SALES_INVOICE',
            referenceId: invoice.id,
            performedByUserId: cancelledById ?? null,
            reason: `Invoice ${invoice.invoiceNumber} cancelled: ${reason}`,
          },
        })

        // Check if item was a diamond
        if (item.barcode || item.sku) {
          await tx.diamondMaster.updateMany({
            where: {
              companyId: invoice.companyId,
              OR: [
                ...(item.barcode ? [{ barcode: item.barcode }] : []),
                ...(item.sku ? [{ sku: item.sku }] : []),
              ],
            },
            data: { status: 'IN_STOCK' },
          })
        }
      }

      // 3. Reverse Loyalty Points awarded for this invoice
      if (invoice.customerId) {
        const earnedTxn = await tx.loyaltyTransaction.findUnique({
          where: {
            companyId_salesInvoiceId_transactionType: {
              companyId: invoice.companyId,
              salesInvoiceId: invoice.id,
              transactionType: 'EARNED',
            },
          },
        })

        if (earnedTxn && earnedTxn.points > 0) {
          const cust = await tx.customer.findUnique({
            where: { id: invoice.customerId },
            select: { loyaltyPoints: true },
          })
          const curPoints = cust?.loyaltyPoints ?? 0
          const newPoints = Math.max(0, curPoints - earnedTxn.points)
          const actualDeducted = curPoints - newPoints

          if (actualDeducted > 0) {
            await tx.loyaltyTransaction.create({
              data: {
                companyId: invoice.companyId,
                branchId: invoice.branchId ?? null,
                customerId: invoice.customerId,
                salesInvoiceId: invoice.id,
                transactionType: 'ADJUSTED',
                points: -actualDeducted,
                balanceAfter: newPoints,
                referenceNo: invoice.invoiceNumber,
                reason: `Reversal of loyalty points on cancelled invoice ${invoice.invoiceNumber}: ${reason}`,
                performedById: cancelledById ?? null,
              },
            })
            await tx.customer.update({
              where: { id: invoice.customerId },
              data: { loyaltyPoints: newPoints },
            })
          }
        }

        // 4. Reverse Customer Ledger (Credit the customer back to cancel the invoice debit)
        const lastLedger = await tx.customerLedger.findFirst({
          where: { customerId: invoice.customerId },
          orderBy: { createdAt: 'desc' },
        })
        const prevBal = lastLedger ? Number(lastLedger.balanceAmount) : 0
        const invoiceGrandTotal = Number(invoice.grandTotal)
        const newBal = prevBal - invoiceGrandTotal

        const txnNum = `TXN-INVCANCEL-${Date.now().toString(36).toUpperCase()}`
        await tx.customerLedger.create({
          data: {
            transactionNumber: txnNum,
            companyId: invoice.companyId,
            branchId: invoice.branchId ?? null,
            customerId: invoice.customerId,
            transactionType: 'CREDIT_NOTE',
            referenceType: 'SALES_INVOICE',
            referenceId: invoice.id,
            debitAmount: 0,
            creditAmount: invoiceGrandTotal,
            balanceAmount: newBal,
            notes: `Cancellation of Invoice ${invoice.invoiceNumber}: ${reason}`,
          },
        })

        await tx.customer.update({
          where: { id: invoice.customerId },
          data: { outstanding: newBal },
        })

        // 5. Automatically recalculate Customer VIP & Membership Tier
        await customerTierService.recalculateCustomerTier(invoice.customerId, tx)
      }

      // 6. Security Audit Event
      if (tx.securityAuditEvent?.create) {
        let validUserId: string | null = null
        if (cancelledById && tx.user?.findUnique) {
          const userExists = await tx.user.findUnique({ where: { id: cancelledById } })
          if (userExists) validUserId = cancelledById
        }

        await tx.securityAuditEvent.create({
          data: {
            userId: validUserId,
            action: 'SALES_INVOICE_CANCELLED',
            actor: cancelledById || 'SYSTEM',
            targetType: 'SalesInvoice',
            targetId: invoice.id,
            details: { invoiceNumber: invoice.invoiceNumber, reason, cancelledAt: new Date().toISOString() },
          },
        })
      }

      return cancelledInvoice
    })
  }

  // ─── Sales Payments ────────────────────────────────────────────────────
  async createSalesPayment(dto: CreateSalesPaymentDto, receivedById?: string) {
    return prisma.$transaction(async (tx) => {
      const paymentNumber = await generateSequenceCode(
        tx,
        dto.companyId,
        'PAY',
        6,
        async (candidate) => {
          if (typeof tx.salesPayment?.findUnique === 'function') {
            return Boolean(await tx.salesPayment.findUnique({ where: { paymentNumber: candidate }, select: { id: true } }))
          }
          return false
        }
      )
      const payment = await tx.salesPayment.create({
        data: {
          paymentNumber,
          companyId: dto.companyId,
          branchId: dto.branchId ?? null,
          customerId: dto.customerId,
          salesInvoiceId: dto.salesInvoiceId ?? null,
          paymentMode: dto.paymentMode || 'CASH',
          referenceNo: dto.referenceNo ?? null,
          amount: dto.amount,
          receivedById: receivedById ?? null,
          notes: dto.notes ?? null,
        },
      })

      // Update SalesInvoice paid amount if linked
      if (dto.salesInvoiceId) {
        const inv = await tx.salesInvoice.findUnique({ where: { id: dto.salesInvoiceId } })
        if (inv) {
          const newPaid = Number(inv.paidAmount) + dto.amount
          const newBal = Math.max(0, Number(inv.grandTotal) - newPaid)
          const newStatus = newBal === 0 ? 'PAID' : 'PARTIALLY_PAID'

          await tx.salesInvoice.update({
            where: { id: dto.salesInvoiceId },
            data: {
              paidAmount: newPaid,
              balanceAmount: newBal,
              status: newStatus,
            },
          })
        }
      }

      // Add Customer Ledger Credit Entry
      const lastLedger = await tx.customerLedger.findFirst({
        where: { customerId: dto.customerId },
        orderBy: { createdAt: 'desc' },
      })
      const prevBal = lastLedger ? Number(lastLedger.balanceAmount) : 0
      const newBal = prevBal - dto.amount

      const txnNum = `TXN-PAY-${Date.now().toString(36).toUpperCase()}`
      await tx.customerLedger.create({
        data: {
          transactionNumber: txnNum,
          companyId: dto.companyId,
          branchId: dto.branchId ?? null,
          customerId: dto.customerId,
          transactionType: 'CUSTOMER_PAYMENT',
          referenceType: 'SALES_PAYMENT',
          referenceId: payment.id,
          debitAmount: 0,
          creditAmount: dto.amount,
          balanceAmount: newBal,
          notes: `Customer Payment ${payment.paymentNumber}`,
        },
      })

      await tx.customer.update({
        where: { id: dto.customerId },
        data: { outstanding: newBal },
      })

      // Automatic Double-Entry Accounting
      await accountingEngine.postSalesPayment(
        {
          id: payment.id,
          companyId: dto.companyId,
          branchId: dto.branchId,
          paymentNumber: payment.paymentNumber,
          salesInvoiceId: dto.salesInvoiceId,
          customerId: dto.customerId,
          paymentMode: payment.paymentMode,
          amount: Number(payment.amount),
          referenceNo: payment.referenceNo,
        },
        tx
      )

      return payment
    })
  }

  // ─── Sales Returns ─────────────────────────────────────────────────────
  async createSalesReturn(dto: CreateSalesReturnDto, createdById?: string) {
    return prisma.$transaction(async (tx) => {
      const returnNumber = await generateSequenceCode(
        tx,
        dto.companyId,
        'SRET',
        6,
        async (candidate) => {
          if (typeof tx.salesReturn?.findUnique === 'function') {
            return Boolean(await tx.salesReturn.findUnique({ where: { returnNumber: candidate }, select: { id: true } }))
          }
          return false
        }
      )
      // 1. Verify referenced Sales Invoice if provided
      let referencedInvoice: any = null
      if (dto.salesInvoiceId) {
        referencedInvoice = await tx.salesInvoice.findUnique({
          where: { id: dto.salesInvoiceId },
          include: { items: true },
        })
        if (!referencedInvoice) {
          throw new NotFoundError(`Referenced Sales Invoice '${dto.salesInvoiceId}' not found.`)
        }
      }

      // 2. Resolve Customer
      let resolvedCustomerId = dto.customerId
      if (!resolvedCustomerId && referencedInvoice) {
        resolvedCustomerId = referencedInvoice.customerId
      }
      if (!resolvedCustomerId) {
        throw new BadRequestError('Customer ID is required for processing sales return.')
      }
      const customer = await tx.customer.findUnique({ where: { id: resolvedCustomerId } })
      if (!customer) {
        throw new NotFoundError('Customer ID does not exist.')
      }

      let totalGross = 0
      let totalNet = 0
      let totalFine = 0
      let totalAmount = 0

      // 3. Process & validate return items
      const itemsData = []
      for (const item of dto.items) {
        let invItem: any = null
        if (item.salesInvoiceItemId && referencedInvoice) {
          invItem = referencedInvoice.items.find((i: any) => i.id === item.salesInvoiceItemId)
          if (!invItem) {
            throw new BadRequestError(`Sales invoice item '${item.salesInvoiceItemId}' does not belong to the referenced invoice.`)
          }
          const priorReturns = await tx.salesReturnItem.findMany({
            where: { salesInvoiceItemId: item.salesInvoiceItemId },
            select: { quantity: true },
          })
          const priorReturnedQty = priorReturns.reduce((sum, r) => sum + Number(r.quantity), 0)
          const requestedQty = Number(item.quantity || 1)
          if (priorReturnedQty + requestedQty > Number(invItem.quantity)) {
            throw new BadRequestError(
              `Return quantity (${priorReturnedQty + requestedQty}) exceeds original invoiced quantity (${invItem.quantity}) for item '${invItem.name}'.`
            )
          }
        }

        const qty = item.quantity || 1
        const price = item.unitPrice ?? (invItem ? Number(invItem.unitRate) : 0)
        const lineTotal = qty * price
        const gross = item.grossWeight ?? (invItem ? Number(invItem.grossWeight) : 0)
        const net = item.netWeight ?? (invItem ? Number(invItem.netWeight) : 0)
        const fine = item.fineWeight ?? (invItem ? Number(invItem.fineWeight) : 0)
        const invItemId = item.inventoryItemId || invItem?.inventoryItemId || null
        const prodId = item.productId || invItem?.productId || null

        totalGross += gross
        totalNet += net
        totalFine += fine
        totalAmount += lineTotal

        const conditionLabel = item.condition ? `[${item.condition}]` : ''
        const reasonText = [conditionLabel, item.reason].filter(Boolean).join(' ').trim() || null

        itemsData.push({
          salesInvoiceItemId: item.salesInvoiceItemId ?? null,
          inventoryItemId: invItemId,
          productId: prodId,
          quantity: qty,
          grossWeight: gross,
          netWeight: net,
          fineWeight: fine,
          unitPrice: price,
          totalAmount: lineTotal,
          reason: reasonText,
          _condition: item.condition || 'RESELLABLE',
        })
      }

      // 4. Create SalesReturn record
      const sReturn = await tx.salesReturn.create({
        data: {
          returnNumber,
          companyId: dto.companyId,
          branchId: dto.branchId ?? null,
          customerId: resolvedCustomerId,
          salesInvoiceId: dto.salesInvoiceId ?? null,
          reason: dto.reason,
          status: 'POSTED',
          totalGrossWeight: totalGross,
          totalNetWeight: totalNet,
          totalFineWeight: totalFine,
          totalAmount,
          refundAmount: totalAmount,
          createdById: createdById ?? null,
          notes: dto.notes ?? null,
          items: {
            create: itemsData.map(({ _condition, ...cleanItem }) => cleanItem),
          },
        },
        include: { items: true },
      })

      // 5. Restock / Condition update on InventoryItem and Tag & record InventoryLedger SALE_RETURN
      for (const itemDto of itemsData) {
        const condition = itemDto._condition || 'RESELLABLE'
        const targetStatus = condition === 'DAMAGED' ? 'DAMAGED' : condition === 'IN_REPAIR' ? 'IN_REPAIR' : 'IN_STOCK'

        if (itemDto.inventoryItemId) {
          const existingInv = await tx.inventoryItem.findUnique({
            where: { id: itemDto.inventoryItemId },
          })
          if (existingInv) {
            await tx.inventoryItem.update({
              where: { id: itemDto.inventoryItemId },
              data: {
                status: targetStatus,
                ...(targetStatus === 'IN_STOCK' ? { quantity: { increment: itemDto.quantity } } : {}),
              },
            })
            await tx.tag.updateMany({
              where: {
                inventoryItemId: itemDto.inventoryItemId,
                companyId: dto.companyId,
              },
              data: { status: targetStatus },
            })

            if (targetStatus === 'IN_STOCK' && existingInv.productId && existingInv.warehouseId) {
              await tx.stockBalance.updateMany({
                where: {
                  productId: existingInv.productId,
                  warehouseId: existingInv.warehouseId,
                  companyId: dto.companyId,
                },
                data: {
                  quantityOnHand: { increment: itemDto.quantity },
                  quantityAvailable: { increment: itemDto.quantity },
                  totalGrossWeight: { increment: itemDto.grossWeight || 0 },
                  totalNetWeight: { increment: itemDto.netWeight || 0 },
                  totalFineWeight: { increment: itemDto.fineWeight || 0 },
                  lastMovementAt: new Date(),
                },
              })
            }
          }
        }

        const movementNumber = await generateSequenceCode(
          tx,
          dto.companyId,
          'MOV',
          6,
          async (candidate) => Boolean(await tx.inventoryLedger.findUnique({ where: { movementNumber: candidate }, select: { id: true } }))
        )
        await tx.inventoryLedger.create({
          data: {
            movementNumber,
            companyId: dto.companyId,
            branchId: dto.branchId ?? null,
            inventoryItemId: itemDto.inventoryItemId ?? null,
            productId: itemDto.productId ?? null,
            quantity: itemDto.quantity,
            unit: 'PIECE',
            grossWeight: itemDto.grossWeight || 0,
            netWeight: itemDto.netWeight || 0,
            fineWeight: itemDto.fineWeight || 0,
            movementType: 'SALE_RETURN',
            referenceType: 'SALES_RETURN',
            referenceId: sReturn.id,
            performedByUserId: createdById ?? null,
            reason: `Sales Return ${sReturn.returnNumber} (${condition})`,
          },
        })

        // Check if returned item corresponds to a diamond
        if (itemDto.salesInvoiceItemId) {
          const invLine = await tx.salesInvoiceItem.findUnique({
            where: { id: itemDto.salesInvoiceItemId },
          })
          if (invLine && (invLine.barcode || invLine.sku)) {
            const diamondToReturn = await tx.diamondMaster.findFirst({
              where: {
                companyId: dto.companyId,
                OR: [
                  ...(invLine.barcode ? [{ barcode: invLine.barcode }] : []),
                  ...(invLine.sku ? [{ sku: invLine.sku }] : []),
                ],
              },
            })
            if (diamondToReturn) {
              await tx.diamondMaster.update({
                where: { id: diamondToReturn.id },
                data: { status: 'IN_STOCK' },
              })
              if (tx.inventoryItem?.updateMany) {
                await tx.inventoryItem.updateMany({
                  where: {
                    companyId: dto.companyId,
                    OR: [
                      ...(diamondToReturn.barcode ? [{ barcode: diamondToReturn.barcode }] : []),
                      { sku: diamondToReturn.sku },
                    ],
                  },
                  data: { status: 'IN_STOCK' },
                })
              }
              await tx.stoneGemLedgerReference.create({
                data: {
                  companyId: dto.companyId,
                  branchId: dto.branchId ?? null,
                  transactionNumber: `TX-${Date.now().toString(36).toUpperCase()}-${Math.floor(Math.random() * 1000)}`,
                  transactionType: 'DIAMOND_RETURN',
                  stoneType: 'DIAMOND',
                  referenceType: 'SALES_RETURN',
                  referenceId: sReturn.id,
                  carat: diamondToReturn.carat,
                  quantity: new Prisma.Decimal(1),
                  creditCarat: diamondToReturn.carat,
                  unitValue: new Prisma.Decimal(itemDto.unitPrice || Number(diamondToReturn.sellingPrice)),
                  totalValue: new Prisma.Decimal(itemDto.totalAmount || Number(diamondToReturn.sellingPrice)),
                  notes: `Diamond returned via Sales Return ${sReturn.returnNumber} (Barcode: ${diamondToReturn.barcode || diamondToReturn.sku})`,
                },
              })
            }
          }
        }
      }

      // 6. Check if referenced sales invoice is now fully returned
      if (referencedInvoice) {
        const allReturnsForInvoice = await tx.salesReturnItem.findMany({
          where: { salesReturn: { salesInvoiceId: referencedInvoice.id } },
          select: { salesInvoiceItemId: true, quantity: true },
        })
        const fullyReturned = referencedInvoice.items.every((invItem: any) => {
          const returnedCount = allReturnsForInvoice
            .filter((r: any) => r.salesInvoiceItemId === invItem.id)
            .reduce((sum: number, r: any) => sum + Number(r.quantity), 0)
          return returnedCount >= Number(invItem.quantity)
        })
        if (fullyReturned) {
          await tx.salesInvoice.update({
            where: { id: referencedInvoice.id },
            data: { status: 'RETURNED' },
          })
        }
      }

      // 7. Customer Ledger Credit Adjustment
      const lastLedger = await tx.customerLedger.findFirst({
        where: { customerId: resolvedCustomerId },
        orderBy: { createdAt: 'desc' },
      })
      const prevBal = lastLedger ? Number(lastLedger.balanceAmount) : 0
      const newBal = prevBal - totalAmount

      const txnNum = `TXN-SRET-${Date.now().toString(36).toUpperCase()}`
      await tx.customerLedger.create({
        data: {
          transactionNumber: txnNum,
          companyId: dto.companyId,
          branchId: dto.branchId ?? null,
          customerId: resolvedCustomerId,
          transactionType: 'SALES_RETURN',
          referenceType: 'SALES_RETURN',
          referenceId: sReturn.id,
          debitAmount: 0,
          creditAmount: totalAmount,
          balanceAmount: newBal,
          notes: `Sales Return ${sReturn.returnNumber}`,
        },
      })

      await tx.customer.update({
        where: { id: resolvedCustomerId },
        data: { outstanding: newBal },
      })

      // Automatic Double-Entry Accounting
      await accountingEngine.postSalesReturn(
        {
          id: sReturn.id,
          companyId: dto.companyId,
          branchId: dto.branchId ?? null,
          returnNumber: sReturn.returnNumber,
          salesInvoiceId: dto.salesInvoiceId ?? null,
          customerId: resolvedCustomerId,
          totalAmount: Number(sReturn.totalAmount),
          refundMode: (dto as any).refundMode || 'ADJUSTMENT',
        },
        tx
      )

      // 8. Adjust Customer Loyalty Points & Recalculate Automatic Tier
      if (resolvedCustomerId) {
        const pointsToDeduct = Math.floor(totalAmount / 100)
        const currentCust = await tx.customer.findUnique({
          where: { id: resolvedCustomerId },
          select: { loyaltyPoints: true },
        })
        const curPoints = currentCust?.loyaltyPoints ?? 0
        const newPoints = Math.max(0, curPoints - pointsToDeduct)
        const actualDeducted = curPoints - newPoints

        if (actualDeducted > 0) {
          await tx.loyaltyTransaction.create({
            data: {
              companyId: dto.companyId,
              branchId: dto.branchId ?? null,
              customerId: resolvedCustomerId,
              salesInvoiceId: dto.salesInvoiceId ?? null,
              transactionType: 'ADJUSTED',
              points: -actualDeducted,
              balanceAfter: newPoints,
              referenceNo: sReturn.returnNumber,
              reason: `Points deducted for Sales Return ${sReturn.returnNumber}`,
              performedById: createdById ?? null,
            },
          })
          await tx.customer.update({
            where: { id: resolvedCustomerId },
            data: { loyaltyPoints: newPoints },
          })
        }

        await customerTierService.recalculateCustomerTier(resolvedCustomerId, tx)
      }

      return sReturn
    })
  }

  // ─── Jewellery Exchange & Old Gold Buyback ──────────────────────────────
  async createJewelleryExchange(dto: CreateJewelleryExchangeDto, processedById?: string) {
    return prisma.$transaction(async (tx) => {
      const exchangeNumber = await generateSequenceCode(
        tx,
        dto.companyId,
        'EXCH',
        6,
        async (code) => !!(await tx.jewelleryExchange.findUnique({ where: { exchangeNumber: code }, select: { id: true } }))
      )
      let totalOldValue = 0

      const buybacksData: any[] = []
      for (const item of dto.oldGoldItems) {
        const gross = item.grossWeight
        const net = item.netWeight
        const rate = item.ratePerGram
        const meltPct = item.meltingDeductionPercent || 0
        const grossValue = net * rate
        const meltDeduction = (grossValue * meltPct) / 100
        const finalVal = Math.max(0, grossValue - meltDeduction)

        totalOldValue += finalVal

        const bbNum = await generateSequenceCode(
          tx,
          dto.companyId,
          'OGB',
          6,
          async (code) => !!(await tx.oldGoldBuyback.findUnique({ where: { buybackNumber: code }, select: { id: true } }))
        )

        buybacksData.push({
          buybackNumber: bbNum,
          companyId: dto.companyId,
          branchId: dto.branchId ?? null,
          customerId: dto.customerId,
          itemDescription: item.itemDescription,
          grossWeight: gross,
          stoneWeight: item.stoneWeight || 0,
          netWeight: net,
          purity: item.purity,
          fineWeight: item.fineWeight || net,
          ratePerGram: rate,
          assessedValue: grossValue,
          meltingDeductionPercent: meltPct,
          meltingDeductionAmount: meltDeduction,
          finalPayableValue: finalVal,
          paymentStatus: 'SETTLED_IN_EXCHANGE',
          receivedById: processedById ?? null,
          notes: item.notes ?? null,
        })
      }

      const exchange = await tx.jewelleryExchange.create({
        data: {
          exchangeNumber,
          companyId: dto.companyId,
          branchId: dto.branchId ?? null,
          customerId: dto.customerId,
          salesInvoiceId: dto.salesInvoiceId ?? null,
          totalOldGoldValue: totalOldValue,
          netExchangeAmount: totalOldValue,
          status: 'COMPLETED',
          notes: dto.notes ?? null,
          processedById: processedById ?? null,
          oldGoldBuybacks: { create: buybacksData },
        },
        include: { oldGoldBuybacks: true },
      })

      // Resolve Warehouse safely for stock and ledger posting
      let warehouseId = (dto as any).warehouseId
      if (!warehouseId) {
        const wh = await tx.warehouse.findFirst({
          where: {
            companyId: dto.companyId,
            ...(dto.branchId ? { branchId: dto.branchId } : {}),
            status: 'ACTIVE',
          },
          select: { id: true },
        }) || await tx.warehouse.findFirst({
          where: { companyId: dto.companyId },
          select: { id: true },
        })
        warehouseId = wh?.id
      }

      if (warehouseId && exchange.oldGoldBuybacks) {
        for (const bb of exchange.oldGoldBuybacks) {
          const scrapSku = await generateSequenceCode(
            tx,
            dto.companyId,
            'OGB-SKU',
            6,
            async (code) => !!(await tx.inventoryItem.findUnique({ where: { sku: code }, select: { id: true } }))
          )
          const scrapItem = await tx.inventoryItem.create({
            data: {
              sku: scrapSku,
              itemCode: `SCRAP-${bb.buybackNumber}`,
              name: `Old Gold Scrap (${bb.purity}) - ${bb.buybackNumber}`,
              itemType: `${bb.metalType || 'GOLD'}_BULLION`,
              companyId: dto.companyId,
              branchId: dto.branchId ?? null,
              warehouseId,
              purity: bb.purity,
              grossWeight: bb.grossWeight,
              netWeight: bb.netWeight,
              fineWeight: bb.fineWeight,
              quantity: new Prisma.Decimal(1),
              unit: 'PIECE',
              status: 'IN_STOCK',
            },
          })

          const moveNum = await generateSequenceCode(
            tx,
            dto.companyId,
            'LEDGER-OGB',
            6,
            async (code) => !!(await tx.inventoryLedger.findUnique({ where: { movementNumber: code }, select: { id: true } }))
          )
          const invLedger = await tx.inventoryLedger.create({
            data: {
              movementNumber: moveNum,
              companyId: dto.companyId,
              branchId: dto.branchId ?? null,
              destWarehouseId: warehouseId,
              inventoryItemId: scrapItem.id,
              quantity: new Prisma.Decimal(1),
              unit: 'PIECE',
              grossWeight: bb.grossWeight,
              netWeight: bb.netWeight,
              fineWeight: bb.fineWeight,
              movementType: 'RECEIPT',
              referenceType: 'JEWELLERY_EXCHANGE',
              referenceId: exchange.id,
              reason: `Exchange ${exchange.exchangeNumber} Scrap Receipt (${bb.buybackNumber})`,
            },
          })

          const metalTxNo = await generateSequenceCode(
            tx,
            dto.companyId,
            'MLREF',
            6,
            async (code) => !!(await tx.metalLedgerReference.findUnique({ where: { transactionNumber: code }, select: { id: true } }))
          )
          await tx.metalLedgerReference.create({
            data: {
              transactionNumber: metalTxNo,
              companyId: dto.companyId,
              branchId: dto.branchId ?? null,
              transactionType: 'METAL_RECEIPT',
              metalType: bb.metalType || 'GOLD',
              purity: bb.purity,
              debitWeight: new Prisma.Decimal(0),
              creditWeight: bb.netWeight,
              fineWeight: bb.fineWeight,
              referenceType: 'JEWELLERY_EXCHANGE',
              referenceId: exchange.id,
              inventoryLedgerId: invLedger.id,
              warehouseId,
              notes: `Jewellery Exchange ${exchange.exchangeNumber} (${bb.buybackNumber})`,
            },
          })
        }
      }

      // Automatic Double-Entry Accounting
      await accountingEngine.postOldGoldBuyback(
        {
          id: exchange.id,
          companyId: dto.companyId,
          branchId: dto.branchId,
          buybackNumber: exchange.exchangeNumber,
          customerId: dto.customerId,
          netValue: totalOldValue,
          payoutMode: 'ADJUSTMENT',
        },
        tx
      )

      return exchange
    })
  }

  // ─── Delivery Notes ─────────────────────────────────────────────────────
  async createDeliveryNote(dto: CreateDeliveryNoteDto) {
    const deliveryNumber = `DEL-${Date.now().toString(36).toUpperCase()}-${randomUUID().slice(0, 4).toUpperCase()}`

    return prisma.deliveryNote.create({
      data: {
        deliveryNumber,
        companyId: dto.companyId,
        branchId: dto.branchId ?? null,
        customerId: dto.customerId,
        salesInvoiceId: dto.salesInvoiceId,
        salesOrderId: dto.salesOrderId ?? null,
        status: dto.status || 'READY_FOR_DISPATCH',
        deliveredBy: dto.deliveredBy ?? null,
        receivedByCustomerName: dto.receivedByCustomerName ?? null,
        receivedByPhone: dto.receivedByPhone ?? null,
        identityProofRef: dto.identityProofRef ?? null,
        notes: dto.notes ?? null,
      },
      include: {
        salesInvoice: { select: { id: true, invoiceNumber: true, grandTotal: true } },
        customer: { select: { id: true, firstName: true, lastName: true, mobile: true } },
      },
    })
  }

  async findDeliveryNotes(scope: Prisma.DeliveryNoteWhereInput) {
    return prisma.deliveryNote.findMany({
      where: scope,
      include: {
        salesInvoice: { select: { id: true, invoiceNumber: true, grandTotal: true } },
        customer: { select: { id: true, firstName: true, lastName: true, mobile: true } },
      },
      orderBy: { createdAt: 'desc' },
    })
  }

  async findDeliveryNoteById(id: string) {
    return prisma.deliveryNote.findUnique({
      where: { id },
      include: {
        salesInvoice: { select: { id: true, invoiceNumber: true, grandTotal: true } },
        customer: { select: { id: true, firstName: true, lastName: true, mobile: true } },
      },
    })
  }

  async updateDeliveryNoteStatus(id: string, data: { status: string; notes?: string | undefined; deliveredBy?: string | undefined; receivedByCustomerName?: string | undefined; receivedByPhone?: string | undefined; identityProofRef?: string | undefined }) {
    return prisma.deliveryNote.update({
      where: { id },
      data: {
        status: data.status,
        ...(data.notes !== undefined ? { notes: data.notes } : {}),
        ...(data.deliveredBy !== undefined ? { deliveredBy: data.deliveredBy } : {}),
        ...(data.receivedByCustomerName !== undefined ? { receivedByCustomerName: data.receivedByCustomerName } : {}),
        ...(data.receivedByPhone !== undefined ? { receivedByPhone: data.receivedByPhone } : {}),
        ...(data.identityProofRef !== undefined ? { identityProofRef: data.identityProofRef } : {}),
      },
      include: {
        salesInvoice: { select: { id: true, invoiceNumber: true, grandTotal: true } },
        customer: { select: { id: true, firstName: true, lastName: true, mobile: true } },
      },
    })
  }

  // ─── Customer Ledger Query ──────────────────────────────────────────────
  async findCustomerLedger(customerId: string, scope: Prisma.CustomerLedgerWhereInput = {}) {
    let entries = await prisma.customerLedger.findMany({
      where: { customerId, ...scope },
      orderBy: { createdAt: 'asc' },
    })

    if (entries.length === 0) {
      // Check if customer has invoices or payments to auto-populate customerLedger
      const [invoices, payments, advances, buybacks] = await Promise.all([
        prisma.salesInvoice.findMany({
          where: { customerId },
          orderBy: { createdAt: 'asc' },
        }),
        prisma.salesPayment.findMany({
          where: { customerId },
          orderBy: { createdAt: 'asc' },
        }),
        prisma.customerAdvance.findMany({
          where: { customerId },
          orderBy: { createdAt: 'asc' },
        }),
        prisma.oldGoldBuyback.findMany({
          where: { customerId },
          orderBy: { createdAt: 'asc' },
        }),
      ])

      if (invoices.length > 0 || payments.length > 0 || advances.length > 0 || buybacks.length > 0) {
        type LedgerEvent = {
          date: Date
          transactionNumber: string
          transactionType: string
          referenceType?: string
          referenceId?: string
          debitAmount: number
          creditAmount: number
          notes?: string
          companyId: string
          branchId?: string | null
        }

        const events: LedgerEvent[] = []

        for (const inv of invoices) {
          const grandTotal = Number(inv.grandTotal) || 0
          if (grandTotal > 0) {
            events.push({
              date: inv.invoiceDate || inv.createdAt,
              transactionNumber: `LED-INV-${inv.invoiceNumber}`,
              transactionType: 'SALES_INVOICE',
              referenceType: 'SALES_INVOICE',
              referenceId: inv.id,
              debitAmount: grandTotal,
              creditAmount: 0,
              notes: `Sales Invoice ${inv.invoiceNumber}`,
              companyId: inv.companyId,
              branchId: inv.branchId,
            })
          }
        }

        for (const pay of payments) {
          const amt = Number(pay.amount) || 0
          if (amt > 0) {
            events.push({
              date: pay.paymentDate || pay.createdAt,
              transactionNumber: `LED-PAY-${pay.paymentNumber || pay.id.slice(0, 8)}`,
              transactionType: 'CUSTOMER_PAYMENT',
              referenceType: 'SALES_PAYMENT',
              referenceId: pay.id,
              debitAmount: 0,
              creditAmount: amt,
              notes: pay.notes || `Payment via ${pay.paymentMode}${pay.referenceNo ? ` (${pay.referenceNo})` : ''}`,
              companyId: pay.companyId,
              branchId: pay.branchId,
            })
          }
        }

        for (const adv of advances) {
          const amt = Number(adv.amount) || 0
          if (amt > 0) {
            events.push({
              date: adv.advanceDate || adv.createdAt,
              transactionNumber: `LED-ADV-${adv.advanceNumber}`,
              transactionType: 'ADVANCE_RECEIPT',
              referenceType: 'CUSTOMER_ADVANCE',
              referenceId: adv.id,
              debitAmount: 0,
              creditAmount: amt,
              notes: adv.notes || `Advance Deposit (${adv.category || 'Jewellery'})`,
              companyId: adv.companyId,
              branchId: adv.branchId,
            })
          }
        }

        for (const og of buybacks) {
          const amt = Number(og.finalPayableValue) || 0
          if (amt > 0) {
            events.push({
              date: og.createdAt,
              transactionNumber: `LED-OGB-${og.buybackNumber || og.id.slice(0, 8)}`,
              transactionType: 'OLD_GOLD_BUYBACK',
              referenceType: 'OLD_GOLD_BUYBACK',
              referenceId: og.id,
              debitAmount: 0,
              creditAmount: amt,
              notes: `Old Gold Buyback (${og.metalType || 'Gold'})`,
              companyId: og.companyId,
              branchId: og.branchId,
            })
          }
        }

        // Sort chronologically by date
        events.sort((a, b) => a.date.getTime() - b.date.getTime())

        let runningBalance = 0
        for (const e of events) {
          runningBalance = runningBalance + e.debitAmount - e.creditAmount
          await prisma.customerLedger.create({
            data: {
              transactionNumber: e.transactionNumber,
              companyId: e.companyId,
              branchId: e.branchId ?? null,
              customerId,
              transactionDate: e.date,
              transactionType: e.transactionType,
              referenceType: e.referenceType ?? null,
              referenceId: e.referenceId ?? null,
              debitAmount: e.debitAmount,
              creditAmount: e.creditAmount,
              balanceAmount: runningBalance,
              notes: e.notes ?? null,
            },
          }).catch(() => {})
        }

        entries = await prisma.customerLedger.findMany({
          where: { customerId, ...scope },
          orderBy: { createdAt: 'asc' },
        })
      }
    }

    return entries
  }

  // ─── Standalone Old Gold Receipts / Buybacks ─────────────────────────────
  async createOldGoldReceipt(dto: CreateStandaloneOldGoldReceiptDto, receivedById?: string) {
    const gross = dto.grossWeight
    const stone = dto.stoneWeight || 0
    const net = dto.netWeight
    const purity = dto.purity
    const purityFactor = purity === '24K' ? 1.00 : purity === '22K' ? 0.916 : purity === '20K' ? 0.833 : purity === '18K' ? 0.750 : purity === '14K' ? 0.585 : 0.916
    const fine = dto.fineWeight !== undefined && dto.fineWeight > 0 ? dto.fineWeight : net * purityFactor
    const rate = dto.ratePerGram
    const assessedValue = net * rate
    const meltPct = dto.meltingDeductionPercent || 0
    const meltDeduction = (assessedValue * meltPct) / 100
    const finalVal = Math.max(0, assessedValue - meltDeduction)

    let finalNotes = dto.notes || ''
    if (dto.photos && dto.photos.length > 0) {
      finalNotes = finalNotes ? `${finalNotes}\n[PHOTOS]: ${JSON.stringify(dto.photos)}` : `[PHOTOS]: ${JSON.stringify(dto.photos)}`
    }

    return prisma.$transaction(async (tx) => {
      // 0. Deduplication & Idempotency Check
      let buybackNumber = (dto as any).buybackNumber?.trim()
      if (buybackNumber) {
        const existing = await tx.oldGoldBuyback.findUnique({
          where: { buybackNumber },
          include: {
            customer: { select: { id: true, firstName: true, lastName: true, mobile: true, city: true, state: true, pincode: true, panNo: true } },
          },
        })
        if (existing) {
          return existing
        }
      }

      // 1. Resolve Company ID safely
      let companyId = dto.companyId
      if (!companyId) {
        const defaultComp = await tx.company.findFirst({ select: { id: true } })
        if (defaultComp) companyId = defaultComp.id
      }

      if (!buybackNumber) {
        buybackNumber = await generateSequenceCode(
          tx,
          companyId,
          'OGB',
          6,
          async (code) => {
            const exists = await tx.oldGoldBuyback.findUnique({
              where: { buybackNumber: code },
              select: { id: true },
            })
            return Boolean(exists)
          }
        )
      }

      // 2. Resolve Customer ID safely (verify customer exists in DB, or auto-create if mock/prototype)
      let customerId = dto.customerId
      const existingCustomer = await tx.customer.findUnique({ where: { id: customerId } })
      if (!existingCustomer) {
        // If it was a mock customer or non-existent ID, try finding by mobile or auto-create
        const anyExistingByComp = await tx.customer.findFirst({ where: { companyId } })
        if (anyExistingByComp) {
          customerId = anyExistingByComp.id
        } else {
          const newCust = await tx.customer.create({
            data: {
              firstName: 'Walk-in',
              lastName: 'Customer',
              mobile: `9${Date.now().toString().slice(-9)}`,
              companyId,
            },
          })
          customerId = newCust.id
        }
      }

      // 3. Resolve Branch ID safely (must belong to companyId if provided)
      let branchId = dto.branchId ?? null
      if (branchId) {
        const branchRecord = await tx.branch.findFirst({ where: { id: branchId, companyId } })
        if (!branchRecord) {
          branchId = null
        }
      }

      const buyback = await tx.oldGoldBuyback.create({
        data: {
          buybackNumber,
          companyId,
          branchId,
          customerId,
          itemDescription: dto.itemDescription || 'Old Gold Jewellery',
          metalType: dto.metalType || 'GOLD',
          grossWeight: gross,
          stoneWeight: stone,
          netWeight: net,
          purity,
          fineWeight: fine,
          ratePerGram: rate,
          assessedValue,
          meltingDeductionPercent: meltPct,
          meltingDeductionAmount: meltDeduction,
          finalPayableValue: finalVal,
          paymentStatus: dto.paymentStatus || 'CASH',
          notes: finalNotes || null,
          receivedById: receivedById ?? null,
        },
        include: {
          customer: { select: { id: true, firstName: true, lastName: true, mobile: true, city: true, state: true, pincode: true, panNo: true } },
        },
      })

      // 4. Resolve Warehouse safely for stock and ledger posting
      let warehouseId = (dto as any).warehouseId
      let warehouseRecord: { id: string; name: string } | null = null
      if (warehouseId) {
        warehouseRecord = await tx.warehouse.findFirst({
          where: { id: warehouseId, companyId },
          select: { id: true, name: true },
        })
      }
      if (!warehouseRecord) {
        warehouseRecord = await tx.warehouse.findFirst({
          where: {
            companyId,
            ...(branchId ? { branchId } : {}),
            status: 'ACTIVE',
          },
          select: { id: true, name: true },
        }) || await tx.warehouse.findFirst({
          where: { companyId },
          select: { id: true, name: true },
        })
      }
      warehouseId = warehouseRecord?.id

      // 5. Post Scrap Inventory Record and Ledgers if Warehouse is available
      let scrapItem: any = null
      if (warehouseId) {
        const scrapSku = await generateSequenceCode(
          tx,
          companyId,
          'OGB-SKU',
          6,
          async (code) => !!(await tx.inventoryItem.findUnique({ where: { sku: code }, select: { id: true } }))
        )
        scrapItem = await tx.inventoryItem.create({
          data: {
            sku: scrapSku,
            itemCode: `SCRAP-${buyback.buybackNumber}`,
            name: `Old Gold Scrap (${purity}) - ${buyback.buybackNumber}`,
            itemType: `${buyback.metalType || 'GOLD'}_BULLION`,
            companyId,
            branchId,
            warehouseId,
            purity,
            grossWeight: new Prisma.Decimal(gross),
            netWeight: new Prisma.Decimal(net),
            fineWeight: new Prisma.Decimal(fine),
            quantity: new Prisma.Decimal(1),
            unit: 'PIECE',
            status: 'IN_STOCK',
          },
        })

        // InventoryLedger movement (RECEIPT)
        const moveNum = await generateSequenceCode(
          tx,
          companyId,
          'LEDGER-OGB',
          6,
          async (code) => !!(await tx.inventoryLedger.findUnique({ where: { movementNumber: code }, select: { id: true } }))
        )
        const invLedger = await tx.inventoryLedger.create({
          data: {
            movementNumber: moveNum,
            companyId,
            branchId,
            destWarehouseId: warehouseId,
            inventoryItemId: scrapItem.id,
            quantity: new Prisma.Decimal(1),
            unit: 'PIECE',
            grossWeight: new Prisma.Decimal(gross),
            netWeight: new Prisma.Decimal(net),
            fineWeight: new Prisma.Decimal(fine),
            movementType: 'RECEIPT',
            referenceType: 'OLD_GOLD_BUYBACK',
            referenceId: buyback.id,
            reason: `Old Gold Buyback ${buyback.buybackNumber} Scrap Receipt`,
          },
        })

        // MetalLedgerReference entry (Immutable audit trail)
        const metalTxNo = await generateSequenceCode(
          tx,
          companyId,
          'MLREF',
          6,
          async (code) => !!(await tx.metalLedgerReference.findUnique({ where: { transactionNumber: code }, select: { id: true } }))
        )
        await tx.metalLedgerReference.create({
          data: {
            transactionNumber: metalTxNo,
            companyId,
            branchId,
            transactionType: 'METAL_RECEIPT',
            metalType: buyback.metalType || 'GOLD',
            purity,
            debitWeight: new Prisma.Decimal(0),
            creditWeight: new Prisma.Decimal(net),
            fineWeight: new Prisma.Decimal(fine),
            referenceType: 'OLD_GOLD_BUYBACK',
            referenceId: buyback.id,
            inventoryLedgerId: invLedger.id,
            warehouseId,
            notes: `Old Gold Buyback ${buyback.buybackNumber} (${purity})`,
          },
        })
      }

      if (dto.paymentStatus === 'CREDIT_NOTE') {
        const lastLedger = await tx.customerLedger.findFirst({
          where: { customerId },
          orderBy: { createdAt: 'desc' },
        })
        const prevBal = lastLedger ? Number(lastLedger.balanceAmount) : 0
        const newBal = prevBal - finalVal

        const txnNum = `TXN-OGB-${Date.now().toString(36).toUpperCase()}`
        await tx.customerLedger.create({
          data: {
            transactionNumber: txnNum,
            companyId,
            branchId,
            customerId,
            transactionType: 'OLD_GOLD_BUYBACK',
            referenceType: 'OLD_GOLD_BUYBACK',
            referenceId: buyback.id,
            debitAmount: 0,
            creditAmount: finalVal,
            balanceAmount: newBal,
            notes: `Old Gold Receipt ${buyback.buybackNumber}`,
          },
        })

        await tx.customer.update({
          where: { id: customerId },
          data: { outstanding: newBal },
        })
      }

      // Automatic Double-Entry Accounting
      await accountingEngine.postOldGoldBuyback(
        {
          id: buyback.id,
          companyId,
          branchId,
          buybackNumber: buyback.buybackNumber,
          customerId,
          netValue: finalVal,
          payoutMode: dto.paymentStatus === 'CASH' ? 'CASH' : dto.paymentStatus === 'BANK_TRANSFER' ? 'BANK' : 'ADJUSTMENT',
        },
        tx
      )

      return {
        ...buyback,
        warehouseId,
        warehouseName: warehouseRecord?.name,
        inventoryItemId: scrapItem?.id,
        scrapSku: scrapItem?.sku,
        processingStatus: 'IN_STOCK',
      }
    })
  }

  async findOldGoldReceipts(scope: Prisma.OldGoldBuybackWhereInput) {
    const buybacks = await prisma.oldGoldBuyback.findMany({
      where: scope,
      include: {
        customer: { select: { id: true, firstName: true, lastName: true, mobile: true, city: true, state: true, pincode: true } },
      },
      orderBy: { createdAt: 'desc' },
    })

    if (buybacks.length === 0) return []

    // Enrich with processing status & inventory linkage
    const itemCodes = buybacks.map((b) => `SCRAP-${b.buybackNumber}`)
    const scrapItems = await prisma.inventoryItem.findMany({
      where: { itemCode: { in: itemCodes } },
      select: { id: true, itemCode: true, sku: true, status: true, warehouse: { select: { id: true, name: true } } },
    })
    const itemMap = new Map(scrapItems.map((i) => [i.itemCode, i]))

    const meltings = await prisma.metalMelting.findMany({
      where: {
        OR: buybacks.map((b) => ({ notes: { contains: b.buybackNumber } })),
      },
      select: { id: true, meltingNumber: true, status: true, outputPurity: true, notes: true },
    })

    return buybacks.map((b) => {
      const scrap = itemMap.get(`SCRAP-${b.buybackNumber}`)
      const linkedMelting = meltings.find((m) => m.notes?.includes(b.buybackNumber))
      let processingStatus = 'IN_STOCK'
      if (linkedMelting && linkedMelting.status !== 'CANCELLED') {
        processingStatus =
          linkedMelting.status === 'COMPLETED' || linkedMelting.status === 'POSTED'
            ? 'MELTED'
            : 'IN_MELTING'
      } else if (scrap?.status === 'IN_PRODUCTION' || scrap?.status === 'MELTED') {
        processingStatus = 'IN_MELTING'
      }
      return {
        ...b,
        processingStatus,
        inventoryItemId: scrap?.id,
        scrapSku: scrap?.sku,
        warehouseId: scrap?.warehouse?.id,
        warehouseName: scrap?.warehouse?.name,
        linkedMeltingNumber: linkedMelting?.meltingNumber,
      }
    })
  }

  async findOldGoldReceiptById(id: string, scope: Prisma.OldGoldBuybackWhereInput = {}) {
    const buyback = await prisma.oldGoldBuyback.findFirst({
      where: {
        AND: [
          { OR: [{ id }, { buybackNumber: id }] },
          scope,
        ],
      },
      include: {
        customer: { select: { id: true, firstName: true, lastName: true, mobile: true, city: true, state: true, pincode: true, panNo: true } },
      },
    })

    if (!buyback) return null

    // Find scrap inventory item and downstream melting/refining
    const scrap = await prisma.inventoryItem.findFirst({
      where: { itemCode: `SCRAP-${buyback.buybackNumber}` },
      select: { id: true, itemCode: true, sku: true, status: true, warehouse: { select: { id: true, name: true } } },
    })
    const linkedMelting = await prisma.metalMelting.findFirst({
      where: { notes: { contains: buyback.buybackNumber } },
      select: { id: true, meltingNumber: true, status: true, outputPurity: true, notes: true },
    })

    let processingStatus = 'IN_STOCK'
    if (linkedMelting && linkedMelting.status !== 'CANCELLED') {
      processingStatus =
        linkedMelting.status === 'COMPLETED' || linkedMelting.status === 'POSTED'
          ? 'MELTED'
          : 'IN_MELTING'
    } else if (scrap?.status === 'IN_PRODUCTION' || scrap?.status === 'MELTED') {
      processingStatus = 'IN_MELTING'
    }

    return {
      ...buyback,
      processingStatus,
      inventoryItemId: scrap?.id,
      scrapSku: scrap?.sku,
      warehouseId: scrap?.warehouse?.id,
      warehouseName: scrap?.warehouse?.name,
      linkedMeltingNumber: linkedMelting?.meltingNumber,
    }
  }

  // ─── Sales Order → Manufacturing Integration ──────────────────────────────

  async getSalesOrderManufacturingSummary(
    orderId: string,
    companyId: string,
    branchId?: string
  ): Promise<SalesOrderManufacturingSummary> {
    const salesOrder = await prisma.salesOrder.findFirstOrThrow({
      where: {
        id: orderId,
        companyId,
        ...(branchId ? { OR: [{ branchId }, { branchId: null }] } : {}),
      },
      include: {
        customer: { select: { id: true, firstName: true, lastName: true, mobile: true, email: true } },
        items: {
          include: {
            product: { select: { id: true, name: true, sku: true, productType: true } },
            inventoryItem: { select: { id: true, productId: true } },
          },
        },
        manufacturingOrders: {
          where: { status: { not: 'CANCELLED' } },
          include: {
            bom: { select: { id: true, bomNumber: true, name: true } },
            product: { select: { id: true, name: true, sku: true } },
            jobCards: { select: { id: true, status: true } },
            productionOutputs: {
              where: { qcStatus: { not: 'REJECTED' } },
              select: { id: true, quantity: true, grossWeight: true },
            },
          },
          orderBy: { createdAt: 'desc' },
        },
      },
    })

    const activeBoms = await prisma.billOfMaterial.findMany({
      where: {
        companyId,
        isActive: true,
        OR: [
          { productId: null },
          {
            product: {
              productType: { notIn: ['SCRAP', 'RAW_METAL', 'BULLION', 'UNPROCESSED'] },
            },
          },
        ],
      },
      include: {
        items: true,
        product: { select: { id: true, name: true, sku: true, productType: true } },
      },
      orderBy: { createdAt: 'desc' },
    })

    const missingProductItems = salesOrder.items.filter(i => !i.productId && !i.inventoryItem?.productId)
    const resolvedProductsMap = new Map<string, any>()
    if (missingProductItems.length > 0) {
      const candidateSkus = missingProductItems.map(i => i.sku).filter(Boolean) as string[]
      const candidateNames = missingProductItems.map(i => i.description).filter(Boolean)
      if (candidateSkus.length > 0 || candidateNames.length > 0) {
        const prods = await prisma.product.findMany({
          where: {
            companyId,
            OR: [
              ...(candidateSkus.length > 0 ? [{ sku: { in: candidateSkus } }] : []),
              ...(candidateNames.length > 0 ? [{ name: { in: candidateNames } }] : []),
            ],
          },
        })
        prods.forEach(p => {
          if (p.sku) resolvedProductsMap.set(p.sku.toLowerCase(), p)
          if (p.name) resolvedProductsMap.set(p.name.toLowerCase(), p)
        })
      }
    }

    let totalOrderedQuantity = 0
    let totalAllocatedQuantity = 0
    let totalManufacturedQuantity = 0

    const itemsTracking: SalesOrderItemManufacturingTracking[] = salesOrder.items.map((item) => {
      const orderedQty = Number(item.quantity || 1)
      totalOrderedQuantity += orderedQty

      const linkedMos = salesOrder.manufacturingOrders.filter(
        mo => mo.salesOrderItemId === item.id || (!mo.salesOrderItemId && salesOrder.items.length === 1)
      )

      const allocatedQty = linkedMos.reduce((s, mo) => s + Number(mo.quantity || 0), 0)
      totalAllocatedQuantity += allocatedQty

      const manufacturedQty = linkedMos.reduce((s, mo) => {
        const outQty = (mo.productionOutputs || []).reduce((os, out) => os + Number(out.quantity || 0), 0)
        if (mo.status === 'COMPLETED') {
          return s + Math.max(Number(mo.quantity || 0), outQty)
        }
        return s + outQty
      }, 0)
      totalManufacturedQuantity += manufacturedQty

      const remainingQty = Math.max(0, orderedQty - allocatedQty)

      const resolvedProd = item.product ?? (item.sku ? resolvedProductsMap.get(item.sku.toLowerCase()) : null) ?? (item.description ? resolvedProductsMap.get(item.description.toLowerCase()) : null)
      const effectiveProductId = item.productId ?? item.inventoryItem?.productId ?? resolvedProd?.id ?? null

      const itemSpecificBoms = activeBoms.filter(b =>
        b.notes?.includes(`[SO-ITEM: ${item.id}]`) ||
        b.description?.includes(`[SO-ITEM: ${item.id}]`) ||
        b.name?.includes(`[SO-ITEM: ${item.id}]`)
      )

      const otherMatchedBoms = activeBoms.filter((b) => {
        if (itemSpecificBoms.some(sb => sb.id === b.id)) return false
        if (effectiveProductId && b.productId === effectiveProductId) return true
        if (item.designId && b.designId === item.designId) return true
        if (item.sku && b.product?.sku?.toLowerCase() === item.sku.toLowerCase()) return true
        if (item.description && b.name.toLowerCase().includes(item.description.toLowerCase())) return true
        return false
      })

      const matchedBoms = [...itemSpecificBoms, ...otherMatchedBoms]
      const otherBoms = activeBoms.filter(b => !matchedBoms.some(mb => mb.id === b.id))
      const combinedBoms = matchedBoms.length > 0 ? [...matchedBoms, ...otherBoms] : activeBoms

      const availableBomsList = combinedBoms.map(b => ({
        id: b.id,
        bomNumber: b.bomNumber,
        name: b.name,
        targetQuantity: Number(b.targetQuantity || 1),
        estimatedMetalWeight: Number(b.estimatedMetalWeight || 0),
        rawMaterialsCount: b.items ? b.items.length : 0,
        isActive: b.isActive,
      }))

      let productionStatus: 'UNALLOCATED' | 'PARTIALLY_ALLOCATED' | 'IN_PRODUCTION' | 'MANUFACTURED' = 'UNALLOCATED'
      if (manufacturedQty >= orderedQty && orderedQty > 0) {
        productionStatus = 'MANUFACTURED'
      } else if (allocatedQty >= orderedQty && orderedQty > 0) {
        productionStatus = 'IN_PRODUCTION'
      } else if (allocatedQty > 0) {
        productionStatus = 'PARTIALLY_ALLOCATED'
      }

      const defaultBom = itemSpecificBoms[0] || (matchedBoms.length > 0 ? matchedBoms[0] : (availableBomsList.length === 1 && availableBomsList[0] ? availableBomsList[0] : null))

      return {
        itemId: item.id,
        salesOrderId: salesOrder.id,
        productId: effectiveProductId,
        productName: resolvedProd?.name ?? item.description,
        productSku: resolvedProd?.sku ?? item.sku ?? undefined,
        description: item.description,
        itemType: item.itemType,
        designId: item.designId ?? undefined,
        cadModelId: item.cadModelId ?? undefined,
        size: item.size ?? undefined,
        customization: item.customization ?? undefined,
        orderedQuantity: orderedQty,
        allocatedQuantity: allocatedQty,
        remainingQuantity: remainingQty,
        manufacturedQuantity: manufacturedQty,
        productionStatus,
        hasBom: availableBomsList.length > 0,
        defaultBomId: defaultBom ? defaultBom.id : null,
        availableBoms: availableBomsList,
      }
    })

    const totalRemainingQuantity = Math.max(0, totalOrderedQuantity - totalAllocatedQuantity)

    let derivedManufacturingStatus: 'NOT_STARTED' | 'PARTIALLY_IN_PRODUCTION' | 'IN_PRODUCTION' | 'PARTIALLY_MANUFACTURED' | 'MANUFACTURED' = 'NOT_STARTED'
    if (totalManufacturedQuantity >= totalOrderedQuantity && totalOrderedQuantity > 0) {
      derivedManufacturingStatus = 'MANUFACTURED'
    } else if (totalManufacturedQuantity > 0) {
      derivedManufacturingStatus = 'PARTIALLY_MANUFACTURED'
    } else if (totalAllocatedQuantity >= totalOrderedQuantity && totalOrderedQuantity > 0) {
      derivedManufacturingStatus = 'IN_PRODUCTION'
    } else if (totalAllocatedQuantity > 0) {
      derivedManufacturingStatus = 'PARTIALLY_IN_PRODUCTION'
    }

    const canCreateProductionOrder =
      !['CANCELLED', 'DELIVERED'].includes(salesOrder.status) &&
      totalRemainingQuantity > 0

    const customerName = salesOrder.customer
      ? `${salesOrder.customer.firstName} ${salesOrder.customer.lastName || ''}`.trim()
      : 'Walk-in Customer'

    return {
      salesOrderId: salesOrder.id,
      orderNumber: salesOrder.orderNumber,
      orderDate: salesOrder.orderDate.toISOString(),
      expectedDeliveryDate: salesOrder.expectedDeliveryDate ? salesOrder.expectedDeliveryDate.toISOString() : null,
      overallSalesOrderStatus: salesOrder.status,
      derivedManufacturingStatus,
      customer: {
        id: salesOrder.customer?.id ?? '',
        name: customerName,
        mobile: salesOrder.customer?.mobile ?? '',
        email: salesOrder.customer?.email ?? null,
      },
      canCreateProductionOrder,
      totalOrderedQuantity,
      totalAllocatedQuantity,
      totalRemainingQuantity,
      totalManufacturedQuantity,
      items: itemsTracking,
      productionOrders: salesOrder.manufacturingOrders.map(mo => ({
        id: mo.id,
        orderNumber: mo.orderNumber,
        salesOrderItemId: mo.salesOrderItemId ?? null,
        status: mo.status,
        quantity: Number(mo.quantity),
        targetWeight: Number(mo.targetWeight),
        priority: mo.priority,
        bomId: mo.bomId ?? null,
        bomName: mo.bom?.name ?? null,
        productName: mo.product?.name ?? null,
        createdAt: mo.createdAt.toISOString(),
        jobCardsCount: mo.jobCards ? mo.jobCards.length : 0,
        completedOutputsCount: mo.productionOutputs ? mo.productionOutputs.length : 0,
      })),
    }
  }

  async createProductionOrderFromSalesOrder(
    salesOrderId: string,
    dto: CreateOrderFromSalesOrderDto,
    companyId: string,
    branchId?: string,
    userId?: string
  ) {
    return prisma.$transaction(async (tx) => {
      await tx.$queryRaw<Array<{ id: string }>>`
        SELECT "id"
        FROM "SalesOrder"
        WHERE "id" = ${salesOrderId} AND "companyId" = ${companyId}
        FOR UPDATE
      `
      const salesOrder = await tx.salesOrder.findFirstOrThrow({
        where: { id: salesOrderId, companyId, ...(branchId ? { OR: [{ branchId }, { branchId: null }] } : {}) },
        include: {
          customer: true,
          items: true,
        },
      })

      if (['CANCELLED', 'DELIVERED'].includes(salesOrder.status)) {
        throw new BadRequestError(`Cannot create production order for Sales Order in '${salesOrder.status}' status.`)
      }

      const item = salesOrder.items.find(i => i.id === dto.salesOrderItemId)
      if (!item) {
        throw new NotFoundError(`Sales order item '${dto.salesOrderItemId}' not found on this order.`)
      }

      const activeOrders = await tx.manufacturingOrder.findMany({
        where: {
          salesOrderItemId: item.id,
          companyId,
          status: { not: 'CANCELLED' },
        },
        select: { id: true, quantity: true },
      })

      const currentAllocated = activeOrders.reduce((sum, o) => sum + Number(o.quantity), 0)
      const orderedQty = Number(item.quantity)
      const remainingQty = Math.max(0, orderedQty - currentAllocated)

      if (remainingQty <= 0) {
        throw new BadRequestError(`All quantity (${orderedQty}) for this sales order item is already allocated to active production orders. Duplicate production order cannot be created.`)
      }

      const requestedQty = Number(dto.quantity)
      if (requestedQty <= 0) {
        throw new BadRequestError('Production order quantity must be greater than zero.')
      }

      if (requestedQty > remainingQty) {
        throw new BadRequestError(`Requested quantity (${requestedQty}) exceeds remaining unallocated quantity (${remainingQty}).`)
      }

      const bom = await tx.billOfMaterial.findFirstOrThrow({
        where: { id: dto.bomId, companyId, isActive: true },
        include: { items: true, product: true },
      })

      const bomTargetQty = Number(bom.targetQuantity || 1)
      const qtyRatio = requestedQty / bomTargetQty

      let targetWeight = dto.targetWeight
      if (!targetWeight || targetWeight <= 0) {
        if (Number(bom.estimatedMetalWeight) > 0) {
          targetWeight = Number(bom.estimatedMetalWeight) * qtyRatio
        } else if (Number(item.grossWeight) > 0) {
          targetWeight = Number(item.grossWeight) * (requestedQty / orderedQty)
        } else {
          targetWeight = requestedQty * 10
        }
      }

      const materialsData = (bom.items || []).map((bItem: any) => {
        const itemRatio = new Prisma.Decimal(requestedQty).div(new Prisma.Decimal(bomTargetQty))
        const pWt = new Prisma.Decimal(bItem.expectedWeight || 0).mul(itemRatio)
        const pQty = new Prisma.Decimal(bItem.quantity || 1).mul(itemRatio)
        const isPrecious = bItem.itemType?.toUpperCase() === 'METAL' ||
          ['GOLD', 'SILVER', 'PLATINUM'].includes((bItem.metalType || '').toUpperCase()) ||
          Boolean(bItem.purity && !bItem.purity.startsWith('N/A'))
        return {
          itemType: isPrecious ? 'METAL' : bItem.itemType,
          productId: bItem.productId ?? null,
          inventoryItemId: null,
          description: bItem.description ?? null,
          purity: bItem.purity ?? null,
          unit: bItem.unit ?? 'GRAM',
          plannedQuantity: pQty,
          plannedWeight: pWt,
          unitCost: new Prisma.Decimal(bItem.estimatedCost || 0),
          totalCost: new Prisma.Decimal(bItem.estimatedCost || 0).mul(pQty),
        }
      })

      const resolvedProductId = item.productId ?? bom.productId ?? null
      const resolvedDesignId = dto.designId || item.designId || bom.designId || null
      const resolvedCadModelId = dto.cadModelId || bom.cadModelId || null
      const orderNumber = `MO-${Date.now().toString(36).toUpperCase()}`

      const customerInfo = salesOrder.customer
        ? `${salesOrder.customer.firstName} ${salesOrder.customer.lastName || ''} (${salesOrder.customer.mobile})`.trim()
        : 'Direct Customer'

      const bespokeNotes = serializeOrderBespokeNotes(dto.notes ?? salesOrder.notes ?? undefined, {
        designDescription: item.description,
        customerRequirements: dto.customerRequirements ?? `Order for ${customerInfo}. SO: ${salesOrder.orderNumber}`,
        specialDesignInstructions: dto.specialDesignInstructions,
        referenceNotes: dto.referenceNotes ?? `Sales Order Ref: ${salesOrder.orderNumber}, Item: ${item.description}`,
        references: dto.references,
      })

      const createdMO = await tx.manufacturingOrder.create({
        data: {
          orderNumber,
          orderType: 'CUSTOMER_ORDER',
          companyId,
          branchId: branchId ?? salesOrder.branchId ?? bom.branchId ?? null,
          customerId: salesOrder.customerId,
          salesOrderId: salesOrder.id,
          salesOrderItemId: item.id,
          productId: resolvedProductId,
          designId: resolvedDesignId,
          cadModelId: resolvedCadModelId,
          bomId: bom.id,
          quantity: new Prisma.Decimal(requestedQty),
          targetWeight: new Prisma.Decimal(targetWeight),
          priority: dto.priority ?? 'HIGH',
          status: 'DRAFT',
          plannedStartDate: dto.plannedStartDate ? new Date(dto.plannedStartDate) : new Date(),
          plannedEndDate: dto.plannedEndDate ? new Date(dto.plannedEndDate) : (salesOrder.expectedDeliveryDate ? new Date(salesOrder.expectedDeliveryDate) : null),
          sourceWarehouseId: dto.sourceWarehouseId ?? null,
          targetWarehouseId: dto.targetWarehouseId ?? null,
          notes: bespokeNotes,
          createdById: userId ?? null,
          materials: {
            create: materialsData,
          },
          jobCards: {
            create: [{
              jobCardNumber: `JC-${Date.now().toString(36).toUpperCase()}-${Math.floor(Math.random() * 1000)}`,
              companyId,
              branchId: branchId ?? salesOrder.branchId ?? bom.branchId ?? null,
              customerId: salesOrder.customerId,
              salesOrderId: salesOrder.id,
              productId: resolvedProductId,
              designId: resolvedDesignId,
              cadModelId: resolvedCadModelId,
              operation: 'Casting',
              priority: dto.priority ?? 'HIGH',
              sequence: 1,
              plannedQuantity: new Prisma.Decimal(requestedQty),
              status: 'PENDING',
            }],
          },
        },
        include: {
          materials: true,
          jobCards: true,
          bom: true,
          product: true,
          design: { select: { id: true, designNumber: true, name: true, category: true, metal: true, purity: true, mainImage: true } },
          cadModel: { select: { id: true, cadNumber: true, name: true, version: true, status: true, previewUrl: true } },
          customer: { select: { id: true, firstName: true, lastName: true, mobile: true, email: true } },
          salesOrder: { select: { id: true, orderNumber: true, status: true, expectedDeliveryDate: true } },
          salesOrderItem: true,
        },
      })

      await syncSalesOrderStatusFromManufacturing(salesOrder.id, tx)

      return createdMO
    })
  }

  async generateBomFromSalesOrderItem(
    salesOrderId: string,
    itemId: string,
    dto: GenerateBomFromSalesOrderDto,
    companyId: string,
    branchId?: string,
    userId?: string
  ) {
    const salesOrder = await prisma.salesOrder.findFirstOrThrow({
      where: {
        id: salesOrderId,
        companyId,
        ...(branchId ? { OR: [{ branchId }, { branchId: null }] } : {}),
      },
      include: {
        customer: true,
        items: {
          include: {
            product: true,
            design: true,
          },
        },
      },
    })

    const item = salesOrder.items.find(i => i.id === itemId)
    if (!item) {
      throw new NotFoundError(`Sales order item '${itemId}' not found on order '${salesOrderId}'.`)
    }

    // Check duplicate BOM generation unless forceNew is true
    if (!dto.forceNew) {
      const existingBom = await prisma.billOfMaterial.findFirst({
        where: {
          companyId,
          isActive: true,
          OR: [
            { salesOrderItemId: item.id },
            { notes: { contains: `[SO-ITEM: ${item.id}]` } },
            { description: { contains: `[SO-ITEM: ${item.id}]` } },
          ],
        },
        include: {
          items: true,
          product: true,
          design: true,
          cadModel: true,
        },
      })

      if (existingBom) {
        return existingBom
      }
    }

    // Resolve design and CAD model references
    const resolvedDesignId = dto.designId || item.designId || null
    let resolvedCadModelId = dto.cadModelId || item.cadModelId || null
    if (resolvedDesignId && !resolvedCadModelId) {
      const cad = await prisma.cadModel.findFirst({
        where: { designId: resolvedDesignId, companyId, status: 'APPROVED' },
        orderBy: { createdAt: 'desc' },
        select: { id: true },
      }) || await prisma.cadModel.findFirst({
        where: { designId: resolvedDesignId, companyId },
        orderBy: { createdAt: 'desc' },
        select: { id: true },
      })
      resolvedCadModelId = cad?.id || null
    }

    if ((!item.designId && resolvedDesignId) || (!item.cadModelId && resolvedCadModelId)) {
      await prisma.salesOrderItem.update({
        where: { id: item.id },
        data: {
          ...(resolvedDesignId ? { designId: resolvedDesignId } : {}),
          ...(resolvedCadModelId ? { cadModelId: resolvedCadModelId } : {}),
        },
      })
    }

    // Auto-receive specs from the sales order item
    const resolvedPurity = (dto.purity || item.purity || '22K').trim()
    const resolvedMetalType = (dto.metalType || (item.itemType === 'SILVER' ? 'SILVER' : item.itemType === 'PLATINUM' ? 'PLATINUM' : 'GOLD')).toUpperCase()
    const itemQty = Math.max(1, Math.round(Number(item.quantity) || 1))

    // Per-piece target weights
    let netWt = Number(item.netWeight) > 0 ? Number(item.netWeight) / itemQty : 0
    let grossWt = Number(item.grossWeight) > 0 ? Number(item.grossWeight) / itemQty : 0
    let stoneWt = Number(item.stoneWeight) > 0 ? Number(item.stoneWeight) / itemQty : 0

    if (netWt <= 0 && grossWt > 0) {
      netWt = Math.max(0.1, grossWt - stoneWt)
    } else if (grossWt <= 0 && netWt > 0) {
      grossWt = netWt + stoneWt
    } else if (netWt <= 0 && grossWt <= 0) {
      netWt = 10.0
      grossWt = 10.0 + stoneWt
    }

    const wastagePct = dto.wastagePercent !== undefined ? dto.wastagePercent : Number(item.wastagePercent || 0)
    const makingCost = dto.makingCharge !== undefined ? dto.makingCharge : Number(item.makingCharge || 0)
    const unitRate = Number(item.unitRate || 0)
    const estimatedMetalCost = unitRate > 0 ? unitRate * (netWt / (grossWt || 1)) : 0
    const estimatedStoneCost = Number(item.stoneCharge || 0) / itemQty

    const bomNumber = `BOM-SO-${Date.now().toString(36).toUpperCase()}`
    const cleanDesc = item.description.replace(/^BOM\s*-\s*/i, '')
    const bomName = (dto.name || `BOM - ${cleanDesc}`).trim()
    const customerInfo = salesOrder.customer
      ? `${salesOrder.customer.firstName} ${salesOrder.customer.lastName || ''}`.trim()
      : 'Customer'

    const customizationDetails = [
      item.size ? `Size: ${item.size}` : null,
      item.customization ? `Custom: ${item.customization}` : null,
    ].filter(Boolean).join(', ')
    const customSuffix = customizationDetails ? ` [${customizationDetails}]` : ''

    const bomDescription = `BOM generated from Sales Order ${salesOrder.orderNumber} for ${customerInfo}. Item: ${cleanDesc}${customSuffix}. [SO-ID: ${salesOrder.id}] [SO-ITEM: ${item.id}]`
    const bomNotes = dto.notes
      ? `${dto.notes.trim()}${customSuffix} [SO-ID: ${salesOrder.id}] [SO-ITEM: ${item.id}]`
      : `Generated from Sales Order ${salesOrder.orderNumber} for ${customerInfo}.${customSuffix} [SO-ID: ${salesOrder.id}] [SO-ITEM: ${item.id}]`

    const bomItemsData: Prisma.BillOfMaterialItemCreateWithoutBomInput[] = [
      {
        itemType: 'METAL',
        metalType: resolvedMetalType,
        purity: resolvedPurity,
        description: `${resolvedPurity} ${resolvedMetalType} Raw Grain/Bar for ${cleanDesc}`,
        quantity: new Prisma.Decimal(1),
        unit: 'GRAM',
        expectedWeight: new Prisma.Decimal(netWt),
        wastagePercent: new Prisma.Decimal(wastagePct),
        expectedRecoveryPercent: new Prisma.Decimal(wastagePct > 0 ? 95 : 0),
        estimatedCost: new Prisma.Decimal(estimatedMetalCost),
        sequence: 1,
      },
    ]

    if (stoneWt > 0) {
      const isDiamond = item.description.toLowerCase().includes('diamond') || item.itemType === 'DIAMOND'
      bomItemsData.push({
        itemType: isDiamond ? 'DIAMOND' : 'GEMSTONE',
        stoneType: isDiamond ? 'DIAMOND' : 'GEMSTONE',
        description: `${isDiamond ? 'Diamonds' : 'Stones'} for ${cleanDesc}`,
        quantity: new Prisma.Decimal(1),
        unit: isDiamond ? 'CARAT' : 'GRAM',
        expectedWeight: new Prisma.Decimal(stoneWt),
        wastagePercent: new Prisma.Decimal(0),
        expectedRecoveryPercent: new Prisma.Decimal(0),
        estimatedCost: new Prisma.Decimal(estimatedStoneCost),
        sequence: 2,
      })
    }

    const estimatedTotalCost = estimatedMetalCost + estimatedStoneCost + makingCost

    const createdBom = await prisma.billOfMaterial.create({
      data: {
        bomNumber,
        name: bomName,
        description: bomDescription,
        companyId,
        branchId: branchId ?? salesOrder.branchId ?? null,
        salesOrderId: salesOrder.id,
        salesOrderItemId: item.id,
        productId: item.productId ?? null,
        designId: resolvedDesignId,
        cadModelId: resolvedCadModelId,
        version: 1,
        isActive: true,
        targetQuantity: new Prisma.Decimal(1),
        targetUnit: 'PIECE',
        estimatedMetalWeight: new Prisma.Decimal(netWt),
        estimatedStoneWeight: new Prisma.Decimal(stoneWt),
        estimatedLabourCost: new Prisma.Decimal(makingCost),
        estimatedOtherCost: new Prisma.Decimal(0),
        estimatedTotalCost: new Prisma.Decimal(estimatedTotalCost),
        notes: bomNotes,
        items: {
          create: bomItemsData,
        },
      },
      include: {
        items: true,
        product: true,
        design: {
          select: {
            id: true,
            designNumber: true,
            name: true,
            category: true,
            metal: true,
            purity: true,
            mainImage: true,
          },
        },
        cadModel: {
          select: {
            id: true,
            cadNumber: true,
            name: true,
            version: true,
            status: true,
            previewUrl: true,
          },
        },
      },
    })

    return createdBom
  }
}

export const salesRepository = new SalesRepository()

