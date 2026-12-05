import { purchasesRepository, PurchasesRepository } from './purchases.repository'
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
import { NotFoundError, BadRequestError } from '../common/errors/app-error'
import type { Prisma } from '@prisma/client'

export class PurchasesService {
  constructor(private readonly repo: PurchasesRepository = purchasesRepository) {}

  // ─── Purchase Requests ──────────────────────────────────────────────────
  async createRequest(dto: CreatePurchaseRequestDto) {
    return this.repo.createRequest(dto)
  }

  async listRequests(scope: Prisma.PurchaseRequestWhereInput) {
    return this.repo.findRequests(scope)
  }

  async getRequestById(id: string, scope: Prisma.PurchaseRequestWhereInput = {}) {
    const record = await this.repo.findRequestById(id, scope)
    if (!record) throw new NotFoundError(`Purchase request '${id}' was not found.`)
    return record
  }

  // ─── Purchase Orders ────────────────────────────────────────────────────
  async createOrder(dto: CreatePurchaseOrderDto, userId: string) {
    return this.repo.createOrder(dto, userId)
  }

  async listOrders(scope: Prisma.PurchaseOrderWhereInput) {
    return this.repo.findOrders(scope)
  }

  async getOrderById(id: string, scope: Prisma.PurchaseOrderWhereInput = {}) {
    const record = await this.repo.findOrderById(id, scope)
    if (!record) throw new NotFoundError(`Purchase order '${id}' was not found.`)
    return record
  }

  async getOrderItems(id: string, scope: Prisma.PurchaseOrderWhereInput = {}) {
    const items = await this.repo.findOrderItems(id, scope)
    if (!items) throw new NotFoundError(`Purchase order '${id}' was not found.`)
    return items
  }

  async approveOrder(id: string, dto: ApprovePurchaseOrderDto, scope: Prisma.PurchaseOrderWhereInput = {}) {
    try {
      return await this.repo.approveOrder(id, dto, scope)
    } catch (err: any) {
      if (err.message === 'ORDER_NOT_FOUND') throw new NotFoundError(`Purchase order '${id}' was not found.`)
      if (err.message?.startsWith('INVALID_ORDER_STATUS')) throw new BadRequestError(err.message)
      throw err
    }
  }

  async updateOrder(id: string, dto: UpdatePurchaseOrderDto, userId: string, scope: Prisma.PurchaseOrderWhereInput = {}) {
    return this.repo.updateOrder(id, dto, userId, scope)
  }

  async submitOrder(id: string, userId: string, scope: Prisma.PurchaseOrderWhereInput = {}) {
    return this.repo.submitOrder(id, userId, scope)
  }

  async cancelOrder(id: string, dto: CancelPurchaseOrderDto, scope: Prisma.PurchaseOrderWhereInput = {}) {
    return this.repo.cancelOrder(id, dto, scope)
  }

  // ─── Goods Receipt Note (GRN) ──────────────────────────────────────────
  async createGoodsReceipt(dto: CreateGoodsReceiptDto, userId: string) {
    return this.repo.createGoodsReceipt(dto, userId)
  }

  async listGoodsReceipts(scope: Prisma.GoodsReceiptWhereInput) {
    return this.repo.findGoodsReceipts(scope)
  }

  async getGrnById(id: string, scope: Prisma.GoodsReceiptWhereInput = {}) {
    const record = await this.repo.findGoodsReceiptById(id, scope)
    if (!record) throw new NotFoundError(`Goods receipt '${id}' was not found.`)
    return record
  }

  // ─── Purchase Invoices ──────────────────────────────────────────────────
  async createPurchaseInvoice(dto: CreatePurchaseInvoiceDto, userId = 'SYSTEM') {
    return this.repo.createPurchaseInvoice(dto, userId)
  }

  async listInvoices(scope: Prisma.PurchaseInvoiceWhereInput) {
    return this.repo.findInvoices(scope)
  }

  async getInvoiceById(id: string, scope: Prisma.PurchaseInvoiceWhereInput = {}) {
    const record = await this.repo.findInvoiceById(id, scope)
    if (!record) throw new NotFoundError(`Purchase invoice '${id}' was not found.`)
    return record
  }

  // ─── Supplier Payments ──────────────────────────────────────────────────
  async createSupplierPayment(dto: CreateSupplierPaymentDto, userId: string) {
    return this.repo.createSupplierPayment(dto, userId)
  }

  async listPayments(scope: Prisma.SupplierPaymentWhereInput) {
    return this.repo.findPayments(scope)
  }

  async getSupplierPayableSummary(supplierId: string, scope: Prisma.PurchaseInvoiceWhereInput = {}) {
    return this.repo.getSupplierPayableSummary(supplierId, scope)
  }

  // ─── Purchase Returns ───────────────────────────────────────────────────
  async createPurchaseReturn(dto: CreatePurchaseReturnDto, userId?: string) {
    return this.repo.createPurchaseReturn(dto, userId)
  }

  async updatePurchaseReturn(id: string, dto: UpdatePurchaseReturnDto, userId: string, scope: Prisma.PurchaseReturnWhereInput = {}) {
    return this.repo.updatePurchaseReturn(id, dto, userId, scope)
  }

  async listPurchaseReturns(scope: Prisma.PurchaseReturnWhereInput) {
    return this.repo.findPurchaseReturns(scope)
  }

  async getReturnById(id: string, scope: Prisma.PurchaseReturnWhereInput = {}) {
    const record = await this.repo.findReturnById(id, scope)
    if (!record) throw new NotFoundError(`Purchase return '${id}' was not found.`)
    return record
  }

  async submitPurchaseReturn(id: string, userId: string, scope: Prisma.PurchaseReturnWhereInput = {}) {
    return this.repo.submitPurchaseReturn(id, userId, scope)
  }

  async approvePurchaseReturn(id: string, userId: string, scope: Prisma.PurchaseReturnWhereInput = {}, options: ApprovePurchaseReturnDto = {}) {
    return this.repo.approvePurchaseReturn(id, userId, scope, options)
  }

  async rejectPurchaseReturn(id: string, userId: string, dto: RejectPurchaseReturnDto, scope: Prisma.PurchaseReturnWhereInput = {}) {
    return this.repo.rejectPurchaseReturn(id, userId, dto, scope)
  }

  async postPurchaseReturn(id: string, userId: string, dto: PostPurchaseReturnDto = {}, scope: Prisma.PurchaseReturnWhereInput = {}) {
    return this.repo.postPurchaseReturn(id, userId, dto, scope)
  }

  async completePurchaseReturn(id: string, userId: string, dto: PostPurchaseReturnDto = {}, scope: Prisma.PurchaseReturnWhereInput = {}) {
    return this.repo.completePurchaseReturn(id, userId, dto, scope)
  }

  async cancelPurchaseReturn(id: string, userId: string, dto: CancelPurchaseReturnDto = {}, scope: Prisma.PurchaseReturnWhereInput = {}) {
    return this.repo.cancelPurchaseReturn(id, userId, dto, scope)
  }

  async adjustReturnCredit(id: string, userId: string, dto: AdjustReturnCreditDto, scope: Prisma.PurchaseReturnWhereInput = {}) {
    return this.repo.adjustReturnCredit(id, userId, dto, scope)
  }

  async refundReturnCredit(id: string, userId: string, dto: RefundReturnCreditDto, scope: Prisma.PurchaseReturnWhereInput = {}) {
    return this.repo.refundReturnCredit(id, userId, dto, scope)
  }

  // ─── Supplier Ledger & Audit ────────────────────────────────────────────
  async getSupplierLedger(supplierId: string, scope: Prisma.SupplierLedgerWhereInput = {}) {
    return this.repo.findSupplierLedger(supplierId, scope)
  }

  async listAuditLogs(scope: Prisma.PurchaseAuditLogWhereInput) {
    return this.repo.findAuditLogs(scope)
  }
}

export const purchasesService = new PurchasesService()
