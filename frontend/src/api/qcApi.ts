import { apiClient } from './apiClient'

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

export interface HallmarkLog {
  id: string
  companyId?: string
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
  createdAt?: string
  updatedAt?: string
}

export interface PurityAssay {
  id: string
  companyId?: string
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
  createdAt?: string
  updatedAt?: string
}

export interface WeighingScale {
  id: string
  companyId?: string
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
  calibrations?: ScaleCalibration[]
  createdAt?: string
  updatedAt?: string
}

export interface ScaleCalibration {
  id: string
  companyId?: string
  branchId?: string | null
  scaleId: string
  scaleNumber?: string
  scaleMakeModel?: string
  scaleLocation?: string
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
  createdAt?: string
}

export interface QcSummary {
  totalHallmarked: number
  pendingHallmarking: number
  totalAssays: number
  assayPassRate: number
  activeScales: number
  overdueCalibrations: number
}

// ─── Initial Mock Data Fallbacks ──────────────────────────────────────────────

export const MOCK_QC_SUMMARY: QcSummary = {
  totalHallmarked: 142,
  pendingHallmarking: 18,
  totalAssays: 86,
  assayPassRate: 98,
  activeScales: 7,
  overdueCalibrations: 0,
}

export const MOCK_HALLMARK_LOGS: HallmarkLog[] = [
  {
    id: 'hlm-001',
    huid: 'AB12CD',
    tagNumber: 'TAG-2026-0811',
    itemName: '22K Gold Temple Bangle Pair',
    category: 'BANGLE',
    metal: 'GOLD',
    purity: '22K (916)',
    grossWeight: 42.5,
    netWeight: 42.5,
    ahcCenter: 'National Assaying & Hallmarking Centre, Zaveri Bazaar',
    ahcRegistrationNumber: 'AHC-MH-2024-081',
    batchNumber: 'BAT-2026-H04',
    submissionDate: '2026-11-10',
    hallmarkDate: '2026-11-12',
    status: 'HALLMARKED',
    certificateNumber: 'BIS-HUID-991204',
    notes: 'Laser micro-engraved on inner shank. Verified under 10x loupe.',
  },
  {
    id: 'hlm-002',
    huid: 'H1A9B2',
    tagNumber: 'TAG-2026-0819',
    itemName: '18K Diamond Solitaire Ring 1.05ct',
    category: 'RING',
    metal: 'GOLD',
    purity: '18K (750)',
    grossWeight: 5.82,
    netWeight: 5.61,
    ahcCenter: 'Precious Metals Hallmarking Lab, Bandra',
    ahcRegistrationNumber: 'AHC-MH-2023-012',
    batchNumber: 'BAT-2026-H05',
    submissionDate: '2026-11-13',
    hallmarkDate: '2026-11-14',
    status: 'HALLMARKED',
    certificateNumber: 'BIS-HUID-882190',
    notes: 'Laser marked with BIS Triangle, 750 hallmark, and AHC logo.',
  },
  {
    id: 'hlm-003',
    huid: 'KJ8842',
    tagNumber: 'TAG-2026-0834',
    itemName: '22K Heritage Kundan Choker',
    category: 'NECKLACE',
    metal: 'GOLD',
    purity: '22K (916)',
    grossWeight: 78.4,
    netWeight: 68.2,
    ahcCenter: 'National Assaying & Hallmarking Centre, Zaveri Bazaar',
    ahcRegistrationNumber: 'AHC-MH-2024-081',
    batchNumber: 'BAT-2026-H06',
    submissionDate: '2026-11-14',
    hallmarkDate: null,
    status: 'SUBMITTED',
    notes: 'Consignment in transit to AHC for assay verification.',
  },
  {
    id: 'hlm-004',
    huid: 'XY9921',
    tagNumber: 'TAG-2026-0840',
    itemName: '24K Gold Minted Coin 10g',
    category: 'COIN',
    metal: 'GOLD',
    purity: '24K (999)',
    grossWeight: 10.0,
    netWeight: 10.0,
    ahcCenter: 'Government Mint Hallmarking Cell, Mumbai',
    ahcRegistrationNumber: 'AHC-GOV-001',
    batchNumber: 'BAT-2026-H07',
    submissionDate: '2026-11-15',
    hallmarkDate: null,
    status: 'PENDING',
    notes: 'Scheduled for dispatch in weekly bullion batch.',
  },
  {
    id: 'hlm-005',
    huid: 'RJ5510',
    tagNumber: 'TAG-2026-0798',
    itemName: '18K White Gold Stud Earrings',
    category: 'EARRINGS',
    metal: 'GOLD',
    purity: '18K (750)',
    grossWeight: 4.1,
    netWeight: 4.1,
    ahcCenter: 'Precious Metals Hallmarking Lab, Bandra',
    ahcRegistrationNumber: 'AHC-MH-2023-012',
    batchNumber: 'BAT-2026-H02',
    submissionDate: '2026-11-05',
    hallmarkDate: '2026-11-06',
    status: 'REJECTED',
    rejectionReason: 'Tested purity 73.8% fell below mandatory 18K (750.0) tolerance threshold.',
    notes: 'Sent back to casting department for metal refining.',
  },
]

export const MOCK_PURITY_ASSAYS: PurityAssay[] = [
  {
    id: 'asy-001',
    assayNumber: 'ASY-2026-0001',
    itemType: 'BULLION_BAR',
    itemRef: 'BAR-STC-9921',
    description: '24K Gold Kilobar Inward Inspection (STC Delivery)',
    metal: 'GOLD',
    expectedPurity: 99.99,
    testedPurity: 99.99,
    purityVariance: 0.0,
    grossWeight: 1000.0,
    netWeight: 1000.0,
    fineWeight: 999.9,
    assayerName: 'Dr. Ramesh Sharma (Chief Metallurgist)',
    testingMethod: 'FIRE_ASSAY',
    testDate: '2026-11-12',
    result: 'PASS',
    certificateNumber: 'NABL-MET-99120',
    notes: 'Double cupellation fire assay confirmed fineness 999.9/1000.',
  },
  {
    id: 'asy-002',
    assayNumber: 'ASY-2026-0002',
    itemType: 'FINISHED_JEWELLERY',
    itemRef: 'TAG-2026-0811',
    description: '22K Handcrafted Temple Bangle',
    metal: 'GOLD',
    expectedPurity: 91.6,
    testedPurity: 91.75,
    purityVariance: 0.15,
    grossWeight: 42.5,
    netWeight: 42.5,
    fineWeight: 38.994,
    assayerName: 'Sunil Rao',
    testingMethod: 'XRF_SPECTROMETRY',
    testDate: '2026-11-13',
    result: 'PASS',
    certificateNumber: 'XRF-2026-0412',
    notes: 'Thermo Scientific Niton XRF non-destructive multi-point scan passed.',
  },
  {
    id: 'asy-003',
    assayNumber: 'ASY-2026-0003',
    itemType: 'OLD_GOLD',
    itemRef: 'OG-2026-019',
    description: 'Customer Exchange Scrap Melt 22K/20K Assorted',
    metal: 'GOLD',
    expectedPurity: 91.6,
    testedPurity: 89.2,
    purityVariance: -2.4,
    grossWeight: 35.8,
    netWeight: 35.8,
    fineWeight: 31.934,
    assayerName: 'Sunil Rao',
    testingMethod: 'XRF_SPECTROMETRY',
    testDate: '2026-11-14',
    result: 'FAIL',
    rejectionReason: 'Purity below 22K agreement. Soldering zinc/copper alloy detected.',
    notes: 'Assayed at 21.4 Karat equivalent. Value adjusted before voucher settlement.',
  },
  {
    id: 'asy-004',
    assayNumber: 'ASY-2026-0004',
    itemType: 'GRAIN_RAW',
    itemRef: 'GRN-2026-004',
    description: '24K Casting Grain Batch from Bullion Refinery',
    metal: 'GOLD',
    expectedPurity: 99.9,
    testedPurity: 99.85,
    purityVariance: -0.05,
    grossWeight: 250.0,
    netWeight: 250.0,
    fineWeight: 249.625,
    assayerName: 'Dr. Ramesh Sharma',
    testingMethod: 'XRF_SPECTROMETRY',
    testDate: '2026-11-15',
    result: 'RECHECK',
    rejectionReason: 'Surface oxide detected on sample melt; secondary test required.',
    notes: 'Re-sampling recommended after flux cleaning.',
  },
]

export const MOCK_WEIGHING_SCALES: WeighingScale[] = [
  {
    id: 'scl-001',
    scaleNumber: 'SCL-VAULT-01',
    makeModel: 'Mettler Toledo ME204',
    serialNumber: 'MT-9948120-A',
    scaleType: 'PRECISION_CARAT',
    maxCapacity: 220.0,
    readability: 0.001,
    location: 'Main Showroom Vault',
    status: 'ACTIVE',
    lastCalibrationDate: '2026-11-01',
    nextCalibrationDueDate: '2026-12-01',
    calibrationIntervalDays: 30,
  },
  {
    id: 'scl-002',
    scaleNumber: 'SCL-COUNTER-01',
    makeModel: 'Sartorius Entris II',
    serialNumber: 'SRT-2024-884',
    scaleType: 'PRECISION_CARAT',
    maxCapacity: 500.0,
    readability: 0.001,
    location: 'Front Counter - Gold Section',
    status: 'ACTIVE',
    lastCalibrationDate: '2026-11-05',
    nextCalibrationDueDate: '2026-12-05',
    calibrationIntervalDays: 30,
  },
  {
    id: 'scl-003',
    scaleNumber: 'SCL-COUNTER-02',
    makeModel: 'Citizen CX-220',
    serialNumber: 'CTZ-99120',
    scaleType: 'PRECISION_CARAT',
    maxCapacity: 220.0,
    readability: 0.001,
    location: 'Front Counter - Diamond Section',
    status: 'ACTIVE',
    lastCalibrationDate: '2026-11-08',
    nextCalibrationDueDate: '2026-12-08',
    calibrationIntervalDays: 30,
  },
  {
    id: 'scl-004',
    scaleNumber: 'SCL-QCLAB-01',
    makeModel: 'Mettler Toledo XPE205 Micro',
    serialNumber: 'MT-XPE-0041',
    scaleType: 'ANALYTICAL_MICRO',
    maxCapacity: 220.0,
    readability: 0.0001,
    location: 'Central QC & Assay Laboratory',
    status: 'ACTIVE',
    lastCalibrationDate: '2026-11-10',
    nextCalibrationDueDate: '2026-11-25',
    calibrationIntervalDays: 15,
  },
  {
    id: 'scl-005',
    scaleNumber: 'SCL-INWARD-01',
    makeModel: 'Kern & Sohn PCB 6000',
    serialNumber: 'KERN-PCB-889',
    scaleType: 'BENCH_BULLION',
    maxCapacity: 6000.0,
    readability: 0.01,
    location: 'Inward Delivery & GRN Bay',
    status: 'ACTIVE',
    lastCalibrationDate: '2026-10-20',
    nextCalibrationDueDate: '2026-11-20',
    calibrationIntervalDays: 30,
  },
]

export const MOCK_CALIBRATIONS: ScaleCalibration[] = [
  {
    id: 'cal-001',
    scaleId: 'scl-001',
    scaleNumber: 'SCL-VAULT-01',
    scaleMakeModel: 'Mettler Toledo ME204',
    scaleLocation: 'Main Showroom Vault',
    calibrationNumber: 'CAL-2026-0001',
    calibrationDate: '2026-11-01',
    inspectorName: 'Suresh Patel (NABL Certified Metrologist)',
    certificateNumber: 'NABL-CAL-2026-1104',
    standardWeight: 50.0,
    observedWeight: 50.001,
    variance: 0.001,
    tolerance: 0.003,
    result: 'PASS',
    notes: 'Class E2 stainless steel reference weights used. Spirit level centered.',
  },
  {
    id: 'cal-002',
    scaleId: 'scl-002',
    scaleNumber: 'SCL-COUNTER-01',
    scaleMakeModel: 'Sartorius Entris II',
    scaleLocation: 'Front Counter - Gold Section',
    calibrationNumber: 'CAL-2026-0002',
    calibrationDate: '2026-11-05',
    inspectorName: 'Suresh Patel (NABL Certified Metrologist)',
    certificateNumber: 'NABL-CAL-2026-1122',
    standardWeight: 100.0,
    observedWeight: 100.002,
    variance: 0.002,
    tolerance: 0.005,
    result: 'PASS',
    notes: 'Verified linearity at 20g, 50g, 100g, 200g. Draft shield cleaned.',
  },
  {
    id: 'cal-003',
    scaleId: 'scl-004',
    scaleNumber: 'SCL-QCLAB-01',
    scaleMakeModel: 'Mettler Toledo XPE205 Micro',
    scaleLocation: 'Central QC & Assay Laboratory',
    calibrationNumber: 'CAL-2026-0003',
    calibrationDate: '2026-11-10',
    inspectorName: 'Priya Joshi (Quality Manager)',
    certificateNumber: 'INT-CAL-2026-091',
    standardWeight: 10.0,
    observedWeight: 10.0001,
    variance: 0.0001,
    tolerance: 0.0005,
    result: 'PASS',
    notes: 'Internal auto-calibration run and verified with certified Class F1 mass.',
  },
]

// ─── API Client Methods (Genuine Live Endpoints) ─────────────────────────────

export const qcApi = {
  // Summary
  async getSummary(): Promise<QcSummary> {
    return apiClient.get<QcSummary>('/qc/summary')
  },

  // Hallmarking / HUID
  async listHallmarks(params?: {
    status?: string
    search?: string
    startDate?: string
    endDate?: string
  }): Promise<{ items: HallmarkLog[]; total: number }> {
    const q = new URLSearchParams()
    if (params?.status && params.status !== 'ALL') q.set('status', params.status)
    if (params?.search) q.set('search', params.search)
    if (params?.startDate) q.set('startDate', params.startDate)
    if (params?.endDate) q.set('endDate', params.endDate)
    return apiClient.get<{ items: HallmarkLog[]; total: number }>(`/qc/hallmarking?${q.toString()}`)
  },

  async getHallmarkById(id: string): Promise<HallmarkLog | null> {
    return apiClient.get<HallmarkLog>(`/qc/hallmarking/${id}`)
  },

  async createHallmark(data: Partial<HallmarkLog>): Promise<HallmarkLog> {
    return apiClient.post<HallmarkLog>('/qc/hallmarking', data)
  },

  async updateHallmark(id: string, data: Partial<HallmarkLog>): Promise<HallmarkLog> {
    return apiClient.put<HallmarkLog>(`/qc/hallmarking/${id}`, data)
  },

  async deleteHallmark(id: string): Promise<boolean> {
    await apiClient.delete(`/qc/hallmarking/${id}`)
    return true
  },

  // Purity Assay Testing
  async listAssays(params?: {
    result?: string
    itemType?: string
    search?: string
  }): Promise<{ items: PurityAssay[]; total: number }> {
    const q = new URLSearchParams()
    if (params?.result && params.result !== 'ALL') q.set('result', params.result)
    if (params?.itemType && params.itemType !== 'ALL') q.set('itemType', params.itemType)
    if (params?.search) q.set('search', params.search)
    return apiClient.get<{ items: PurityAssay[]; total: number }>(`/qc/assay?${q.toString()}`)
  },

  async getAssayById(id: string): Promise<PurityAssay | null> {
    return apiClient.get<PurityAssay>(`/qc/assay/${id}`)
  },

  async createAssay(data: Partial<PurityAssay>): Promise<PurityAssay> {
    return apiClient.post<PurityAssay>('/qc/assay', data)
  },

  async updateAssay(id: string, data: Partial<PurityAssay>): Promise<PurityAssay> {
    return apiClient.put<PurityAssay>(`/qc/assay/${id}`, data)
  },

  async deleteAssay(id: string): Promise<boolean> {
    await apiClient.delete(`/qc/assay/${id}`)
    return true
  },

  // Scales & Calibrations
  async listScales(params?: { status?: string; search?: string }): Promise<WeighingScale[]> {
    const q = new URLSearchParams()
    if (params?.status && params.status !== 'ALL') q.set('status', params.status)
    if (params?.search) q.set('search', params.search)
    return apiClient.get<WeighingScale[]>(`/qc/scales?${q.toString()}`)
  },

  async getScaleById(id: string): Promise<WeighingScale | null> {
    return apiClient.get<WeighingScale>(`/qc/scales/${id}`)
  },

  async createScale(data: Partial<WeighingScale>): Promise<WeighingScale> {
    return apiClient.post<WeighingScale>('/qc/scales', data)
  },

  async updateScale(id: string, data: Partial<WeighingScale>): Promise<WeighingScale> {
    return apiClient.put<WeighingScale>(`/qc/scales/${id}`, data)
  },

  async deleteScale(id: string): Promise<boolean> {
    await apiClient.delete(`/qc/scales/${id}`)
    return true
  },

  async listCalibrations(params?: { scaleId?: string; result?: string }): Promise<ScaleCalibration[]> {
    const q = new URLSearchParams()
    if (params?.scaleId) q.set('scaleId', params.scaleId)
    if (params?.result && params.result !== 'ALL') q.set('result', params.result)
    return apiClient.get<ScaleCalibration[]>(`/qc/calibrations?${q.toString()}`)
  },

  async recordCalibration(data: Partial<ScaleCalibration>): Promise<ScaleCalibration> {
    return apiClient.post<ScaleCalibration>('/qc/calibrations', data)
  },

  async deleteCalibration(id: string): Promise<boolean> {
    await apiClient.delete(`/qc/calibrations/${id}`)
    return true
  },
}
