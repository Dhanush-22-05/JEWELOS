import type { Decimal } from '@prisma/client/runtime/library'

export interface CreatePurchaseRequestItemDto {
  productId?: string | undefined
  description: string
  itemType?: string | undefined
  purity?: string | undefined
  expectedGrossWeight?: number | undefined
  expectedNetWeight?: number | undefined
  expectedFineWeight?: number | undefined
  quantity?: number | undefined
  unit?: string | undefined
  estimatedRate?: number | undefined
  estimatedAmount?: number | undefined
}

export interface CreatePurchaseRequestDto {
  companyId: string
  branchId?: string | undefined
  requestedByUserId: string
  departmentId?: string | undefined
  priority?: string | undefined
  requiredByDate?: string | Date | undefined
  notes?: string | undefined
  items: CreatePurchaseRequestItemDto[]
}

export interface CreatePurchaseOrderItemDto {
  productId?: string | undefined
  sku?: string | undefined
  description: string
  itemType?: string | undefined
  metalType?: string | undefined
  purity?: string | undefined
  grossWeight?: number | undefined
  netWeight?: number | undefined
  fineWeight?: number | undefined
  stoneWeight?: number | undefined
  quantity?: number | undefined
  unit?: string | undefined
  unitRate?: number | undefined
  metalRate?: number | undefined
  makingCharge?: number | undefined
  wastagePercent?: number | undefined
  diamondCarat?: number | undefined
  diamondRate?: number | undefined
  hsnCode?: string | undefined
  taxRate?: number | undefined
  discountAmount?: number | undefined
}

export type PurchaseWorkflowType = 'PO_GRN_INVOICE' | 'DIRECT_INVOICE' | 'INVOICE_LINKED_GRN'

export interface CreatePurchaseOrderDto {
  companyId: string
  branchId?: string | undefined
  supplierId: string
  purchaseRequestId?: string | undefined
  expectedDeliveryDate?: string | Date | undefined
  paymentTerms?: string | undefined
  deliveryTerms?: string | undefined
  isInterState?: boolean | undefined
  taxRate?: number | undefined
  status?: 'DRAFT' | 'PENDING_APPROVAL' | undefined
  saveAsDraft?: boolean | undefined
  workflow?: PurchaseWorkflowType | undefined
  targetWarehouseId?: string | undefined
  notes?: string | undefined
  items: CreatePurchaseOrderItemDto[]
}

export interface UpdatePurchaseOrderDto {
  branchId?: string | undefined
  supplierId?: string | undefined
  expectedDeliveryDate?: string | Date | null | undefined
  paymentTerms?: string | undefined
  deliveryTerms?: string | undefined
  isInterState?: boolean | undefined
  taxRate?: number | undefined
  workflow?: PurchaseWorkflowType | undefined
  targetWarehouseId?: string | undefined
  notes?: string | undefined
  items?: CreatePurchaseOrderItemDto[] | undefined
}

export interface CancelPurchaseOrderDto {
  cancelledByUserId: string
  reason: string
}

export interface ApprovePurchaseOrderDto {
  approved: boolean
  approvedByUserId: string
  rejectionReason?: string | undefined
}

export interface CreateGoodsReceiptItemDto {
  poItemId?: string | undefined
  productId?: string | undefined
  warehouseLocationId?: string | undefined
  sku?: string | undefined
  barcode?: string | undefined
  name: string
  itemType?: string | undefined
  metalType?: string | undefined
  stockCategory?: string | undefined
  productType?: string | undefined
  purity?: string | undefined
  huid?: string | undefined
  diamondCarat?: number | undefined
  diamondStoneCount?: number | undefined
  diamondQuality?: string | undefined
  diamondType?: string | undefined
  shape?: string | undefined
  cut?: string | undefined
  color?: string | undefined
  clarity?: string | undefined
  lotNumber?: string | undefined
  certificateNumber?: string | undefined
  certificateIssuer?: string | undefined
  certificateDate?: string | undefined
  makingCharge?: number | undefined
  wastagePercent?: number | undefined
  sellingPrice?: number | undefined
  receivedQuantity: number
  acceptedQuantity?: number | undefined
  receivedGrossWeight?: number | undefined
  receivedNetWeight?: number | undefined
  receivedFineWeight?: number | undefined
  receivedStoneWeight?: number | undefined
  unit?: string | undefined
  unitCost?: number | undefined
  rejectionQuantity?: number | undefined
  rejectionReason?: string | undefined
  damagedQuantity?: number | undefined
  damagedReason?: string | undefined
  purityVerified?: boolean | undefined
  qualityNotes?: string | undefined
}

export interface CreateGoodsReceiptDto {
  companyId: string
  branchId?: string | undefined
  warehouseId: string
  supplierId: string
  purchaseOrderId?: string | undefined
  receiptDate?: string | Date | undefined
  chalanNumber?: string | undefined
  chalanDate?: string | Date | undefined
  inspectorName?: string | undefined
  verificationNotes?: string | undefined
  allowOverReceipt?: boolean | undefined
  remarks?: string | undefined
  items: CreateGoodsReceiptItemDto[]
}

export interface CreatePurchaseInvoiceItemDto {
  poItemId?: string | undefined
  grnItemId?: string | undefined
  productId?: string | undefined
  description: string
  hsnCode?: string | undefined
  quantity: number
  unit?: string | undefined
  grossWeight?: number | undefined
  netWeight?: number | undefined
  fineWeight?: number | undefined
  unitPrice: number
  taxRate?: number | undefined
  itemType?: string | undefined
  metalType?: string | undefined
  stockCategory?: string | undefined
  productType?: string | undefined
  purity?: string | undefined
  huid?: string | undefined
  diamondCarat?: number | undefined
  diamondStoneCount?: number | undefined
  diamondQuality?: string | undefined
  diamondType?: string | undefined
  shape?: string | undefined
  cut?: string | undefined
  color?: string | undefined
  clarity?: string | undefined
  lotNumber?: string | undefined
  certificateNumber?: string | undefined
  certificateIssuer?: string | undefined
  certificateDate?: string | undefined
  makingCharge?: number | undefined
  wastagePercent?: number | undefined
  sellingPrice?: number | undefined
}

export interface CreatePurchaseInvoiceDto {
  companyId: string
  branchId?: string | undefined
  warehouseId?: string | undefined
  supplierId: string
  supplierInvoiceNo?: string | undefined
  purchaseOrderId?: string | undefined
  goodsReceiptId?: string | undefined
  invoiceDate?: string | Date | undefined
  dueDate?: string | Date | undefined
  discountAmount?: number | undefined
  isInterState?: boolean | undefined
  taxRate?: number | undefined
  directPurchase?: boolean | undefined
  workflow?: PurchaseWorkflowType | undefined
  targetWarehouseId?: string | undefined
  notes?: string | undefined
  items: CreatePurchaseInvoiceItemDto[]
}

export interface SupplierPaymentSplitLineDto {
  paymentMode: string
  amount: number
  referenceNo?: string | undefined
  accountName?: string | undefined
  notes?: string | undefined
}

export interface CreateSupplierPaymentDto {
  companyId: string
  branchId?: string | undefined
  supplierId?: string | undefined
  purchaseInvoiceId?: string | undefined
  paymentDate?: string | Date | undefined
  paymentMode?: string | undefined
  referenceNo?: string | undefined
  accountName?: string | undefined
  amount: number
  tdsAmount?: number | undefined
  discountReceived?: number | undefined
  isAdvance?: boolean | undefined
  splitLines?: SupplierPaymentSplitLineDto[] | undefined
  notes?: string | undefined
}

export type PurchaseReturnStatus =
  | 'DRAFT'
  | 'SUBMITTED'
  | 'APPROVED'
  | 'POSTED'
  | 'COMPLETED'
  | 'REJECTED'
  | 'CANCELLED'

export interface CreatePurchaseReturnItemDto {
  invoiceItemId?: string | undefined
  grnItemId?: string | undefined
  inventoryItemId?: string | undefined
  productId?: string | undefined
  description?: string | undefined
  hsnCode?: string | undefined
  unit?: string | undefined
  metalType?: string | undefined
  purity?: string | undefined
  quantity: number
  grossWeight?: number | undefined
  netWeight?: number | undefined
  fineWeight?: number | undefined
  unitCost?: number | undefined
  makingCharge?: number | undefined
  taxRate?: number | undefined
  reason?: string | undefined
}

export interface CreatePurchaseReturnDto {
  companyId: string
  branchId?: string | undefined
  warehouseId?: string | undefined
  supplierId?: string | undefined
  purchaseInvoiceId?: string | undefined
  goodsReceiptId?: string | undefined
  returnDate?: string | Date | undefined
  status?: 'DRAFT' | 'SUBMITTED' | 'APPROVED' | 'POSTED' | 'COMPLETED' | undefined
  reason: string
  isInterState?: boolean | undefined
  taxRate?: number | undefined
  courierName?: string | undefined
  trackingNumber?: string | undefined
  gatePassNo?: string | undefined
  rmaReference?: string | undefined
  notes?: string | undefined
  items: CreatePurchaseReturnItemDto[]
}

export interface UpdatePurchaseReturnDto {
  warehouseId?: string | undefined
  returnDate?: string | Date | undefined
  reason?: string | undefined
  isInterState?: boolean | undefined
  taxRate?: number | undefined
  courierName?: string | undefined
  trackingNumber?: string | undefined
  gatePassNo?: string | undefined
  rmaReference?: string | undefined
  notes?: string | undefined
  items?: CreatePurchaseReturnItemDto[] | undefined
}

export interface ApprovePurchaseReturnDto {
  postImmediately?: boolean | undefined
  notes?: string | undefined
}

export interface RejectPurchaseReturnDto {
  rejectionReason: string
}

export interface CancelPurchaseReturnDto {
  cancellationReason?: string | undefined
  reason?: string | undefined
}

export interface PostPurchaseReturnDto {
  courierName?: string | undefined
  trackingNumber?: string | undefined
  gatePassNo?: string | undefined
  rmaReference?: string | undefined
  notes?: string | undefined
}

export interface AdjustReturnCreditDto {
  companyId: string
  targetInvoiceId: string
  amount: number
  notes?: string | undefined
}

export interface RefundReturnCreditDto {
  companyId: string
  amount: number
  paymentMode?: string | undefined
  referenceNo?: string | undefined
  refundDate?: string | Date | undefined
  notes?: string | undefined
}
