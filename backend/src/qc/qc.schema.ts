import { z } from 'zod'

// HUID is a 6-character alphanumeric string defined by the Bureau of Indian Standards (BIS)
export const huidRegex = /^[A-Z0-9]{6}$/i

export const createHallmarkLogSchema = z.object({
  huid: z
    .string()
    .trim()
    .toUpperCase()
    .regex(huidRegex, { message: 'HUID must be exactly 6 alphanumeric characters (e.g. AB12CD).' })
    .optional()
    .or(z.literal('')),
  tagId: z.string().optional().nullable(),
  tagNumber: z.string().trim().optional().nullable(),
  itemName: z.string().trim().min(2, 'Item name is required.').optional(),
  category: z.string().trim().default('JEWELLERY'),
  metal: z.string().trim().default('GOLD'),
  purity: z.string().trim().min(1, 'Purity specification is required (e.g. 22K 916).').optional(),
  grossWeight: z.coerce.number().positive('Gross weight must be greater than zero.').optional(),
  netWeight: z.coerce.number().positive('Net weight must be greater than zero.').optional(),
  ahcCenter: z.string().trim().min(2, 'Assaying and Hallmarking Centre (AHC) name is required.'),
  ahcRegistrationNumber: z.string().optional().nullable(),
  batchNumber: z.string().optional().nullable(),
  customerRef: z.string().optional().nullable(),
  supplierRef: z.string().optional().nullable(),
  submissionDate: z.string().optional(),
  hallmarkDate: z.string().optional().nullable(),
  status: z.enum(['PENDING', 'SUBMITTED', 'HALLMARKED', 'REJECTED']).default('PENDING'),
  rejectionReason: z.string().optional().nullable(),
  certificateNumber: z.string().optional().nullable(),
  certificateUrl: z.string().optional().nullable(),
  notes: z.string().optional().nullable(),
  branchId: z.string().optional().nullable(),
})

export const updateHallmarkLogSchema = createHallmarkLogSchema.partial().extend({
  status: z.enum(['PENDING', 'SUBMITTED', 'HALLMARKED', 'REJECTED']).optional(),
})

export const createPurityAssaySchema = z.object({
  itemType: z.enum([
    'FINISHED_JEWELLERY',
    'BULLION_BAR',
    'GRAIN_RAW',
    'OLD_GOLD',
    'SCRAP_MELT',
    'REPAIR_JOB',
  ]),
  itemRef: z.string().optional().nullable(),
  description: z.string().trim().min(2, 'Item description is required.'),
  metal: z.string().trim().default('GOLD'),
  expectedPurity: z.coerce.number().min(1).max(100, 'Expected purity must be between 1% and 100%.'),
  testedPurity: z.coerce.number().min(1).max(100, 'Tested purity must be between 1% and 100%.'),
  grossWeight: z.coerce.number().positive('Gross weight must be greater than zero.'),
  netWeight: z.coerce.number().positive('Net weight must be greater than zero.'),
  assayerName: z.string().trim().min(2, 'Assayer / inspector name is required.'),
  testingMethod: z.enum([
    'XRF_SPECTROMETRY',
    'FIRE_ASSAY',
    'ACID_TOUCHSTONE',
    'ULTRASONIC',
    'SPECIFIC_GRAVITY',
  ]),
  testDate: z.string().optional(),
  result: z.enum(['PASS', 'FAIL', 'RECHECK']).default('PASS'),
  rejectionReason: z.string().optional().nullable(),
  certificateNumber: z.string().optional().nullable(),
  certificateUrl: z.string().optional().nullable(),
  reAssayedFromId: z.string().optional().nullable(),
  notes: z.string().optional().nullable(),
  branchId: z.string().optional().nullable(),
})

export const updatePurityAssaySchema = createPurityAssaySchema.partial()

export const createWeighingScaleSchema = z.object({
  scaleNumber: z.string().trim().min(2, 'Scale ID/Number is required (e.g. SCL-01).'),
  makeModel: z.string().trim().min(2, 'Make / Model is required (e.g. Mettler Toledo ME204).'),
  serialNumber: z.string().trim().min(2, 'Serial number is required.'),
  scaleType: z.enum(['PRECISION_CARAT', 'ANALYTICAL_MICRO', 'BENCH_BULLION', 'INDUSTRIAL']).default('PRECISION_CARAT'),
  maxCapacity: z.coerce.number().positive('Max capacity must be greater than zero.'),
  readability: z.coerce.number().positive('Readability / precision must be greater than zero.'),
  location: z.string().trim().min(2, 'Location is required (e.g. Vault, Counter 1, QC Lab).'),
  status: z.enum(['ACTIVE', 'IN_MAINTENANCE', 'RETIRED', 'OVERDUE']).default('ACTIVE'),
  calibrationIntervalDays: z.coerce.number().int().min(1).default(30),
  branchId: z.string().optional().nullable(),
})

export const updateWeighingScaleSchema = createWeighingScaleSchema.partial()

export const createScaleCalibrationSchema = z.object({
  scaleId: z.string().min(1, 'Weighing scale selection is required.'),
  calibrationDate: z.string().optional(),
  inspectorName: z.string().trim().min(2, 'Inspector / technician name is required.'),
  certificateNumber: z.string().optional().nullable(),
  standardWeight: z.coerce.number().positive('Standard reference mass must be greater than zero.'),
  observedWeight: z.coerce.number().positive('Observed mass must be greater than zero.'),
  tolerance: z.coerce.number().positive('Tolerance limit must be greater than zero.'),
  result: z.enum(['PASS', 'FAIL']).optional(),
  notes: z.string().optional().nullable(),
  branchId: z.string().optional().nullable(),
})
