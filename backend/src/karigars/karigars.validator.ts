import { z } from 'zod'

const idempotencyKey = z.string().uuid()

export const karigarListQuerySchema = z.object({
  search: z.string().trim().optional(),
  status: z.enum(['ACTIVE', 'INACTIVE', 'CONTRACT_EXPIRED', 'BLOCKED', 'TERMINATED', 'ON_LEAVE']).optional(),
  artisanType: z.enum(['CONTRACT_WORKER', 'EXTERNAL_ARTISAN', 'PERMANENT_EMPLOYEE']).optional(),
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
})

export const assignEmployeeKarigarSchema = z.object({
  specialization: z.string().trim().min(1).max(120).default('Jewellery Artisan'),
  notes: z.string().trim().max(1000).optional(),
})

export const candidateListQuerySchema = z.object({
  search: z.string().trim().optional(),
})

export const karigarListHttpSchema = z.object({ query: karigarListQuerySchema })
export const ledgerListHttpSchema = z.object({
  query: z.object({
    karigarId: z.string().optional(),
    productId: z.string().optional(),
    search: z.string().trim().optional(),
    page: z.coerce.number().int().positive().default(1),
    limit: z.coerce.number().int().min(1).max(100).default(25),
  }),
})
export const settlementListHttpSchema = z.object({
  query: z.object({
    karigarId: z.string().optional(),
    settlementCategory: z.enum(['EXTERNAL_ARTISAN', 'CONTRACT_WORKER', 'ALL']).optional(),
    from: z.coerce.date().optional(),
    to: z.coerce.date().optional(),
    page: z.coerce.number().int().positive().default(1),
    limit: z.coerce.number().int().min(1).max(100).default(25),
  }),
})

export const createKarigarSchema = z.object({
  artisanType: z.enum(['CONTRACT_WORKER', 'EXTERNAL_ARTISAN']).default('CONTRACT_WORKER'),
  code: z.string().trim().min(1).max(32).optional(),
  name: z.string().trim().min(1).max(160),
  workshopName: z.string().trim().max(160).optional(),
  phone: z.string().trim().regex(/^\+?[0-9 ()-]{8,20}$/),
  address: z.string().trim().max(1000).optional(),
  specialization: z.string().trim().min(1).max(100),
  contractStartDate: z.coerce.date().nullable().optional(),
  contractEndDate: z.coerce.date().nullable().optional(),
  paymentType: z.enum(['DAILY', 'WEEKLY', 'MONTHLY', 'PER_JOB', 'PER_PIECE', 'LABOUR_RATE']).optional(),
  labourRate: z.number().nonnegative(),
  labourRateType: z.enum(['PER_PIECE', 'PER_GRAM', 'FIXED']).default('PER_PIECE'),
  status: z.enum(['ACTIVE', 'INACTIVE', 'CONTRACT_EXPIRED', 'BLOCKED']).optional(),
  paymentDetails: z.object({
    accountHolder: z.string().trim().max(160).optional(),
    bankName: z.string().trim().max(160).optional(),
    accountNumber: z.string().trim().max(64).optional(),
    ifsc: z.string().trim().max(20).optional(),
    upiId: z.string().trim().max(100).optional(),
  }).optional(),
  notes: z.string().trim().max(2000).optional(),
  employeeId: z.string().nullable().optional(),
})

export const updateKarigarSchema = createKarigarSchema.partial().extend({
  status: z.enum(['ACTIVE', 'INACTIVE', 'CONTRACT_EXPIRED', 'BLOCKED']).optional(),
})

export const karigarStatusSchema = z.object({
  status: z.enum(['ACTIVE', 'INACTIVE', 'CONTRACT_EXPIRED', 'BLOCKED']),
})

export const materialIssueSchema = z.object({
  idempotencyKey,
  karigarId: z.string().min(1),
  inventoryItemId: z.string().optional(),
  productId: z.string().min(1),
  warehouseId: z.string().min(1),
  locationId: z.string().optional(),
  quantity: z.number().positive(),
  unit: z.string().trim().min(1).max(20),
  grossWeight: z.number().nonnegative(),
  netWeight: z.number().nonnegative(),
  fineWeight: z.number().nonnegative(),
  jobCardId: z.string().optional(),
  manufacturingOrderId: z.string().optional(),
  reference: z.string().trim().max(120).optional(),
  notes: z.string().trim().max(1000).optional(),
})

export const materialReturnSchema = materialIssueSchema.extend({
  issueMovementId: z.string().min(1),
  recoverableScrapFineWeight: z.number().nonnegative().default(0),
}).omit({ warehouseId: true, locationId: true, productId: true, karigarId: true })

export const settlementSchema = z.object({
  idempotencyKey,
  karigarId: z.string().min(1),
  settlementDate: z.coerce.date(),
  settlementCategory: z.enum(['EXTERNAL_ARTISAN', 'CONTRACT_WORKER']).optional().default('EXTERNAL_ARTISAN'),
  productionOutputIds: z.array(z.string().min(1)).optional().default([]),
  jobCardIds: z.array(z.string().min(1)).optional().default([]),
  makingCharges: z.number().nonnegative().optional().default(0),
  qualityDeduction: z.number().nonnegative().optional().default(0),
  wastageDeduction: z.number().nonnegative().optional().default(0),
  contractAmount: z.number().nonnegative().optional(),
  completionPercentage: z.number().min(0).max(100).optional(),
  milestones: z.array(z.object({
    name: z.string(),
    amount: z.number().nonnegative(),
    completed: z.boolean().default(true),
  })).optional(),
  advanceDeduction: z.number().nonnegative().default(0),
  recoveryDeduction: z.number().nonnegative().default(0),
  notes: z.string().trim().max(1000).optional(),
})

export const settlementPaymentSchema = z.object({
  idempotencyKey,
  paymentDate: z.coerce.date(),
  paymentMode: z.enum(['CASH', 'BANK_TRANSFER', 'CHEQUE', 'UPI', 'OTHER']),
  amount: z.number().positive(),
  reference: z.string().trim().max(120).optional(),
  notes: z.string().trim().max(1000).optional(),
})

export const wastageLimitSchema = z.object({
  karigarId: z.string().nullable().optional(),
  workerType: z.enum(['CONTRACT_WORKER', 'EXTERNAL_ARTISAN', 'PERMANENT_EMPLOYEE']).nullable().optional(),
  materialType: z.string().trim().max(40).nullable().optional(),
  purity: z.string().trim().max(40).nullable().optional(),
  workType: z.string().trim().max(80).nullable().optional(),
  allowedPercent: z.number().min(0).max(100),
  allowedWeight: z.number().nonnegative().nullable().optional(),
  effectiveDate: z.coerce.date().optional(),
  status: z.enum(['ACTIVE', 'INACTIVE']).optional(),
  remarks: z.string().trim().max(1000).nullable().optional(),
  isActive: z.boolean().optional(),
})

export const wastageRecordSchema = z.object({
  idempotencyKey,
  issueMovementId: z.string().min(1),
  reason: z.string().trim().min(1).max(1000),
})

export const wastageApprovalSchema = z.object({
  approvalStatus: z.enum(['APPROVED', 'REJECTED']),
  reason: z.string().trim().min(1).max(1000),
})

export const wastageRecoverySchema = z.object({
  idempotencyKey,
  quantity: z.number().positive(),
  unit: z.string().trim().min(1).max(20),
  grossWeight: z.number().nonnegative(),
  netWeight: z.number().nonnegative(),
  fineWeight: z.number().positive(),
  reason: z.string().trim().min(1).max(1000),
})
