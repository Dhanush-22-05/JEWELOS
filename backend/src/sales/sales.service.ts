import { salesRepository, SalesRepository } from './sales.repository'
import type { Prisma } from '@prisma/client'
import { NotFoundError } from '../common/errors/app-error'
import type {
  CreateQuotationDto,
  CreateSalesOrderDto,
  CreateCustomerAdvanceDto,
  UpdateCustomerAdvanceDto,
  ApplyCustomerAdvanceDto,
  CreateSalesInvoiceDto,
  CreateSalesPaymentDto,
  CreateSalesReturnDto,
  CreateJewelleryExchangeDto,
  CreateDeliveryNoteDto,
  CreateStandaloneOldGoldReceiptDto,
} from './sales.types'
import type { CreateOrderFromSalesOrderDto } from '../manufacturing/manufacturing.types'
import type { GenerateBomFromSalesOrderDto } from './sales.validator'

export class SalesService {
  constructor(private readonly repo: SalesRepository = salesRepository) {}

  // Quotations
  async createQuotation(dto: CreateQuotationDto, createdById?: string) {
    return this.repo.createQuotation(dto, createdById)
  }

  async listQuotations(scope: Prisma.QuotationWhereInput) {
    return this.repo.findQuotations(scope)
  }

  async getQuotationById(id: string, scope: Prisma.QuotationWhereInput = {}) {
    const q = await this.repo.findQuotationById(id, scope)
    if (!q) throw new Error('QUOTATION_NOT_FOUND: Quotation not found.')
    return q
  }

  // Sales Orders
  async createSalesOrder(dto: CreateSalesOrderDto, createdById?: string) {
    return this.repo.createSalesOrder(dto, createdById)
  }

  async listSalesOrders(scope: Prisma.SalesOrderWhereInput) {
    return this.repo.findSalesOrders(scope)
  }

  async getSalesOrderById(id: string, scope: Prisma.SalesOrderWhereInput = {}) {
    const order = await this.repo.findSalesOrderById(id, scope)
    if (!order) throw new Error('ORDER_NOT_FOUND: Sales Order not found.')
    return order
  }

  async deleteSalesOrder(id: string, companyId: string, branchId?: string) {
    return this.repo.deleteSalesOrder(id, companyId, branchId)
  }

  async getSalesOrderManufacturingSummary(orderId: string, companyId: string, branchId?: string) {
    return this.repo.getSalesOrderManufacturingSummary(orderId, companyId, branchId)
  }

  async createProductionOrderFromSalesOrder(
    salesOrderId: string,
    dto: CreateOrderFromSalesOrderDto,
    companyId: string,
    branchId?: string,
    userId?: string
  ) {
    return this.repo.createProductionOrderFromSalesOrder(salesOrderId, dto, companyId, branchId, userId)
  }

  async generateBomFromSalesOrderItem(
    salesOrderId: string,
    itemId: string,
    dto: GenerateBomFromSalesOrderDto,
    companyId: string,
    branchId?: string,
    userId?: string
  ) {
    return this.repo.generateBomFromSalesOrderItem(salesOrderId, itemId, dto, companyId, branchId, userId)
  }

  // Customer Advances
  async createCustomerAdvance(dto: CreateCustomerAdvanceDto, receivedById?: string) {
    return this.repo.createCustomerAdvance(dto, receivedById)
  }

  async listCustomerAdvances(scope: Prisma.CustomerAdvanceWhereInput) {
    return this.repo.findCustomerAdvances(scope)
  }

  async getCustomerAdvanceById(id: string, scope: Prisma.CustomerAdvanceWhereInput = {}) {
    const adv = await this.repo.findCustomerAdvanceById(id, scope)
    if (!adv) throw new NotFoundError('ADVANCE_NOT_FOUND: Customer advance not found.')
    return adv
  }

  async updateCustomerAdvance(id: string, dto: UpdateCustomerAdvanceDto, updatedById?: string, scope: Prisma.CustomerAdvanceWhereInput = {}) {
    return this.repo.updateCustomerAdvance(id, dto, updatedById, scope)
  }

  async deleteCustomerAdvance(id: string, deletedById?: string, scope: Prisma.CustomerAdvanceWhereInput = {}) {
    return this.repo.deleteCustomerAdvance(id, deletedById, scope)
  }

  async applyCustomerAdvanceToInvoice(advanceId: string, dto: ApplyCustomerAdvanceDto, userId?: string, scope: Prisma.CustomerAdvanceWhereInput = {}) {
    return this.repo.applyCustomerAdvanceToInvoice(advanceId, dto, userId, scope)
  }

  // POS Billing / Sales Invoices
  async createSalesInvoice(dto: CreateSalesInvoiceDto, createdById?: string) {
    return this.repo.createSalesInvoice(dto, createdById)
  }

  async listInvoices(scope: Prisma.SalesInvoiceWhereInput) {
    return this.repo.findInvoices(scope)
  }

  async getInvoiceById(id: string, scope: Prisma.SalesInvoiceWhereInput = {}) {
    const inv = await this.repo.findInvoiceById(id, scope)
    if (!inv) throw new Error('INVOICE_NOT_FOUND: Sales Invoice not found.')
    return inv
  }

  async cancelSalesInvoice(id: string, reason: string, cancelledById?: string) {
    return this.repo.cancelSalesInvoice(id, reason, cancelledById)
  }

  // Sales Payments
  async createSalesPayment(dto: CreateSalesPaymentDto, receivedById?: string) {
    return this.repo.createSalesPayment(dto, receivedById)
  }

  // Sales Returns
  async createSalesReturn(dto: CreateSalesReturnDto, createdById?: string) {
    return this.repo.createSalesReturn(dto, createdById)
  }

  // Jewellery Exchange
  async createJewelleryExchange(dto: CreateJewelleryExchangeDto, processedById?: string) {
    return this.repo.createJewelleryExchange(dto, processedById)
  }

  // Delivery Notes
  async createDeliveryNote(dto: CreateDeliveryNoteDto) {
    return this.repo.createDeliveryNote(dto)
  }

  async listDeliveryNotes(scope: Prisma.DeliveryNoteWhereInput) {
    return this.repo.findDeliveryNotes(scope)
  }

  async getDeliveryNoteById(id: string) {
    return this.repo.findDeliveryNoteById(id)
  }

  async updateDeliveryNoteStatus(id: string, data: { status: string; notes?: string | undefined; deliveredBy?: string | undefined; receivedByCustomerName?: string | undefined; receivedByPhone?: string | undefined; identityProofRef?: string | undefined }) {
    return this.repo.updateDeliveryNoteStatus(id, data)
  }

  // Customer Ledger
  async getCustomerLedger(customerId: string, scope: Prisma.CustomerLedgerWhereInput = {}) {
    return this.repo.findCustomerLedger(customerId, scope)
  }

  // Standalone Old Gold Receipts / Buybacks
  async createOldGoldReceipt(dto: CreateStandaloneOldGoldReceiptDto, receivedById?: string) {
    return this.repo.createOldGoldReceipt(dto, receivedById)
  }

  async listOldGoldReceipts(scope: Prisma.OldGoldBuybackWhereInput) {
    return this.repo.findOldGoldReceipts(scope)
  }

  async getOldGoldReceiptById(id: string, scope: Prisma.OldGoldBuybackWhereInput = {}) {
    const receipt = await this.repo.findOldGoldReceiptById(id, scope)
    if (!receipt) throw new Error('OLD_GOLD_RECEIPT_NOT_FOUND: Old gold receipt not found.')
    return receipt
  }
}

export const salesService = new SalesService()
