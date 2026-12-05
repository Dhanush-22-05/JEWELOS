import { z } from 'zod'

export const metalTypeEnum = z.enum(['GOLD', 'SILVER', 'PLATINUM'])

// Maximum value for PostgreSQL Decimal(12, 4) is 99,999,999.9999 (less than 10^8)
export const MAX_WEIGHT_DECIMAL = 99999999.9999

export const safePositiveWeight = z
  .number()
  .positive('Weight must be positive')
  .max(MAX_WEIGHT_DECIMAL, 'Weight must be less than 100,000,000 g')

export const safeOptionalNonnegativeWeight = z
  .number()
  .nonnegative('Weight cannot be negative')
  .max(MAX_WEIGHT_DECIMAL, 'Weight must be less than 100,000,000 g')
  .optional()

export const createMetalRateSchema = z.object({
  companyId: z.string().min(1, 'companyId is required'),
  branchId: z.string().optional().nullable(),
  metalType: metalTypeEnum,
  purity: z.string().min(1, 'purity is required'),
  ratePerGram: z.number().positive('ratePerGram must be positive').max(MAX_WEIGHT_DECIMAL, 'ratePerGram must be less than 100,000,000'),
  effectiveDate: z.string().optional(),
  source: z.string().optional(),
  status: z.enum(['DRAFT', 'ACTIVE']).optional(),
  autoApprove: z.boolean().optional(),
})

export const createBatchMetalRatesSchema = z.object({
  companyId: z.string().min(1, 'companyId is required'),
  branchId: z.string().optional().nullable(),
  effectiveDate: z.string().optional(),
  source: z.string().optional(),
  status: z.enum(['DRAFT', 'ACTIVE']).optional(),
  autoApprove: z.boolean().optional().default(true),
  rates: z.array(
    z.object({
      metalType: metalTypeEnum,
      purity: z.string().min(1, 'purity is required'),
      ratePerGram: z.number().positive('ratePerGram must be positive').max(MAX_WEIGHT_DECIMAL, 'ratePerGram must be less than 100,000,000'),
    })
  ).min(1, 'At least one rate is required'),
})

export const approveMetalRateSchema = z.object({
  companyId: z.string().min(1, 'companyId is required'),
  rateId: z.string().min(1, 'rateId is required'),
})

export const updateMetalRateSchema = z.object({
  companyId: z.string().min(1, 'companyId is required'),
  rateId: z.string().min(1, 'rateId is required'),
  ratePerGram: z.number().positive('ratePerGram must be positive').max(MAX_WEIGHT_DECIMAL, 'ratePerGram must be less than 100,000,000').optional(),
  metalType: metalTypeEnum.optional(),
  purity: z.string().min(1).optional(),
  effectiveDate: z.string().optional(),
  source: z.string().optional(),
  branchId: z.string().optional().nullable(),
  status: z.enum(['DRAFT', 'ACTIVE']).optional(),
  autoApprove: z.boolean().optional(),
})

export const createMetalReceiptSchema = z.object({
  companyId: z.string().min(1, 'companyId is required'),
  branchId: z.string().optional(),
  supplierId: z.string().optional(),
  purchaseOrderId: z.string().optional(),
  metalType: metalTypeEnum,
  purity: z.string().min(1, 'purity is required'),
  grossWeight: safePositiveWeight,
  netWeight: safePositiveWeight,
  fineWeight: safeOptionalNonnegativeWeight,
  warehouseId: z.string().min(1, 'warehouseId is required'),
  locationId: z.string().optional(),
  batchLot: z.string().optional(),
  ratePerGram: z.number().nonnegative().max(MAX_WEIGHT_DECIMAL, 'ratePerGram must be less than 100,000,000').optional(),
  notes: z.string().optional(),
  idempotencyKey: z.string().optional(),
})

export const createMetalIssueSchema = z.object({
  companyId: z.string().min(1, 'companyId is required'),
  branchId: z.string().optional(),
  metalType: metalTypeEnum,
  purity: z.string().min(1, 'purity is required'),
  grossWeight: safePositiveWeight,
  netWeight: safePositiveWeight,
  fineWeight: safeOptionalNonnegativeWeight,
  sourceWarehouseId: z.string().min(1, 'sourceWarehouseId is required'),
  sourceLocationId: z.string().optional(),
  destination: z.string().trim().min(1, 'destination is required'),
  recipientName: z.string().optional(),
  employeeId: z.string().optional(),
  purpose: z.string().optional(),
  notes: z.string().optional(),
  idempotencyKey: z.string().optional(),
})

export const meltingProcessTypeEnum = z.enum(['MELTING', 'MELTING_AND_ALLOYING', 'MELTING_WITH_REFINING'])
export const meltingInputSourceEnum = z.enum(['OLD_JEWELLERY', 'SCRAP', 'KARIGAR_RETURN', 'EXISTING_INVENTORY'])
export const meltingOwnershipTypeEnum = z.enum(['COMPANY', 'CUSTOMER_CUSTODY', 'SUPPLIER_INWARD', 'SUPPLIER_CONSIGNMENT'])
export const meltingTargetOutputFormEnum = z.enum([
  'PURE_INGOT',
  'HALLMARK_INGOT',
  'CASTING_INGOT',
  'WORKSHOP_INGOT',
  'CUSTOM',
])
export const meltingWorkflowModeEnum = z.enum(['DRAFT', 'PENDING_APPROVAL', 'LEGACY_DIRECT'])
export const meltingAttachmentCategoryEnum = z.enum(['WEIGHING_SLIP', 'ASSAY_REPORT', 'PHOTOGRAPH', 'OTHER'])

export const createMeltingInputItemSchema = z.object({
  inventoryItemId: z.string().optional(),
  karigarMovementId: z.string().optional(),
  buybackId: z.string().optional(),
  buybackNumber: z.string().optional(),
  inputSource: meltingInputSourceEnum.optional(),
  ownershipType: meltingOwnershipTypeEnum.optional(),
  warehouseId: z.string().optional(),
  locationId: z.string().optional(),
  itemCode: z.string().optional(),
  itemName: z.string().optional(),
  batchLot: z.string().optional(),
  purity: z.string().min(1, 'purity is required'),
  purityPercent: z.coerce.number().min(0.01).max(100).optional(),
  grossWeight: safePositiveWeight,
  netWeight: safePositiveWeight,
  fineWeight: safeOptionalNonnegativeWeight,
  consumedQuantity: z.coerce.number().min(0).max(99999999).optional(),
  referenceDocNumber: z.string().max(120).optional(),
  notes: z.string().max(500).optional(),
})

export const createMeltingAlloyItemSchema = z.object({
  alloyType: z.string().min(1, 'alloyType is required').max(80),
  alloyPurity: z.string().min(1, 'alloyPurity is required').max(40),
  alloyPurityPercent: z.coerce.number().min(0).max(100).optional(),
  alloyWeight: safePositiveWeight,
  sourceType: z.enum(['INVENTORY_ITEM', 'WORKSHOP_CONSUMABLE']).optional(),
  inventoryItemId: z.string().optional(),
  warehouseId: z.string().optional(),
  locationId: z.string().optional(),
  notes: z.string().max(500).optional(),
})

export const createMeltingAttachmentSchema = z.object({
  category: meltingAttachmentCategoryEnum,
  fileName: z.string().min(1).max(255),
  originalName: z.string().min(1).max(255),
  mimeType: z.string().min(1).max(120),
  fileSize: z.coerce.number().int().min(0).max(50 * 1024 * 1024).optional(),
  fileUrl: z.string().min(1).max(500),
  notes: z.string().max(500).optional(),
})

const metalMeltingFieldsObject = z.object({
  companyId: z.string().min(1, 'companyId is required'),
  branchId: z.string().optional(),
  workflowMode: meltingWorkflowModeEnum.optional(),
  meltingDateTime: z.string().optional(),
  metalType: metalTypeEnum,
  processType: meltingProcessTypeEnum.optional(),
  inputSource: meltingInputSourceEnum.optional(),
  ownershipType: meltingOwnershipTypeEnum.optional(),
  inputPurity: z.string().min(1, 'inputPurity is required'),
  inputPurityPercent: z.coerce.number().min(0.01).max(100).optional(),
  inputGrossWeight: safePositiveWeight,
  inputNetWeight: safePositiveWeight,
  inputFineWeight: safeOptionalNonnegativeWeight,
  sourceWarehouseId: z.string().optional(),
  sourceLocationId: z.string().optional(),
  supplierId: z.string().optional(),
  customerId: z.string().optional(),
  karigarId: z.string().optional(),
  counterpartyName: z.string().max(160).optional(),
  referenceDocumentNumber: z.string().max(120).optional(),
  targetOutputPurity: z.string().optional(),
  targetOutputPurityPercent: z.coerce.number().min(0.01).max(100).optional(),
  targetOutputForm: meltingTargetOutputFormEnum.optional(),
  targetOutputFormCustom: z.string().max(120).optional(),
  expectedOutputWeight: safeOptionalNonnegativeWeight,
  outputPurity: z.string().min(1, 'outputPurity is required'),
  outputPurityPercent: z.coerce.number().min(0.01).max(100).optional(),
  outputGrossWeight: safeOptionalNonnegativeWeight.transform((v) => v ?? 0),
  outputNetWeight: safeOptionalNonnegativeWeight.transform((v) => v ?? 0),
  outputFineWeight: safeOptionalNonnegativeWeight,
  meltingLossWeight: safeOptionalNonnegativeWeight,
  wastageWeight: safeOptionalNonnegativeWeight,
  operatorName: z.string().max(120).optional(),
  operatorEmployeeId: z.string().optional(),
  supervisorId: z.string().optional(),
  supervisorName: z.string().max(120).optional(),
  furnaceId: z.string().max(100).optional(),
  startTime: z.string().optional(),
  completionTime: z.string().optional(),
  temperatureC: z.coerce.number().min(0).max(5000).optional(),
  fluxMaterialDetails: z.string().max(500).optional(),
  fluxWeight: safeOptionalNonnegativeWeight,
  warehouseId: z.string().min(1, 'warehouseId is required'),
  destinationVaultName: z.string().max(120).optional(),
  destinationLocationId: z.string().optional(),
  outputBatchNumber: z.string().max(100).optional(),
  varianceExplanation: z.string().max(1000).optional(),
  sourceBuybackNumber: z.string().optional(),
  sourceBuybackId: z.string().optional(),
  inputs: z.array(createMeltingInputItemSchema).optional(),
  alloys: z.array(createMeltingAlloyItemSchema).optional(),
  attachments: z.array(createMeltingAttachmentSchema).optional(),
  notes: z.string().max(1000).optional(),
  idempotencyKey: z.string().max(120).optional(),
})

export const createMetalMeltingSchema = metalMeltingFieldsObject.superRefine((data, ctx) => {
  const mode = data.workflowMode || 'LEGACY_DIRECT'
  if (mode === 'LEGACY_DIRECT') {
    if (!(data.outputGrossWeight > 0)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'outputGrossWeight must be positive',
        path: ['outputGrossWeight'],
      })
    }
    if (!(data.outputNetWeight > 0)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'outputNetWeight must be positive',
        path: ['outputNetWeight'],
      })
    }
    if (data.outputNetWeight > data.inputNetWeight) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Output net weight cannot exceed input net weight in a melting batch.',
        path: ['outputNetWeight'],
      })
    }
  }
})

export const updateMetalMeltingSchema = metalMeltingFieldsObject.partial().extend({
  meltingId: z.string().min(1, 'meltingId is required'),
  companyId: z.string().min(1, 'companyId is required'),
})

export const approveMetalMeltingSchema = z.object({
  companyId: z.string().min(1),
  approvalNotes: z.string().max(500).optional(),
  confirmVarianceOverride: z.boolean().optional(),
  varianceExplanation: z.string().max(1000).optional(),
})

export const rejectMetalMeltingSchema = z.object({
  companyId: z.string().min(1),
  reason: z.string().min(5, 'Rejection reason must be at least 5 characters.').max(500),
})

export const startMetalMeltingSchema = z.object({
  companyId: z.string().min(1),
  furnaceId: z.string().max(100).optional(),
  operatorEmployeeId: z.string().optional(),
  operatorName: z.string().max(120).optional(),
  startTime: z.string().optional(),
})

export const completeMetalMeltingSchema = z.object({
  meltingId: z.string().min(1),
  companyId: z.string().min(1),
  processType: meltingProcessTypeEnum.optional(),
  outputPurity: z.string().min(1, 'outputPurity is required'),
  outputPurityPercent: z.coerce.number().min(0.01).max(100).optional(),
  outputGrossWeight: safeOptionalNonnegativeWeight,
  outputNetWeight: safePositiveWeight,
  wastageWeight: safeOptionalNonnegativeWeight,
  completionTime: z.string().optional(),
  temperatureC: z.coerce.number().min(0).max(5000).optional(),
  fluxMaterialDetails: z.string().max(500).optional(),
  fluxWeight: safeOptionalNonnegativeWeight,
  furnaceId: z.string().max(100).optional(),
  operatorEmployeeId: z.string().optional(),
  operatorName: z.string().max(120).optional(),
  varianceExplanation: z.string().max(1000).optional(),
  alloys: z.array(createMeltingAlloyItemSchema).optional(),
  attachments: z.array(createMeltingAttachmentSchema).optional(),
  notes: z.string().max(1000).optional(),
})

export const postMetalMeltingSchema = z.object({
  companyId: z.string().min(1),
  approveVariance: z.boolean().optional(),
  varianceExplanation: z.string().max(1000).optional(),
  notes: z.string().max(1000).optional(),
  idempotencyKey: z.string().max(120).optional(),
})

export const cancelMetalMeltingSchema = z.object({
  companyId: z.string().min(1),
  reason: z.string().min(3, 'Cancellation / reversal reason is required.').max(500),
})

export const createMetalRefiningSchema = z.object({
  companyId: z.string().min(1, 'companyId is required'),
  branchId: z.string().optional(),
  metalType: metalTypeEnum,
  inputPurity: z.string().min(1, 'inputPurity is required'),
  inputGrossWeight: safePositiveWeight,
  inputNetWeight: safePositiveWeight,
  inputFineWeight: safeOptionalNonnegativeWeight,
  targetPurity: z.string().min(1, 'targetPurity is required'),
  outputGrossWeight: safePositiveWeight,
  outputNetWeight: safePositiveWeight,
  outputFineWeight: safeOptionalNonnegativeWeight,
  refiningLossWeight: safeOptionalNonnegativeWeight,
  refinerVendorName: z.string().optional(),
  refineryCharges: safeOptionalNonnegativeWeight,
  sourceMeltingId: z.string().optional(),
  sourceMeltingNumber: z.string().optional(),
  sourceInventoryItemId: z.string().optional(),
  warehouseId: z.string().min(1, 'warehouseId is required'),
  notes: z.string().optional(),
  idempotencyKey: z.string().optional(),
})

export const createMetalReturnSchema = z.object({
  companyId: z.string().min(1, 'companyId is required'),
  branchId: z.string().optional(),
  destinationWarehouseId: z.string().min(1, 'destinationWarehouseId is required'),
  metalType: metalTypeEnum,
  purity: z.string().min(1, 'purity is required'),
  grossWeight: safePositiveWeight,
  netWeight: safePositiveWeight,
  fineWeight: safeOptionalNonnegativeWeight,
  sourceIssueId: z.string().optional(),
  returnerName: z.string().trim().optional(),
  reason: z.string().trim().optional(),
  notes: z.string().trim().optional(),
  idempotencyKey: z.string().optional(),
})

export const createMetalTransferSchema = z.object({
  companyId: z.string().min(1, 'companyId is required'),
  branchId: z.string().optional(),
  sourceWarehouseId: z.string().min(1, 'sourceWarehouseId is required'),
  destinationWarehouseId: z.string().min(1, 'destinationWarehouseId is required'),
  metalType: metalTypeEnum,
  purity: z.string().min(1, 'purity is required'),
  grossWeight: safePositiveWeight,
  netWeight: safePositiveWeight,
  fineWeight: safeOptionalNonnegativeWeight,
  reason: z.string().trim().optional(),
  notes: z.string().trim().optional(),
  idempotencyKey: z.string().optional(),
})

export const createMetalAdjustmentSchema = z.object({
  companyId: z.string().min(1, 'companyId is required'),
  branchId: z.string().optional(),
  warehouseId: z.string().min(1, 'warehouseId is required'),
  metalType: metalTypeEnum,
  purity: z.string().min(1, 'purity is required'),
  adjustmentType: z.enum(['INCREASE', 'DECREASE']),
  grossWeight: safeOptionalNonnegativeWeight,
  netWeight: safePositiveWeight,
  fineWeight: safeOptionalNonnegativeWeight,
  reason: z.string().trim().min(1, 'reason is required'),
  approvedById: z.string().optional(),
  notes: z.string().trim().optional(),
  idempotencyKey: z.string().optional(),
})


// ─── Upgraded Precious Metal Refining Workflow Validators ────────────────────
export const refiningStatusEnum = z.enum([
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
])

const ALLOWED_TARGET_PURITIES_MAP: Record<'GOLD' | 'SILVER' | 'PLATINUM', readonly string[]> = {
  GOLD: ['999.9', '999', '995', '916', '24K', '22K', '18K', '14K'],
  SILVER: ['999.9', '999', '995', '925', '900', '800'],
  PLATINUM: ['999.5', '999', '950', '900', '850'],
}

export const refiningBatchInputItemSchema = z.object({
  inventoryItemId: z.string().min(1, 'inventoryItemId is required'),
  dispatchedGrossWeight: safeOptionalNonnegativeWeight,
  dispatchedNetWeight: safePositiveWeight,
})

export const createRefiningBatchSchema = z.object({
  companyId: z.string().min(1, 'companyId is required'),
  branchId: z.string().optional(),
  metalType: metalTypeEnum,
  refiningDate: z.string().optional(),
  dispatchDate: z.string().optional(),
  expectedReturnDate: z.string().optional(),
  refiningPurpose: z.string().max(120).optional(),
  priority: z.enum(['LOW', 'NORMAL', 'HIGH', 'URGENT']).optional().default('NORMAL'),
  createdById: z.string().optional(),
  createdByName: z.string().max(120).optional(),
  inputItems: z
    .array(refiningBatchInputItemSchema)
    .min(1, 'At least one eligible stock item must be selected for refining.'),
  warehouseId: z.string().optional(),
  sealNumber: z.string().max(80).optional(),
  challanNumber: z.string().max(80).optional(),
  courierDetails: z.string().max(250).optional(),
  dispatchedAt: z.string().optional(),
  dispatchedById: z.string().optional(),
  dispatchedByName: z.string().max(120).optional(),
  authorizedById: z.string().optional(),
  authorizedByName: z.string().max(120).optional(),
  dispatchNotes: z.string().max(1000).optional(),
  supplierId: z.string().optional(),
  refinerVendorName: z.string().max(150).optional(),
  refinerAddress: z.string().max(300).optional(),
  refinerContactPerson: z.string().max(120).optional(),
  refinerContactNumber: z.string().max(40).optional(),
  refinerEmail: z.string().max(150).optional(),
  refinerGstin: z.string().max(40).optional(),
  refineryReferenceNumber: z.string().max(100).optional(),
  refineryOrderNumber: z.string().max(100).optional(),
  targetPurity: z.string().min(1, 'targetPurity is required'),
  processType: z.string().max(80).optional(),
  expectedOutputWeight: safeOptionalNonnegativeWeight,
  expectedFineWeight: safeOptionalNonnegativeWeight,
  expectedRecoveryPct: z.coerce.number().min(0.01).max(100).optional().default(99.5),
  expectedLossWeight: safeOptionalNonnegativeWeight,
  serviceCharge: z.coerce.number().min(0).max(9999999999).optional().default(0),
  chargeMethod: z.enum(['PER_GRAM', 'FIXED', 'PERCENTAGE', 'CUSTOM']).optional().default('FIXED'),
  refiningRate: z.coerce.number().min(0).max(99999999).optional().default(0),
  labourCharges: z.coerce.number().min(0).max(9999999999).optional().default(0),
  transportCharges: z.coerce.number().min(0).max(9999999999).optional().default(0),
  otherExpenses: z.coerce.number().min(0).max(9999999999).optional().default(0),
  taxAmount: z.coerce.number().min(0).max(9999999999).optional().default(0),
  totalRefiningCost: z.coerce.number().min(0).max(9999999999).optional(),
  vendorInvoiceNumber: z.string().max(100).optional(),
  paymentStatus: z.enum(['UNPAID', 'PARTIAL', 'PAID']).optional().default('UNPAID'),
  paymentReference: z.string().max(120).optional(),
  initialStatus: z.enum(['DRAFT', 'PENDING_APPROVAL', 'DISPATCHED']).optional().default('DRAFT'),
  dispatchNow: z.boolean().optional().default(false),
  documentIds: z.array(z.string()).optional(),
  notes: z.string().max(2000).optional(),
  idempotencyKey: z.string().max(120).optional(),
}).superRefine((data, ctx) => {
  const allowed = ALLOWED_TARGET_PURITIES_MAP[data.metalType]
  if (!allowed.includes(data.targetPurity.trim())) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['targetPurity'],
      message: `Target purity "${data.targetPurity}" is not valid for ${data.metalType}. Allowed purities: ${allowed.join(', ')}`,
    })
  }
  const seen = new Set<string>()
  for (const item of data.inputItems) {
    if (seen.has(item.inventoryItemId)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['inputItems'],
        message: 'Duplicate stock batches cannot be selected in the same refining batch.',
      })
      break
    }
    seen.add(item.inventoryItemId)
  }
})

export const dispatchRefiningBatchSchema = z.object({
  companyId: z.string().min(1, 'companyId is required'),
  sealNumber: z.string().max(80).optional(),
  challanNumber: z.string().max(80).optional(),
  courierDetails: z.string().max(250).optional(),
  dispatchedAt: z.string().optional(),
  dispatchedById: z.string().optional(),
  dispatchedByName: z.string().max(120).optional(),
  authorizedById: z.string().optional(),
  authorizedByName: z.string().max(120).optional(),
  dispatchNotes: z.string().max(1000).optional(),
  idempotencyKey: z.string().max(120).optional(),
})

export const receiveRefinedMetalSchema = z.object({
  companyId: z.string().min(1, 'companyId is required'),
  branchId: z.string().optional(),
  refineryReceiptNumber: z.string().max(100).optional(),
  actualReturnDate: z.string().optional(),
  returnedGrossWeight: safePositiveWeight,
  returnedNetWeight: safePositiveWeight,
  actualPurity: z.string().min(1, 'actualPurity is required'),
  returnedMetalForm: z.enum(['BAR', 'INGOT', 'GRAIN', 'OTHER']).optional().default('BAR'),
  receivingWarehouseId: z.string().min(1, 'receivingWarehouseId is required'),
  receivingLocationId: z.string().optional(),
  receivedById: z.string().optional(),
  receivedByName: z.string().max(120).optional(),
  verifiedById: z.string().optional(),
  verifiedByName: z.string().max(120).optional(),
  returnType: z.enum(['STANDARD', 'ADJUSTMENT']).optional().default('STANDARD'),
  assayDocumentUploaded: z.boolean().optional().default(false),
  recoveryAnomalyOverride: z.boolean().optional().default(false),
  anomalyExplanation: z.string().max(1000).optional(),
  markAllReturned: z.boolean().optional().default(false),
  returnNotes: z.string().max(1000).optional(),
  idempotencyKey: z.string().max(120).optional(),
})

export const transitionRefiningStatusSchema = z.object({
  companyId: z.string().min(1, 'companyId is required'),
  targetStatus: refiningStatusEnum,
  remarks: z.string().max(1000).optional(),
  actorId: z.string().optional(),
  actorName: z.string().max(120).optional(),
})

export const closeRefiningBatchSchema = z.object({
  companyId: z.string().min(1, 'companyId is required'),
  lossExplanation: z.string().max(1000).optional(),
  closureApprovedById: z.string().optional(),
  closureApprovedByName: z.string().max(120).optional(),
  postAccounting: z.boolean().optional().default(true),
  idempotencyKey: z.string().max(120).optional(),
})

export const cancelRefiningBatchSchema = z.object({
  companyId: z.string().min(1, 'companyId is required'),
  cancelReason: z.string().min(3, 'A cancellation reason is required (minimum 3 characters).').max(1000),
  actorId: z.string().optional(),
  actorName: z.string().max(120).optional(),
})

export const postRefiningAccountingSchema = z.object({
  companyId: z.string().min(1, 'companyId is required'),
  branchId: z.string().optional(),
  serviceCharge: z.coerce.number().min(0).max(9999999999).optional(),
  chargeMethod: z.enum(['PER_GRAM', 'FIXED', 'PERCENTAGE', 'CUSTOM']).optional(),
  refiningRate: z.coerce.number().min(0).max(99999999).optional(),
  labourCharges: z.coerce.number().min(0).max(9999999999).optional(),
  transportCharges: z.coerce.number().min(0).max(9999999999).optional(),
  otherExpenses: z.coerce.number().min(0).max(9999999999).optional(),
  taxAmount: z.coerce.number().min(0).max(9999999999).optional(),
  totalRefiningCost: z.coerce.number().min(0).max(9999999999).optional(),
  vendorInvoiceNumber: z.string().max(100).optional(),
  paymentStatus: z.enum(['UNPAID', 'PARTIAL', 'PAID']).optional(),
  paymentReference: z.string().max(120).optional(),
})
