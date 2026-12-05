import { z } from 'zod'

export const BomItemSchema = z.object({
  itemType: z.string().min(1),
  productId: z.string().optional(),
  metalType: z.string().optional(),
  purity: z.string().optional(),
  stoneType: z.string().optional(),
  description: z.string().optional(),
  quantity: z.number().int('Material quantity must be a positive whole integer').positive('Material quantity must be greater than zero'),
  unit: z.string().optional(),
  expectedWeight: z.number().nonnegative(),
  wastagePercent: z.number().min(0).max(100).optional(),
  expectedRecoveryPercent: z.number().min(0).max(100).optional(),
  estimatedCost: z.number().nonnegative().optional(),
  sequence: z.number().int().positive().optional(),
})

export const CreateBomSchema = z.object({
  bomNumber: z.string().optional(),
  name: z.string().max(200).optional().default(''),
  description: z.string().optional(),
  productId: z.string().optional(),
  version: z.number().int().positive().optional(),
  targetQuantity: z.number().positive('Target quantity must be greater than zero').optional(),
  targetUnit: z.string().optional(),
  estimatedMetalWeight: z.number().nonnegative().optional(),
  estimatedStoneWeight: z.number().nonnegative().optional(),
  estimatedLabourCost: z.number().nonnegative().optional(),
  estimatedOtherCost: z.number().nonnegative().optional(),
  notes: z.string().optional(),
  items: z.array(BomItemSchema).min(1, 'At least one BOM item is required'),
}).superRefine((data, ctx) => {
  const unit = (data.targetUnit || 'PIECE').toUpperCase()
  if (['PIECE', 'PCS', 'PIECES', 'NOS', 'ITEM'].includes(unit)) {
    if (data.targetQuantity !== undefined && (!Number.isInteger(data.targetQuantity) || data.targetQuantity < 1)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'When Target Unit is PIECE, Target Quantity must be a positive whole integer (minimum 1). Fractional quantities such as 0.003 or 1.5 are not permitted.',
        path: ['targetQuantity'],
      })
    }
  }

  if (data.productId && data.items) {
    data.items.forEach((item, index) => {
      if (item.productId && item.productId === data.productId) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'A finished jewellery product cannot be selected as its own raw material.',
          path: ['items', index, 'productId'],
        })
      }
    })
  }

  if (data.items) {
    data.items.forEach((item, index) => {
      const isMetal = item.itemType?.toUpperCase() === 'METAL' || ['GOLD', 'SILVER', 'PLATINUM'].includes((item.metalType || '').toUpperCase())
      if (isMetal && (!item.purity || !item.purity.trim() || item.purity.trim().toUpperCase() === 'N/A')) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Purity is required for precious metal materials.',
          path: ['items', index, 'purity'],
        })
      }
    })
  }
})

export const UpdateBomSchema = z.object({
  name: z.string().min(1).max(200).optional(),
  description: z.string().optional(),
  productId: z.string().optional(),
  version: z.number().int().positive().optional(),
  isActive: z.boolean().optional(),
  targetQuantity: z.number().positive().optional(),
  targetUnit: z.string().optional(),
  estimatedMetalWeight: z.number().nonnegative().optional(),
  estimatedStoneWeight: z.number().nonnegative().optional(),
  estimatedLabourCost: z.number().nonnegative().optional(),
  estimatedOtherCost: z.number().nonnegative().optional(),
  notes: z.string().optional(),
  items: z.array(BomItemSchema).optional(),
}).superRefine((data, ctx) => {
  const unit = (data.targetUnit || 'PIECE').toUpperCase()
  if (['PIECE', 'PCS', 'PIECES', 'NOS', 'ITEM'].includes(unit)) {
    if (data.targetQuantity !== undefined && (!Number.isInteger(data.targetQuantity) || data.targetQuantity < 1)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'When Target Unit is PIECE, Target Quantity must be a positive whole integer (minimum 1). Fractional quantities such as 0.003 or 1.5 are not permitted.',
        path: ['targetQuantity'],
      })
    }
  }

  if (data.productId && data.items) {
    data.items.forEach((item, index) => {
      if (item.productId && item.productId === data.productId) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'A finished jewellery product cannot be selected as its own raw material.',
          path: ['items', index, 'productId'],
        })
      }
    })
  }

  if (data.items) {
    data.items.forEach((item, index) => {
      const isMetal = item.itemType?.toUpperCase() === 'METAL' || ['GOLD', 'SILVER', 'PLATINUM'].includes((item.metalType || '').toUpperCase())
      if (isMetal && (!item.purity || !item.purity.trim() || item.purity.trim().toUpperCase() === 'N/A')) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Purity is required for precious metal materials.',
          path: ['items', index, 'purity'],
        })
      }
    })
  }
})

export const ManufacturingOrderMaterialSchema = z.object({
  itemType: z.string().min(1),
  productId: z.string().optional(),
  inventoryItemId: z.string().optional(),
  description: z.string().optional(),
  purity: z.string().optional(),
  unit: z.string().optional(),
  plannedQuantity: z.number().nonnegative().optional(),
  plannedWeight: z.number().positive(),
  unitCost: z.number().nonnegative().optional(),
})

export const ManufacturingOrderReferenceSchema = z.object({
  id: z.string().optional(),
  fileName: z.string().min(1),
  fileUrl: z.string().min(1),
  fileType: z.enum(['IMAGE', 'VIDEO']),
  mimeType: z.string().optional(),
  fileSize: z.number().nonnegative().optional(),
  uploadedAt: z.string().optional(),
})

export const CreateManufacturingOrderSchema = z.object({
  orderNumber: z.string().optional(),
  orderType: z.enum(['STOCK', 'CUSTOMER_ORDER']).optional(),
  customerId: z.string().optional().nullable(),
  salesOrderId: z.string().optional().nullable(),
  salesOrderItemId: z.string().optional().nullable(),
  bomId: z.string().optional(),
  productId: z.string().optional(),
  designId: z.string().optional(),
  cadModelId: z.string().optional(),
  sourceWarehouseId: z.string().optional(),
  sourceWarehouseIds: z.array(z.string()).optional(),
  targetWarehouseId: z.string().optional(),
  quantity: z.number().positive(),
  targetWeight: z.number().positive(),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'URGENT']).optional(),
  plannedStartDate: z.string().optional(),
  plannedEndDate: z.string().optional(),
  notes: z.string().optional(),
  materials: z.array(ManufacturingOrderMaterialSchema).optional(),
  employeeId: z.string().optional(),
  karigarId: z.string().optional(),
  labourRate: z.number({ message: 'Initial labour rate per piece is required.' })
    .min(0, 'Initial labour rate cannot be negative')
    .finite('Initial labour rate must be a valid finite number'),
  designDescription: z.string().optional(),
  customerRequirements: z.string().optional(),
  specialDesignInstructions: z.string().optional(),
  referenceNotes: z.string().optional(),
  references: z.array(ManufacturingOrderReferenceSchema).optional(),
})

export const UpdateManufacturingOrderSchema = z.object({
  orderType: z.enum(['STOCK', 'CUSTOMER_ORDER']).optional(),
  customerId: z.string().optional().nullable(),
  salesOrderId: z.string().optional().nullable(),
  salesOrderItemId: z.string().optional().nullable(),
  bomId: z.string().optional(),
  productId: z.string().optional(),
  designId: z.string().optional(),
  cadModelId: z.string().optional(),
  sourceWarehouseId: z.string().optional(),
  sourceWarehouseIds: z.array(z.string()).optional(),
  targetWarehouseId: z.string().optional(),
  quantity: z.number().positive().optional(),
  targetWeight: z.number().positive().optional(),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'URGENT']).optional(),
  plannedStartDate: z.string().optional(),
  plannedEndDate: z.string().optional(),
  notes: z.string().optional(),
  labourRate: z.number().min(0, 'Initial labour rate cannot be negative').finite('Initial labour rate must be a valid finite number').optional(),
  designDescription: z.string().optional(),
  customerRequirements: z.string().optional(),
  specialDesignInstructions: z.string().optional(),
  referenceNotes: z.string().optional(),
  references: z.array(ManufacturingOrderReferenceSchema).optional(),
})

const MaterialMovementSchema = z.object({
  idempotencyKey: z.string().uuid(),
  manufacturingOrderId: z.string().optional(),
  issueMovementId: z.string().optional(),
  issueTransactionId: z.string().optional(),
  orderMaterialId: z.string().optional(),
  jobCardId: z.string().optional(),
  karigarId: z.string().optional(),
  inventoryItemId: z.string().optional(),
  productId: z.string().optional(),
  warehouseId: z.string().min(1),
  locationId: z.string().optional(),
  quantity: z.number().positive(),
  grossWeight: z.number().positive(),
  netWeight: z.number().positive().optional(),
  fineWeight: z.number().positive().optional(),
  unitCost: z.number().nonnegative().optional(),
  notes: z.string().optional(),
}).superRefine((data, ctx) => {
  if (!data.inventoryItemId && !data.productId) {
    ctx.addIssue({
      code: 'custom',
      path: ['inventoryItemId'],
      message: 'An inventory item or product is required to update stock',
    })
  }
  const netWeight = data.netWeight ?? data.grossWeight
  const fineWeight = data.fineWeight ?? netWeight
  if (netWeight > data.grossWeight) {
    ctx.addIssue({ code: 'custom', path: ['netWeight'], message: 'Net weight cannot exceed gross weight' })
  }
  if (fineWeight > netWeight) {
    ctx.addIssue({ code: 'custom', path: ['fineWeight'], message: 'Fine weight cannot exceed net weight' })
  }
})

export const IssueMaterialSchema = MaterialMovementSchema
export const ReturnMaterialSchema = MaterialMovementSchema.refine(
  data => Boolean(data.orderMaterialId || data.jobCardId || data.issueMovementId || data.issueTransactionId),
  { message: 'A production order material, job card, or original issue reference is required to validate a material return' }
)

export const CreateJobCardSchema = z.object({
  jobCardNumber: z.string().optional(),
  manufacturingOrderId: z.string().optional(),
  productId: z.string().optional(),
  designId: z.string().optional(),
  cadModelId: z.string().optional(),
  customerId: z.string().optional().nullable(),
  salesOrderId: z.string().optional().nullable(),
  departmentId: z.string().optional(),
  employeeId: z.string().optional(),
  karigarId: z.string().optional(),
  operation: z.string().min(1),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'URGENT']).optional(),
  sequence: z.number().int().positive().optional(),
  plannedQuantity: z.number().positive(),
  labourRate: z.number().nonnegative().optional(),
  labourRateType: z.enum(['PER_PIECE', 'PER_GRAM', 'FIXED']).optional(),
  notes: z.string().optional(),
})

export const UpdateJobCardSchema = z.object({
  customerId: z.string().optional().nullable(),
  salesOrderId: z.string().optional().nullable(),
  departmentId: z.string().optional(),
  employeeId: z.string().optional(),
  karigarId: z.string().optional(),
  operation: z.string().optional(),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'URGENT']).optional(),
  sequence: z.number().int().positive().optional(),
  plannedQuantity: z.number().positive().optional(),
  completedQuantity: z.number().nonnegative().optional(),
  issuedWeight: z.number().nonnegative().optional(),
  returnedWeight: z.number().nonnegative().optional(),
  lossWeight: z.number().nonnegative().optional(),
  labourRate: z.number().nonnegative().optional(),
  labourRateType: z.enum(['PER_PIECE', 'PER_GRAM', 'FIXED']).optional(),
  labourCost: z.number().nonnegative().optional(),
  status: z.enum(['DRAFT', 'PENDING', 'ASSIGNED', 'IN_PROGRESS', 'PARTIALLY_COMPLETED', 'COMPLETED', 'REJECTED', 'CANCELLED']).optional(),
  notes: z.string().optional(),
})

export const CompleteJobCardSchema = z.object({
  completedQuantity: z.number().positive('Completed quantity must be greater than 0'),
  lossWeight: z.number().nonnegative().optional(),
  returnedWeight: z.number().nonnegative().optional(),
  notes: z.string().optional(),
})

export const AssignJobCardSchema = z.object({
  employeeId: z.string().optional(),
  karigarId: z.string().optional(),
  notes: z.string().optional(),
}).refine(data => Boolean(data.employeeId || data.karigarId), 'Employee or Karigar ID is required')

export const CreateWorkOrderSchema = z.object({
  workOrderNumber: z.string().optional(),
  manufacturingOrderId: z.string().min(1),
  jobCardId: z.string().optional(),
  employeeId: z.string().optional(),
  operation: z.string().optional(),
  targetWeight: z.number().nonnegative().optional(),
  startDate: z.string().optional(),
  endDate: z.string().optional(),
  instructions: z.string().optional(),
})

export const UpdateWorkOrderSchema = z.object({
  status: z.enum(['DRAFT', 'RELEASED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED']).optional(),
  operation: z.string().optional(),
  targetWeight: z.number().nonnegative().optional(),
  completedWeight: z.number().nonnegative().optional(),
  startDate: z.string().optional(),
  endDate: z.string().optional(),
  instructions: z.string().optional(),
})

export const CreateProductionOutputSchema = z.object({
  idempotencyKey: z.string().uuid(),
  manufacturingOrderId: z.string().min(1),
  jobCardId: z.string().min(1).optional(),
  productId: z.string().min(1),
  designId: z.string().optional(),
  cadModelId: z.string().optional(),
  warehouseId: z.string().min(1),
  locationId: z.string().optional(),
  quantity: z.number().positive(),
  unit: z.string().optional(),
  grossWeight: z.number().positive(),
  netWeight: z.number().positive(),
  fineWeight: z.number().positive().optional(),
  stoneWeight: z.number().nonnegative().optional(),
  allocatedMaterialCost: z.number().nonnegative().optional(),
  allocatedLabourCost: z.number().nonnegative().optional(),
  allocatedOtherCost: z.number().nonnegative().optional(),
  barcode: z.string().optional(),
  certificateNumber: z.string().optional(),
  notes: z.string().optional(),
  qcStatus: z.enum(['PENDING', 'APPROVED', 'REJECTED', 'REWORK_REQUIRED']).optional(),
}).superRefine((data, ctx) => {
  if (data.netWeight > data.grossWeight) {
    ctx.addIssue({ code: 'custom', path: ['netWeight'], message: 'Net weight cannot exceed gross weight' })
  }
  if ((data.fineWeight ?? data.netWeight) > data.netWeight) {
    ctx.addIssue({ code: 'custom', path: ['fineWeight'], message: 'Fine weight cannot exceed net weight' })
  }
  if ((data.stoneWeight ?? 0) > data.grossWeight) {
    ctx.addIssue({ code: 'custom', path: ['stoneWeight'], message: 'Stone weight cannot exceed gross weight' })
  }
})

export const WastageDispositionStatusSchema = z.enum(['HELD', 'REFINED', 'SENT_FOR_MELTING', 'DISCARDED'])

export const UpdateProductionOutputQcSchema = z.object({
  qcStatus: z.enum(['PENDING', 'APPROVED', 'REJECTED', 'REWORK_REQUIRED']),
})

export const UpdateWastageDispositionSchema = z.object({
  dispositionStatus: WastageDispositionStatusSchema,
})

export const CreateWastageRecoverySchema = z.object({
  idempotencyKey: z.string().uuid(),
  manufacturingOrderId: z.string().min(1),
  productId: z.string().min(1),
  designId: z.string().optional(),
  cadModelId: z.string().optional(),
  warehouseId: z.string().min(1),
  itemType: z.string().min(1),
  metalType: z.string().optional(),
  purity: z.string().optional(),
  grossWeight: z.number().positive(),
  netWeight: z.number().positive(),
  fineWeight: z.number().positive().optional(),
  expectedRecoveryWeight: z.number().nonnegative().optional(),
  actualRecoveryWeight: z.number().positive(),
  estimatedValue: z.number().nonnegative().optional(),
  notes: z.string().optional(),
}).superRefine((data, ctx) => {
  if (data.netWeight > data.grossWeight) {
    ctx.addIssue({ code: 'custom', path: ['netWeight'], message: 'Net weight cannot exceed gross weight' })
  }
  if ((data.fineWeight ?? data.netWeight) > data.netWeight) {
    ctx.addIssue({ code: 'custom', path: ['fineWeight'], message: 'Fine weight cannot exceed net weight' })
  }
  if ((data.actualRecoveryWeight ?? 0) > data.grossWeight) {
    ctx.addIssue({ code: 'custom', path: ['actualRecoveryWeight'], message: 'Recovered weight cannot exceed recorded wastage' })
  }
  if ((data.expectedRecoveryWeight ?? 0) > data.grossWeight) {
    ctx.addIssue({ code: 'custom', path: ['expectedRecoveryWeight'], message: 'Expected recovery cannot exceed recorded wastage' })
  }
})

export const CreateOrderFromSalesOrderSchema = z.object({
  salesOrderItemId: z.string().min(1, 'Sales Order Item ID is required'),
  bomId: z.string().min(1, 'BOM selection is required'),
  designId: z.string().optional(),
  cadModelId: z.string().optional(),
  quantity: z.number().positive('Quantity must be greater than 0'),
  targetWeight: z.number().positive().optional(),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'URGENT']).optional().default('HIGH'),
  plannedStartDate: z.string().optional(),
  plannedEndDate: z.string().optional(),
  sourceWarehouseId: z.string().optional(),
  targetWarehouseId: z.string().optional(),
  notes: z.string().optional(),
  customerRequirements: z.string().optional(),
  specialDesignInstructions: z.string().optional(),
  referenceNotes: z.string().optional(),
  references: z.array(ManufacturingOrderReferenceSchema).optional(),
})

