import { z } from 'zod'

export const createPurchaseRequestSchema = z.object({
  companyId: z.string().optional(),
  branchId: z.string().optional(),
  departmentId: z.string().optional(),
  priority: z.enum(['LOW', 'NORMAL', 'HIGH', 'URGENT']).default('NORMAL'),
  requiredByDate: z.string().datetime().optional().or(z.string().date().optional()),
  notes: z.string().max(1000).optional(),
  items: z.array(
    z.object({
      productId: z.string().optional(),
      description: z.string().min(1, 'Item description is required'),
      itemType: z.string().default('JEWELLERY'),
      purity: z.string().optional(),
      expectedGrossWeight: z.number().min(0).default(0),
      expectedNetWeight: z.number().min(0).default(0),
      expectedFineWeight: z.number().min(0).default(0),
      quantity: z.number().positive().default(1),
      unit: z.string().default('PIECE'),
      estimatedRate: z.number().min(0).default(0),
      estimatedAmount: z.number().min(0).default(0),
    })
  ).min(1, 'At least one request item is required'),
})

const purchaseOrderItemSchema = z.object({
  productId: z.string().optional(),
  sku: z.string().optional(),
  description: z.string().min(1, 'Item description is required'),
  itemType: z.string().default('JEWELLERY'),
  metalType: z.string().optional(),
  purity: z.string().optional(),
  grossWeight: z.number().min(0).default(0),
  netWeight: z.number().min(0).default(0),
  fineWeight: z.number().min(0).default(0),
  stoneWeight: z.number().min(0).default(0),
  quantity: z.number().positive().default(1),
  unit: z.string().default('PIECE'),
  unitRate: z.number().min(0).default(0),
  metalRate: z.number().min(0).default(0),
  makingCharge: z.number().min(0).default(0),
  wastagePercent: z.number().min(0).max(100).default(0),
  diamondCarat: z.number().min(0).default(0),
  diamondRate: z.number().min(0).default(0),
  hsnCode: z.string().default('7113'),
  taxRate: z.number().min(0).max(100).default(3.0),
  discountAmount: z.number().min(0).default(0),
})

export const createPurchaseOrderSchema = z.object({
  companyId: z.string().optional(),
  branchId: z.string().optional(),
  supplierId: z.string().min(1, 'Supplier ID is required'),
  purchaseRequestId: z.string().optional(),
  expectedDeliveryDate: z.string().optional(),
  paymentTerms: z.string().optional(),
  deliveryTerms: z.string().optional(),
  isInterState: z.boolean().optional(),
  taxRate: z.number().min(0, 'Tax rate cannot be negative').max(100, 'Tax rate cannot exceed 100%').optional(),
  status: z.enum(['DRAFT', 'PENDING_APPROVAL']).optional(),
  saveAsDraft: z.boolean().optional(),
  workflow: z.enum(['PO_GRN_INVOICE', 'DIRECT_INVOICE', 'INVOICE_LINKED_GRN']).optional(),
  targetWarehouseId: z.string().optional(),
  notes: z.string().max(1000).optional(),
  items: z.array(purchaseOrderItemSchema).min(1, 'At least one purchase order item is required'),
})

export const updatePurchaseOrderSchema = z.object({
  branchId: z.string().optional(),
  supplierId: z.string().min(1).optional(),
  expectedDeliveryDate: z.string().nullable().optional(),
  paymentTerms: z.string().optional(),
  deliveryTerms: z.string().optional(),
  isInterState: z.boolean().optional(),
  taxRate: z.number().min(0, 'Tax rate cannot be negative').max(100, 'Tax rate cannot exceed 100%').optional(),
  workflow: z.enum(['PO_GRN_INVOICE', 'DIRECT_INVOICE', 'INVOICE_LINKED_GRN']).optional(),
  targetWarehouseId: z.string().optional(),
  notes: z.string().max(1000).optional(),
  items: z.array(purchaseOrderItemSchema).min(1, 'At least one purchase order item is required').optional(),
})

export const cancelPurchaseOrderSchema = z.object({
  reason: z.string().min(2, 'Cancellation reason is required').max(500),
})

export const approvePurchaseOrderSchema = z.object({
  approved: z.boolean(),
  rejectionReason: z.string().max(500).optional(),
})

export const createGoodsReceiptSchema = z.object({
  companyId: z.string().optional(),
  branchId: z.string().optional(),
  warehouseId: z.string().min(1, 'Target Warehouse ID is required'),
  supplierId: z.string().min(1, 'Supplier ID is required'),
  purchaseOrderId: z.string().optional(),
  receiptDate: z.string().optional(),
  chalanNumber: z.string().optional(),
  chalanDate: z.string().optional(),
  inspectorName: z.string().max(120).optional(),
  verificationNotes: z.string().max(1000).optional(),
  allowOverReceipt: z.boolean().optional().default(false),
  remarks: z.string().max(1000).optional(),
  items: z.array(
    z.object({
      poItemId: z.string().optional(),
      productId: z.string().optional(),
      warehouseLocationId: z.string().optional(),
      sku: z.string().optional(),
      barcode: z.string().optional(),
      name: z.string().min(1, 'Item name is required'),
      itemType: z.string().default('JEWELLERY'),
      metalType: z.string().optional(),
      stockCategory: z.string().optional(),
      productType: z.string().optional(),
      purity: z.string().optional(),
      huid: z.string().optional(),
      diamondCarat: z.number().min(0).optional(),
      diamondStoneCount: z.number().int().min(1).optional(),
      diamondQuality: z.string().optional(),
      diamondType: z.string().optional(),
      shape: z.string().optional(),
      cut: z.string().optional(),
      color: z.string().optional(),
      clarity: z.string().optional(),
      lotNumber: z.string().optional(),
      certificateNumber: z.string().optional(),
      certificateIssuer: z.string().optional(),
      certificateDate: z.string().optional(),
      makingCharge: z.number().min(0).optional(),
      wastagePercent: z.number().min(0).optional(),
      sellingPrice: z.number().min(0).optional(),
      receivedQuantity: z.number().positive('Received quantity must be greater than 0'),
      acceptedQuantity: z.number().min(0).optional(),
      receivedGrossWeight: z.number().min(0).default(0),
      receivedNetWeight: z.number().min(0).default(0),
      receivedFineWeight: z.number().min(0).default(0),
      receivedStoneWeight: z.number().min(0).default(0),
      unit: z.string().default('PIECE'),
      unitCost: z.number().min(0).default(0),
      rejectionQuantity: z.number().min(0).default(0),
      rejectionReason: z.string().optional(),
      damagedQuantity: z.number().min(0).default(0),
      damagedReason: z.string().optional(),
      purityVerified: z.boolean().optional().default(true),
      qualityNotes: z.string().max(500).optional(),
    }).superRefine((item, ctx) => {
      const rej = Number(item.rejectionQuantity || 0)
      const dmg = Number(item.damagedQuantity || 0)
      if (rej + dmg > item.receivedQuantity + 0.0001) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Rejected + damaged quantity cannot exceed received quantity',
          path: ['rejectionQuantity'],
        })
      }
      if (item.acceptedQuantity !== undefined) {
        const expected = item.receivedQuantity - rej - dmg
        if (Math.abs(item.acceptedQuantity - expected) > 0.001) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: 'Accepted + rejected + damaged quantity must equal received quantity',
            path: ['acceptedQuantity'],
          })
        }
      }
    })
  ).min(1, 'At least one goods receipt item is required'),
})

export const createPurchaseInvoiceSchema = z.object({
  companyId: z.string().optional(),
  branchId: z.string().optional(),
  warehouseId: z.string().optional(),
  supplierId: z.string().min(1, 'Supplier ID is required'),
  supplierInvoiceNo: z.string().optional(),
  purchaseOrderId: z.string().optional(),
  goodsReceiptId: z.string().optional(),
  invoiceDate: z.string().optional(),
  dueDate: z.string().optional(),
  discountAmount: z.number().min(0).default(0),
  isInterState: z.boolean().optional(),
  taxRate: z.number().min(0, 'Tax rate cannot be negative').max(100, 'Tax rate cannot exceed 100%').optional(),
  directPurchase: z.boolean().optional(),
  workflow: z.enum(['PO_GRN_INVOICE', 'DIRECT_INVOICE', 'INVOICE_LINKED_GRN']).optional(),
  targetWarehouseId: z.string().optional(),
  notes: z.string().max(1000).optional(),
  items: z.array(
    z.object({
      poItemId: z.string().optional(),
      grnItemId: z.string().optional(),
      productId: z.string().optional(),
      description: z.string().min(1, 'Item description is required'),
      hsnCode: z.string().default('7113'),
      quantity: z.number().positive(),
      unit: z.string().default('PIECE'),
      grossWeight: z.number().min(0).default(0),
      netWeight: z.number().min(0).default(0),
      fineWeight: z.number().min(0).default(0),
      unitPrice: z.number().min(0),
      taxRate: z.number().min(0, 'Tax rate cannot be negative').max(100, 'Tax rate cannot exceed 100%').default(3.0),
      itemType: z.string().optional(),
      metalType: z.string().optional(),
      stockCategory: z.string().optional(),
      productType: z.string().optional(),
      purity: z.string().optional(),
      huid: z.string().optional(),
      diamondCarat: z.number().min(0).optional(),
      diamondStoneCount: z.number().int().min(1).optional(),
      diamondQuality: z.string().optional(),
      diamondType: z.string().optional(),
      shape: z.string().optional(),
      cut: z.string().optional(),
      color: z.string().optional(),
      clarity: z.string().optional(),
      lotNumber: z.string().optional(),
      certificateNumber: z.string().optional(),
      certificateIssuer: z.string().optional(),
      certificateDate: z.string().optional(),
      makingCharge: z.number().min(0).optional(),
      wastagePercent: z.number().min(0).optional(),
      sellingPrice: z.number().min(0).optional(),
    })
  ).min(1, 'At least one invoice item is required'),
})

const splitPaymentLineSchema = z.object({
  paymentMode: z.enum(['CASH', 'BANK_TRANSFER', 'CHEQUE', 'UPI', 'CARD', 'CREDIT_CARD', 'GOLD_METAL_SETTLEMENT']),
  amount: z.number().positive('Split payment line amount must be positive'),
  referenceNo: z.string().max(120).optional(),
  accountName: z.string().max(120).optional(),
  notes: z.string().max(500).optional(),
})

export const createSupplierPaymentSchema = z.object({
  companyId: z.string().optional(),
  branchId: z.string().optional(),
  supplierId: z.string().optional(),
  purchaseInvoiceId: z.string().optional(),
  paymentDate: z.string().optional(),
  paymentMode: z.enum(['CASH', 'BANK_TRANSFER', 'CHEQUE', 'UPI', 'CARD', 'CREDIT_CARD', 'GOLD_METAL_SETTLEMENT', 'SPLIT']).default('BANK_TRANSFER'),
  referenceNo: z.string().optional(),
  accountName: z.string().max(120).optional(),
  amount: z.number().positive('Payment amount must be greater than 0'),
  tdsAmount: z.number().min(0).default(0),
  discountReceived: z.number().min(0).default(0),
  isAdvance: z.boolean().default(false),
  splitLines: z.array(splitPaymentLineSchema).optional(),
  notes: z.string().max(1000).optional(),
}).superRefine((data, ctx) => {
  if (!data.supplierId && !data.purchaseInvoiceId) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'Supplier ID is required when no Purchase Invoice is linked',
      path: ['supplierId'],
    })
  }
  if (data.paymentMode === 'SPLIT') {
    if (!data.splitLines || data.splitLines.length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'At least one split payment line is required for SPLIT mode',
        path: ['splitLines'],
      })
    } else {
      const splitSum = data.splitLines.reduce((acc, line) => acc + line.amount, 0)
      if (Math.abs(splitSum - data.amount) > 0.01) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Split payment lines total (${splitSum.toFixed(2)}) must equal payment amount (${data.amount.toFixed(2)})`,
          path: ['splitLines'],
        })
      }
    }
  }
})

const purchaseReturnItemSchema = z.object({
  invoiceItemId: z.string().optional(),
  grnItemId: z.string().optional(),
  inventoryItemId: z.string().optional(),
  productId: z.string().optional(),
  description: z.string().max(300).optional(),
  hsnCode: z.string().max(30).optional(),
  unit: z.string().max(20).optional(),
  metalType: z.string().max(50).optional(),
  purity: z.string().max(50).optional(),
  quantity: z.number().positive('Return quantity must be greater than 0'),
  grossWeight: z.number().min(0, 'Gross weight cannot be negative').default(0),
  netWeight: z.number().min(0, 'Net weight cannot be negative').default(0),
  fineWeight: z.number().min(0, 'Fine weight cannot be negative').default(0),
  unitCost: z.number().min(0, 'Unit cost cannot be negative').optional().default(0),
  makingCharge: z.number().min(0, 'Making charge cannot be negative').optional().default(0),
  taxRate: z.number().min(0, 'Tax rate cannot be negative').max(100, 'Tax rate cannot exceed 100%').optional(),
  reason: z.string().max(500).optional(),
}).refine(
  it => it.grossWeight <= 0 || it.netWeight <= it.grossWeight + 0.0001,
  { message: 'Net weight cannot exceed gross weight.', path: ['netWeight'] }
).refine(
  it => it.netWeight <= 0 || it.fineWeight <= it.netWeight + 0.0001,
  { message: 'Fine weight cannot exceed net weight.', path: ['fineWeight'] }
)

export const createPurchaseReturnSchema = z.object({
  companyId: z.string().optional(),
  branchId: z.string().optional(),
  warehouseId: z.string().optional(),
  supplierId: z.string().optional(),
  purchaseInvoiceId: z.string().optional(),
  goodsReceiptId: z.string().optional(),
  returnDate: z.string().optional(),
  status: z.enum(['DRAFT', 'SUBMITTED', 'APPROVED', 'POSTED', 'COMPLETED']).optional(),
  reason: z.string().min(1, 'Return reason is required').max(1000),
  isInterState: z.boolean().optional(),
  taxRate: z.number().min(0, 'Tax rate cannot be negative').max(100, 'Tax rate cannot exceed 100%').optional(),
  courierName: z.string().max(150).optional(),
  trackingNumber: z.string().max(150).optional(),
  gatePassNo: z.string().max(100).optional(),
  rmaReference: z.string().max(100).optional(),
  notes: z.string().max(2000).optional(),
  items: z.array(purchaseReturnItemSchema).min(1, 'At least one return item is required'),
}).refine(
  data => Boolean(data.purchaseInvoiceId || data.goodsReceiptId),
  {
    message: 'An original Purchase Invoice or Goods Receipt (GRN) must be selected for purchase returns.',
    path: ['purchaseInvoiceId'],
  }
)

export const updatePurchaseReturnSchema = z.object({
  warehouseId: z.string().optional(),
  returnDate: z.string().optional(),
  reason: z.string().min(1).max(1000).optional(),
  isInterState: z.boolean().optional(),
  taxRate: z.number().min(0).max(100).optional(),
  courierName: z.string().max(150).optional(),
  trackingNumber: z.string().max(150).optional(),
  gatePassNo: z.string().max(100).optional(),
  rmaReference: z.string().max(100).optional(),
  notes: z.string().max(2000).optional(),
  items: z.array(purchaseReturnItemSchema).min(1).optional(),
})

export const approvePurchaseReturnSchema = z.object({
  postImmediately: z.boolean().optional(),
  notes: z.string().max(1000).optional(),
})

export const rejectPurchaseReturnSchema = z.object({
  rejectionReason: z.string().min(1, 'Rejection reason is required').max(1000),
})

export const cancelPurchaseReturnSchema = z.object({
  cancellationReason: z.string().max(1000).optional(),
  reason: z.string().max(1000).optional(),
})

export const postPurchaseReturnSchema = z.object({
  courierName: z.string().max(150).optional(),
  trackingNumber: z.string().max(150).optional(),
  gatePassNo: z.string().max(100).optional(),
  rmaReference: z.string().max(100).optional(),
  notes: z.string().max(2000).optional(),
})

export const adjustReturnCreditSchema = z.object({
  targetInvoiceId: z.string().min(1, 'Target invoice is required'),
  amount: z.number().positive('Adjustment amount must be greater than 0'),
  notes: z.string().max(1000).optional(),
})

export const refundReturnCreditSchema = z.object({
  amount: z.number().positive('Refund amount must be greater than 0'),
  paymentMode: z.string().max(50).optional().default('BANK_TRANSFER'),
  referenceNo: z.string().max(150).optional(),
  refundDate: z.string().optional(),
  notes: z.string().max(1000).optional(),
})
