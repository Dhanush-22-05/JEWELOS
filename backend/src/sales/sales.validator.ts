import { z } from 'zod'

export const createQuotationSchema = z.object({
  companyId: z.string().optional(),
  branchId: z.string().optional(),
  customerId: z.string().optional(),
  customerName: z.string().optional(),
  customerPhone: z.string().optional(),
  validityDate: z.string().optional(),
  notes: z.string().max(1000).optional(),
  items: z.array(
    z.object({
      productId: z.string().optional(),
      inventoryItemId: z.string().optional(),
      description: z.string().min(1, 'Item description is required'),
      itemType: z.string().default('JEWELLERY'),
      purity: z.string().optional(),
      quantity: z.number().positive().default(1),
      unit: z.string().default('PIECE'),
      grossWeight: z.number().min(0).default(0),
      netWeight: z.number().min(0).default(0),
      fineWeight: z.number().min(0).default(0),
      stoneWeight: z.number().min(0).default(0),
      unitRate: z.number().min(0).default(0),
      makingCharge: z.number().min(0).default(0),
      wastagePercent: z.number().min(0).default(0),
      wastageWeight: z.number().min(0).default(0),
      stoneCharge: z.number().min(0).default(0),
      discountAmount: z.number().min(0).default(0),
      taxRate: z.number().min(0).max(100).default(3.0),
    })
  ).min(1, 'At least one quotation item is required'),
})

export const createSalesOrderSchema = z.object({
  companyId: z.string().optional(),
  branchId: z.string().optional(),
  customerId: z.string().min(1, 'Customer ID is required'),
  quotationId: z.string().optional(),
  orderDate: z.string().optional(),
  expectedDeliveryDate: z.string().optional(),
  advanceAmount: z.number().min(0).default(0),
  notes: z.string().max(1000).optional(),
  items: z.array(
    z.object({
      productId: z.string().optional(),
      inventoryItemId: z.string().optional(),
      designId: z.string().optional(),
      cadModelId: z.string().optional(),
      sku: z.string().optional(),
      description: z.string().min(1, 'Item description is required'),
      productType: z.string().optional(),
      itemType: z.string().default('JEWELLERY'),
      purity: z.string().optional(),
      size: z.string().optional(),
      customization: z.string().optional(),
      quantity: z.number().positive().default(1),
      unit: z.string().default('PIECE'),
      grossWeight: z.number().min(0).default(0),
      netWeight: z.number().min(0).default(0),
      fineWeight: z.number().min(0).default(0),
      stoneWeight: z.number().min(0).default(0),
      unitRate: z.number().min(0).default(0),
      makingCharge: z.number().min(0).default(0),
      wastagePercent: z.number().min(0).default(0),
      stoneCharge: z.number().min(0).default(0),
      discountAmount: z.number().min(0).default(0),
      taxRate: z.number().min(0).max(100).default(3.0),
    })
  ).min(1, 'At least one order item is required'),
})

export const createCustomerAdvanceSchema = z.object({
  companyId: z.string().optional(),
  branchId: z.string().optional(),
  customerId: z.string().min(1, 'Customer ID is required'),
  salesOrderId: z.string().optional(),
  advanceDate: z.string().or(z.date()).optional(),
  category: z.enum(['GOLD', 'SILVER', 'PLATINUM', 'DIAMOND', 'OTHER', 'NOT_SPECIFIED']).default('NOT_SPECIFIED'),
  productId: z.string().optional(),
  itemDescription: z.string().max(500).optional(),
  amount: z.number().positive('Advance amount must be greater than 0'),
  paymentMode: z.enum(['CASH', 'CARD', 'UPI', 'BANK_TRANSFER', 'CHEQUE']).default('CASH'),
  referenceNo: z.string().optional(),
  notes: z.string().max(1000).optional(),
})

export const updateCustomerAdvanceSchema = z.object({
  category: z.enum(['GOLD', 'SILVER', 'PLATINUM', 'DIAMOND', 'OTHER', 'NOT_SPECIFIED']).optional(),
  productId: z.string().nullable().optional(),
  itemDescription: z.string().max(500).nullable().optional(),
  notes: z.string().max(1000).optional(),
})

export const applyCustomerAdvanceSchema = z.object({
  invoiceId: z.string().min(1, 'Invoice ID is required'),
  amount: z.number().positive('Applied amount must be greater than 0').optional(),
})

export const createSalesInvoiceSchema = z.object({
  companyId: z.string().optional(),
  branchId: z.string().optional(),
  customerId: z.string().optional(),
  warehouseId: z.string().optional(),
  salesOrderId: z.string().optional(),
  quotationId: z.string().optional(),
  discountAmount: z.number().min(0).default(0),
  notes: z.string().max(1000).optional(),
  items: z.array(
    z.object({
      salesOrderItemId: z.string().optional(),
      productId: z.string().optional(),
      inventoryItemId: z.string().optional(),
      diamondId: z.string().optional(),
      sku: z.string().optional(),
      barcode: z.string().optional(),
      name: z.string().min(1, 'Item name is required'),
      itemType: z.string().default('JEWELLERY'),
      purity: z.string().optional(),
      quantity: z.number().positive('Quantity must be greater than 0'),
      unit: z.string().default('PIECE'),
      grossWeight: z.number().min(0).default(0),
      netWeight: z.number().min(0).default(0),
      fineWeight: z.number().min(0).default(0),
      stoneWeight: z.number().min(0).default(0),
      unitRate: z.number().min(0),
      metalRate: z.number().min(0).default(0),
      metalValue: z.number().min(0).default(0),
      makingCharge: z.number().min(0).default(0),
      makingChargeType: z.enum(['PER_GRAM', 'PERCENTAGE', 'FIXED']).default('PER_GRAM'),
      wastagePercent: z.number().min(0).default(0),
      wastageWeight: z.number().min(0).default(0),
      stoneCharge: z.number().min(0).default(0),
      diamondValue: z.number().min(0).default(0),
      discountAmount: z.number().min(0).default(0),
      taxRate: z.number().min(0).max(100).default(3.0),
    })
  ).min(1, 'At least one invoice item is required'),
  payments: z.array(
    z.object({
      paymentMode: z.enum(['CASH', 'CARD', 'UPI', 'BANK_TRANSFER', 'CHEQUE', 'CUSTOMER_ADVANCE', 'MIXED']),
      amount: z.number().positive(),
      referenceNo: z.string().optional(),
    })
  ).optional(),
})

export const createSalesPaymentSchema = z.object({
  companyId: z.string().optional(),
  branchId: z.string().optional(),
  customerId: z.string().min(1, 'Customer ID is required'),
  salesInvoiceId: z.string().optional(),
  paymentMode: z.enum(['CASH', 'CARD', 'UPI', 'BANK_TRANSFER', 'CHEQUE', 'CUSTOMER_ADVANCE', 'MIXED']).default('CASH'),
  referenceNo: z.string().optional(),
  amount: z.number().positive('Payment amount must be greater than 0'),
  notes: z.string().max(1000).optional(),
})

export const createSalesReturnSchema = z.object({
  companyId: z.string().optional(),
  branchId: z.string().optional(),
  customerId: z.string().optional(),
  salesInvoiceId: z.string().optional(),
  reason: z.string().min(1, 'Return reason is required'),
  notes: z.string().max(1000).optional(),
  items: z.array(
    z.object({
      salesInvoiceItemId: z.string().optional(),
      inventoryItemId: z.string().optional(),
      productId: z.string().optional(),
      quantity: z.number().positive(),
      grossWeight: z.number().min(0).default(0),
      netWeight: z.number().min(0).default(0),
      fineWeight: z.number().min(0).default(0),
      unitPrice: z.number().min(0),
      condition: z.enum(['RESELLABLE', 'DAMAGED', 'IN_REPAIR']).default('RESELLABLE').optional(),
      reason: z.string().optional(),
    })
  ).min(1, 'At least one return item is required'),
})

export const createOldGoldBuybackSchema = z.object({
  itemDescription: z.string().min(1, 'Item description is required'),
  grossWeight: z.number().positive('Gross weight must be positive'),
  stoneWeight: z.number().min(0).default(0),
  netWeight: z.number().positive('Net weight must be positive'),
  purity: z.string().min(1, 'Purity is required'),
  fineWeight: z.number().min(0).default(0),
  ratePerGram: z.number().positive('Rate per gram must be positive'),
  meltingDeductionPercent: z.number().min(0).max(100).default(0),
  notes: z.string().max(1000).optional(),
})

export const createJewelleryExchangeSchema = z.object({
  companyId: z.string().optional(),
  branchId: z.string().optional(),
  customerId: z.string().min(1, 'Customer ID is required'),
  salesInvoiceId: z.string().optional(),
  notes: z.string().max(1000).optional(),
  oldGoldItems: z.array(createOldGoldBuybackSchema).min(1, 'At least one old gold item is required'),
})

export const createDeliveryNoteSchema = z.object({
  companyId: z.string().optional(),
  branchId: z.string().optional(),
  customerId: z.string().min(1, 'Customer ID is required'),
  salesInvoiceId: z.string().min(1, 'Sales Invoice ID is required'),
  salesOrderId: z.string().optional(),
  status: z.enum(['PENDING', 'READY_FOR_DISPATCH', 'OUT_FOR_DELIVERY', 'DELIVERED', 'CANCELLED']).optional(),
  deliveredBy: z.string().optional(),
  receivedByCustomerName: z.string().optional(),
  receivedByPhone: z.string().optional(),
  identityProofRef: z.string().optional(),
  notes: z.string().max(1000).optional(),
})

export const updateDeliveryNoteStatusSchema = z.object({
  status: z.enum(['PENDING', 'READY_FOR_DISPATCH', 'OUT_FOR_DELIVERY', 'DELIVERED', 'CANCELLED']),
  notes: z.string().max(1000).optional(),
  deliveredBy: z.string().optional(),
  receivedByCustomerName: z.string().optional(),
  receivedByPhone: z.string().optional(),
  identityProofRef: z.string().optional(),
})

export const createStandaloneOldGoldReceiptSchema = z.object({
  companyId: z.string().optional(),
  branchId: z.string().optional(),
  customerId: z.string().min(1, 'Customer ID is required'),
  metalType: z.enum(['GOLD', 'PLATINUM', 'SILVER', 'DIAMOND']).default('GOLD'),
  itemDescription: z.string().min(1, 'Item description is required').default('Old Gold Jewellery'),
  grossWeight: z.number().positive('Gross weight must be positive'),
  stoneWeight: z.number().min(0).default(0),
  netWeight: z.number().positive('Net weight must be positive'),
  purity: z.string().min(1, 'Purity is required'),
  fineWeight: z.number().min(0).default(0),
  ratePerGram: z.number().positive('Rate per gram must be positive'),
  meltingDeductionPercent: z.number().min(0).max(100).default(0),
  paymentStatus: z.string().optional().default('CASH'),
  notes: z.string().max(2000).optional(),
  photos: z.array(z.string()).optional(),
  warehouseId: z.string().optional(),
  idempotencyKey: z.string().optional(),
  buybackNumber: z.string().optional(),
})

export const generateBomFromSalesOrderSchema = z.object({
  salesOrderItemId: z.string().optional(),
  designId: z.string().optional(),
  cadModelId: z.string().optional(),
  name: z.string().max(200).optional(),
  metalType: z.string().optional(),
  purity: z.string().optional(),
  wastagePercent: z.number().min(0).max(100).optional(),
  makingCharge: z.number().min(0).optional(),
  notes: z.string().max(1000).optional(),
  forceNew: z.boolean().optional(),
})

export type GenerateBomFromSalesOrderDto = z.infer<typeof generateBomFromSalesOrderSchema>


