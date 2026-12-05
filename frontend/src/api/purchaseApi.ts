import { apiClient } from './apiClient'

export interface PurchaseOrderItem {
  id: string
  purchaseOrderId: string
  productId?: string | null
  sku?: string | null
  description: string
  itemType: string
  purity?: string | null
  metalType?: string | null
  grossWeight: number | string
  netWeight: number | string
  fineWeight: number | string
  stoneWeight: number | string
  quantity: number | string
  unit: string
  unitRate: number | string
  metalRate: number | string
  makingCharge: number | string
  wastagePercent?: number | string
  taxRate: number | string
  totalAmount: number | string
  receivedQuantity: number | string
  receivedGrossWeight: number | string
  orderedQuantity?: number
  orderedGrossWeight?: number
  alreadyReceivedQuantity?: number
  alreadyReceivedAcceptedQuantity?: number
  alreadyReceivedGrossWeight?: number
  remainingQuantity?: number
  remainingGrossWeight?: number
  invoicedQuantity?: number | string
  status: string
  product?: { id: string; name: string; sku?: string } | null
}

export interface PurchaseOrder {
  id: string
  poNumber: string
  companyId: string
  branchId?: string | null
  supplierId: string
  orderDate: string
  expectedDeliveryDate?: string | null
  status:
    | 'DRAFT'
    | 'SUBMITTED'
    | 'PENDING_APPROVAL'
    | 'APPROVED'
    | 'REJECTED'
    | 'ORDERED'
    | 'PARTIALLY_RECEIVED'
    | 'RECEIVED'
    | 'FULLY_RECEIVED'
    | 'COMPLETED'
    | 'CANCELLED'
  requestedByUserId: string
  submittedByUserId?: string | null
  submittedAt?: string | null
  approvedByUserId?: string | null
  approvedAt?: string | null
  rejectionReason?: string | null
  cancelledByUserId?: string | null
  cancelledAt?: string | null
  cancellationReason?: string | null
  paymentTerms?: string | null
  deliveryTerms?: string | null
  currency: string
  totalGrossWeight: number | string
  totalNetWeight: number | string
  totalFineWeight: number | string
  subtotalAmount: number | string
  discountAmount: number | string
  taxableAmount: number | string
  totalTaxAmount: number | string
  totalAmount: number | string
  notes?: string | null
  workflow?: 'PO_GRN_INVOICE' | 'DIRECT_INVOICE' | 'INVOICE_LINKED_GRN' | string | null
  targetWarehouseId?: string | null
  createdAt: string
  updatedAt: string
  supplier: { id: string; name: string; phone?: string | null }
  branch?: { id: string; name: string } | null
  items?: PurchaseOrderItem[]
  goodsReceipts?: Array<{ id: string; grnNumber: string; status: string; receiptDate: string }>
  purchaseInvoices?: Array<{ id: string; invoiceNumber: string; status: string; totalAmount: number | string }>
}

export interface GoodsReceiptItem {
  id: string
  goodsReceiptId: string
  poItemId?: string | null
  productId?: string | null
  inventoryItemId?: string | null
  warehouseLocationId?: string | null
  sku?: string | null
  barcode?: string | null
  name: string
  itemType: string
  metalType?: string | null
  purity?: string | null
  stockCategory?: string | null
  metadata?: Record<string, any> | null
  receivedQuantity: number | string
  acceptedQuantity?: number | string
  receivedGrossWeight: number | string
  receivedNetWeight: number | string
  receivedFineWeight: number | string
  receivedStoneWeight: number | string
  unit: string
  unitCost: number | string
  totalCost: number | string
  rejectionQuantity: number | string
  rejectionReason?: string | null
  damagedQuantity?: number | string
  damagedReason?: string | null
  invoicedQuantity?: number | string
  purityVerified?: boolean
  qualityNotes?: string | null
  status: 'ACCEPTED' | 'PARTIALLY_ACCEPTED' | 'REJECTED' | 'DAMAGED' | 'QUARANTINED'
  poItem?: {
    id: string
    metalType?: string | null
    purity?: string | null
    makingCharge?: number | string | null
    taxRate?: number | string | null
    hsnCode?: string | null
  } | null
}

export interface GoodsReceipt {
  id: string
  grnNumber: string
  companyId: string
  branchId?: string | null
  warehouseId: string
  supplierId: string
  purchaseOrderId?: string | null
  receiptDate: string
  chalanNumber?: string | null
  chalanDate?: string | null
  inspectorName?: string | null
  verificationNotes?: string | null
  status: 'DRAFT' | 'RECEIVED' | 'QUALITY_CHECKED' | 'POSTED' | 'CANCELLED'
  receivedByUserId: string
  inspectedByUserId?: string | null
  remarks?: string | null
  createdAt: string
  updatedAt: string
  supplier: { id: string; name: string; phone?: string | null; supplierType?: string | null; gstin?: string | null; state?: string | null }
  warehouse: { id: string; name: string }
  purchaseOrder?: { id: string; poNumber: string; status: string } | null
  branch?: { id: string; name: string } | null
  items?: GoodsReceiptItem[]
  purchaseReturns?: Array<{
    id: string
    returnNumber: string
    status: string
    totalAmount: number | string
    totalGrossWeight?: number | string
    items?: PurchaseReturnItem[]
  }>
}

export interface PurchaseInvoiceItem {
  id: string
  purchaseInvoiceId: string
  poItemId?: string | null
  grnItemId?: string | null
  productId?: string | null
  inventoryItemId?: string | null
  description: string
  hsnCode?: string | null
  itemType?: string | null
  metalType?: string | null
  purity?: string | null
  stockCategory?: string | null
  metadata?: Record<string, any> | null
  stockCategory?: string | null
  metadata?: Record<string, any> | null
  quantity: number | string
  unit: string
  grossWeight: number | string
  netWeight: number | string
  fineWeight: number | string
  unitPrice: number | string
  taxableAmount: number | string
  taxRate: number | string
  taxAmount: number | string
  totalAmount: number | string
  poItem?: {
    id: string
    metalType?: string | null
    purity?: string | null
    makingCharge?: number | string | null
  } | null
  grnItem?: {
    id: string
    metalType?: string | null
    purity?: string | null
  } | null
}

export interface PurchaseInvoice {
  id: string
  invoiceNumber: string
  supplierInvoiceNo?: string | null
  companyId: string
  branchId?: string | null
  supplierId: string
  purchaseOrderId?: string | null
  goodsReceiptId?: string | null
  warehouseId?: string | null
  workflow?: 'PO_GRN_INVOICE' | 'DIRECT_INVOICE' | 'INVOICE_LINKED_GRN' | string | null
  targetWarehouseId?: string | null
  invoiceDate: string
  dueDate?: string | null
  status: 'DRAFT' | 'APPROVED' | 'PARTIALLY_PAID' | 'PAID' | 'CANCELLED'
  isInterState?: boolean
  subtotalAmount: number | string
  discountAmount: number | string
  taxableAmount: number | string
  totalTaxAmount: number | string
  cgstAmount?: number | string
  sgstAmount?: number | string
  igstAmount?: number | string
  totalAmount: number | string
  paidAmount: number | string
  balanceAmount: number | string
  notes?: string | null
  workflow?: 'PO_GRN_INVOICE' | 'DIRECT_INVOICE' | 'INVOICE_LINKED_GRN' | string | null
  targetWarehouseId?: string | null
  createdAt: string
  updatedAt: string
  supplier: { id: string; name: string; phone?: string | null; supplierType?: string | null; gstin?: string | null; state?: string | null }
  branch?: { id: string; name: string } | null
  purchaseOrder?: { id: string; poNumber: string; status: string } | null
  goodsReceipt?: { id: string; grnNumber: string; warehouseId?: string | null } | null
  items?: PurchaseInvoiceItem[]
  payments?: any[]
  returns?: Array<{
    id: string
    returnNumber: string
    status: string
    totalAmount: number | string
    totalGrossWeight?: number | string
    items?: PurchaseReturnItem[]
  }>
}

export interface PurchaseReturnItem {
  id: string
  purchaseReturnId: string
  inventoryItemId?: string | null
  invoiceItemId?: string | null
  grnItemId?: string | null
  productId?: string | null
  description?: string | null
  hsnCode?: string | null
  unit?: string
  metalType?: string | null
  purity?: string | null
  stockCategory?: string | null
  metadata?: Record<string, any> | null
  quantity: number | string
  grossWeight: number | string
  netWeight: number | string
  fineWeight: number | string
  unitCost: number | string
  makingCharge?: number | string
  taxableAmount?: number | string
  taxRate?: number | string
  cgstRate?: number | string
  sgstRate?: number | string
  igstRate?: number | string
  cgstAmount?: number | string
  sgstAmount?: number | string
  igstAmount?: number | string
  taxAmount?: number | string
  totalAmount: number | string
  reason?: string | null
}

export interface PurchaseReturn {
  id: string
  returnNumber: string
  debitNoteNumber?: string | null
  companyId: string
  branchId?: string | null
  warehouseId?: string | null
  supplierId: string
  purchaseInvoiceId?: string | null
  goodsReceiptId?: string | null
  returnDate: string
  reason: string
  status: 'DRAFT' | 'SUBMITTED' | 'APPROVED' | 'POSTED' | 'DISPATCHED' | 'COMPLETED' | 'REJECTED' | 'CANCELLED'
  totalGrossWeight: number | string
  totalNetWeight: number | string
  totalFineWeight: number | string
  subtotalAmount?: number | string
  makingChargesReversed?: number | string
  taxableAmount?: number | string
  totalTaxAmount?: number | string
  taxRate?: number | string
  isInterState?: boolean
  cgstAmount?: number | string
  sgstAmount?: number | string
  igstAmount?: number | string
  totalAmount: number | string
  supplierCreditAmount?: number | string
  adjustedAmount?: number | string
  refundedAmount?: number | string
  courierName?: string | null
  trackingNumber?: string | null
  gatePassNo?: string | null
  rmaReference?: string | null
  dispatchedAt?: string | null
  submittedAt?: string | null
  approvedAt?: string | null
  rejectedAt?: string | null
  rejectionReason?: string | null
  postedAt?: string | null
  cancelledAt?: string | null
  cancellationReason?: string | null
  notes?: string | null
  workflow?: 'PO_GRN_INVOICE' | 'DIRECT_INVOICE' | 'INVOICE_LINKED_GRN' | string | null
  targetWarehouseId?: string | null
  createdAt: string
  updatedAt: string
  supplier: { id: string; name: string; phone?: string | null; supplierType?: string | null; gstin?: string | null; state?: string | null; city?: string | null }
  purchaseInvoice?: {
    id: string
    invoiceNumber: string
    supplierInvoiceNo?: string | null
    invoiceDate?: string
    totalAmount?: number | string
    taxableAmount?: number | string
    totalTaxAmount?: number | string
    paidAmount?: number | string
    balanceAmount?: number | string
    status?: string
  } | null
  goodsReceipt?: { id: string; grnNumber: string; receivedDate?: string } | null
  warehouse?: { id: string; name: string } | null
  items?: PurchaseReturnItem[]
}

export interface SupplierPaymentSplitLine {
  paymentMode: 'CASH' | 'BANK_TRANSFER' | 'CHEQUE' | 'UPI' | 'CARD' | 'CREDIT_CARD' | 'GOLD_METAL_SETTLEMENT'
  amount: number
  referenceNo?: string
  accountName?: string
  notes?: string
}

export interface SupplierPayableSummary {
  supplierId: string
  totalInvoiced: number
  totalPaid: number
  totalAdvance: number
  totalReturned: number
  invoiceOutstanding: number
  netPayableBalance: number
  creditBalance: number
  ledgerBalance: number
  openInvoices: Array<{
    id: string
    invoiceNumber: string
    supplierInvoiceNo?: string | null
    invoiceDate: string
    dueDate?: string | null
    status: string
    totalAmount: number | string
    paidAmount: number | string
    balanceAmount: number | string
  }>
}

export interface PurchaseAuditLogEntry {
  id: string
  companyId: string
  branchId?: string | null
  entityType: string
  entityId: string
  action: string
  performedByUserId: string
  details?: Record<string, any> | null
  createdAt: string
}

export const purchaseApi = {
  orders: {
    list: async (params?: Record<string, string>): Promise<PurchaseOrder[]> => {
      const res = await apiClient.get<{ success: boolean; data: PurchaseOrder[] }>('/purchases/orders', params)
      return res.data || (res as unknown as PurchaseOrder[])
    },
    getById: async (id: string): Promise<PurchaseOrder> => {
      const res = await apiClient.get<{ success: boolean; data: PurchaseOrder }>(`/purchases/orders/${id}`)
      return res.data || (res as unknown as PurchaseOrder)
    },
    getItems: async (id: string): Promise<PurchaseOrderItem[]> => {
      try {
        const res = await apiClient.get<{ success: boolean; data: PurchaseOrderItem[] }>(`/purchases/orders/${id}/items`)
        return res.data || (res as unknown as PurchaseOrderItem[])
      } catch {
        const order = await apiClient.get<{ success: boolean; data: PurchaseOrder }>(`/purchases/orders/${id}`)
        const po = order.data || (order as unknown as PurchaseOrder)
        return po.items || []
      }
    },
    create: async (data: any): Promise<PurchaseOrder> => {
      const res = await apiClient.post<{ success: boolean; data: PurchaseOrder }>('/purchases/orders', data)
      return res.data || (res as unknown as PurchaseOrder)
    },
    update: async (id: string, data: any): Promise<PurchaseOrder> => {
      const res = await apiClient.put<{ success: boolean; data: PurchaseOrder }>(`/purchases/orders/${id}`, data)
      return res.data || (res as unknown as PurchaseOrder)
    },
    submit: async (id: string): Promise<PurchaseOrder> => {
      const res = await apiClient.post<{ success: boolean; data: PurchaseOrder }>(`/purchases/orders/${id}/submit`, {})
      return res.data || (res as unknown as PurchaseOrder)
    },
    approve: async (id: string, body: { approved: boolean; rejectionReason?: string }): Promise<PurchaseOrder> => {
      const res = await apiClient.post<{ success: boolean; data: PurchaseOrder }>(`/purchases/orders/${id}/approve`, body)
      return res.data || (res as unknown as PurchaseOrder)
    },
    cancel: async (id: string, body: { reason: string }): Promise<PurchaseOrder> => {
      const res = await apiClient.post<{ success: boolean; data: PurchaseOrder }>(`/purchases/orders/${id}/cancel`, body)
      return res.data || (res as unknown as PurchaseOrder)
    },
  },
  invoices: {
    list: async (params?: Record<string, string>): Promise<PurchaseInvoice[]> => {
      const res = await apiClient.get<{ success: boolean; data: PurchaseInvoice[] }>('/purchases/invoices', params)
      return res.data || (res as unknown as PurchaseInvoice[])
    },
    getById: async (id: string): Promise<PurchaseInvoice> => {
      const res = await apiClient.get<{ success: boolean; data: PurchaseInvoice }>(`/purchases/invoices/${id}`)
      return res.data || (res as unknown as PurchaseInvoice)
    },
    create: async (data: any): Promise<PurchaseInvoice> => {
      const res = await apiClient.post<{ success: boolean; data: PurchaseInvoice }>('/purchases/invoices', data)
      return res.data || (res as unknown as PurchaseInvoice)
    },
  },
  grn: {
    list: async (params?: Record<string, string>): Promise<GoodsReceipt[]> => {
      const res = await apiClient.get<{ success: boolean; data: GoodsReceipt[] }>('/purchases/grn', params)
      return res.data || (res as unknown as GoodsReceipt[])
    },
    getById: async (id: string): Promise<GoodsReceipt> => {
      const res = await apiClient.get<{ success: boolean; data: GoodsReceipt }>(`/purchases/grn/${id}`)
      return res.data || (res as unknown as GoodsReceipt)
    },
    create: async (data: any): Promise<{ grn: GoodsReceipt; items: GoodsReceiptItem[] }> => {
      const res = await apiClient.post<{ success: boolean; data: { grn: GoodsReceipt; items: GoodsReceiptItem[] } }>('/purchases/grn', data)
      return res.data || (res as unknown as { grn: GoodsReceipt; items: GoodsReceiptItem[] })
    },
  },
  returns: {
    list: async (params?: Record<string, string>): Promise<PurchaseReturn[]> => {
      const res = await apiClient.get<{ success: boolean; data: PurchaseReturn[] }>('/purchases/returns', params)
      return res.data || (res as unknown as PurchaseReturn[])
    },
    getById: async (id: string): Promise<PurchaseReturn> => {
      const res = await apiClient.get<{ success: boolean; data: PurchaseReturn }>(`/purchases/returns/${id}`)
      return res.data || (res as unknown as PurchaseReturn)
    },
    create: async (data: any): Promise<PurchaseReturn> => {
      const res = await apiClient.post<{ success: boolean; data: PurchaseReturn }>('/purchases/returns', data)
      return res.data || (res as unknown as PurchaseReturn)
    },
    update: async (id: string, data: any): Promise<PurchaseReturn> => {
      const res = await apiClient.put<{ success: boolean; data: PurchaseReturn }>(`/purchases/returns/${id}`, data)
      return res.data || (res as unknown as PurchaseReturn)
    },
    submit: async (id: string): Promise<PurchaseReturn> => {
      const res = await apiClient.post<{ success: boolean; data: PurchaseReturn }>(`/purchases/returns/${id}/submit`, {})
      return res.data || (res as unknown as PurchaseReturn)
    },
    approve: async (id: string, body?: { postImmediately?: boolean; notes?: string }): Promise<PurchaseReturn> => {
      const res = await apiClient.post<{ success: boolean; data: PurchaseReturn }>(`/purchases/returns/${id}/approve`, body || {})
      return res.data || (res as unknown as PurchaseReturn)
    },
    reject: async (id: string, body: { rejectionReason: string }): Promise<PurchaseReturn> => {
      const res = await apiClient.post<{ success: boolean; data: PurchaseReturn }>(`/purchases/returns/${id}/reject`, body)
      return res.data || (res as unknown as PurchaseReturn)
    },
    post: async (id: string, body?: { courierName?: string; trackingNumber?: string; gatePassNo?: string; rmaReference?: string; notes?: string }): Promise<PurchaseReturn> => {
      const res = await apiClient.post<{ success: boolean; data: PurchaseReturn }>(`/purchases/returns/${id}/post`, body || {})
      return res.data || (res as unknown as PurchaseReturn)
    },
    complete: async (id: string, body?: { courierName?: string; trackingNumber?: string; gatePassNo?: string; rmaReference?: string; notes?: string }): Promise<PurchaseReturn> => {
      const res = await apiClient.post<{ success: boolean; data: PurchaseReturn }>(`/purchases/returns/${id}/complete`, body || {})
      return res.data || (res as unknown as PurchaseReturn)
    },
    cancel: async (id: string, body?: { cancellationReason?: string; reason?: string }): Promise<PurchaseReturn> => {
      const res = await apiClient.post<{ success: boolean; data: PurchaseReturn }>(`/purchases/returns/${id}/cancel`, body || {})
      return res.data || (res as unknown as PurchaseReturn)
    },
    adjustCredit: async (id: string, body: { targetInvoiceId: string; amount: number; notes?: string }): Promise<PurchaseReturn> => {
      const res = await apiClient.post<{ success: boolean; data: PurchaseReturn }>(`/purchases/returns/${id}/adjust-credit`, body)
      return res.data || (res as unknown as PurchaseReturn)
    },
    refundCredit: async (id: string, body: { amount: number; paymentMode?: string; referenceNo?: string; refundDate?: string; notes?: string }): Promise<PurchaseReturn> => {
      const res = await apiClient.post<{ success: boolean; data: PurchaseReturn }>(`/purchases/returns/${id}/refund-credit`, body)
      return res.data || (res as unknown as PurchaseReturn)
    },
  },
  payments: {
    list: async (params?: Record<string, string>): Promise<SupplierPayment[]> => {
      const res = await apiClient.get<{ success: boolean; data: SupplierPayment[] }>('/purchases/payments', params)
      return res.data || (res as unknown as SupplierPayment[])
    },
    create: async (data: CreateSupplierPaymentPayload): Promise<SupplierPayment> => {
      const res = await apiClient.post<{ success: boolean; data: SupplierPayment }>('/purchases/payments', data)
      return res.data || (res as unknown as SupplierPayment)
    },
  },
  ledger: {
    getBySupplier: async (supplierId: string, params?: Record<string, string>): Promise<SupplierLedgerEntry[]> => {
      const res = await apiClient.get<{ success: boolean; data: SupplierLedgerEntry[] }>(
        `/purchases/suppliers/${supplierId}/ledger`,
        params,
      )
      return res.data || (res as unknown as SupplierLedgerEntry[])
    },
    getPayableSummary: async (supplierId: string): Promise<SupplierPayableSummary> => {
      const res = await apiClient.get<{ success: boolean; data: SupplierPayableSummary }>(
        `/purchases/suppliers/${supplierId}/payable`,
      )
      return res.data || (res as unknown as SupplierPayableSummary)
    },
  },
  audit: {
    list: async (params?: Record<string, string>): Promise<PurchaseAuditLogEntry[]> => {
      const res = await apiClient.get<{ success: boolean; data: PurchaseAuditLogEntry[] }>('/purchases/audit', params)
      return res.data || (res as unknown as PurchaseAuditLogEntry[])
    },
  },
}

export interface SupplierPayment {
  id: string
  paymentNumber: string
  companyId: string
  branchId?: string | null
  supplierId: string
  purchaseInvoiceId?: string | null
  paymentDate: string
  paymentMode: 'CASH' | 'BANK_TRANSFER' | 'CHEQUE' | 'UPI' | 'CARD' | 'CREDIT_CARD' | 'GOLD_METAL_SETTLEMENT' | 'SPLIT' | string
  referenceNo?: string | null
  accountName?: string | null
  isAdvance?: boolean
  splitDetails?: SupplierPaymentSplitLine[] | null
  amount: number | string
  tdsAmount: number | string
  discountReceived: number | string
  netAmount: number | string
  status: string
  paidByUserId: string
  notes?: string | null
  workflow?: 'PO_GRN_INVOICE' | 'DIRECT_INVOICE' | 'INVOICE_LINKED_GRN' | string | null
  targetWarehouseId?: string | null
  createdAt: string
  updatedAt: string
  supplier?: { id: string; name: string } | null
  purchaseInvoice?: { id: string; invoiceNumber: string; totalAmount: number | string; balanceAmount?: number | string } | null
}

export interface CreateSupplierPaymentPayload {
  supplierId: string
  purchaseInvoiceId?: string
  branchId?: string
  paymentDate?: string
  paymentMode?: 'CASH' | 'BANK_TRANSFER' | 'CHEQUE' | 'UPI' | 'CARD' | 'CREDIT_CARD' | 'GOLD_METAL_SETTLEMENT' | 'SPLIT'
  referenceNo?: string
  accountName?: string
  isAdvance?: boolean
  splitLines?: SupplierPaymentSplitLine[]
  amount: number
  tdsAmount?: number
  discountReceived?: number
  notes?: string
}

export interface SupplierLedgerEntry {
  id: string
  transactionNumber: string
  companyId: string
  branchId?: string | null
  supplierId: string
  transactionDate: string
  transactionType: string
  referenceType?: string | null
  referenceId?: string | null
  debitAmount: number | string
  creditAmount: number | string
  balanceAmount: number | string
  notes?: string | null
  workflow?: 'PO_GRN_INVOICE' | 'DIRECT_INVOICE' | 'INVOICE_LINKED_GRN' | string | null
  targetWarehouseId?: string | null
  createdAt: string
}

