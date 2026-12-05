import { apiClient } from './apiClient'

type Numeric = number | string
interface ApiResponse<T> { success: boolean; data: T; message?: string }
export interface PageResult<T> { items: T[]; meta: { page: number; limit: number; total: number; totalPages: number } }

export type KarigarStatus = 'ACTIVE' | 'INACTIVE' | 'CONTRACT_EXPIRED' | 'BLOCKED'
export type ArtisanType = 'CONTRACT_WORKER' | 'EXTERNAL_ARTISAN' | 'PERMANENT_EMPLOYEE'
export type PaymentType = 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'PER_JOB' | 'PER_PIECE' | 'LABOUR_RATE'

export interface EmployeeCandidate {
  id: string
  name: string
  phone: string
  email: string | null
  status: string
  employmentType: string
  department?: { id: string; name: string } | null
  designation?: { id: string; name: string } | null
}

export interface KarigarItem {
  id: string
  code: string
  name: string
  artisanType: ArtisanType
  workshopName?: string | null
  specialization: string
  category: string
  phone: string
  mobile: string
  address: string | null
  contractStartDate?: string | null
  contractEndDate?: string | null
  paymentType?: PaymentType | null
  labourRate: Numeric
  labourRateType: string
  status: KarigarStatus
  notes: string | null
  joinedDate: string
  activeJobs: number
  materialBalance: Numeric
  fineBalance: Numeric
  labourOwed: Numeric
  employeeId?: string | null
  manufacturingAssignment?: string | null
  departmentName?: string | null
  payrollReference?: string | null
}

export interface KarigarProfile extends KarigarItem {
  jobCards: JobCard[]
  materialMoves: MaterialMovement[]
  settlements: Settlement[]
  wastageLimits: WastageLimit[]
  wastageRecords: WastageRecord[]
  repairs?: any[]
  repairOrders?: any[]
}

export interface JobCard {
  id: string
  jobCardNumber: string
  operation: string
  status: string
  plannedQuantity: Numeric
  completedQuantity: Numeric
  labourRate: Numeric
  labourRateType: string
  labourCost: Numeric
  manufacturingOrder?: { orderNumber: string; product?: { name: string } | null }
  karigar?: KarigarItem | null
  productionOutputs?: { id: string; outputNumber: string; qcStatus: string; quantity: Numeric; grossWeight: Numeric }[]
}

export interface MaterialMovement {
  id: string
  transactionNumber: string
  movementType: 'ISSUE' | 'RETURN' | 'LOSS'
  createdAt: string
  quantity: Numeric
  unit: string
  grossWeight: Numeric
  netWeight: Numeric
  fineWeight: Numeric
  unitCost: Numeric
  totalCost: Numeric
  reference: string | null
  notes: string | null
  karigar: KarigarItem
  product: { id: string; name: string; sku: string; productType: string; metalType: string | null; purity: string | null; unit: string | null }
  warehouse: { id: string; name: string }
  issueMovement?: { id: string; transactionNumber: string } | null
  jobCardId?: string | null
  jobCard?: { id: string; jobCardNumber: string; operation: string } | null
  manufacturingOrderId?: string | null
  manufacturingOrder?: { id: string; orderNumber: string } | null
  inventoryItem?: { id: string; itemCode?: string; purity?: string } | null
}

export interface StockLookup {
  inventoryItemId?: string
  productId: string
  product: { id: string; name: string; sku: string; productType: string; metalType: string | null; purity: string | null; unit: string | null; costPrice: Numeric }
  warehouseId: string
  warehouse: { id: string; name: string }
  locationId: string | null
  location?: { id: string; bin: string } | null
  quantityAvailable: Numeric
  grossWeightAvailable: Numeric
  netWeightAvailable: Numeric
  fineWeightAvailable: Numeric
}

export interface Lookups {
  stock: StockLookup[]
  warehouses: { id: string; name: string }[]
  jobCards: JobCard[]
}

export interface EligibleJobCard {
  id: string
  jobCardNumber: string
  operation: string
  status: string
  productName: string
  orderNumber: string
  plannedQuantity: number
  completedQuantity: number
  eligibleQuantity: number
  eligibleWeight: number
  eligibleGrossWeight?: number
  issuedWeight?: number
  returnedWeight?: number
  lossWeight?: number
  labourRate: number
  labourRateType: string
  estimatedLabour: number
  dueDate?: string | null
  createdAt?: string
  isFinished?: boolean
  isOngoing?: boolean
  unsettledOutputs?: Array<{
    id: string
    outputNumber: string
    quantity: number
    grossWeight: number
  }>
  isSettled: boolean
}

export interface Settlement {
  id: string
  settlementNumber: string
  settlementDate: string
  settlementCategory?: string
  contractAmount?: Numeric
  completionPercentage?: Numeric
  milestoneDetails?: any
  grossAmount: Numeric
  makingCharges?: Numeric
  advanceDeduction: Numeric
  recoveryDeduction: Numeric
  qualityDeduction?: Numeric
  wastageDeduction?: Numeric
  netPayable: Numeric
  status: string
  notes?: string | null
  karigar: KarigarItem
  lines: { id: string; description: string; quantity: Numeric; labourRate: Numeric; amount: Numeric; productionOutputId?: string | null; jobCardId?: string | null; milestoneName?: string | null }[]
  payments: SettlementPayment[]
}

export interface SettlementPayment {
  id: string
  paymentNumber: string
  paymentDate: string
  paymentMode: string
  amount: Numeric
  reference: string | null
}

export interface WastageLimit {
  id: string
  karigarId: string | null
  workerType: ArtisanType | null
  materialType: string | null
  purity: string | null
  workType: string | null
  allowedPercent: Numeric
  allowedWeight: Numeric | null
  isActive: boolean
  effectiveDate: string
  status: 'ACTIVE' | 'INACTIVE'
  remarks: string | null
  karigar?: KarigarItem | null
}

export interface WastageRecord {
  id: string
  expectedMaterialWeight: Numeric
  returnedMaterialWeight: Numeric
  actualLossWeight: Numeric
  allowableLossWeight: Numeric
  excessLossWeight: Numeric
  issueFineWeight: Numeric | null
  returnedFineWeight: Numeric | null
  recoverableScrapFineWeight: Numeric | null
  actualLossFineWeight: Numeric | null
  allowableLossFineWeight: Numeric | null
  excessLossFineWeight: Numeric | null
  recoveredFineWeight: Numeric
  approvalStatus: 'PENDING' | 'APPROVED' | 'REJECTED' | 'RECOVERY_REQUIRED' | 'RECOVERED'
  reason: string
  reviewReason: string | null
  recoveryReason: string | null
  createdAt: string
  karigar: KarigarItem
  jobCard?: { id: string; jobCardNumber: string; operation: string } | null
  manufacturingOrder?: { id: string; orderNumber: string } | null
  issueMovement: {
    id: string
    transactionNumber: string
    unit: string
    product: { name: string; metalType: string | null; purity: string | null }
    jobCard?: { id: string; jobCardNumber: string; operation: string } | null
    manufacturingOrder?: { id: string; orderNumber: string } | null
  }
}

export interface WastageDashboard {
  materialInCustodyFineWeight: Numeric
  actualWastageFineWeight: Numeric
  allowedWastageFineWeight: Numeric
  excessWastageFineWeight: Numeric
  pendingReviews: number
  recoveryOutstandingFineWeight: Numeric
}

export interface KarigarInput {
  artisanType?: ArtisanType
  code?: string
  name: string
  workshopName?: string
  phone: string
  address?: string
  specialization: string
  contractStartDate?: string | null
  contractEndDate?: string | null
  paymentType?: PaymentType
  labourRate: number
  labourRateType?: 'PER_PIECE' | 'PER_GRAM' | 'FIXED'
  status?: KarigarStatus
  paymentDetails?: { accountHolder?: string; bankName?: string; accountNumber?: string; ifsc?: string; upiId?: string }
  notes?: string
  employeeId?: string | null
}

function data<T>(response: ApiResponse<T>): T {
  if (!response.success) throw new Error(response.message || 'The Karigar request failed.')
  return response.data
}

export const karigarApi = {
  list: async (params: Record<string, string> = {}) =>
    data(await apiClient.get<ApiResponse<PageResult<KarigarItem>>>('/karigars', params)),
  getById: async (id: string) => data(await apiClient.get<ApiResponse<KarigarProfile>>(`/karigars/${id}`)),
  create: async (input: KarigarInput) => data(await apiClient.post<ApiResponse<KarigarItem>>('/karigars', input)),
  update: async (id: string, input: Partial<KarigarInput>) => data(await apiClient.put<ApiResponse<KarigarItem>>(`/karigars/${id}`, input)),
  setStatus: async (id: string, status: KarigarStatus) => data(await apiClient.patch<ApiResponse<KarigarItem>>(`/karigars/${id}/status`, { status })),
  lookups: async () => data(await apiClient.get<ApiResponse<Lookups>>('/karigars/lookups')),
  ledger: async (params: Record<string, string> = {}) => data(await apiClient.get<ApiResponse<PageResult<MaterialMovement>>>('/karigars/ledger', params)),
  issue: async (input: Record<string, unknown>) => data(await apiClient.post<ApiResponse<MaterialMovement>>('/karigars/materials/issue', input)),
  returnMaterial: async (input: Record<string, unknown>) => data(await apiClient.post<ApiResponse<MaterialMovement>>('/karigars/materials/return', input)),
  settlements: async (params: Record<string, string> = {}) => data(await apiClient.get<ApiResponse<PageResult<Settlement>>>('/karigars/settlements', params)),
  getEligibleJobCards: async (karigarId: string) => data(await apiClient.get<ApiResponse<EligibleJobCard[]>>(`/karigars/eligible-job-cards/${karigarId}`)),
  createSettlement: async (input: Record<string, unknown>) => data(await apiClient.post<ApiResponse<Settlement>>('/karigars/settlements', input)),
  recordPayment: async (id: string, input: Record<string, unknown>) => data(await apiClient.post<ApiResponse<SettlementPayment>>(`/karigars/settlements/${id}/payments`, input)),
  wastageLimits: async () => data(await apiClient.get<ApiResponse<WastageLimit[]>>('/karigars/wastage/limits')),
  createWastageLimit: async (input: Record<string, unknown>) => data(await apiClient.post<ApiResponse<WastageLimit>>('/karigars/wastage/limits', input)),
  updateWastageLimit: async (id: string, input: Record<string, unknown>) => data(await apiClient.put<ApiResponse<WastageLimit>>(`/karigars/wastage/limits/${id}`, input)),
  wastageRecords: async () => data(await apiClient.get<ApiResponse<WastageRecord[]>>('/karigars/wastage/records')),
  wastageDashboard: async () => data(await apiClient.get<ApiResponse<WastageDashboard>>('/karigars/wastage/dashboard')),
  recordWastage: async (input: Record<string, unknown>) => data(await apiClient.post<ApiResponse<WastageRecord>>('/karigars/wastage/records', input)),
  reviewWastage: async (id: string, approvalStatus: 'APPROVED' | 'REJECTED', reason: string) =>
    data(await apiClient.post<ApiResponse<WastageRecord>>(`/karigars/wastage/records/${id}/review`, { approvalStatus, reason })),
  recoverWastage: async (id: string, input: Record<string, unknown>) =>
    data(await apiClient.post<ApiResponse<WastageRecord>>(`/karigars/wastage/records/${id}/recover`, input)),
  getCandidates: async (search?: string) =>
    data(await apiClient.get<ApiResponse<EmployeeCandidate[]>>('/karigars/permanent-candidates', search ? { search } : {})),
  assignEmployee: async (employeeId: string, input: { specialization: string; notes?: string }) =>
    data(await apiClient.post<ApiResponse<KarigarItem>>(`/karigars/employees/${employeeId}/assign`, input)),
  unassignEmployee: async (employeeId: string) =>
    data(await apiClient.delete<ApiResponse<{ success: boolean; message: string }>>(`/karigars/employees/${employeeId}/assign`)),
}

export const newIdempotencyKey = () => crypto.randomUUID()
