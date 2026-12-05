import { apiClient } from './apiClient'

export interface MetalRate {
  id: string
  companyId: string
  branchId?: string | null
  metalType: 'GOLD' | 'SILVER' | 'PLATINUM'
  purity: string
  ratePerGram: number | string
  effectiveDate: string
  source?: string | null
  status: 'DRAFT' | 'APPROVED' | 'ACTIVE' | 'EXPIRED' | 'CANCELLED'
  createdAt: string
}

export interface MetalReceipt {
  id: string
  receiptNumber: string
  companyId: string
  branchId?: string | null
  supplierId?: string | null
  metalType: string
  purity: string
  grossWeight: number | string
  netWeight: number | string
  fineWeight: number | string
  warehouseId: string
  ratePerGram: number | string
  metalValue: number | string
  createdAt: string
}

export interface MetalIssue {
  id: string
  issueNumber: string
  companyId: string
  branchId?: string | null
  metalType: string
  purity: string
  grossWeight: number | string
  netWeight: number | string
  fineWeight: number | string
  sourceWarehouseId: string
  destination: string
  recipientName?: string | null
  status: string
  createdAt: string
}

export interface MetalMeltingInputItem {
  id: string
  meltingId: string
  inventoryItemId?: string | null
  karigarMovementId?: string | null
  buybackId?: string | null
  inputSource: string
  ownershipType: string
  warehouseId?: string | null
  locationId?: string | null
  itemCode?: string | null
  itemName?: string | null
  batchLot?: string | null
  purity: string
  purityPercent: number | string
  grossWeight: number | string
  netWeight: number | string
  fineWeight: number | string
  consumedQuantity?: number | string
  referenceDocNumber?: string | null
  notes?: string | null
  inventoryItem?: {
    id: string
    itemCode: string
    sku: string
    name: string
    batchLot?: string | null
    status: string
    warehouseId?: string | null
    locationId?: string | null
    purity?: string | null
    grossWeight: number | string
    netWeight: number | string
    fineWeight: number | string
  } | null
}

export interface MetalMeltingAlloy {
  id: string
  meltingId: string
  alloyType: string
  alloyPurity: string
  alloyPurityPercent: number | string
  alloyWeight: number | string
  preciousFineWeight: number | string
  sourceType: 'INVENTORY_ITEM' | 'WORKSHOP_CONSUMABLE' | string
  inventoryItemId?: string | null
  warehouseId?: string | null
  locationId?: string | null
  notes?: string | null
  inventoryItem?: {
    id: string
    itemCode: string
    sku: string
    name: string
    batchLot?: string | null
    status: string
    warehouseId?: string | null
    locationId?: string | null
    purity?: string | null
    netWeight: number | string
  } | null
}

export interface MetalMeltingAttachment {
  id: string
  meltingId: string
  category: 'WEIGHING_SLIP' | 'ASSAY_REPORT' | 'PHOTOGRAPH' | 'OTHER' | string
  fileName: string
  originalName: string
  mimeType: string
  fileSize: number
  fileUrl: string
  notes?: string | null
  uploadedAt: string
}

export interface MetalMeltingAuditLog {
  id: string
  meltingId: string
  action: string
  fromStatus?: string | null
  toStatus?: string | null
  actorId?: string | null
  actorName?: string | null
  remarks?: string | null
  details?: Record<string, any> | null
  createdAt: string
}

export interface MetalMelting {
  id: string
  meltingNumber: string
  companyId: string
  branchId?: string | null
  meltingDateTime?: string
  metalType: 'GOLD' | 'SILVER' | 'PLATINUM' | string
  processType?: 'MELTING' | 'MELTING_AND_ALLOYING' | 'MELTING_WITH_REFINING' | string
  inputSource?: string
  ownershipType?: string
  inputGrossWeight: number | string
  inputNetWeight: number | string
  inputFineWeight: number | string
  inputPurity: string
  inputPurityPercent?: number | string
  sourceWarehouseId?: string | null
  sourceLocationId?: string | null
  supplierId?: string | null
  customerId?: string | null
  karigarId?: string | null
  counterpartyName?: string | null
  referenceDocumentNumber?: string | null
  targetOutputPurity?: string | null
  targetOutputPurityPercent?: number | string | null
  targetOutputForm?: string
  targetOutputFormCustom?: string | null
  expectedOutputWeight?: number | string | null
  outputGrossWeight: number | string
  outputNetWeight: number | string
  outputFineWeight: number | string
  outputPurity: string
  outputPurityPercent?: number | string
  totalAlloyWeight?: number | string
  addedPreciousFineWeight?: number | string
  totalFineInputWeight?: number | string
  recoveryPercentage: number | string
  lossPercentage?: number | string
  meltingLossWeight: number | string
  fineMetalLossWeight?: number | string
  physicalWeightDifference?: number | string
  wastageWeight?: number | string
  operatorName?: string | null
  operatorEmployeeId?: string | null
  supervisorId?: string | null
  supervisorName?: string | null
  furnaceId?: string | null
  startTime?: string | null
  completionTime?: string | null
  temperatureC?: number | string | null
  fluxMaterialDetails?: string | null
  fluxWeight?: number | string | null
  warehouseId: string
  destinationVaultName?: string | null
  destinationLocationId?: string | null
  outputBatchNumber?: string | null
  requiresVarianceApproval?: boolean
  varianceExplanation?: string | null
  varianceApprovedByName?: string | null
  varianceApprovedAt?: string | null
  approvedByName?: string | null
  approvedAt?: string | null
  rejectedByName?: string | null
  rejectedAt?: string | null
  rejectionReason?: string | null
  postedByName?: string | null
  postedAt?: string | null
  reversedByName?: string | null
  reversedAt?: string | null
  reversalReason?: string | null
  notes?: string | null
  status: string
  warehouse?: { id: string; name: string; status?: string; branchId?: string | null; branch?: { id: string; name: string } | null } | null
  sourceWarehouse?: { id: string; name: string; status?: string } | null
  sourceLocation?: { id: string; warehouseId: string; zone?: string | null; rack?: string | null; bin: string; barcode?: string | null; status: string; description?: string | null } | null
  destinationLocation?: { id: string; warehouseId: string; zone?: string | null; rack?: string | null; bin: string; barcode?: string | null; status: string; description?: string | null } | null
  operatorEmployee?: { id: string; name: string; phone?: string | null; department?: { name: string } | null; designation?: { name: string } | null } | null
  supplier?: { id: string; name: string; businessName?: string | null; phone?: string | null } | null
  customer?: { id: string; firstName: string; lastName?: string | null; mobile?: string | null } | null
  karigar?: { id: string; code: string; name: string; workshopName?: string | null; phone?: string | null } | null
  supervisor?: { id: string; name: string; email?: string | null; role?: string | null } | null
  approvalRequestId?: string | null
  approvalRequest?: {
    id: string
    requestNumber: string
    status: string
    approverId?: string | null
    decisionReason?: string | null
    decisionAt?: string | null
    approver?: { id: string; name: string; email?: string | null } | null
    requester?: { id: string; name: string; email?: string | null } | null
    auditLogs?: Array<{
      id: string
      action: string
      performedByName?: string | null
      decisionReason?: string | null
      remarks?: string | null
      createdAt: string
    }>
  } | null
  inputs?: MetalMeltingInputItem[]
  alloys?: MetalMeltingAlloy[]
  attachments?: MetalMeltingAttachment[]
  auditLogs?: MetalMeltingAuditLog[]
  stockMovements?: {
    inventoryLedgers: any[]
    metalLedgers: any[]
    outputItem: any | null
  }
  createdAt: string
}

export interface MeltingLookups {
  nextMeltingNumber: string
  nextBatchLot: string
  purities: Record<'GOLD' | 'SILVER' | 'PLATINUM', Array<{ code: string; label: string; targetLabel: string; purityPercent: number; fineness: number }>>
  warehouses: Array<{
    id: string
    name: string
    status: string
    branchId?: string | null
    branch?: { id: string; name: string } | null
    locations: Array<{ id: string; warehouseId: string; zone?: string | null; rack?: string | null; bin: string; barcode?: string | null; status: string; description?: string | null }>
  }>
  eligibleStock: Array<{
    id: string
    itemCode: string
    sku: string
    name: string
    itemType: string
    metalType: 'GOLD' | 'SILVER' | 'PLATINUM'
    purity: string
    batchLot?: string | null
    grossWeight: number
    netWeight: number
    fineWeight: number
    reservedNetWeight: number
    availableNetWeight: number
    warehouseId: string
    warehouseName: string
    locationId?: string | null
    binCode?: string | null
    vaultZone?: string | null
  }>
  employees: Array<{ id: string; name: string; phone?: string | null; department?: { name: string } | null; designation?: { name: string } | null }>
  approvers: Array<{ id: string; name: string; email?: string | null; role: string }>
  karigars: Array<{ id: string; code: string; name: string; workshopName?: string | null; phone?: string | null; specialization?: string }>
  karigarIssues: any[]
  suppliers: Array<{ id: string; name: string; businessName?: string | null; phone?: string | null }>
  customers: Array<{ id: string; firstName: string; lastName?: string | null; mobile?: string | null }>
}

export interface MetalRefiningInputItem {
  id: string
  refiningId: string
  inventoryItemId: string
  itemCode: string
  barcode?: string | null
  batchLot?: string | null
  metalType: string
  purity: string
  availableGrossWeight: number | string
  availableNetWeight: number | string
  availableFineWeight: number | string
  dispatchedGrossWeight: number | string
  dispatchedNetWeight: number | string
  dispatchedFineWeight: number | string
  warehouseId: string
  warehouseName: string
  locationId?: string | null
  binCode?: string | null
  vaultZone?: string | null
  rackCode?: string | null
  stockStatus: string
  isPartial: boolean
}

export interface MetalRefiningDocument {
  id: string
  refiningId: string
  returnId?: string | null
  documentType: string
  fileName: string
  storedName: string
  mimeType: string
  fileSize: number
  fileUrl: string
  uploadedByName?: string | null
  createdAt: string
}

export interface MetalRefiningReturn {
  id: string
  returnNumber: string
  refiningId: string
  refineryReceiptNumber?: string | null
  actualReturnDate: string
  returnedGrossWeight: number | string
  returnedNetWeight: number | string
  actualPurity: string
  returnedFineWeight: number | string
  returnedMetalForm: 'BAR' | 'INGOT' | 'GRAIN' | 'OTHER' | string
  outputInventoryItemId?: string | null
  outputItemCode?: string | null
  receivingWarehouseId: string
  receivingLocationId?: string | null
  receivingWarehouse?: { id: string; name: string } | null
  receivingLocation?: { id: string; bin: string } | null
  receivedByName?: string | null
  verifiedByName?: string | null
  returnType: 'STANDARD' | 'ADJUSTMENT' | string
  recoveryAnomalyOverride: boolean
  anomalyExplanation?: string | null
  returnNotes?: string | null
  documents?: MetalRefiningDocument[]
  createdAt: string
}

export interface MetalRefiningStatusLog {
  id: string
  refiningId: string
  fromStatus?: string | null
  toStatus: string
  action: string
  remarks?: string | null
  actorId?: string | null
  actorName?: string | null
  createdAt: string
}

export interface MetalRefining {
  id: string
  refiningNumber: string
  companyId: string
  branchId?: string | null
  batchType?: string
  refiningDate?: string
  dispatchDate?: string | null
  expectedReturnDate?: string | null
  metalType: 'GOLD' | 'SILVER' | 'PLATINUM' | string
  refiningPurpose?: string | null
  priority?: string | null
  createdById?: string | null
  createdByName?: string | null
  inputPurity: string
  inputGrossWeight?: number | string
  inputNetWeight: number | string
  inputFineWeight: number | string
  targetPurity: string
  processType?: string | null
  expectedOutputWeight?: number | string
  expectedFineWeight?: number | string
  expectedRecoveryPct?: number | string
  expectedLossWeight?: number | string
  outputGrossWeight?: number | string
  outputNetWeight: number | string
  outputFineWeight: number | string
  outstandingNetWeight?: number | string
  outstandingFineWeight?: number | string
  recoveryPercentage: number | string
  refiningLossWeight?: number | string
  physicalWeightDiff?: number | string
  supplierId?: string | null
  refinerVendorName?: string | null
  refinerAddress?: string | null
  refinerContactPerson?: string | null
  refinerContactNumber?: string | null
  refinerEmail?: string | null
  refinerGstin?: string | null
  refineryReferenceNumber?: string | null
  refineryOrderNumber?: string | null
  warehouseId?: string
  sealNumber?: string | null
  challanNumber?: string | null
  courierDetails?: string | null
  dispatchedAt?: string | null
  dispatchedByName?: string | null
  authorizedByName?: string | null
  dispatchNotes?: string | null
  serviceCharge?: number | string
  chargeMethod?: string
  refiningRate?: number | string
  labourCharges?: number | string
  transportCharges?: number | string
  otherExpenses?: number | string
  taxAmount?: number | string
  totalRefiningCost?: number | string
  vendorInvoiceNumber?: string | null
  paymentStatus?: string
  paymentReference?: string | null
  accountingPosted?: boolean
  journalEntryId?: string | null
  supplierLedgerId?: string | null
  lossExplanation?: string | null
  closureApprovedByName?: string | null
  closedAt?: string | null
  cancelReason?: string | null
  cancelledAt?: string | null
  notes?: string | null
  status: string
  warehouse?: { id: string; name: string } | null
  supplier?: { id: string; name: string; phone?: string | null; gstin?: string | null } | null
  inputItems?: MetalRefiningInputItem[]
  returns?: MetalRefiningReturn[]
  statusLogs?: MetalRefiningStatusLog[]
  documents?: MetalRefiningDocument[]
  stockMovements?: Array<{
    id: string
    movementNumber: string
    movementType: string
    referenceType?: string | null
    grossWeight: number | string
    netWeight: number | string
    fineWeight: number | string
    reason?: string | null
    sourceWarehouse?: { id: string; name: string } | null
    destWarehouse?: { id: string; name: string } | null
    inventoryItem?: { id: string; itemCode: string; purity?: string | null } | null
    createdAt: string
  }>
  metalLedgerEntries?: Array<{
    id: string
    transactionNumber: string
    transactionType: string
    metalType: string
    purity: string
    debitWeight: number | string
    creditWeight: number | string
    fineWeight: number | string
    referenceType?: string | null
    notes?: string | null
    warehouse?: { id: string; name: string } | null
    createdAt: string
  }>
  createdAt: string
}

export interface RefiningPurityGradeOption {
  code: string
  label: string
  factor: number
}

export const REFINING_PURITY_OPTIONS: Record<'GOLD' | 'SILVER' | 'PLATINUM', RefiningPurityGradeOption[]> = {
  GOLD: [
    { code: '999.9', label: '999.9 Fine Gold (99.99%)', factor: 0.9999 },
    { code: '995', label: '995 Fine Gold (99.50%)', factor: 0.995 },
    { code: '916', label: '916 Gold (22K / 91.60%)', factor: 0.916 },
    { code: '24K', label: '24K Standard Bullion (99.90%)', factor: 0.999 },
    { code: '22K', label: '22K Hallmarked Gold (91.60%)', factor: 0.916 },
    { code: '18K', label: '18K Gold (75.00%)', factor: 0.75 },
  ],
  SILVER: [
    { code: '999.9', label: '999.9 Fine Silver (99.99%)', factor: 0.9999 },
    { code: '999', label: '999 Fine Silver (99.90%)', factor: 0.999 },
    { code: '995', label: '995 Pure Silver (99.50%)', factor: 0.995 },
    { code: '925', label: '925 Sterling Silver (92.50%)', factor: 0.925 },
    { code: '900', label: '900 Coin Silver (90.00%)', factor: 0.9 },
  ],
  PLATINUM: [
    { code: '999.5', label: '999.5 Fine Platinum (99.95%)', factor: 0.9995 },
    { code: '999', label: '999 Pure Platinum (99.90%)', factor: 0.999 },
    { code: '950', label: '950 Platinum (Pt950 / 95.00%)', factor: 0.95 },
    { code: '900', label: '900 Platinum (90.00%)', factor: 0.9 },
  ],
}

export function getClientFinenessFactor(purity: string, metalType: string = 'GOLD'): number {
  const upper = (purity || '').toUpperCase().trim()
  if (upper === '999.9') return 0.9999
  if (upper === '999.5') return 0.9995
  if (upper === '24K' || upper === '999') return 0.999
  if (upper === '995') return 0.995
  if (upper === '22K' || upper === '916') return 0.916
  if (upper === '20K' || upper === '833') return 0.833
  if (upper === '18K' || upper === '750') return 0.75
  if (upper === '14K' || upper === '585') return 0.585
  if (upper === '9K' || upper === '375') return 0.375
  if (upper === '950') return 0.95
  if (upper === '925') return 0.925
  if (upper === '900') return 0.9
  if (upper === '850') return 0.85
  if (upper === '800') return 0.8
  if (upper.includes('%')) {
    const parsed = parseFloat(upper.replace('%', '').trim())
    if (!Number.isNaN(parsed) && parsed > 0 && parsed <= 100) return parsed / 100
  }
  const num = parseFloat(upper)
  if (!Number.isNaN(num) && num > 100 && num <= 1000) return num / 1000
  if (metalType.toUpperCase() === 'SILVER') return 0.999
  if (metalType.toUpperCase() === 'PLATINUM') return 0.95
  return 0.916
}

export interface EligibleMeltingScrapItem {
  id: string
  itemCode: string
  buybackNumber?: string
  customerName?: string
  customerPhone?: string
  itemDescription: string
  metalType: string
  purity: string
  grossWeight: number
  netWeight: number
  fineWeight: number
  status: string
  warehouseId: string
  warehouseName?: string
  createdAt: string
}

export interface EligibleRefiningBarItem {
  id: string
  itemCode: string
  sku?: string
  barcode?: string | null
  batchLot?: string | null
  name?: string
  itemType?: string
  meltingNumber?: string
  metalType: string
  purity: string
  grossWeight: number
  netWeight: number
  fineWeight: number
  status: string
  warehouseId: string
  warehouseName?: string
  locationId?: string | null
  binCode?: string | null
  vaultZone?: string | null
  rackCode?: string | null
  sourceBuybackNumber?: string
  operatorName?: string
  createdAt: string
}

export interface OldGoldTraceabilityNode {
  stage: 'BUYBACK' | 'SCRAP_INVENTORY' | 'MELTING' | 'MOLTEN_BAR' | 'REFINING' | 'REFINED_BULLION'
  title: string
  referenceNumber: string
  status: string
  date: string
  grossWeight?: number
  netWeight?: number
  purity?: string
  fineWeight?: number
  operatorOrVendor?: string
  warehouseOrLocation?: string
  customer?: { id: string; name: string; phone?: string }
  details?: Record<string, any>
}

export interface OldGoldTraceabilityGraph {
  buybackNumber?: string
  meltingNumber?: string
  refiningNumber?: string
  currentStage: string
  stages: OldGoldTraceabilityNode[]
  reconciliation: {
    inputBuybackNetWeight: number
    inputBuybackFineWeight: number
    recoveredMeltNetWeight: number
    recoveredMeltFineWeight: number
    finalRefinedNetWeight: number
    finalRefinedFineWeight: number
    totalWeightDifference: number
    totalFineGoldDifference: number
    overallRecoveryPercent: number
    isFlaggedForAudit: boolean
    flagReason?: string
  }
}

interface ApiResponse<T> {
  success: boolean
  data: T
}

export const metalsApi = {
  // Rates
  getRates: async (params?: { metalType?: string; status?: string }): Promise<MetalRate[]> => {
    const queryParams: Record<string, string> = {}
    if (params?.metalType) queryParams.metalType = params.metalType
    if (params?.status) queryParams.status = params.status
    const res = await apiClient.get<ApiResponse<MetalRate[]>>('/metals/rates', queryParams)
    return res.data
  },
  createRate: async (data: {
    metalType: string
    purity: string
    ratePerGram: number
    effectiveDate?: string
    source?: string
    branchId?: string | null
    autoApprove?: boolean
  }): Promise<MetalRate> => {
    const res = await apiClient.post<ApiResponse<MetalRate>>('/metals/rates', data)
    return res.data
  },
  createBatchRates: async (data: {
    rates: Array<{ metalType: string; purity: string; ratePerGram: number }>
    effectiveDate?: string
    source?: string
    branchId?: string | null
    status?: 'ACTIVE' | 'DRAFT'
    autoApprove?: boolean
  }): Promise<MetalRate[]> => {
    const res = await apiClient.post<ApiResponse<MetalRate[]>>('/metals/rates/batch', data)
    return res.data
  },
  approveRate: async (rateId: string): Promise<MetalRate> => {
    const res = await apiClient.post<ApiResponse<MetalRate>>(`/metals/rates/${rateId}/approve`)
    return res.data
  },
  updateRate: async (
    rateId: string,
    data: {
      ratePerGram?: number
      metalType?: string
      purity?: string
      effectiveDate?: string
      source?: string
      branchId?: string | null
      status?: 'ACTIVE' | 'DRAFT'
      autoApprove?: boolean
    }
  ): Promise<MetalRate> => {
    const res = await apiClient.patch<ApiResponse<MetalRate>>(`/metals/rates/${rateId}`, data)
    return res.data
  },

  // Receipts
  getReceipts: async (): Promise<MetalReceipt[]> => {
    const res = await apiClient.get<ApiResponse<MetalReceipt[]>>('/metals/receipts')
    return res.data
  },
  createReceipt: async (data: {
    metalType: string
    purity: string
    grossWeight: number
    netWeight: number
    warehouseId: string
    supplierId?: string
    ratePerGram?: number
    notes?: string
  }): Promise<MetalReceipt> => {
    const res = await apiClient.post<ApiResponse<MetalReceipt>>('/metals/receipts', data)
    return res.data
  },

  // Issues
  getIssues: async (): Promise<MetalIssue[]> => {
    const res = await apiClient.get<ApiResponse<MetalIssue[]>>('/metals/issues')
    return res.data
  },
  createIssue: async (data: {
    metalType: string
    purity: string
    grossWeight: number
    netWeight: number
    sourceWarehouseId: string
    destination: string
    recipientName?: string
    purpose?: string
  }): Promise<MetalIssue> => {
    const res = await apiClient.post<ApiResponse<MetalIssue>>('/metals/issues', data)
    return res.data
  },

  // Melting
  previewNextMeltingNumber: async (): Promise<{ nextMeltingNumber: string; nextBatchLot: string }> => {
    const res = await apiClient.get<ApiResponse<{ nextMeltingNumber: string; nextBatchLot: string }>>('/metals/melting/next-number')
    return res.data
  },
  getMeltingLookups: async (): Promise<MeltingLookups> => {
    const res = await apiClient.get<ApiResponse<MeltingLookups>>('/metals/melting/lookups')
    return res.data
  },
  getMeltings: async (): Promise<MetalMelting[]> => {
    const res = await apiClient.get<ApiResponse<MetalMelting[]>>('/metals/melting')
    return res.data
  },
  getMeltingById: async (id: string): Promise<MetalMelting> => {
    const res = await apiClient.get<ApiResponse<MetalMelting>>(`/metals/melting/${encodeURIComponent(id)}`)
    return res.data
  },
  createMelting: async (data: Record<string, any>): Promise<any> => {
    const res = await apiClient.post<ApiResponse<any>>('/metals/melting', data)
    return res.data
  },
  updateMelting: async (id: string, data: Record<string, any>): Promise<MetalMelting> => {
    const res = await apiClient.put<ApiResponse<MetalMelting>>(`/metals/melting/${encodeURIComponent(id)}`, data)
    return res.data
  },
  submitMelting: async (id: string): Promise<MetalMelting> => {
    const res = await apiClient.post<ApiResponse<MetalMelting>>(`/metals/melting/${encodeURIComponent(id)}/submit`, {})
    return res.data
  },
  approveMelting: async (
    id: string,
    data?: { approvalNotes?: string; confirmVarianceOverride?: boolean; varianceExplanation?: string }
  ): Promise<MetalMelting> => {
    const res = await apiClient.post<ApiResponse<MetalMelting>>(`/metals/melting/${encodeURIComponent(id)}/approve`, data || {})
    return res.data
  },
  rejectMelting: async (id: string, data: { reason: string }): Promise<MetalMelting> => {
    const res = await apiClient.post<ApiResponse<MetalMelting>>(`/metals/melting/${encodeURIComponent(id)}/reject`, data)
    return res.data
  },
  startMelting: async (
    id: string,
    data?: { furnaceId?: string; operatorEmployeeId?: string; operatorName?: string; startTime?: string }
  ): Promise<MetalMelting> => {
    const res = await apiClient.post<ApiResponse<MetalMelting>>(`/metals/melting/${encodeURIComponent(id)}/start`, data || {})
    return res.data
  },
  completeMelting: async (id: string, data: Record<string, any>): Promise<MetalMelting> => {
    const res = await apiClient.post<ApiResponse<MetalMelting>>(`/metals/melting/${encodeURIComponent(id)}/complete`, data)
    return res.data
  },
  postMelting: async (
    id: string,
    data?: { approveVariance?: boolean; varianceExplanation?: string; notes?: string; idempotencyKey?: string }
  ): Promise<{ melting: MetalMelting; outputItem?: any; isDuplicate?: boolean }> => {
    const res = await apiClient.post<ApiResponse<any>>(`/metals/melting/${encodeURIComponent(id)}/post`, data || {})
    return res.data
  },
  cancelMelting: async (id: string, data: { reason: string }): Promise<MetalMelting> => {
    const res = await apiClient.post<ApiResponse<MetalMelting>>(`/metals/melting/${encodeURIComponent(id)}/cancel`, data)
    return res.data
  },
  uploadMeltingAttachments: async (
    files: File[],
    category: 'WEIGHING_SLIP' | 'ASSAY_REPORT' | 'PHOTOGRAPH' | 'OTHER' = 'OTHER',
    notes?: string
  ): Promise<Array<{ category: string; fileName: string; originalName: string; mimeType: string; fileSize: number; fileUrl: string; notes?: string }>> => {
    const form = new FormData()
    form.append('category', category)
    if (notes) form.append('notes', notes)
    for (const file of files) {
      form.append('files', file)
    }
    const res = await apiClient.postForm<ApiResponse<any[]>>('/metals/melting/attachments/upload', form)
    return res.data
  },
  attachMeltingDocuments: async (
    id: string,
    files: File[],
    category: 'WEIGHING_SLIP' | 'ASSAY_REPORT' | 'PHOTOGRAPH' | 'OTHER' = 'OTHER',
    notes?: string
  ): Promise<MetalMeltingAttachment[]> => {
    const form = new FormData()
    form.append('category', category)
    if (notes) form.append('notes', notes)
    for (const file of files) {
      form.append('files', file)
    }
    const res = await apiClient.postForm<ApiResponse<MetalMeltingAttachment[]>>(
      `/metals/melting/${encodeURIComponent(id)}/attachments`,
      form
    )
    return res.data
  },
  getMeltingAttachmentDownloadUrl: (attachmentIdOrFileName: string) =>
    `/api/v1/metals/melting/attachments/file/${encodeURIComponent(attachmentIdOrFileName)}`,
  getEligibleMeltingScrap: async (): Promise<EligibleMeltingScrapItem[]> => {
    const res = await apiClient.get<ApiResponse<EligibleMeltingScrapItem[]>>('/metals/eligible-melting-scrap')
    return res.data
  },

  // Refining
  getRefinings: async (): Promise<MetalRefining[]> => {
    const res = await apiClient.get<ApiResponse<MetalRefining[]>>('/metals/refining')
    return res.data
  },
  createRefining: async (data: {
    metalType: string
    inputPurity: string
    inputGrossWeight: number
    inputNetWeight: number
    targetPurity: string
    outputGrossWeight: number
    outputNetWeight: number
    warehouseId: string
    refinerVendorName?: string
    sourceMeltingNumber?: string
    sourceMeltingId?: string
    sourceInventoryItemId?: string
    refineryCharges?: number
    notes?: string
  }): Promise<MetalRefining> => {
    const res = await apiClient.post<ApiResponse<MetalRefining>>('/metals/refining', data)
    return res.data
  },
  getEligibleRefiningBars: async (): Promise<EligibleRefiningBarItem[]> => {
    const res = await apiClient.get<ApiResponse<EligibleRefiningBarItem[]>>('/metals/eligible-refining-bars')
    return res.data
  },
  createRefiningBatch: async (data: any): Promise<{ refining: MetalRefining; isDuplicate?: boolean }> => {
    const res = await apiClient.post<ApiResponse<{ refining: MetalRefining; isDuplicate?: boolean }>>('/metals/refining/batches', data)
    return res.data
  },
  getRefiningBatchDetails: async (idOrNumber: string): Promise<MetalRefining> => {
    const res = await apiClient.get<ApiResponse<MetalRefining>>(`/metals/refining/batches/${encodeURIComponent(idOrNumber)}`)
    return res.data
  },
  dispatchRefiningBatch: async (id: string, data: any): Promise<{ refining: MetalRefining; isDuplicate?: boolean }> => {
    const res = await apiClient.post<ApiResponse<{ refining: MetalRefining; isDuplicate?: boolean }>>(`/metals/refining/batches/${id}/dispatch`, data)
    return res.data
  },
  receiveRefinedMetal: async (
    id: string,
    data: any
  ): Promise<{ refining: MetalRefining; returnRecord: MetalRefiningReturn; outputItem: any; isDuplicate?: boolean }> => {
    const res = await apiClient.post<ApiResponse<any>>(`/metals/refining/batches/${id}/receive`, data)
    return res.data
  },
  transitionRefiningStatus: async (
    id: string,
    data: { targetStatus: string; remarks?: string }
  ): Promise<MetalRefining> => {
    const res = await apiClient.post<ApiResponse<MetalRefining>>(`/metals/refining/batches/${id}/status`, data)
    return res.data
  },
  closeRefiningBatch: async (
    id: string,
    data: { lossExplanation?: string; postAccounting?: boolean; closureApprovedByName?: string }
  ): Promise<{ refining: MetalRefining; isDuplicate?: boolean }> => {
    const res = await apiClient.post<ApiResponse<{ refining: MetalRefining; isDuplicate?: boolean }>>(`/metals/refining/batches/${id}/close`, data)
    return res.data
  },
  cancelRefiningBatch: async (id: string, data: { cancelReason: string }): Promise<MetalRefining> => {
    const res = await apiClient.post<ApiResponse<MetalRefining>>(`/metals/refining/batches/${id}/cancel`, data)
    return res.data
  },
  postRefiningAccounting: async (id: string, data: any): Promise<any> => {
    const res = await apiClient.post<ApiResponse<any>>(`/metals/refining/batches/${id}/post-expense`, data)
    return res.data
  },
  getRefiningReports: async (params?: {
    metalType?: string
    supplierId?: string
    status?: string
    search?: string
  }): Promise<{
    summary: {
      totalBatches: number
      activeBatches: number
      completedBatches: number
      outstandingNetWeight: number
      outstandingFineWeight: number
      totalDispatchedFine: number
      totalReturnedFine: number
      avgRecoveryPercentage: number
      totalLossWeight: number
      totalExpenses: number
    }
    batches: MetalRefining[]
    outstandingBatches: MetalRefining[]
    returnsAudit: Array<MetalRefiningReturn & { refiningNumber: string; metalType: string; inputPurity: string; targetPurity: string; refinerVendorName: string; batchRecoveryPct: number }>
    refineryPerformance: Array<{
      supplierId: string | null
      vendorName: string
      batchCount: number
      completedCount: number
      activeCount: number
      dispatchedFineWeight: number
      returnedFineWeight: number
      lossFineWeight: number
      avgRecoveryPercentage: number
      totalCost: number
    }>
    expenseLedger: Array<{
      id: string
      refiningNumber: string
      refiningDate: string
      metalType: string
      vendorName: string
      vendorInvoiceNumber?: string | null
      serviceCharge: number
      chargeMethod: string
      labourCharges: number
      transportCharges: number
      otherExpenses: number
      taxAmount: number
      totalRefiningCost: number
      paymentStatus: string
      paymentReference?: string | null
      accountingPosted: boolean
      journalEntryId?: string | null
      supplierLedgerId?: string | null
    }>
  }> => {
    const q: Record<string, string> = {}
    if (params?.metalType) q.metalType = params.metalType
    if (params?.supplierId) q.supplierId = params.supplierId
    if (params?.status) q.status = params.status
    if (params?.search) q.search = params.search
    const res = await apiClient.get<ApiResponse<any>>('/metals/refining/reports', q)
    return res.data
  },
  uploadRefiningDocument: async (
    batchId: string,
    file: File,
    documentType: string,
    returnId?: string
  ): Promise<MetalRefiningDocument> => {
    const fd = new FormData()
    fd.append('file', file)
    fd.append('documentType', documentType)
    if (returnId) fd.append('returnId', returnId)
    const res = await apiClient.postForm<ApiResponse<MetalRefiningDocument>>(
      `/metals/refining/batches/${batchId}/documents`,
      fd
    )
    return res.data
  },
  downloadRefiningDocument: async (storedName: string, fallbackName?: string): Promise<void> => {
    await apiClient.downloadFile(`/metals/refining/documents/file/${encodeURIComponent(storedName)}`, fallbackName || storedName)
  },

  // Lineage & Traceability
  getTraceability: async (identifier: string): Promise<OldGoldTraceabilityGraph> => {
    const res = await apiClient.get<ApiResponse<OldGoldTraceabilityGraph>>(`/metals/traceability/${encodeURIComponent(identifier)}`)
    return res.data
  },
}

