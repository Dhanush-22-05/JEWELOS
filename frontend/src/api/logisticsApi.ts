import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { apiClient } from './apiClient'
import type { StockTransfer } from './inventoryApi'

function getActiveBranchIdKey(): string | null {
  return typeof window !== 'undefined' ? localStorage.getItem('jwl_active_branch_id') : null
}

function readStoredRows<T>(key: string, fallback: T[]): T[] {
  if (typeof window === 'undefined') return fallback
  try {
    const stored = localStorage.getItem(`jewelos:logistics:${getActiveBranchIdKey() ?? 'default'}:${key}`)
    const value = stored ? JSON.parse(stored) : null
    return Array.isArray(value) ? value as T[] : fallback
  } catch {
    return fallback
  }
}

function persistRows<T>(key: string, rows: T[]): void {
  if (typeof window === 'undefined') return
  try {
    localStorage.setItem(`jewelos:logistics:${getActiveBranchIdKey() ?? 'default'}:${key}`, JSON.stringify(rows))
  } catch {
    // Storage may be unavailable or full; the in-memory cache still remains usable.
  }
}

// ─── Interfaces ───────────────────────────────────────────────────────────────

export interface DeliveryNoteItem {
  id: string
  deliveryNoteId: string
  salesInvoiceItemId?: string | null
  salesOrderItemId?: string | null
  productId?: string | null
  inventoryItemId?: string | null
  productionOrderId?: string | null
  jobCardId?: string | null
  productionOutputId?: string | null
  sku?: string | null
  name: string
  quantity: number
  orderedQuantity?: number
  producedQuantity?: number
  qcApprovedQuantity?: number
  grossWeight: number
  netWeight: number
  fineWeight: number
  stoneWeight?: number
  unitPrice: number
  totalValue: number
  status: string
  notes?: string | null
  tagNumber?: string | null
  huid?: string | null
  productionOutput?: {
    id: string
    outputNumber: string
    qcStatus: string
    barcode?: string | null
    certificateNumber?: string | null
    grossWeight: number
    netWeight: number
  }
}

export interface DeliveryStatusHistoryEntry {
  id: string
  previousStatus?: string | null
  newStatus: string
  changedByName?: string | null
  locationName?: string | null
  notes?: string | null
  timestamp: string
}

export interface RecipientVerificationRecord {
  id: string
  recipientName: string
  recipientPhone?: string | null
  idProofType: string
  idProofNumber: string
  verifiedByName?: string | null
  verificationMethod: string
  signatureData?: string | null
  handoverProofNotes?: string | null
  verifiedAt: string
}

export interface GatePassRecord {
  id: string
  gatePassNumber: string
  passType: string
  carrierOrPersonName: string
  vehicleNumber?: string | null
  sealNumber?: string | null
  itemCount: number
  grossWeightGrams: number
  status: string
  remarks?: string | null
  validFrom: string
  createdAt: string
}

export interface DeliveryNote {
  id: string
  deliveryNumber: string
  companyId?: string
  branchId?: string | null
  customerId: string
  salesInvoiceId?: string | null
  salesOrderId?: string | null
  deliveryDate: string
  status:
    | 'DRAFT'
    | 'PENDING'
    | 'PENDING_QC'
    | 'READY_FOR_DISPATCH'
    | 'OUT_FOR_DELIVERY'
    | 'HANDED_OVER'
    | 'PARTIALLY_DELIVERED'
    | 'DELIVERED'
    | 'DELIVERY_FAILED'
    | 'CANCELLED'
    | 'RETURNED'
  deliveryMethod?: 'SHOWROOM_PICKUP' | 'COMPANY_DELIVERY' | 'COURIER' | string
  deliveredBy?: string | null
  receivedByCustomerName?: string | null
  receivedByPhone?: string | null
  recipientRelationship?: string | null
  recipientIdProofType?: string | null
  recipientIdProofNumber?: string | null
  recipientVerified?: boolean
  identityProofRef?: string | null
  packagingType?: string | null
  securitySealNo?: string | null
  sealVerified?: boolean
  vehicleNumber?: string | null
  certificateDetails?: string | null
  warrantyCardNumber?: string | null
  isInsured?: boolean
  insuredValue?: number | null
  insurancePolicyRef?: string | null
  courierName?: string | null
  trackingNumber?: string | null
  expectedDeliveryDate?: string | null
  gatePassId?: string | null
  notes?: string | null
  createdAt?: string
  updatedAt?: string
  salesInvoice?: { id: string; invoiceNumber: string; grandTotal: number; status?: string }
  salesOrder?: { id: string; orderNumber: string; totalAmount: number; orderDate?: string; status?: string }
  customer?: { id: string; firstName: string; lastName: string; mobile: string; address?: string; email?: string }
  items?: DeliveryNoteItem[]
  statusHistory?: DeliveryStatusHistoryEntry[]
  recipientVerifications?: RecipientVerificationRecord[]
  gatePasses?: GatePassRecord[]
}

export interface EligibleOrderItem {
  id: string
  salesOrderId: string
  productId?: string | null
  inventoryItemId?: string | null
  sku?: string | null
  barcode?: string | null
  description: string
  purity?: string | null
  itemType: string
  orderQuantity: number
  fulfilledQuantity: number
  previouslyDeliveredQuantity: number
  producedQuantity: number
  qcApprovedQuantity: number
  availableToDeliver: number
  deliveryBlockReason?: string | null
  grossWeight: number
  netWeight: number
  fineWeight: number
  stoneWeight?: number
  tagNumber?: string | null
  huid?: string | null
  certificateNumber?: string | null
  unitRate: number
  totalAmount: number
  isCustomManufacturing: boolean
  manufacturingTrace?: {
    productionOrderId?: string
    productionOrderNumber?: string
    productionOrderStatus?: string
    bomId?: string
    bomNumber?: string
    jobCardId?: string
    jobCardNumber?: string
    jobCardStatus?: string
    operation?: string
    karigarId?: string
    karigarName?: string
    karigarType?: string
    materialIssuesCount?: number
    productionOutputId?: string
    productionOutputNumber?: string
    qcStatus?: string
    barcode?: string
    certificateNumber?: string
    actualGrossWeight?: number
    actualNetWeight?: number
    actualFineWeight?: number
  }
  readyMadeStock?: {
    warehouseId?: string
    warehouseName?: string
    barcode?: string
    status?: string
    availableStockQuantity?: number
  }
}

export interface EligibleCustomerOrder {
  id: string
  orderNumber: string
  orderDate: string
  expectedDeliveryDate?: string | null
  status: string
  totalAmount: number
  advanceAmount: number
  balanceAmount: number
  branchId?: string | null
  branchName?: string | null
  totalDeliverableQuantity: number
  customer: {
    id: string
    firstName: string
    lastName: string
    mobile: string
    email?: string | null
    address?: string | null
    city?: string | null
    state?: string | null
  }
  salesInvoices: Array<{
    id: string
    invoiceNumber: string
    invoiceDate: string
    grandTotal: number
    paidAmount: number
    balanceAmount: number
    paymentStatus: 'PAID' | 'PARTIAL' | 'UNPAID'
    status: string
  }>
  items: EligibleOrderItem[]
}

export interface CreateDeliveryNoteItemPayload {
  salesOrderItemId?: string
  salesInvoiceItemId?: string
  productionOrderId?: string
  jobCardId?: string
  productionOutputId?: string
  productId?: string
  inventoryItemId?: string
  sku?: string
  name: string
  quantity: number
  orderedQuantity?: number
  producedQuantity?: number
  qcApprovedQuantity?: number
  grossWeight?: number
  netWeight?: number
  fineWeight?: number
  stoneWeight?: number
  unitPrice?: number
  totalValue?: number
  notes?: string
}

export interface CreateDeliveryNotePayload {
  customerId: string
  salesOrderId?: string | null
  salesInvoiceId?: string | null
  status?: DeliveryNote['status']
  deliveryMethod?: 'SHOWROOM_PICKUP' | 'COMPANY_DELIVERY' | 'COURIER'
  deliveredBy?: string
  receivedByCustomerName?: string
  receivedByPhone?: string
  recipientRelationship?: string
  recipientIdProofType?: string
  recipientIdProofNumber?: string
  recipientVerified?: boolean
  identityProofRef?: string
  packagingType?: string
  securitySealNo?: string
  sealVerified?: boolean
  vehicleNumber?: string | null
  certificateDetails?: string
  warrantyCardNumber?: string
  isInsured?: boolean
  insuredValue?: number
  insurancePolicyRef?: string
  courierName?: string
  trackingNumber?: string
  expectedDeliveryDate?: string
  notes?: string
  generateGatePass?: boolean
  items?: CreateDeliveryNoteItemPayload[]
}

export interface TransitDispatch {
  id: string
  dispatchNumber: string
  transferNumber: string
  transferId?: string | null
  stockTransferId?: string | null
  companyId?: string
  sourceBranchId?: string
  destBranchId?: string
  sourceBranch: string
  sourceWarehouse: string
  destinationBranch: string
  destinationWarehouse: string
  securitySealNo: string
  transportMode: 'ARMORED_VAN' | 'SECURED_COURIER' | 'HAND_CARRY_ESCORT'
  custodianName: string
  vehicleNumber?: string | null
  transportReference?: string | null
  itemCount: number
  grossWeightGrams: number
  fineWeightGrams: number
  dispatchedAt: string
  expectedArrival?: string
  receivedAt?: string | null
  receivingUserId?: string | null
  discrepancyReported?: boolean
  discrepancyNotes?: string | null
  status: 'PREPARING' | 'READY_FOR_DISPATCH' | 'IN_TRANSIT' | 'DELIVERED' | 'CANCELLED'
  gatePassNo: string
  notes?: string
  items?: Array<{
    id: string
    name: string
    quantity: number | string
    grossWeight: number | string
    fineWeight: number | string
    receivedQuantity?: number | string | null
    damagedQuantity?: number | string | null
    missingQuantity?: number | string | null
    conditionStatus: string
  }>
}

export interface CreateTransitDispatchInput {
  stockTransferId: string
  securitySealNo: string
  transportMode: TransitDispatch['transportMode']
  transportReference?: string
  custodianName: string
  dispatchedAt: string
  expectedArrival?: string
  vehicleNumber?: string
  notes?: string
}

export interface CargoConsignment {
  id: string
  consignmentNumber: string
  companyId?: string
  branchId?: string | null
  sourceType: 'CUSTOMER_DELIVERY' | 'INTER_BRANCH_TRANSFER'
  deliveryNoteId?: string | null
  transitDispatchId?: string | null
  carrierName: 'Sequel Logistics' | 'BVC Logistics' | 'Brinks India' | 'Malca-Amit' | 'Ferrari Logistics' | string
  carrierType?: string | null
  transportMode: 'ARMORED_VEHICLE' | 'SECURE_COURIER' | 'AIR_CARGO' | 'ROAD_TRANSPORT' | 'HAND_DELIVERY' | 'OTHER' | string
  awbTrackingNumber: string
  vehicleNumber?: string | null
  driverName?: string | null
  driverContact?: string | null
  transporterContact?: string | null
  bookingReference?: string | null
  origin: string
  destination: string
  cargoType: 'GOLD_BULLION' | 'CERTIFIED_DIAMONDS' | 'HIGH_JEWELLERY' | 'ARTISAN_JOB_CASTINGS' | string
  declaredValue: number
  insuredValue: number
  insuranceCompany?: string | null
  insurancePolicyNumber?: string | null
  insurancePolicyRef: string
  insurancePremium?: number | null
  policyStartDate?: string | null
  policyEndDate?: string | null
  coverageDocRef?: string | null
  insuranceExceptionRecorded?: boolean
  insuranceExceptionReason?: string | null
  packageCount: number
  packageType?: string | null
  packageIdentificationNo?: string | null
  securityBagNumber?: string | null
  securityBagSeal: string
  sealVerifiedAtDispatch: boolean
  packagePhotosRef?: string | null
  jewelleryPackingDocRef?: string | null
  handoverUserId?: string | null
  handoverUserName?: string | null
  transporterAcknowledged?: boolean
  transporterAcknowledgedAt?: string | null
  status:
    | 'DRAFT'
    | 'BOOKED'
    | 'READY_FOR_DISPATCH'
    | 'DISPATCHED'
    | 'IN_TRANSIT'
    | 'OUT_FOR_DELIVERY'
    | 'DELIVERED'
    | 'RECEIVED'
    | 'COMPLETED'
    | 'DELAYED'
    | 'DELIVERY_FAILED'
    | 'DAMAGED'
    | 'LOST'
    | 'SEAL_BREACHED'
    | 'CANCELLED'
  dispatchDate: string
  expectedPickupDate?: string | null
  expectedDeliveryDate?: string | null
  actualDeliveryDate?: string | null
  recipientName: string
  recipientContact?: string | null
  sealVerifiedAtReceipt?: boolean | null
  packageConditionAtReceipt?: 'INTACT' | 'TAMPERED' | 'DAMAGED' | 'SEAL_BROKEN' | string | null
  receivedPackageCount?: number | null
  discrepancyDetails?: string | null
  receivingUserId?: string | null
  receivingUserName?: string | null
  recipientSignatureData?: string | null
  proofOfDeliveryRef?: string | null
  claimStatus: 'NONE' | 'PENDING' | 'APPROVED' | 'REJECTED' | 'SETTLED'
  claimReference?: string | null
  claimAmount?: number | null
  claimReason?: string | null
  notes?: string | null
  createdAt?: string
  updatedAt?: string

  deliveryNote?: {
    id: string
    deliveryNumber: string
    customerName: string
    customerMobile: string
    salesInvoiceNumber?: string | null
    totalValue: number
    grossWeight: number
    itemCount: number
    status: string
    items: Array<{
      name: string
      quantity: number
      grossWeight: number
      totalValue: number
    }>
  } | null
  transitDispatch?: {
    id: string
    dispatchNumber: string
    transferNumber: string
    sourceBranchName: string
    destBranchName: string
    grossWeightGrams: number
    itemCount: number
    status: string
    items: Array<{
      name: string
      quantity: number
      grossWeight: number
    }>
  } | null
  statusHistory?: Array<{
    id: string
    newStatus: string
    previousStatus?: string | null
    changedByName?: string | null
    locationName?: string | null
    notes?: string | null
    timestamp: string
  }>
}

export interface EligibleDeliveryNoteSource {
  id: string
  deliveryNumber: string
  status: string
  deliveryDate: string
  customerId: string
  customerName: string
  customerMobile: string
  salesInvoiceId?: string | null
  salesInvoiceNumber?: string | null
  originBranchId?: string | null
  originBranchName: string
  destinationAddress: string
  declaredValue: number
  grossWeight: number
  itemCount: number
  existingPackagingType?: string | null
  existingSecuritySeal?: string | null
  items: Array<{
    id: string
    name: string
    quantity: number
    grossWeight: number
    value: number
    sku?: string | null
  }>
}

export interface EligibleTransitDispatchSource {
  id: string
  dispatchNumber: string
  transferNumber: string
  stockTransferId?: string | null
  status: string
  dispatchedAt: string
  sourceBranchId: string
  sourceBranchName: string
  sourceWarehouseName: string
  destBranchId: string
  destBranchName: string
  destWarehouseName: string
  declaredValue: number
  grossWeightGrams: number
  itemCount: number
  existingSecuritySeal: string
  transportMode: string
  custodianName: string
  vehicleNumber?: string | null
  items: Array<{
    id: string
    name: string
    quantity: number
    grossWeight: number
  }>
}

export interface EligibleCargoSourcesResponse {
  deliveryNotes: EligibleDeliveryNoteSource[]
  transitDispatches: EligibleTransitDispatchSource[]
}

export interface LogisticsSummary {
  deliveryNotes: {
    total: number
    delivered: number
    outForDelivery: number
    readyForDispatch: number
    pending: number
    cancelled: number
  }
  transitDispatches: {
    activeInTransit: number
    totalGrossWeightGrams: number
    totalFineWeightGrams: number
    completed: number
  }
  cargoConsignments: {
    activeInsuredValue: number
    activeCount: number
    dispatchedCount: number
    outForDeliveryCount: number
    deliveredCount: number
    completedCount: number
    delayedCount: number
    insuranceExpiringSoonCount: number
  }
}

// ─── Default Sample Seed Data ────────────────────────────────────────────────

export const SEED_DELIVERY_NOTES: DeliveryNote[] = []

export const SEED_TRANSIT_DISPATCHES: TransitDispatch[] = []

export const SEED_CARGO_CONSIGNMENTS: CargoConsignment[] = [
  {
    id: 'cg-001',
    consignmentNumber: 'CARGO-2026-301',
    sourceType: 'INTER_BRANCH_TRANSFER',
    carrierName: 'Sequel Logistics',
    transportMode: 'ARMORED_VEHICLE',
    awbTrackingNumber: 'SQ-9988-7741',
    origin: 'Zaveri Bazaar Main Vault, Mumbai',
    destination: 'Karol Bagh Flagship Store, Delhi',
    cargoType: 'HIGH_JEWELLERY',
    declaredValue: 3500000,
    insuredValue: 3500000,
    insurancePolicyRef: 'NEW-INDIA-CARGO-VAL-2026-88',
    packageCount: 1,
    securityBagSeal: 'BAG-SEAL-SQ-99120',
    sealVerifiedAtDispatch: true,
    status: 'IN_TRANSIT',
    dispatchDate: '2026-11-15T08:00:00Z',
    expectedDeliveryDate: '2026-11-16T14:00:00Z',
    recipientName: 'Harish Chawla (Store GM)',
    recipientContact: '+91 98110 33445',
    claimStatus: 'NONE',
    notes: 'Insured Armored Air Cargo. E-Way Bill 241948291038 attached with invoice pack.',
  },
  {
    id: 'cg-002',
    consignmentNumber: 'CARGO-2026-302',
    sourceType: 'CUSTOMER_DELIVERY',
    carrierName: 'BVC Logistics',
    transportMode: 'ARMORED_VEHICLE',
    awbTrackingNumber: 'BVC-4455-8891',
    origin: 'Surat Diamond Bourse, Gujarat',
    destination: 'Zaveri Bazaar Main Vault, Mumbai',
    cargoType: 'CERTIFIED_DIAMONDS',
    declaredValue: 4800000,
    insuredValue: 4800000,
    insurancePolicyRef: 'ORIENTAL-PRECIOUS-CARGO-4412',
    packageCount: 1,
    securityBagSeal: 'BAG-SEAL-BVC-7721',
    sealVerifiedAtDispatch: true,
    status: 'OUT_FOR_DELIVERY',
    dispatchDate: '2026-11-14T18:00:00Z',
    expectedDeliveryDate: '2026-11-15T16:00:00Z',
    recipientName: 'Main Vault Officer, Mumbai',
    recipientContact: '+91 98200 11223',
    claimStatus: 'NONE',
    notes: '42 Natural GIA & IGI Certified Diamonds in sealed tamper-proof cassette box.',
  },
  {
    id: 'cg-003',
    consignmentNumber: 'CARGO-2026-303',
    sourceType: 'INTER_BRANCH_TRANSFER',
    carrierName: 'Brinks India',
    transportMode: 'ARMORED_VEHICLE',
    awbTrackingNumber: 'BRK-8812-4410',
    origin: 'Zaveri Bazaar Main Vault, Mumbai',
    destination: 'MMTC-PAMP Refining Facility, Haryana',
    cargoType: 'GOLD_BULLION',
    declaredValue: 2800000,
    insuredValue: 2800000,
    insurancePolicyRef: 'TATA-AIG-BULLION-SPEC-902',
    packageCount: 1,
    securityBagSeal: 'BAG-SEAL-BRK-5521',
    sealVerifiedAtDispatch: true,
    status: 'DELIVERED',
    dispatchDate: '2026-11-13T10:00:00Z',
    expectedDeliveryDate: '2026-11-14T17:00:00Z',
    recipientName: 'Refinery Intake Manager',
    recipientContact: '+91 98100 55667',
    claimStatus: 'NONE',
    notes: 'Old gold melting bars dispatched for fine refining. Delivery signed and assayed.',
  },
  {
    id: 'cg-004',
    consignmentNumber: 'CARGO-2026-304',
    sourceType: 'INTER_BRANCH_TRANSFER',
    carrierName: 'Malca-Amit',
    transportMode: 'ARMORED_VEHICLE',
    awbTrackingNumber: 'MA-7733-1120',
    origin: 'Zaveri Bazaar Main Vault, Mumbai',
    destination: 'T. Nagar Store, Chennai',
    cargoType: 'HIGH_JEWELLERY',
    declaredValue: 5200000,
    insuredValue: 5200000,
    insurancePolicyRef: 'UNITED-INDIA-VALUABLES-773',
    packageCount: 1,
    securityBagSeal: 'BAG-SEAL-MA-8840',
    sealVerifiedAtDispatch: true,
    status: 'BOOKED',
    dispatchDate: '2026-11-15T16:30:00Z',
    expectedDeliveryDate: '2026-11-17T11:00:00Z',
    recipientName: 'K. Ramanathan (Branch Director)',
    recipientContact: '+91 98400 77889',
    claimStatus: 'NONE',
    notes: 'Pre-wedding heritage collection dispatch. Armored pickup scheduled for 17:00 IST.',
  },
]

// Local in-memory cache for cargo fallback
let localCargoConsignments: CargoConsignment[] = readStoredRows('cargo-consignments', [...SEED_CARGO_CONSIGNMENTS])

// ─── API Client Methods ───────────────────────────────────────────────────────

export const logisticsApi = {
  // 1. Delivery Notes (100% PostgreSQL server-backed)
  getDeliveryNotes: async (params?: Record<string, string>): Promise<DeliveryNote[]> => {
    const res = await apiClient.get<{ success?: boolean; data?: DeliveryNote[] } | DeliveryNote[]>(
      '/logistics/delivery-notes',
      params
    )
    if (res && typeof res === 'object' && 'data' in res && Array.isArray(res.data)) {
      return res.data
    }
    if (Array.isArray(res)) return res
    throw new Error('Delivery notes response did not contain a valid list.')
  },

  getDeliveryNoteById: async (id: string): Promise<DeliveryNote> => {
    const res = await apiClient.get<{ success?: boolean; data?: DeliveryNote }>(`/logistics/delivery-notes/${id}`)
    if (res && typeof res === 'object' && 'data' in res && res.data) {
      return res.data
    }
    throw new Error('Delivery note details could not be loaded.')
  },

  getEligibleOrders: async (): Promise<EligibleCustomerOrder[]> => {
    const res = await apiClient.get<{ success?: boolean; data?: EligibleCustomerOrder[] }>(
      '/logistics/eligible-orders'
    )
    if (res && typeof res === 'object' && 'data' in res && Array.isArray(res.data)) {
      return res.data
    }
    throw new Error('Eligible customer orders response did not contain a valid list.')
  },

  createDeliveryNote: async (data: CreateDeliveryNotePayload): Promise<DeliveryNote> => {
    const res = await apiClient.post<{ success?: boolean; data?: DeliveryNote }>('/logistics/delivery-notes', data)
    if (res && typeof res === 'object' && 'data' in res && res.data) {
      return res.data
    }
    throw new Error('Delivery note creation failed on the server.')
  },

  updateDeliveryNoteStatus: async (
    id: string,
    data: {
      status: DeliveryNote['status']
      notes?: string
      deliveredBy?: string
      receivedByCustomerName?: string
      receivedByPhone?: string
      identityProofRef?: string
      securitySealNo?: string
      vehicleNumber?: string | null
    }
  ): Promise<DeliveryNote> => {
    const res = await apiClient.patch<{ success?: boolean; data?: DeliveryNote }>(
      `/logistics/delivery-notes/${id}/status`,
      data
    )
    if (res && typeof res === 'object' && 'data' in res && res.data) {
      return res.data
    }
    throw new Error('Delivery note status update failed on the server.')
  },

  // 2. Transit Dispatches
  getTransitDispatches: async (): Promise<TransitDispatch[]> => {
    const res = await apiClient.get<{ success: boolean; data: TransitDispatch[] }>('/logistics/transit-dispatches')
    if (!Array.isArray(res?.data)) throw new Error('Transit dispatch response did not contain a dispatch list.')
    return res.data
  },

  getEligibleStockTransfers: async (): Promise<StockTransfer[]> => {
    const res = await apiClient.get<{ success: boolean; data: StockTransfer[] }>('/logistics/transit-dispatches/eligible-stock-transfers')
    if (!Array.isArray(res?.data)) throw new Error('Eligible stock transfer response did not contain a transfer list.')
    return res.data
  },

  createTransitDispatch: async (data: CreateTransitDispatchInput): Promise<TransitDispatch> => {
    const res = await apiClient.post<{ success: boolean; data: TransitDispatch }>('/logistics/transit-dispatches', data)
    if (!res?.data) throw new Error('Transit dispatch was not returned by the server.')
    return res.data
  },

  updateTransitDispatchStatus: async (id: string, status: TransitDispatch['status']): Promise<TransitDispatch> => {
    const res = await apiClient.patch<{ success: boolean; data: TransitDispatch }>(`/logistics/transit-dispatches/${id}/status`, { status })
    if (!res?.data) throw new Error('Transit dispatch status was not returned by the server.')
    return res.data
  },

  // 3. Insurance & Valuables Cargo
  getEligibleCargoSources: async (params?: Record<string, string>): Promise<EligibleCargoSourcesResponse> => {
    try {
      const res = await apiClient.get<{ success?: boolean; data?: EligibleCargoSourcesResponse } | EligibleCargoSourcesResponse>(
        '/logistics/cargo-consignments/eligible-sources',
        params
      )
      if (res && typeof res === 'object' && 'data' in res && res.data) {
        return res.data
      }
      if (res && 'deliveryNotes' in res) {
        return res as EligibleCargoSourcesResponse
      }
    } catch {
      // Fallback
    }
    return { deliveryNotes: [], transitDispatches: [] }
  },

  getCargoConsignments: async (params?: Record<string, string>): Promise<CargoConsignment[]> => {
    try {
      const res = await apiClient.get<any>('/logistics/cargo-consignments', params)
      const data = (res && typeof res === 'object' && 'data' in res && Array.isArray(res.data))
        ? res.data
        : (Array.isArray(res) ? res : [])
      if (data.length > 0) {
        localCargoConsignments = data
        persistRows('cargo-consignments', localCargoConsignments)
        return data
      }
    } catch {
      // Fallback
    }

    localCargoConsignments = readStoredRows('cargo-consignments', [...SEED_CARGO_CONSIGNMENTS])
    return localCargoConsignments
  },

  getCargoById: async (id: string): Promise<CargoConsignment> => {
    try {
      const res = await apiClient.get<{ success?: boolean; data?: CargoConsignment } | CargoConsignment>(
        `/logistics/cargo-consignments/${id}`
      )
      if (res && typeof res === 'object' && 'data' in res && res.data) {
        return res.data
      }
      if (res && 'id' in res) {
        return res as CargoConsignment
      }
    } catch {
      // Fallback
    }
    const match = localCargoConsignments.find((c) => c.id === id)
    if (match) return match
    throw new Error('Cargo consignment not found.')
  },

  createCargoConsignment: async (data: any): Promise<CargoConsignment> => {
    localCargoConsignments = readStoredRows('cargo-consignments', [...SEED_CARGO_CONSIGNMENTS])
    if (!data.awbTrackingNumber?.trim() || !data.origin?.trim() || !data.destination?.trim() || !data.insurancePolicyRef?.trim() || !data.securityBagSeal?.trim() || !data.recipientName?.trim()) {
      throw new Error('Tracking number, route, policy, seal, and recipient are required.')
    }
    if (!Number.isFinite(data.declaredValue) || !Number.isFinite(data.insuredValue) || data.declaredValue <= 0 || data.insuredValue <= 0) {
      throw new Error('Declared and insured values must be positive.')
    }
    if (data.insuredValue < data.declaredValue && !data.insuranceExceptionRecorded) {
      throw new Error('Insured value cannot be lower than declared value unless an authorized insurance exception is recorded.')
    }

    try {
      const res = await apiClient.post<any>('/logistics/cargo-consignments', data)
      if (res && typeof res === 'object' && 'data' in res && res.data) {
        localCargoConsignments = [res.data, ...localCargoConsignments]
        persistRows('cargo-consignments', localCargoConsignments)
        return res.data
      }
    } catch (err: any) {
      if (err?.message && (err.message.includes('already has an active cargo') || err.message.includes('expired'))) {
        throw err
      }
    }

    const newCargo: CargoConsignment = {
      ...data,
      id: `cg-${Date.now()}`,
      consignmentNumber: `CARGO-2026-${String(localCargoConsignments.length + 305).padStart(4, '0')}`,
      dispatchDate: new Date().toISOString(),
      packageCount: data.packageCount || 1,
      sealVerifiedAtDispatch: data.sealVerifiedAtDispatch || false,
      claimStatus: 'NONE',
      status: data.status || 'BOOKED',
    }
    localCargoConsignments = [newCargo, ...localCargoConsignments]
    persistRows('cargo-consignments', localCargoConsignments)
    return newCargo
  },

  updateCargoStatus: async (payload: { id: string; status: CargoConsignment['status']; [key: string]: any }): Promise<CargoConsignment> => {
    const { id, ...body } = payload
    localCargoConsignments = readStoredRows('cargo-consignments', [...SEED_CARGO_CONSIGNMENTS])
    const index = localCargoConsignments.findIndex((c) => c.id === id)

    try {
      const res = await apiClient.patch<any>(`/logistics/cargo-consignments/${id}/status`, body)
      if (res && typeof res === 'object' && 'data' in res && res.data) {
        if (index >= 0) localCargoConsignments[index] = res.data
        persistRows('cargo-consignments', localCargoConsignments)
        return res.data
      }
    } catch (err: any) {
      if (err?.message && err.message.includes('cannot be marked COMPLETED')) {
        throw err
      }
    }

    if (index >= 0) {
      localCargoConsignments[index] = {
        ...localCargoConsignments[index],
        ...body,
        status: body.status,
        updatedAt: new Date().toISOString(),
      }
      persistRows('cargo-consignments', localCargoConsignments)
      return localCargoConsignments[index]
    }
    throw new Error('Cargo consignment not found.')
  },

  getSummary: async (): Promise<LogisticsSummary> => {
    try {
      const res = await apiClient.get<any>('/logistics/summary')
      if (res && typeof res === 'object' && 'data' in res && res.data) {
        return res.data
      }
    } catch {
      // Fallback
    }

    const activeList = localCargoConsignments.filter((c) => !['DELIVERED', 'COMPLETED', 'CANCELLED'].includes(c.status))
    const totalInsured = activeList.reduce((acc, c) => acc + (c.insuredValue || 0), 0)

    return {
      deliveryNotes: { total: 0, delivered: 0, outForDelivery: 0, readyForDispatch: 0, pending: 0, cancelled: 0 },
      transitDispatches: { activeInTransit: 0, totalGrossWeightGrams: 0, totalFineWeightGrams: 0, completed: 0 },
      cargoConsignments: {
        activeInsuredValue: totalInsured,
        activeCount: activeList.length,
        dispatchedCount: localCargoConsignments.filter((c) => c.status === 'DISPATCHED').length,
        outForDeliveryCount: localCargoConsignments.filter((c) => c.status === 'OUT_FOR_DELIVERY').length,
        deliveredCount: localCargoConsignments.filter((c) => c.status === 'DELIVERED' || c.status === 'RECEIVED').length,
        completedCount: localCargoConsignments.filter((c) => c.status === 'COMPLETED').length,
        delayedCount: localCargoConsignments.filter((c) => c.status === 'DELAYED').length,
        insuranceExpiringSoonCount: 0,
      },
    }
  },
}

// ─── React Query Hooks ────────────────────────────────────────────────────────

export function useDeliveryNotes(params?: Record<string, string>) {
  const branchKey = getActiveBranchIdKey()
  return useQuery({
    queryKey: ['logistics', 'delivery-notes', params, branchKey],
    queryFn: () => logisticsApi.getDeliveryNotes(params),
  })
}

export function useDeliveryNoteDetails(id: string | null) {
  const branchKey = getActiveBranchIdKey()
  return useQuery({
    queryKey: ['logistics', 'delivery-notes', 'detail', id, branchKey],
    queryFn: () => logisticsApi.getDeliveryNoteById(id!),
    enabled: Boolean(id),
  })
}

export function useEligibleCustomerOrders(enabled = true) {
  const branchKey = getActiveBranchIdKey()
  return useQuery({
    queryKey: ['logistics', 'eligible-orders', branchKey],
    queryFn: () => logisticsApi.getEligibleOrders(),
    enabled,
  })
}

export function useCreateDeliveryNote() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: logisticsApi.createDeliveryNote,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['logistics', 'delivery-notes'] })
      queryClient.invalidateQueries({ queryKey: ['logistics', 'eligible-orders'] })
      queryClient.invalidateQueries({ queryKey: ['sales', 'orders'] })
    },
  })
}

export function useUpdateDeliveryNoteStatus() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: Parameters<typeof logisticsApi.updateDeliveryNoteStatus>[1] }) =>
      logisticsApi.updateDeliveryNoteStatus(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['logistics', 'delivery-notes'] })
      queryClient.invalidateQueries({ queryKey: ['logistics', 'eligible-orders'] })
      queryClient.invalidateQueries({ queryKey: ['sales', 'orders'] })
    },
  })
}

export function useTransitDispatches() {
  const branchKey = getActiveBranchIdKey()
  return useQuery({
    queryKey: ['logistics', 'transit-dispatches', branchKey],
    queryFn: () => logisticsApi.getTransitDispatches(),
  })
}

export function useEligibleTransitTransfers(enabled = true) {
  const branchKey = getActiveBranchIdKey()
  return useQuery({
    queryKey: ['logistics', 'transit-dispatches', 'eligible-transfers', branchKey],
    queryFn: () => logisticsApi.getEligibleStockTransfers(),
    enabled,
  })
}

export function useCreateTransitDispatch() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: logisticsApi.createTransitDispatch,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['logistics'] })
      queryClient.invalidateQueries({ queryKey: ['inventory'] })
    },
  })
}

export function useUpdateTransitDispatchStatus() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: TransitDispatch['status'] }) =>
      logisticsApi.updateTransitDispatchStatus(id, status),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['logistics'] })
      queryClient.invalidateQueries({ queryKey: ['inventory'] })
    },
  })
}

export function useEligibleCargoSources() {
  const branchKey = getActiveBranchIdKey()
  return useQuery({
    queryKey: ['logistics', 'cargo-consignments', 'eligible-sources', branchKey],
    queryFn: () => logisticsApi.getEligibleCargoSources(),
  })
}

export function useCargoConsignments(params?: Record<string, string>) {
  const branchKey = getActiveBranchIdKey()
  return useQuery({
    queryKey: ['logistics', 'cargo-consignments', params, branchKey],
    queryFn: () => logisticsApi.getCargoConsignments(params),
    initialData: readStoredRows('cargo-consignments', [...SEED_CARGO_CONSIGNMENTS]),
  })
}

export function useCargoDetails(id: string | null) {
  const branchKey = getActiveBranchIdKey()
  return useQuery({
    queryKey: ['logistics', 'cargo-consignments', 'detail', id, branchKey],
    queryFn: () => logisticsApi.getCargoById(id!),
    enabled: Boolean(id),
  })
}

export function useCreateCargoConsignment() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: logisticsApi.createCargoConsignment,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['logistics', 'cargo-consignments'] })
      queryClient.invalidateQueries({ queryKey: ['logistics', 'cargo-consignments', 'eligible-sources'] })
      queryClient.invalidateQueries({ queryKey: ['logistics', 'delivery-notes'] })
      queryClient.invalidateQueries({ queryKey: ['logistics', 'transit-dispatches'] })
      queryClient.invalidateQueries({ queryKey: ['logistics', 'summary'] })
    },
  })
}

export function useUpdateCargoStatus() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (payload: { id: string; status: CargoConsignment['status']; [key: string]: any }) =>
      logisticsApi.updateCargoStatus(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['logistics', 'cargo-consignments'] })
      queryClient.invalidateQueries({ queryKey: ['logistics', 'delivery-notes'] })
      queryClient.invalidateQueries({ queryKey: ['logistics', 'transit-dispatches'] })
      queryClient.invalidateQueries({ queryKey: ['logistics', 'summary'] })
    },
  })
}

export function useLogisticsSummary() {
  const branchKey = getActiveBranchIdKey()
  return useQuery({
    queryKey: ['logistics', 'summary', branchKey],
    queryFn: () => logisticsApi.getSummary(),
  })
}
