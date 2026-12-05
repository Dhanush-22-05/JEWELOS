export const ApprovalRequestTypes = {
  DISCOUNT_EXCEPTION: 'DISCOUNT_EXCEPTION',
  INVOICE_CANCELLATION: 'INVOICE_CANCELLATION',
  STOCK_TRANSFER_EXCEPTION: 'STOCK_TRANSFER_EXCEPTION',
  PURCHASE_ORDER_EXCEPTION: 'PURCHASE_ORDER_EXCEPTION',
  STOCK_ADJUSTMENT_EXCEPTION: 'STOCK_ADJUSTMENT_EXCEPTION',
  CUSTOMER_CREDIT_LIMIT_EXCEPTION: 'CUSTOMER_CREDIT_LIMIT_EXCEPTION',
  PAYMENT_REFUND_EXCEPTION: 'PAYMENT_REFUND_EXCEPTION',
  COMPLIANCE_HALLMARKING_EXCEPTION: 'COMPLIANCE_HALLMARKING_EXCEPTION',
  MELTING_BATCH_APPROVAL: 'MELTING_BATCH_APPROVAL',
} as const

export interface MeltingBatchApprovalPayload {
  meltingId: string
  meltingNumber: string
  metalType: string
  processType?: string
  inputNetWeight: number
  inputGrossWeight?: number
  inputPurity: string
  outputPurity?: string
  targetOutputPurity: string
  expectedOutputWeight?: number
  destination?: string
  destinationWarehouseName?: string
  destinationBinCode?: string | null
  operatorName?: string
  submittedAt?: string
  submittedByName?: string
  assignedApproverId?: string | null
  assignedApproverName?: string | null
  requiresVarianceApproval?: boolean
  confirmVarianceOverride?: boolean
  varianceExplanation?: string
}

export type ApprovalRequestType = typeof ApprovalRequestTypes[keyof typeof ApprovalRequestTypes]

export type ApprovalStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED'

export type ApprovalExecutionStatus = 'PENDING' | 'EXECUTED' | 'FAILED' | 'NOT_REQUIRED'

export type ApprovalAuditAction =
  | 'CREATED'
  | 'SUBMITTED'
  | 'OTP_SENT'
  | 'OTP_VERIFIED'
  | 'APPROVED'
  | 'REJECTED'
  | 'CANCELLED'
  | 'EXECUTED'
  | 'EXECUTION_FAILED'

// ── Specific Payload Interfaces for the 8 Request Types ─────────────────────

export interface DiscountExceptionPayload {
  invoiceId?: string | undefined
  quotationId?: string | undefined
  invoiceNumber?: string | undefined
  requestedDiscountPct: number
  permittedDiscountPct: number
  originalAmount: number
  discountAmount: number
  finalSellingPrice: number
  customerName?: string | undefined
  reason: string
}

export interface InvoiceCancellationPayload {
  invoiceId: string
  invoiceNumber: string
  customerId: string
  customerName: string
  invoiceAmount: number
  paidAmount: number
  balanceAmount: number
  accountingStatus: 'POSTED' | 'DRAFT' | 'UNPOSTED'
  reason: string
}

export interface StockTransferExceptionPayload {
  transferId?: string | undefined
  transferNumber?: string | undefined
  sourceBranchId: string
  sourceBranchName: string
  targetBranchId: string
  targetBranchName: string
  items: Array<{
    itemId: string
    sku: string
    productName: string
    quantity: number
    grossWeight?: number | undefined
  }>
  totalGrossWeight?: number | undefined
  transferReason: string
}

export interface PurchaseOrderExceptionPayload {
  purchaseOrderId?: string | undefined
  poNumber: string
  supplierId: string
  supplierName: string
  amount: number
  permittedLimit?: number | undefined
  exceededAmount?: number | undefined
  reason: string
}

export interface StockAdjustmentExceptionPayload {
  itemId: string
  itemCode?: string | undefined
  sku: string
  productName: string
  branchId: string
  branchName: string
  currentQuantity: number
  requestedAdjustment: number
  adjustmentType: 'INCREASE' | 'DECREASE' | 'SCRAP' | 'VARIANCE_WRITE_OFF'
  currentGrossWeight?: number | undefined
  adjustedGrossWeight?: number | undefined
  reason: string
}

export interface CustomerCreditLimitExceptionPayload {
  customerId: string
  customerName: string
  currentCreditLimit: number
  requestedCreditLimit: number
  outstandingBalance: number
  reason: string
}

export interface PaymentRefundExceptionPayload {
  paymentId?: string | undefined
  receiptNumber?: string | undefined
  invoiceId?: string | undefined
  invoiceNumber?: string | undefined
  customerId: string
  customerName: string
  originalPaymentAmount: number
  refundAmount: number
  paymentMethod: string
  reason: string
}

export interface ComplianceHallmarkingExceptionPayload {
  itemId?: string | undefined
  tagNumber?: string | undefined
  productName?: string | undefined
  grossWeight?: number | undefined
  exemptionCategory: 'ANTIQUE_VINTAGE' | 'GOLD_BULLION_COIN' | 'SPECIAL_EXPORT_DESIGNATION'
  legalReference: string
  documentedReason: string
  complianceReviewerRole?: string | undefined
}

export type ApprovalPayload =
  | DiscountExceptionPayload
  | InvoiceCancellationPayload
  | StockTransferExceptionPayload
  | PurchaseOrderExceptionPayload
  | StockAdjustmentExceptionPayload
  | CustomerCreditLimitExceptionPayload
  | PaymentRefundExceptionPayload
  | ComplianceHallmarkingExceptionPayload
  | Record<string, any>

// ── DTOs ─────────────────────────────────────────────────────────────────────

export interface CreateApprovalRequestDto {
  requestType: ApprovalRequestType
  title: string
  reason: string
  amount?: number | undefined
  branchId?: string | undefined
  isSensitive?: boolean | undefined
  payload: ApprovalPayload
}

export interface ApproveRequestDto {
  otp?: string | undefined
  decisionReason?: string | undefined
}

export interface RejectRequestDto {
  decisionReason: string
}

export interface ListApprovalsQuery {
  page?: number | undefined
  limit?: number | undefined
  status?: ApprovalStatus | undefined
  branchId?: string | undefined
  requestType?: ApprovalRequestType | undefined
  sensitive?: boolean | undefined
  search?: string | undefined
}
