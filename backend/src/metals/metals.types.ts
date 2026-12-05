export interface MetalPurityFactor {
  metal: 'GOLD' | 'SILVER' | 'PLATINUM'
  code: string
  fineness: number
  purityPercent: number
  karat?: number | undefined
}

export interface CreateMetalRateDto {
  companyId: string
  branchId?: string | null | undefined
  metalType: 'GOLD' | 'SILVER' | 'PLATINUM'
  purity: string
  ratePerGram: number
  effectiveDate?: string | Date | undefined
  source?: string | undefined
  status?: 'DRAFT' | 'ACTIVE' | undefined
  autoApprove?: boolean | undefined
}

export interface CreateBatchMetalRatesDto {
  companyId: string
  branchId?: string | null | undefined
  effectiveDate?: string | Date | undefined
  source?: string | undefined
  status?: 'DRAFT' | 'ACTIVE' | undefined
  autoApprove?: boolean | undefined
  rates: Array<{
    metalType: 'GOLD' | 'SILVER' | 'PLATINUM'
    purity: string
    ratePerGram: number
  }>
}

export interface ApproveMetalRateDto {
  companyId: string
  rateId: string
  approvedById?: string | undefined
}

export interface UpdateMetalRateDto {
  companyId: string
  rateId: string
  ratePerGram?: number | undefined
  metalType?: 'GOLD' | 'SILVER' | 'PLATINUM' | undefined
  purity?: string | undefined
  effectiveDate?: string | Date | undefined
  source?: string | undefined
  branchId?: string | null | undefined
  status?: 'DRAFT' | 'ACTIVE' | undefined
  autoApprove?: boolean | undefined
}

export interface CreateMetalReceiptDto {
  companyId: string
  branchId?: string | undefined
  supplierId?: string | undefined
  purchaseOrderId?: string | undefined
  metalType: 'GOLD' | 'SILVER' | 'PLATINUM'
  purity: string
  grossWeight: number
  netWeight: number
  fineWeight?: number | undefined
  warehouseId: string
  locationId?: string | undefined
  batchLot?: string | undefined
  ratePerGram?: number | undefined
  notes?: string | undefined
  idempotencyKey?: string | undefined
}

export interface CreateMetalIssueDto {
  companyId: string
  branchId?: string | undefined
  metalType: 'GOLD' | 'SILVER' | 'PLATINUM'
  purity: string
  grossWeight: number
  netWeight: number
  fineWeight?: number | undefined
  sourceWarehouseId: string
  sourceLocationId?: string | undefined
  destination: string
  recipientName?: string | undefined
  employeeId?: string | undefined
  purpose?: string | undefined
  notes?: string | undefined
  idempotencyKey?: string | undefined
}

export interface CreateMeltingInputItemDto {
  inventoryItemId?: string | undefined
  karigarMovementId?: string | undefined
  buybackId?: string | undefined
  buybackNumber?: string | undefined
  inputSource?: 'OLD_JEWELLERY' | 'SCRAP' | 'KARIGAR_RETURN' | 'EXISTING_INVENTORY' | undefined
  ownershipType?: 'COMPANY' | 'CUSTOMER_CUSTODY' | 'SUPPLIER_INWARD' | 'SUPPLIER_CONSIGNMENT' | undefined
  warehouseId?: string | undefined
  locationId?: string | undefined
  itemCode?: string | undefined
  itemName?: string | undefined
  batchLot?: string | undefined
  purity: string
  purityPercent?: number | undefined
  grossWeight: number
  netWeight: number
  fineWeight?: number | undefined
  consumedQuantity?: number | undefined
  referenceDocNumber?: string | undefined
  notes?: string | undefined
}

export interface CreateMeltingAlloyItemDto {
  alloyType: string
  alloyPurity: string
  alloyPurityPercent?: number | undefined
  alloyWeight: number
  sourceType?: 'INVENTORY_ITEM' | 'WORKSHOP_CONSUMABLE' | undefined
  inventoryItemId?: string | undefined
  warehouseId?: string | undefined
  locationId?: string | undefined
  notes?: string | undefined
}

export interface CreateMeltingAttachmentDto {
  category: 'WEIGHING_SLIP' | 'ASSAY_REPORT' | 'PHOTOGRAPH' | 'OTHER'
  fileName: string
  originalName: string
  mimeType: string
  fileSize?: number | undefined
  fileUrl: string
  notes?: string | undefined
}

export interface CreateMetalMeltingDto {
  companyId: string
  branchId?: string | undefined
  workflowMode?: 'DRAFT' | 'PENDING_APPROVAL' | 'LEGACY_DIRECT' | undefined
  meltingDateTime?: string | undefined
  metalType: 'GOLD' | 'SILVER' | 'PLATINUM'
  processType?: 'MELTING' | 'MELTING_AND_ALLOYING' | 'MELTING_WITH_REFINING' | undefined
  inputSource?: 'OLD_JEWELLERY' | 'SCRAP' | 'KARIGAR_RETURN' | 'EXISTING_INVENTORY' | undefined
  ownershipType?: 'COMPANY' | 'CUSTOMER_CUSTODY' | 'SUPPLIER_INWARD' | 'SUPPLIER_CONSIGNMENT' | undefined
  inputPurity: string
  inputPurityPercent?: number | undefined
  inputGrossWeight: number
  inputNetWeight: number
  inputFineWeight?: number | undefined
  sourceWarehouseId?: string | undefined
  sourceLocationId?: string | undefined
  supplierId?: string | undefined
  customerId?: string | undefined
  karigarId?: string | undefined
  counterpartyName?: string | undefined
  referenceDocumentNumber?: string | undefined
  targetOutputPurity?: string | undefined
  targetOutputPurityPercent?: number | undefined
  targetOutputForm?: 'PURE_INGOT' | 'HALLMARK_INGOT' | 'CASTING_INGOT' | 'WORKSHOP_INGOT' | 'CUSTOM' | undefined
  targetOutputFormCustom?: string | undefined
  expectedOutputWeight?: number | undefined
  outputPurity: string
  outputPurityPercent?: number | undefined
  outputGrossWeight: number
  outputNetWeight: number
  outputFineWeight?: number | undefined
  meltingLossWeight?: number | undefined
  wastageWeight?: number | undefined
  operatorName?: string | undefined
  operatorEmployeeId?: string | undefined
  supervisorId?: string | undefined
  supervisorName?: string | undefined
  furnaceId?: string | undefined
  startTime?: string | undefined
  completionTime?: string | undefined
  temperatureC?: number | undefined
  fluxMaterialDetails?: string | undefined
  fluxWeight?: number | undefined
  warehouseId: string
  destinationVaultName?: string | undefined
  destinationLocationId?: string | undefined
  outputBatchNumber?: string | undefined
  varianceExplanation?: string | undefined
  sourceBuybackNumber?: string | undefined
  sourceBuybackId?: string | undefined
  inputs?: CreateMeltingInputItemDto[] | undefined
  alloys?: CreateMeltingAlloyItemDto[] | undefined
  attachments?: CreateMeltingAttachmentDto[] | undefined
  notes?: string | undefined
  idempotencyKey?: string | undefined
}

export interface UpdateMetalMeltingDto {
  meltingId: string
  companyId: string
  branchId?: string | undefined
  workflowMode?: 'DRAFT' | 'PENDING_APPROVAL' | 'LEGACY_DIRECT' | undefined
  meltingDateTime?: string | undefined
  metalType?: 'GOLD' | 'SILVER' | 'PLATINUM' | undefined
  processType?: 'MELTING' | 'MELTING_AND_ALLOYING' | 'MELTING_WITH_REFINING' | undefined
  inputSource?: 'OLD_JEWELLERY' | 'SCRAP' | 'KARIGAR_RETURN' | 'EXISTING_INVENTORY' | undefined
  ownershipType?: 'COMPANY' | 'CUSTOMER_CUSTODY' | 'SUPPLIER_INWARD' | 'SUPPLIER_CONSIGNMENT' | undefined
  inputPurity?: string | undefined
  inputPurityPercent?: number | undefined
  inputGrossWeight?: number | undefined
  inputNetWeight?: number | undefined
  inputFineWeight?: number | undefined
  sourceWarehouseId?: string | undefined
  sourceLocationId?: string | undefined
  supplierId?: string | undefined
  customerId?: string | undefined
  karigarId?: string | undefined
  counterpartyName?: string | undefined
  referenceDocumentNumber?: string | undefined
  targetOutputPurity?: string | undefined
  targetOutputPurityPercent?: number | undefined
  targetOutputForm?: 'PURE_INGOT' | 'HALLMARK_INGOT' | 'CASTING_INGOT' | 'WORKSHOP_INGOT' | 'CUSTOM' | undefined
  targetOutputFormCustom?: string | undefined
  expectedOutputWeight?: number | undefined
  outputPurity?: string | undefined
  outputPurityPercent?: number | undefined
  outputGrossWeight?: number | undefined
  outputNetWeight?: number | undefined
  outputFineWeight?: number | undefined
  meltingLossWeight?: number | undefined
  wastageWeight?: number | undefined
  operatorName?: string | undefined
  operatorEmployeeId?: string | undefined
  supervisorId?: string | undefined
  supervisorName?: string | undefined
  furnaceId?: string | undefined
  startTime?: string | undefined
  completionTime?: string | undefined
  temperatureC?: number | undefined
  fluxMaterialDetails?: string | undefined
  fluxWeight?: number | undefined
  warehouseId?: string | undefined
  destinationVaultName?: string | undefined
  destinationLocationId?: string | undefined
  outputBatchNumber?: string | undefined
  varianceExplanation?: string | undefined
  sourceBuybackNumber?: string | undefined
  sourceBuybackId?: string | undefined
  inputs?: CreateMeltingInputItemDto[] | undefined
  alloys?: CreateMeltingAlloyItemDto[] | undefined
  attachments?: CreateMeltingAttachmentDto[] | undefined
  notes?: string | undefined
  idempotencyKey?: string | undefined
}

export interface CompleteMeltingBatchDto {
  meltingId: string
  companyId: string
  processType?: 'MELTING' | 'MELTING_AND_ALLOYING' | 'MELTING_WITH_REFINING' | undefined
  outputPurity: string
  outputPurityPercent?: number | undefined
  outputGrossWeight?: number | undefined
  outputNetWeight: number
  wastageWeight?: number | undefined
  completionTime?: string | undefined
  temperatureC?: number | undefined
  fluxMaterialDetails?: string | undefined
  fluxWeight?: number | undefined
  furnaceId?: string | undefined
  operatorEmployeeId?: string | undefined
  operatorName?: string | undefined
  varianceExplanation?: string | undefined
  alloys?: CreateMeltingAlloyItemDto[] | undefined
  attachments?: CreateMeltingAttachmentDto[] | undefined
  notes?: string | undefined
}

export interface CreateMetalRefiningDto {
  companyId: string
  branchId?: string | undefined
  metalType: 'GOLD' | 'SILVER' | 'PLATINUM'
  inputPurity: string
  inputGrossWeight: number
  inputNetWeight: number
  inputFineWeight?: number | undefined
  targetPurity: string
  outputGrossWeight: number
  outputNetWeight: number
  outputFineWeight?: number | undefined
  refiningLossWeight?: number | undefined
  refinerVendorName?: string | undefined
  refineryCharges?: number | undefined
  sourceMeltingId?: string | undefined
  sourceMeltingNumber?: string | undefined
  sourceInventoryItemId?: string | undefined
  warehouseId: string
  notes?: string | undefined
  idempotencyKey?: string | undefined
}

export interface EligibleMeltingScrapItem {
  id: string
  itemCode: string
  buybackNumber?: string | undefined
  customerName?: string | undefined
  customerPhone?: string | undefined
  itemDescription: string
  metalType: string
  purity: string
  grossWeight: number
  netWeight: number
  fineWeight: number
  status: string
  warehouseId: string
  warehouseName?: string | undefined
  createdAt: string | Date
}

export interface EligibleRefiningBarItem {
  id: string
  itemCode: string
  sku?: string | undefined
  barcode?: string | null | undefined
  batchLot?: string | null | undefined
  name?: string | undefined
  itemType?: string | undefined
  meltingNumber?: string | undefined
  metalType: string
  purity: string
  grossWeight: number
  netWeight: number
  fineWeight: number
  status: string
  warehouseId: string
  warehouseName?: string | undefined
  locationId?: string | null | undefined
  binCode?: string | null | undefined
  vaultZone?: string | null | undefined
  rackCode?: string | null | undefined
  sourceBuybackNumber?: string | undefined
  operatorName?: string | undefined
  createdAt: string | Date
}

export interface OldGoldTraceabilityNode {
  stage: 'BUYBACK' | 'SCRAP_INVENTORY' | 'MELTING' | 'MOLTEN_BAR' | 'REFINING' | 'REFINED_BULLION'
  title: string
  referenceNumber: string
  status: string
  date: string | Date
  grossWeight?: number | undefined
  netWeight?: number | undefined
  purity?: string | undefined
  fineWeight?: number | undefined
  operatorOrVendor?: string | undefined
  warehouseOrLocation?: string | undefined
  customer?: { id: string; name: string; phone?: string } | undefined
  details?: Record<string, any> | undefined
}

export interface OldGoldTraceabilityGraph {
  buybackNumber?: string | undefined
  meltingNumber?: string | undefined
  refiningNumber?: string | undefined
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
    flagReason?: string | undefined
  }
}

export interface MetalValuationQueryDto {
  companyId: string
  branchId?: string | undefined
  warehouseId?: string | undefined
  metalType?: 'GOLD' | 'SILVER' | 'PLATINUM' | undefined
}

export interface CreateMetalReturnDto {
  companyId: string
  branchId?: string | undefined
  destinationWarehouseId: string
  metalType: 'GOLD' | 'SILVER' | 'PLATINUM'
  purity: string
  grossWeight: number
  netWeight: number
  fineWeight?: number | undefined
  sourceIssueId?: string | undefined
  returnerName?: string | undefined
  reason?: string | undefined
  notes?: string | undefined
  idempotencyKey?: string | undefined
}

export interface CreateMetalTransferDto {
  companyId: string
  branchId?: string | undefined
  sourceWarehouseId: string
  destinationWarehouseId: string
  metalType: 'GOLD' | 'SILVER' | 'PLATINUM'
  purity: string
  grossWeight: number
  netWeight: number
  fineWeight?: number | undefined
  reason?: string | undefined
  notes?: string | undefined
  idempotencyKey?: string | undefined
}

export interface CreateMetalAdjustmentDto {
  companyId: string
  branchId?: string | undefined
  warehouseId: string
  metalType: 'GOLD' | 'SILVER' | 'PLATINUM'
  purity: string
  adjustmentType: 'INCREASE' | 'DECREASE'
  grossWeight?: number | undefined
  netWeight: number
  fineWeight?: number | undefined
  reason: string
  approvedById?: string | undefined
  notes?: string | undefined
  idempotencyKey?: string | undefined
}

export interface MetalStockCommoditySummary {
  itemCount: number
  totalGrossWeight: number
  totalNetWeight: number
  totalFineWeight: number
  totalValuation: number
}

export interface MetalStockPuritySummary {
  metalType: string
  purity: string
  itemCount: number
  grossWeight: number
  netWeight: number
  fineWeight: number
  valuation: number
}

export interface MetalStockSummary {
  itemCount: number
  totalGrossWeight: number
  totalNetWeight: number
  totalFineWeight: number
  totalValuation: number
  byMetal: {
    GOLD: MetalStockCommoditySummary
    SILVER: MetalStockCommoditySummary
    PLATINUM: MetalStockCommoditySummary
  }
  byPurity: MetalStockPuritySummary[]
  items?: any[]
}


// ─── Upgraded Precious Metal Refining Workflow Types ─────────────────────────
export const REFINING_WORKFLOW_STATUSES = [
  'DRAFT',
  'PENDING_APPROVAL',
  'APPROVED',
  'READY_FOR_DISPATCH',
  'DISPATCHED',
  'RECEIVED_AT_REFINERY',
  'REFINING_IN_PROGRESS',
  'PARTIALLY_RETURNED',
  'RETURNED',
  'QUALITY_VERIFICATION',
  'RECONCILIATION_PENDING',
  'COMPLETED',
  'REJECTED',
  'CANCELLED',
] as const

export type RefiningWorkflowStatus = (typeof REFINING_WORKFLOW_STATUSES)[number]

export const ALLOWED_REFINING_TARGET_PURITIES: Record<'GOLD' | 'SILVER' | 'PLATINUM', readonly string[]> = {
  GOLD: ['999.9', '999', '995', '916', '24K', '22K', '18K', '14K'],
  SILVER: ['999.9', '999', '995', '925', '900', '800'],
  PLATINUM: ['999.5', '999', '950', '900', '850'],
}

export interface RefiningBatchInputItemDto {
  inventoryItemId: string
  dispatchedGrossWeight?: number | undefined
  dispatchedNetWeight: number
}

export interface CreateRefiningBatchDto {
  companyId: string
  branchId?: string | undefined
  metalType: 'GOLD' | 'SILVER' | 'PLATINUM'
  refiningDate?: string | undefined
  dispatchDate?: string | undefined
  expectedReturnDate?: string | undefined
  refiningPurpose?: string | undefined
  priority?: 'LOW' | 'NORMAL' | 'HIGH' | 'URGENT' | undefined
  createdById?: string | undefined
  createdByName?: string | undefined
  // Selected Stock Batches
  inputItems: RefiningBatchInputItemDto[]
  // Dispatch Metadata (optional if saved as DRAFT/PENDING_APPROVAL)
  warehouseId?: string | undefined
  sealNumber?: string | undefined
  challanNumber?: string | undefined
  courierDetails?: string | undefined
  dispatchedAt?: string | undefined
  dispatchedById?: string | undefined
  dispatchedByName?: string | undefined
  authorizedById?: string | undefined
  authorizedByName?: string | undefined
  dispatchNotes?: string | undefined
  // Refinery Agency / Vendor
  supplierId?: string | undefined
  refinerVendorName?: string | undefined
  refinerAddress?: string | undefined
  refinerContactPerson?: string | undefined
  refinerContactNumber?: string | undefined
  refinerEmail?: string | undefined
  refinerGstin?: string | undefined
  refineryReferenceNumber?: string | undefined
  refineryOrderNumber?: string | undefined
  // Target Refining Details
  targetPurity: string
  processType?: string | undefined
  expectedOutputWeight?: number | undefined
  expectedFineWeight?: number | undefined
  expectedRecoveryPct?: number | undefined
  expectedLossWeight?: number | undefined
  // Refining Charges & Expenses
  serviceCharge?: number | undefined
  chargeMethod?: 'PER_GRAM' | 'FIXED' | 'PERCENTAGE' | 'CUSTOM' | undefined
  refiningRate?: number | undefined
  labourCharges?: number | undefined
  transportCharges?: number | undefined
  otherExpenses?: number | undefined
  taxAmount?: number | undefined
  totalRefiningCost?: number | undefined
  vendorInvoiceNumber?: string | undefined
  paymentStatus?: 'UNPAID' | 'PARTIAL' | 'PAID' | undefined
  paymentReference?: string | undefined
  // Control
  initialStatus?: 'DRAFT' | 'PENDING_APPROVAL' | 'DISPATCHED' | undefined
  dispatchNow?: boolean | undefined
  documentIds?: string[] | undefined
  notes?: string | undefined
  idempotencyKey?: string | undefined
}

export interface DispatchRefiningBatchDto {
  companyId: string
  sealNumber?: string | undefined
  challanNumber?: string | undefined
  courierDetails?: string | undefined
  dispatchedAt?: string | undefined
  dispatchedById?: string | undefined
  dispatchedByName?: string | undefined
  authorizedById?: string | undefined
  authorizedByName?: string | undefined
  dispatchNotes?: string | undefined
  idempotencyKey?: string | undefined
}

export interface ReceiveRefinedMetalDto {
  companyId: string
  branchId?: string | undefined
  refineryReceiptNumber?: string | undefined
  actualReturnDate?: string | undefined
  returnedGrossWeight: number
  returnedNetWeight: number
  actualPurity: string
  returnedMetalForm?: 'BAR' | 'INGOT' | 'GRAIN' | 'OTHER' | undefined
  receivingWarehouseId: string
  receivingLocationId?: string | undefined
  receivedById?: string | undefined
  receivedByName?: string | undefined
  verifiedById?: string | undefined
  verifiedByName?: string | undefined
  returnType?: 'STANDARD' | 'ADJUSTMENT' | undefined
  assayDocumentUploaded?: boolean | undefined
  recoveryAnomalyOverride?: boolean | undefined
  anomalyExplanation?: string | undefined
  markAllReturned?: boolean | undefined
  returnNotes?: string | undefined
  idempotencyKey?: string | undefined
}

export interface TransitionRefiningStatusDto {
  companyId: string
  targetStatus: RefiningWorkflowStatus
  remarks?: string | undefined
  actorId?: string | undefined
  actorName?: string | undefined
}

export interface CloseRefiningBatchDto {
  companyId: string
  lossExplanation?: string | undefined
  closureApprovedById?: string | undefined
  closureApprovedByName?: string | undefined
  postAccounting?: boolean | undefined
  idempotencyKey?: string | undefined
}

export interface CancelRefiningBatchDto {
  companyId: string
  cancelReason: string
  actorId?: string | undefined
  actorName?: string | undefined
}

export interface PostRefiningAccountingDto {
  companyId: string
  branchId?: string | undefined
  userId?: string | undefined
  serviceCharge?: number | undefined
  chargeMethod?: 'PER_GRAM' | 'FIXED' | 'PERCENTAGE' | 'CUSTOM' | undefined
  refiningRate?: number | undefined
  labourCharges?: number | undefined
  transportCharges?: number | undefined
  otherExpenses?: number | undefined
  taxAmount?: number | undefined
  totalRefiningCost?: number | undefined
  vendorInvoiceNumber?: string | undefined
  paymentStatus?: 'UNPAID' | 'PARTIAL' | 'PAID' | undefined
  paymentReference?: string | undefined
}
