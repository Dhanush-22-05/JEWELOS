export type HallmarkStatus = 'PENDING' | 'SUBMITTED' | 'HALLMARKED' | 'REJECTED'
export type AssayResult = 'PASS' | 'FAIL' | 'RECHECK'
export type AssayItemType =
  | 'FINISHED_JEWELLERY'
  | 'BULLION_BAR'
  | 'GRAIN_RAW'
  | 'OLD_GOLD'
  | 'SCRAP_MELT'
  | 'REPAIR_JOB'

export type AssayTestingMethod =
  | 'XRF_SPECTROMETRY'
  | 'FIRE_ASSAY'
  | 'ACID_TOUCHSTONE'
  | 'ULTRASONIC'
  | 'SPECIFIC_GRAVITY'

export type ScaleType = 'PRECISION_CARAT' | 'ANALYTICAL_MICRO' | 'BENCH_BULLION' | 'INDUSTRIAL'
export type ScaleStatus = 'ACTIVE' | 'IN_MAINTENANCE' | 'RETIRED' | 'OVERDUE'
export type CalibrationResult = 'PASS' | 'FAIL'

export interface HallmarkLogDto {
  id: string
  companyId: string
  branchId?: string | null
  huid: string
  tagId?: string | null
  tagNumber?: string | null
  itemName: string
  category: string
  metal: string
  purity: string
  grossWeight: number
  netWeight: number
  ahcCenter: string
  ahcRegistrationNumber?: string | null
  batchNumber?: string | null
  customerRef?: string | null
  supplierRef?: string | null
  submissionDate: string
  hallmarkDate?: string | null
  status: HallmarkStatus
  rejectionReason?: string | null
  certificateNumber?: string | null
  certificateUrl?: string | null
  notes?: string | null
  createdById?: string | null
  createdAt: string
  updatedAt: string
}

export interface PurityAssayDto {
  id: string
  companyId: string
  branchId?: string | null
  assayNumber: string
  itemType: AssayItemType
  itemRef?: string | null
  description: string
  metal: string
  expectedPurity: number
  testedPurity: number
  purityVariance: number
  grossWeight: number
  netWeight: number
  fineWeight: number
  assayerName: string
  testingMethod: AssayTestingMethod
  testDate: string
  result: AssayResult
  rejectionReason?: string | null
  certificateNumber?: string | null
  certificateUrl?: string | null
  reAssayedFromId?: string | null
  notes?: string | null
  createdById?: string | null
  createdAt: string
  updatedAt: string
}

export interface WeighingScaleDto {
  id: string
  companyId: string
  branchId?: string | null
  scaleNumber: string
  makeModel: string
  serialNumber: string
  scaleType: ScaleType
  maxCapacity: number
  readability: number
  location: string
  status: ScaleStatus
  lastCalibrationDate?: string | null
  nextCalibrationDueDate?: string | null
  calibrationIntervalDays: number
  createdAt: string
  updatedAt: string
}

export interface ScaleCalibrationDto {
  id: string
  companyId: string
  branchId?: string | null
  scaleId: string
  scaleNumber?: string
  scaleMakeModel?: string
  calibrationNumber: string
  calibrationDate: string
  inspectorName: string
  certificateNumber?: string | null
  standardWeight: number
  observedWeight: number
  variance: number
  tolerance: number
  result: CalibrationResult
  notes?: string | null
  createdAt: string
}

export interface QcSummaryDto {
  totalHallmarked: number
  pendingHallmarking: number
  totalAssays: number
  assayPassRate: number
  activeScales: number
  overdueCalibrations: number
}
