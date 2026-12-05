export type RepairStatus =
  | 'RECEIVED'
  | 'INSPECTION'
  | 'ESTIMATE'
  | 'APPROVED'
  | 'ASSIGNED'
  | 'IN_REPAIR'
  | 'QC'
  | 'READY'
  | 'DELIVERED'

export type QuoteStatus = 'PENDING' | 'SENT' | 'APPROVED' | 'REJECTED'

export interface ArtisanSummary {
  id: string
  name: string
  code: string
  artisanType: string
  phone?: string | undefined
  workshopName?: string | null | undefined
  specialization?: string | null | undefined
  status?: string | undefined
  branchId?: string | null | undefined
}

export interface RepairOrderRecord {
  id: string
  repairNo: string
  customerId: string
  customer: string
  phone: string
  item: string
  category: string
  metal: string
  purity: string
  weight: number
  problem: string
  photos: string[]
  estimate: number
  actualCost: number
  metalCost: number
  labourCost: number
  stoneCost?: number | undefined
  otherCost: number
  advancePaid: number
  deliveredWeight: number | null
  qcPassed: boolean
  assignedTo: string
  assignedKarigarId?: string | null | undefined
  assignedKarigar?: ArtisanSummary | null | undefined
  assignedAt?: string | null | undefined
  qcPassedDate?: string | null | undefined
  qcNotes?: string | null | undefined
  materialsAdded?: any
  materialsRemoved?: any
  weightDifference?: number | null | undefined
  status: RepairStatus
  quoteStatus: QuoteStatus
  paymentMode: string | null
  deliveredTo: string | null
  receivedDate: string
  expectedDelivery: string
  deliveredDate: string | null
  notes: string
  deliveryNotes: string | null
  companyId?: string | null | undefined
  branchId?: string | null | undefined
  originalInvoiceRef?: string | null | undefined
  originalPurchaseDate?: string | null | undefined
  originalWeight?: number | null | undefined
  designRef?: string | null | undefined
  salesInvoiceItemId?: string | null | undefined
  createdAt: string
  updatedAt: string
}

export interface CustomerPurchaseHistoryItem {
  id: string
  invoiceId: string
  invoiceNumber: string
  purchaseDate: string
  itemName: string
  itemDescription: string
  category: string
  metal: string
  purity: string
  grossWeight: number
  netWeight: number
  fineWeight?: number
  stoneWeight?: number
  designRef?: string | null
  sku?: string | null
  barcode?: string | null
  productId?: string | null
  unitRate?: number
  totalAmount?: number
}

export interface CreateRepairInput {
  customerId: string
  item: string
  category?: string
  metal?: string
  purity?: string
  weight?: number
  problem: string
  photos?: string[]
  expectedDelivery: string
  assignedTo?: string
  assignedKarigarId?: string | null
  notes?: string
  originalInvoiceRef?: string | null
  originalPurchaseDate?: string | null
  originalWeight?: number | null
  designRef?: string | null
  salesInvoiceItemId?: string | null
}

export interface UpdateRepairInput {
  status?: RepairStatus
  quoteStatus?: QuoteStatus
  estimate?: number
  actualCost?: number
  metalCost?: number
  labourCost?: number
  stoneCost?: number
  otherCost?: number
  advancePaid?: number
  deliveredWeight?: number
  qcPassed?: boolean
  qcPassedDate?: string | null
  qcNotes?: string | null
  materialsAdded?: any
  materialsRemoved?: any
  weightDifference?: number | null
  assignedTo?: string
  assignedKarigarId?: string | null
  assignedAt?: string | null
  notes?: string
  deliveryNotes?: string
  paymentMode?: string
  deliveredTo?: string
  deliveredDate?: string
}

export interface AssignArtisanInput {
  karigarId: string
  notes?: string
}

export interface QcSubmissionInput {
  passed: boolean
  deliveredWeight?: number
  notes?: string
  materialsAdded?: any[]
  materialsRemoved?: any[]
}

export interface SplitPaymentLine {
  paymentMode: 'CASH' | 'UPI' | 'CARD' | 'BANK_TRANSFER' | 'CHEQUE' | 'CUSTOMER_ADVANCE'
  amount: number
  referenceNo?: string | undefined
  notes?: string | undefined
}

export interface DeliverRepairInput {
  paymentMode?: string | undefined
  deliveredTo?: string | undefined
  deliveryNotes?: string | undefined
  amountPaid?: number | undefined
  referenceNo?: string | undefined
  splitPayments?: SplitPaymentLine[] | undefined
  deliveredWeight?: number | undefined
}
