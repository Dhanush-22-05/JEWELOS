import { apiClient } from './apiClient'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'

export interface Quotation {
  id: string
  quotationNumber: string
  customerName?: string
  customerPhone?: string
  quotationDate: string
  validityDate?: string
  status: 'DRAFT' | 'SENT' | 'ACCEPTED' | 'REJECTED' | 'EXPIRED' | 'CANCELLED'
  subtotalAmount: number
  discountAmount: number
  taxableAmount: number
  totalAmount: number
  notes?: string
}

export interface SalesOrder {
  id: string
  orderNumber: string
  customerId: string
  customer?: { id: string; firstName: string; lastName: string; mobile: string; email?: string }
  orderDate: string
  expectedDeliveryDate?: string
  status: 'DRAFT' | 'CONFIRMED' | 'PARTIALLY_IN_PRODUCTION' | 'IN_PRODUCTION' | 'PARTIALLY_MANUFACTURED' | 'MANUFACTURED' | 'PARTIALLY_FULFILLED' | 'FULFILLED' | 'DELIVERED' | 'CANCELLED' | string
  advanceAmount: number
  balanceAmount: number
  totalAmount: number
  notes?: string
  items?: Array<{
    id: string
    description: string
    sku?: string
    itemType: string
    quantity: number
    grossWeight: number
    netWeight: number
    purity?: string
    status: string
    designId?: string
    design?: {
      id: string
      designNumber: string
      name: string
      category: string
      metal: string
      purity?: string
      expectedGrossWeight?: number
      expectedNetWeight?: number
      mainImage?: string
      cadModels?: Array<{ id: string; cadNumber: string; name: string; version: string; previewUrl?: string; filePath?: string; status: string }>
    }
    cadModelId?: string
    cadModel?: {
      id: string
      cadNumber: string
      name: string
      version: string
      status: string
    }
    size?: string
    customization?: string
    product?: { id: string; name: string; sku: string; productType?: string }
    manufacturingOrders?: Array<{ id: string; orderNumber: string; status: string; quantity: number }>
  }>
  manufacturingOrders?: Array<{ id: string; orderNumber: string; status: string; quantity: number }>
}

export interface SalesOrderItemManufacturingTracking {
  itemId: string
  salesOrderId: string
  productId?: string | null
  productName?: string
  productSku?: string
  description: string
  itemType: string
  designId?: string | null
  cadModelId?: string | null
  size?: string | null
  customization?: string | null
  orderedQuantity: number
  allocatedQuantity: number
  remainingQuantity: number
  manufacturedQuantity: number
  productionStatus: 'UNALLOCATED' | 'PARTIALLY_ALLOCATED' | 'IN_PRODUCTION' | 'MANUFACTURED'
  hasBom: boolean
  defaultBomId?: string | null
  availableBoms: Array<{
    id: string
    bomNumber: string
    name: string
    targetQuantity: number
    estimatedMetalWeight: number
    rawMaterialsCount: number
    isActive: boolean
  }>
}

export interface SalesOrderManufacturingSummary {
  salesOrderId: string
  orderNumber: string
  orderDate: string
  expectedDeliveryDate?: string | null
  overallSalesOrderStatus: string
  derivedManufacturingStatus: 'NOT_STARTED' | 'PARTIALLY_IN_PRODUCTION' | 'IN_PRODUCTION' | 'PARTIALLY_MANUFACTURED' | 'MANUFACTURED'
  customer: {
    id: string
    name: string
    mobile: string
    email?: string | null
  }
  canCreateProductionOrder: boolean
  totalOrderedQuantity: number
  totalAllocatedQuantity: number
  totalRemainingQuantity: number
  totalManufacturedQuantity: number
  items: SalesOrderItemManufacturingTracking[]
  productionOrders: Array<{
    id: string
    orderNumber: string
    salesOrderItemId?: string | null
    status: string
    quantity: number
    targetWeight: number
    priority: string
    bomId?: string | null
    bomName?: string | null
    productName?: string | null
    createdAt: string
    jobCardsCount: number
    completedOutputsCount: number
  }>
}

export interface CreateOrderFromSalesOrderInput {
  salesOrderItemId: string
  bomId: string
  quantity: number
  targetWeight?: number
  designId?: string
  cadModelId?: string
  priority?: 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT'
  plannedStartDate?: string
  plannedEndDate?: string
  sourceWarehouseId?: string
  targetWarehouseId?: string
  notes?: string
  customerRequirements?: string
  specialDesignInstructions?: string
  referenceNotes?: string
  references?: Array<{
    title?: string
    url: string
    fileType?: string
    publicId?: string
    isPrimary?: boolean
  }>
}

export interface GenerateBomFromSalesOrderItemInput {
  designId?: string
  cadModelId?: string
  forceNew?: boolean
  notes?: string
}

export interface CreateSalesOrderItemInput {
  description: string
  itemType: string
  purity?: string
  quantity: number
  grossWeight: number
  netWeight: number
  stoneWeight?: number
  unitRate?: number
  makingCharge?: number
  wastagePercent?: number
  totalAmount: number
  designId?: string
  cadModelId?: string
  size?: string
  customization?: string
}

export interface CreateSalesOrderInput {
  customerId: string
  orderDate?: string
  expectedDeliveryDate?: string
  advanceAmount?: number
  notes?: string
  items: CreateSalesOrderItemInput[]
}

export interface SalesInvoice {
  id: string
  invoiceNumber: string
  customerId: string
  customer?: { id: string; firstName: string; lastName: string; mobile: string; email?: string }
  invoiceDate: string
  status: 'DRAFT' | 'POSTED' | 'PARTIALLY_PAID' | 'PAID' | 'CANCELLED' | 'RETURNED'
  totalGrossWeight: number
  totalNetWeight: number
  grandTotal: number
  paidAmount: number
  balanceAmount: number
  notes?: string
  items?: Array<{
    id: string
    name: string
    quantity: number
    grossWeight?: number
    netWeight?: number
    purity?: string
    itemType?: string
  }>
}

export interface CustomerLedgerEntry {
  id: string
  transactionNumber: string
  transactionDate: string
  transactionType: string
  referenceType?: string
  referenceId?: string
  debitAmount: number
  creditAmount: number
  balanceAmount: number
  notes?: string
}

export type CustomerAdvanceCategory = 'GOLD' | 'SILVER' | 'PLATINUM' | 'DIAMOND' | 'OTHER' | 'NOT_SPECIFIED'

export interface CustomerAdvance {
  id: string
  advanceNumber: string
  companyId: string
  branchId?: string | null
  customerId: string
  customer?: { id: string; firstName: string; lastName: string; mobile: string; email?: string | null; city?: string | null }
  salesOrderId?: string | null
  advanceDate: string
  amount: number
  category?: CustomerAdvanceCategory
  productId?: string | null
  product?: { id: string; sku: string; name: string; metalType?: string | null; productType?: string | null; purity?: string | null; sellingPrice?: number } | null
  itemDescription?: string | null
  invoiceId?: string | null
  invoice?: { id: string; invoiceNumber: string; invoiceDate: string; grandTotal: number; paidAmount: number; balanceAmount: number; status: string } | null
  adjustedAmount?: number
  paymentMode: 'CASH' | 'CARD' | 'UPI' | 'BANK_TRANSFER' | 'CHEQUE' | string
  referenceNo?: string | null
  status: 'PENDING' | 'PARTIALLY_PAID' | 'FULLY_PAID' | 'CONVERTED' | 'REFUNDED' | 'CANCELLED' | string
  notes?: string | null
  receivedById?: string | null
  createdAt: string
  updatedAt?: string
}

export interface CreateCustomerAdvanceInput {
  customerId: string
  amount: number
  advanceDate?: string
  category?: CustomerAdvanceCategory
  productId?: string
  itemDescription?: string
  paymentMode?: 'CASH' | 'CARD' | 'UPI' | 'BANK_TRANSFER' | 'CHEQUE' | string
  referenceNo?: string
  notes?: string
  salesOrderId?: string
  companyId?: string
  branchId?: string
}

export interface UpdateCustomerAdvanceInput {
  category?: CustomerAdvanceCategory
  productId?: string | null
  itemDescription?: string | null
  notes?: string
}

export interface ApplyCustomerAdvanceInput {
  invoiceId: string
  amount?: number
}

export interface OldGoldReceipt {
  id: string
  buybackNumber: string
  companyId: string
  branchId?: string | null
  customerId: string
  customer?: { id: string; firstName: string; lastName: string; mobile: string; city?: string | null }
  exchangeId?: string | null
  metalType?: 'GOLD' | 'PLATINUM' | 'SILVER' | 'DIAMOND' | string
  itemDescription: string
  grossWeight: number
  stoneWeight: number
  netWeight: number
  purity: string
  fineWeight: number
  ratePerGram: number
  assessedValue: number
  meltingDeductionPercent: number
  meltingDeductionAmount: number
  finalPayableValue: number
  paymentStatus: string
  notes?: string | null
  warehouseId?: string | null
  warehouseName?: string | null
  inventoryItemId?: string | null
  scrapSku?: string | null
  processingStatus?: string | null
  createdAt: string
  updatedAt?: string
}

export interface CreateOldGoldReceiptInput {
  customerId: string
  companyId?: string
  branchId?: string
  warehouseId?: string
  metalType?: 'GOLD' | 'PLATINUM' | 'SILVER' | 'DIAMOND' | string
  itemDescription?: string
  grossWeight: number
  stoneWeight?: number
  netWeight: number
  purity: string
  fineWeight?: number
  ratePerGram: number
  meltingDeductionPercent?: number
  paymentStatus?: string
  notes?: string
  photos?: string[]
}


export function normalizeOldGoldReceipt(raw: any): OldGoldReceipt {
  if (!raw || typeof raw !== 'object') return raw
  return {
    ...raw,
    grossWeight: typeof raw.grossWeight === 'number' ? raw.grossWeight : parseFloat(String(raw.grossWeight || 0)) || 0,
    stoneWeight: typeof raw.stoneWeight === 'number' ? raw.stoneWeight : parseFloat(String(raw.stoneWeight || 0)) || 0,
    netWeight: typeof raw.netWeight === 'number' ? raw.netWeight : parseFloat(String(raw.netWeight || 0)) || 0,
    fineWeight: typeof raw.fineWeight === 'number' ? raw.fineWeight : parseFloat(String(raw.fineWeight || 0)) || 0,
    ratePerGram: typeof raw.ratePerGram === 'number' ? raw.ratePerGram : parseFloat(String(raw.ratePerGram || 0)) || 0,
    assessedValue: typeof raw.assessedValue === 'number' ? raw.assessedValue : parseFloat(String(raw.assessedValue || 0)) || 0,
    meltingDeductionPercent: typeof raw.meltingDeductionPercent === 'number' ? raw.meltingDeductionPercent : parseFloat(String(raw.meltingDeductionPercent || 0)) || 0,
    meltingDeductionAmount: typeof raw.meltingDeductionAmount === 'number' ? raw.meltingDeductionAmount : parseFloat(String(raw.meltingDeductionAmount || 0)) || 0,
    finalPayableValue: typeof raw.finalPayableValue === 'number' ? raw.finalPayableValue : parseFloat(String(raw.finalPayableValue || 0)) || 0,
    paymentStatus: String(raw.paymentStatus || 'SETTLED_IN_EXCHANGE'),
    warehouseId: raw.warehouseId || null,
    warehouseName: raw.warehouseName || null,
    inventoryItemId: raw.inventoryItemId || null,
    scrapSku: raw.scrapSku || null,
    processingStatus: raw.processingStatus || 'IN_STOCK',
  }
}

export const salesApi = {
  getQuotations: async (): Promise<Quotation[]> => {
    const res = await apiClient.get<any>('/sales/quotations')
    return (res && typeof res === 'object' && 'data' in res && Array.isArray(res.data))
      ? res.data
      : (Array.isArray(res) ? res : [])
  },
  getQuotationById: async (id: string): Promise<Quotation> => {
    const res = await apiClient.get<any>(`/sales/quotations/${id}`)
    return (res && typeof res === 'object' && 'data' in res) ? res.data : res
  },
  createQuotation: async (data: any): Promise<Quotation> => {
    const res = await apiClient.post<any>('/sales/quotations', data)
    return (res && typeof res === 'object' && 'data' in res) ? res.data : res
  },

  getOrders: async (): Promise<SalesOrder[]> => {
    const res = await apiClient.get<any>('/sales/orders')
    return (res && typeof res === 'object' && 'data' in res && Array.isArray(res.data))
      ? res.data
      : (Array.isArray(res) ? res : [])
  },
  getOrderById: async (id: string): Promise<SalesOrder> => {
    const res = await apiClient.get<any>(`/sales/orders/${id}`)
    return (res && typeof res === 'object' && 'data' in res) ? res.data : res
  },
  createOrder: async (data: CreateSalesOrderInput | any): Promise<SalesOrder> => {
    const res = await apiClient.post<any>('/sales/orders', data)
    return (res && typeof res === 'object' && 'data' in res) ? res.data : res
  },
  getOrderManufacturingSummary: async (orderId: string): Promise<SalesOrderManufacturingSummary> => {
    const res = await apiClient.get<any>(`/sales/orders/${orderId}/manufacturing-summary`)
    return (res && typeof res === 'object' && 'data' in res) ? res.data : res
  },
  createProductionOrderFromSalesOrder: async (orderId: string, data: CreateOrderFromSalesOrderInput): Promise<any> => {
    const res = await apiClient.post<any>(`/sales/orders/${orderId}/create-production-order`, data)
    return (res && typeof res === 'object' && 'data' in res) ? res.data : res
  },
  generateBomFromSalesOrderItem: async (orderId: string, itemId: string, data?: GenerateBomFromSalesOrderItemInput): Promise<any> => {
    const res = await apiClient.post<any>(`/sales/orders/${orderId}/items/${itemId}/generate-bom`, data || {})
    return (res && typeof res === 'object' && 'data' in res) ? res.data : res
  },
  deleteOrder: async (id: string): Promise<any> => {
    const res = await apiClient.delete<any>(`/sales/orders/${id}`)
    return (res && typeof res === 'object' && 'data' in res) ? res.data : res
  },

  getInvoices: async (params?: Record<string, string>): Promise<SalesInvoice[]> => {
    const res = await apiClient.get<any>('/sales/invoices', params)
    return (res && typeof res === 'object' && 'data' in res && Array.isArray(res.data))
      ? res.data
      : (Array.isArray(res) ? res : [])
  },
  getInvoiceById: async (id: string): Promise<SalesInvoice> => {
    const res = await apiClient.get<any>(`/sales/invoices/${id}`)
    return (res && typeof res === 'object' && 'data' in res) ? res.data : res
  },
  createInvoice: async (data: any): Promise<SalesInvoice> => {
    const res = await apiClient.post<any>('/sales/invoices', data)
    return (res && typeof res === 'object' && 'data' in res) ? res.data : res
  },

  createPayment: (data: any) => apiClient.post('/sales/payments', data),
  createReturn: (data: any) => apiClient.post('/sales/returns', data),
  createExchange: (data: any) => apiClient.post('/sales/exchange', data),
  createDelivery: (data: any) => apiClient.post('/sales/deliveries', data),

  getCustomerLedger: async (customerId: string): Promise<CustomerLedgerEntry[]> => {
    const res = await apiClient.get<any>(`/sales/customer-ledger/${customerId}`)
    return (res && typeof res === 'object' && 'data' in res && Array.isArray(res.data))
      ? res.data
      : (Array.isArray(res) ? res : [])
  },

  getOldGoldReceipts: async (params?: Record<string, string>): Promise<OldGoldReceipt[]> => {
    const res = await apiClient.get<any>('/sales/old-gold', params)
    const list = (res && typeof res === 'object' && 'data' in res && Array.isArray(res.data))
      ? res.data
      : (Array.isArray(res) ? res : [])
    return list.map(normalizeOldGoldReceipt)
  },

  getOldGoldReceiptById: async (id: string): Promise<OldGoldReceipt> => {
    const res = await apiClient.get<any>(`/sales/old-gold/${id}`)
    const item = (res && typeof res === 'object' && 'data' in res) ? res.data : res
    return normalizeOldGoldReceipt(item)
  },

  createOldGoldReceipt: async (data: CreateOldGoldReceiptInput): Promise<OldGoldReceipt> => {
    const res = await apiClient.post<any>('/sales/old-gold', data)
    const item = (res && typeof res === 'object' && 'data' in res) ? res.data : res
    return normalizeOldGoldReceipt(item)
  },

  getCustomerAdvances: async (params?: Record<string, string>): Promise<CustomerAdvance[]> => {
    const res = await apiClient.get<any>('/sales/advances', params)
    const list = (res && typeof res === 'object' && 'data' in res && Array.isArray(res.data))
      ? res.data
      : (Array.isArray(res) ? res : [])
    return list.map((item: any) => ({
      ...item,
      amount: typeof item.amount === 'number' ? item.amount : parseFloat(String(item.amount || 0)) || 0,
      adjustedAmount: typeof item.adjustedAmount === 'number' ? item.adjustedAmount : parseFloat(String(item.adjustedAmount || 0)) || 0,
    }))
  },

  createCustomerAdvance: async (data: CreateCustomerAdvanceInput): Promise<CustomerAdvance> => {
    const res = await apiClient.post<any>('/sales/advances', data)
    const item = (res && typeof res === 'object' && 'data' in res) ? res.data : res
    return {
      ...item,
      amount: typeof item.amount === 'number' ? item.amount : parseFloat(String(item.amount || 0)) || 0,
      adjustedAmount: typeof item.adjustedAmount === 'number' ? item.adjustedAmount : parseFloat(String(item.adjustedAmount || 0)) || 0,
    }
  },

  updateCustomerAdvance: async (id: string, data: UpdateCustomerAdvanceInput): Promise<CustomerAdvance> => {
    const res = await apiClient.patch<any>(`/sales/advances/${id}`, data)
    const item = (res && typeof res === 'object' && 'data' in res) ? res.data : res
    return {
      ...item,
      amount: typeof item.amount === 'number' ? item.amount : parseFloat(String(item.amount || 0)) || 0,
      adjustedAmount: typeof item.adjustedAmount === 'number' ? item.adjustedAmount : parseFloat(String(item.adjustedAmount || 0)) || 0,
    }
  },

  applyCustomerAdvance: async (id: string, data: ApplyCustomerAdvanceInput): Promise<{ advance: CustomerAdvance; appliedAmount: number; remainingAdvance?: number; invoiceNumber: string; invoiceBalanceRemaining: number }> => {
    const res = await apiClient.post<any>(`/sales/advances/${id}/apply`, data)
    const item = (res && typeof res === 'object' && 'data' in res) ? res.data : res
    return item
  },

  deleteCustomerAdvance: async (id: string): Promise<CustomerAdvance> => {
    const res = await apiClient.delete<any>(`/sales/advances/${id}`)
    const item = (res && typeof res === 'object' && 'data' in res) ? res.data : res
    return {
      ...item,
      amount: typeof item.amount === 'number' ? item.amount : parseFloat(String(item.amount || 0)) || 0,
      adjustedAmount: typeof item.adjustedAmount === 'number' ? item.adjustedAmount : parseFloat(String(item.adjustedAmount || 0)) || 0,
    }
  },

  uploadOldGoldPhoto: async (file: File): Promise<{ url: string; filename: string }> => {
    const formData = new FormData()
    formData.append('photo', file)
    const res = await apiClient.postForm<any>('/sales/old-gold/upload', formData)
    return (res && typeof res === 'object' && 'data' in res) ? res.data : res
  },
}

function getActiveBranchIdKey(): string | null {
  return typeof window !== 'undefined' ? localStorage.getItem('jwl_active_branch_id') : null
}

export function useQuotations() {
  const branchKey = getActiveBranchIdKey()
  return useQuery({
    queryKey: ['sales', 'quotations', branchKey],
    queryFn: () => salesApi.getQuotations(),
  })
}

export function useSalesOrders() {
  const branchKey = getActiveBranchIdKey()
  return useQuery({
    queryKey: ['sales', 'orders', branchKey],
    queryFn: () => salesApi.getOrders(),
  })
}

export function useSalesInvoices() {
  const branchKey = getActiveBranchIdKey()
  return useQuery({
    queryKey: ['sales', 'invoices', branchKey],
    queryFn: () => salesApi.getInvoices(),
  })
}

export const useInvoices = useSalesInvoices

export function useCustomerInvoices(customerId?: string) {
  const branchKey = getActiveBranchIdKey()
  return useQuery({
    queryKey: ['sales', 'invoices', 'customer', customerId, branchKey],
    queryFn: () => salesApi.getInvoices(customerId ? { customerId } : undefined),
    enabled: Boolean(customerId),
  })
}

export function useCreateSalesInvoice() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (data: any) => salesApi.createInvoice(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['sales', 'invoices'] })
      queryClient.invalidateQueries({ queryKey: ['inventory'] })
    },
  })
}

export function useCreateSalesReturn() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (data: any) => salesApi.createReturn(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['sales', 'invoices'] })
      queryClient.invalidateQueries({ queryKey: ['inventory'] })
    },
  })
}

export function useCustomerLedger(customerId?: string) {
  return useQuery({
    queryKey: ['sales', 'customer-ledger', customerId],
    queryFn: () => {
      if (!customerId) throw new Error('Customer ID is required')
      return salesApi.getCustomerLedger(customerId)
    },
    enabled: Boolean(customerId),
  })
}

export function useOldGoldReceipts(params?: Record<string, string>) {
  const branchKey = getActiveBranchIdKey()
  return useQuery({
    queryKey: ['sales', 'old-gold', params, branchKey],
    queryFn: () => salesApi.getOldGoldReceipts(params),
  })
}

export function useOldGoldReceipt(id?: string) {
  return useQuery({
    queryKey: ['sales', 'old-gold', id],
    queryFn: () => {
      if (!id) throw new Error('Receipt ID is required')
      return salesApi.getOldGoldReceiptById(id)
    },
    enabled: Boolean(id),
  })
}

export function useCreateOldGoldReceipt() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (data: CreateOldGoldReceiptInput) => salesApi.createOldGoldReceipt(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['sales', 'old-gold'] })
      queryClient.invalidateQueries({ queryKey: ['customers'] })
      queryClient.invalidateQueries({ queryKey: ['inventory'] })
      queryClient.invalidateQueries({ queryKey: ['stock-balances'] })
      queryClient.invalidateQueries({ queryKey: ['warehouses'] })
    },
  })
}

export function useCustomerAdvances(params?: Record<string, string>) {
  const branchKey = getActiveBranchIdKey()
  return useQuery({
    queryKey: ['sales', 'advances', params, branchKey],
    queryFn: () => salesApi.getCustomerAdvances(params),
  })
}

export function useCreateCustomerAdvance() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (data: CreateCustomerAdvanceInput) => salesApi.createCustomerAdvance(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['sales', 'advances'] })
      queryClient.invalidateQueries({ queryKey: ['customers'] })
    },
  })
}

export function useUpdateCustomerAdvance() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: UpdateCustomerAdvanceInput }) => salesApi.updateCustomerAdvance(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['sales', 'advances'] })
      queryClient.invalidateQueries({ queryKey: ['customers'] })
    },
  })
}

export function useApplyCustomerAdvance() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: ApplyCustomerAdvanceInput }) => salesApi.applyCustomerAdvance(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['sales', 'advances'] })
      queryClient.invalidateQueries({ queryKey: ['sales', 'invoices'] })
      queryClient.invalidateQueries({ queryKey: ['customers'] })
    },
  })
}

export function useDeleteCustomerAdvance() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => salesApi.deleteCustomerAdvance(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['sales', 'advances'] })
      queryClient.invalidateQueries({ queryKey: ['customers'] })
    },
  })
}

export function useSalesOrderManufacturingSummary(orderId?: string | null) {
  return useQuery({
    queryKey: ['sales', 'orders', orderId, 'manufacturing-summary'],
    queryFn: () => (orderId ? salesApi.getOrderManufacturingSummary(orderId) : Promise.reject('No order ID')),
    enabled: Boolean(orderId),
  })
}

export function useCreateProductionOrderFromSalesOrder() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ orderId, data }: { orderId: string; data: CreateOrderFromSalesOrderInput }) =>
      salesApi.createProductionOrderFromSalesOrder(orderId, data),
    onSuccess: (_, vars) => {
      queryClient.invalidateQueries({ queryKey: ['sales', 'orders', vars.orderId, 'manufacturing-summary'] })
      queryClient.invalidateQueries({ queryKey: ['sales', 'orders'] })
      queryClient.invalidateQueries({ queryKey: ['manufacturing', 'orders'] })
    },
  })
}

export function useGenerateBomFromSalesOrderItem() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ orderId, itemId, data }: { orderId: string; itemId: string; data?: any }) =>
      salesApi.generateBomFromSalesOrderItem(orderId, itemId, data),
    onSuccess: (_, vars) => {
      queryClient.invalidateQueries({ queryKey: ['sales', 'orders', vars.orderId, 'manufacturing-summary'] })
      queryClient.invalidateQueries({ queryKey: ['sales', 'orders'] })
      queryClient.invalidateQueries({ queryKey: ['manufacturing', 'boms'] })
    },
  })
}


