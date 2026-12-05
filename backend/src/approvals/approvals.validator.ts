import { z } from 'zod'

export const REQUEST_TYPES = [
  'DISCOUNT_EXCEPTION',
  'INVOICE_CANCELLATION',
  'STOCK_TRANSFER_EXCEPTION',
  'PURCHASE_ORDER_EXCEPTION',
  'STOCK_ADJUSTMENT_EXCEPTION',
  'CUSTOMER_CREDIT_LIMIT_EXCEPTION',
  'PAYMENT_REFUND_EXCEPTION',
  'COMPLIANCE_HALLMARKING_EXCEPTION',
  'MELTING_BATCH_APPROVAL',
] as const

export const meltingBatchApprovalPayloadSchema = z.object({
  meltingId: z.string().min(1),
  meltingNumber: z.string().min(1),
  metalType: z.string().min(1),
  processType: z.string().optional(),
  inputNetWeight: z.number().nonnegative(),
  inputGrossWeight: z.number().nonnegative().optional(),
  inputPurity: z.string().min(1),
  outputPurity: z.string().optional(),
  targetOutputPurity: z.string().min(1),
  expectedOutputWeight: z.number().nonnegative().optional(),
  destination: z.string().optional(),
  destinationWarehouseName: z.string().optional(),
  destinationBinCode: z.string().nullable().optional(),
  operatorName: z.string().optional(),
  submittedAt: z.string().optional(),
  submittedByName: z.string().optional(),
  assignedApproverId: z.string().nullable().optional(),
  assignedApproverName: z.string().nullable().optional(),
  requiresVarianceApproval: z.boolean().optional(),
  confirmVarianceOverride: z.boolean().optional(),
  varianceExplanation: z.string().optional(),
})

export const discountExceptionPayloadSchema = z.object({
  invoiceId: z.string().optional(),
  quotationId: z.string().optional(),
  invoiceNumber: z.string().optional(),
  requestedDiscountPct: z.number().min(0).max(100),
  permittedDiscountPct: z.number().min(0).max(100),
  originalAmount: z.number().min(0),
  discountAmount: z.number().min(0),
  finalSellingPrice: z.number().min(0),
  customerName: z.string().optional(),
  reason: z.string().min(3, 'Discount reason must be provided.'),
})

export const invoiceCancellationPayloadSchema = z.object({
  invoiceId: z.string().min(1, 'Invoice ID is required.'),
  invoiceNumber: z.string().min(1, 'Invoice Number is required.'),
  customerId: z.string().min(1, 'Customer ID is required.'),
  customerName: z.string().min(1, 'Customer Name is required.'),
  invoiceAmount: z.number().min(0),
  paidAmount: z.number().min(0).default(0),
  balanceAmount: z.number().default(0),
  accountingStatus: z.enum(['POSTED', 'DRAFT', 'UNPOSTED']).default('POSTED'),
  reason: z.string().min(5, 'Cancellation reason is required.'),
})

export const stockTransferExceptionPayloadSchema = z.object({
  transferId: z.string().optional(),
  transferNumber: z.string().optional(),
  sourceBranchId: z.string().min(1, 'Source branch is required.'),
  sourceBranchName: z.string().min(1, 'Source branch name is required.'),
  targetBranchId: z.string().min(1, 'Target branch is required.'),
  targetBranchName: z.string().min(1, 'Target branch name is required.'),
  items: z.array(z.object({
    itemId: z.string().min(1),
    sku: z.string().min(1),
    productName: z.string().min(1),
    quantity: z.number().positive(),
    grossWeight: z.number().optional(),
  })).min(1, 'At least one item is required for stock transfer exception.'),
  totalGrossWeight: z.number().optional(),
  transferReason: z.string().min(5, 'Transfer authorization reason is required.'),
})

export const purchaseOrderExceptionPayloadSchema = z.object({
  purchaseOrderId: z.string().optional(),
  poNumber: z.string().min(1, 'Purchase Order number is required.'),
  supplierId: z.string().min(1, 'Supplier ID is required.'),
  supplierName: z.string().min(1, 'Supplier Name is required.'),
  amount: z.number().positive('PO amount must be positive.'),
  permittedLimit: z.number().min(0).optional(),
  exceededAmount: z.number().min(0).optional(),
  reason: z.string().min(5, 'PO authorization reason is required.'),
})

export const stockAdjustmentExceptionPayloadSchema = z.object({
  itemId: z.string().min(1, 'Item ID is required.'),
  itemCode: z.string().optional(),
  sku: z.string().min(1, 'Item SKU is required.'),
  productName: z.string().min(1, 'Product Name is required.'),
  branchId: z.string().min(1, 'Branch ID is required.'),
  branchName: z.string().min(1, 'Branch Name is required.'),
  currentQuantity: z.number().min(0),
  requestedAdjustment: z.number().refine(val => val !== 0, 'Adjustment cannot be zero.'),
  adjustmentType: z.enum(['INCREASE', 'DECREASE', 'SCRAP', 'VARIANCE_WRITE_OFF']),
  currentGrossWeight: z.number().optional(),
  adjustedGrossWeight: z.number().optional(),
  reason: z.string().min(5, 'Sensitive adjustment reason is required.'),
})

export const customerCreditLimitExceptionPayloadSchema = z.object({
  customerId: z.string().min(1, 'Customer ID is required.'),
  customerName: z.string().min(1, 'Customer Name is required.'),
  currentCreditLimit: z.number().min(0),
  requestedCreditLimit: z.number().min(0),
  outstandingBalance: z.number().default(0),
  reason: z.string().min(5, 'Credit limit justification is required.'),
})

export const paymentRefundExceptionPayloadSchema = z.object({
  paymentId: z.string().optional(),
  receiptNumber: z.string().optional(),
  invoiceId: z.string().optional(),
  invoiceNumber: z.string().optional(),
  customerId: z.string().min(1, 'Customer ID is required.'),
  customerName: z.string().min(1, 'Customer Name is required.'),
  originalPaymentAmount: z.number().positive('Original payment amount must be positive.'),
  refundAmount: z.number().positive('Refund amount must be positive.'),
  paymentMethod: z.string().min(1, 'Payment method is required.'),
  reason: z.string().min(5, 'Refund reason is required.'),
}).refine(data => data.refundAmount <= data.originalPaymentAmount, {
  message: 'Refund amount cannot exceed original payment amount.',
  path: ['refundAmount'],
})

export const complianceHallmarkingExceptionPayloadSchema = z.object({
  itemId: z.string().optional(),
  tagNumber: z.string().optional(),
  productName: z.string().optional(),
  grossWeight: z.number().optional(),
  exemptionCategory: z.enum([
    'ANTIQUE_VINTAGE',
    'GOLD_BULLION_COIN',
    'SPECIAL_EXPORT_DESIGNATION',
  ]),
  legalReference: z.string().min(5, 'Official legal reference or notification clause is required.'),
  documentedReason: z.string().min(15, 'Thorough documented compliance reason is mandatory (minimum 15 characters).'),
  complianceReviewerRole: z.string().optional(),
})

export const createApprovalRequestSchema = z.object({
  requestType: z.enum(REQUEST_TYPES),
  title: z.string().min(3).max(200),
  reason: z.string().min(5).max(1000),
  amount: z.number().min(0).optional(),
  branchId: z.string().optional(),
  isSensitive: z.boolean().optional(),
  payload: z.record(z.string(), z.any()),
})

export const approveRequestSchema = z.object({
  otp: z.string().regex(/^\d{6}$/, 'OTP must be exactly 6 digits.').optional(),
  decisionReason: z.string().max(500).optional(),
})

export const rejectRequestSchema = z.object({
  decisionReason: z.string().min(5, 'A clear rejection reason must be provided (minimum 5 characters).').max(500),
})

export const listApprovalsQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
  status: z.enum(['PENDING', 'APPROVED', 'REJECTED', 'CANCELLED']).optional(),
  branchId: z.string().optional(),
  requestType: z.enum(REQUEST_TYPES).optional(),
  sensitive: z.coerce.boolean().optional(),
  search: z.string().max(100).optional(),
})
