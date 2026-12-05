export interface DeliveryNoteItemDto {
  id: string
  deliveryNoteId: string
  salesInvoiceItemId?: string | null | undefined
  salesOrderItemId?: string | null | undefined
  productId?: string | null | undefined
  inventoryItemId?: string | null | undefined
  productionOrderId?: string | null | undefined
  jobCardId?: string | null | undefined
  productionOutputId?: string | null | undefined
  sku?: string | null | undefined
  name: string
  quantity: number
  orderedQuantity?: number | undefined
  producedQuantity?: number | undefined
  qcApprovedQuantity?: number | undefined
  grossWeight: number
  netWeight: number
  fineWeight: number
  stoneWeight?: number | undefined
  unitPrice: number
  totalValue: number
  status: string
  notes?: string | null | undefined
  tagNumber?: string | null | undefined
  huid?: string | null | undefined
  productionOutput?: {
    id: string
    outputNumber: string
    qcStatus: string
    barcode?: string | null | undefined
    certificateNumber?: string | null | undefined
    grossWeight: number
    netWeight: number
  } | undefined
}

export interface DeliveryStatusHistoryDto {
  id: string
  previousStatus?: string | null | undefined
  newStatus: string
  changedByName?: string | null | undefined
  locationName?: string | null | undefined
  notes?: string | null | undefined
  timestamp: string
}

export interface RecipientVerificationDto {
  id: string
  recipientName: string
  recipientPhone?: string | null | undefined
  idProofType: string
  idProofNumber: string
  verifiedByName?: string | null | undefined
  verificationMethod: string
  signatureData?: string | null | undefined
  handoverProofNotes?: string | null | undefined
  verifiedAt: string
}

export interface GatePassSummaryDto {
  id: string
  gatePassNumber: string
  passType: string
  carrierOrPersonName: string
  vehicleNumber?: string | null | undefined
  sealNumber?: string | null | undefined
  itemCount: number
  grossWeightGrams: number
  status: string
  remarks?: string | null | undefined
  validFrom: string
  createdAt: string
}

export interface DeliveryNoteDto {
  id: string
  deliveryNumber: string
  companyId: string
  branchId?: string | null | undefined
  customerId: string
  salesInvoiceId?: string | null | undefined
  salesOrderId?: string | null | undefined
  deliveryDate: string
  status: 'DRAFT' | 'PENDING' | 'PENDING_QC' | 'READY_FOR_DISPATCH' | 'OUT_FOR_DELIVERY' | 'HANDED_OVER' | 'PARTIALLY_DELIVERED' | 'DELIVERED' | 'DELIVERY_FAILED' | 'CANCELLED' | 'RETURNED'
  deliveryMethod?: 'SHOWROOM_PICKUP' | 'COMPANY_DELIVERY' | 'COURIER' | string | undefined
  deliveredBy?: string | null | undefined
  dispatchedByUserId?: string | null | undefined
  receivedByCustomerName?: string | null | undefined
  receivedByPhone?: string | null | undefined
  recipientRelationship?: string | null | undefined
  recipientIdProofType?: string | null | undefined
  recipientIdProofNumber?: string | null | undefined
  recipientVerified?: boolean | undefined
  identityProofRef?: string | null | undefined
  packagingType?: string | null | undefined
  securitySealNo?: string | null | undefined
  sealVerified?: boolean | undefined
  vehicleNumber?: string | null | undefined
  certificateDetails?: string | null | undefined
  warrantyCardNumber?: string | null | undefined
  isInsured?: boolean | undefined
  insuredValue?: number | null | undefined
  insurancePolicyRef?: string | null | undefined
  courierName?: string | null | undefined
  trackingNumber?: string | null | undefined
  expectedDeliveryDate?: string | null | undefined
  gatePassId?: string | null | undefined
  notes?: string | null | undefined
  createdAt?: string | undefined
  updatedAt?: string | undefined
  salesInvoice?: { id: string; invoiceNumber: string; grandTotal: number; status?: string } | undefined
  salesOrder?: { id: string; orderNumber: string; totalAmount: number; orderDate?: string; status?: string } | undefined
  customer?: { id: string; firstName: string; lastName: string; mobile: string; address?: string | undefined; email?: string | undefined } | undefined
  items?: DeliveryNoteItemDto[] | undefined
  statusHistory?: DeliveryStatusHistoryDto[] | undefined
  recipientVerifications?: RecipientVerificationDto[] | undefined
  gatePasses?: GatePassSummaryDto[] | undefined
}

export interface EligibleOrderItemDto {
  id: string
  salesOrderId: string
  productId?: string | null | undefined
  inventoryItemId?: string | null | undefined
  sku?: string | null | undefined
  barcode?: string | null | undefined
  description: string
  purity?: string | null | undefined
  itemType: string
  orderQuantity: number
  fulfilledQuantity: number
  previouslyDeliveredQuantity: number
  producedQuantity: number
  qcApprovedQuantity: number
  availableToDeliver: number
  deliveryBlockReason?: string | null | undefined
  grossWeight: number
  netWeight: number
  fineWeight: number
  stoneWeight?: number | undefined
  tagNumber?: string | null | undefined
  huid?: string | null | undefined
  certificateNumber?: string | null | undefined
  unitRate: number
  totalAmount: number
  isCustomManufacturing: boolean
  manufacturingTrace?: {
    productionOrderId?: string | undefined
    productionOrderNumber?: string | undefined
    productionOrderStatus?: string | undefined
    bomId?: string | undefined
    bomNumber?: string | undefined
    jobCardId?: string | undefined
    jobCardNumber?: string | undefined
    jobCardStatus?: string | undefined
    operation?: string | undefined
    karigarId?: string | undefined
    karigarName?: string | undefined
    karigarType?: string | undefined
    materialIssuesCount?: number | undefined
    productionOutputId?: string | undefined
    productionOutputNumber?: string | undefined
    qcStatus?: string | undefined
    barcode?: string | undefined
    certificateNumber?: string | undefined
    actualGrossWeight?: number | undefined
    actualNetWeight?: number | undefined
    actualFineWeight?: number | undefined
  } | undefined
  readyMadeStock?: {
    warehouseId?: string | undefined
    warehouseName?: string | undefined
    barcode?: string | undefined
    status?: string | undefined
    availableStockQuantity?: number | undefined
  } | undefined
}

export interface EligibleOrderDto {
  id: string
  orderNumber: string
  orderDate: string
  expectedDeliveryDate?: string | null | undefined
  status: string
  totalAmount: number
  advanceAmount: number
  balanceAmount: number
  branchId?: string | null | undefined
  branchName?: string | null | undefined
  totalDeliverableQuantity: number
  customer: {
    id: string
    firstName: string
    lastName: string
    mobile: string
    email?: string | null | undefined
    address?: string | null | undefined
    city?: string | null | undefined
    state?: string | null | undefined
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
  items: EligibleOrderItemDto[]
}

export interface CreateDeliveryNoteItemInput {
  salesOrderItemId?: string | undefined
  salesInvoiceItemId?: string | undefined
  productionOrderId?: string | undefined
  jobCardId?: string | undefined
  productionOutputId?: string | undefined
  productId?: string | undefined
  inventoryItemId?: string | undefined
  sku?: string | undefined
  name: string
  quantity: number
  orderedQuantity?: number | undefined
  producedQuantity?: number | undefined
  qcApprovedQuantity?: number | undefined
  grossWeight?: number | undefined
  netWeight?: number | undefined
  fineWeight?: number | undefined
  stoneWeight?: number | undefined
  unitPrice?: number | undefined
  totalValue?: number | undefined
  notes?: string | undefined
}

export interface CreateDeliveryNoteInput {
  companyId: string
  branchId?: string | null | undefined
  customerId: string
  salesOrderId?: string | null | undefined
  salesInvoiceId?: string | null | undefined
  status?: string | undefined
  deliveryMethod?: string | undefined
  deliveredBy?: string | null | undefined
  receivedByCustomerName?: string | null | undefined
  receivedByPhone?: string | null | undefined
  recipientRelationship?: string | null | undefined
  recipientIdProofType?: string | null | undefined
  recipientIdProofNumber?: string | null | undefined
  recipientVerified?: boolean | undefined
  identityProofRef?: string | null | undefined
  packagingType?: string | null | undefined
  securitySealNo?: string | null | undefined
  sealVerified?: boolean | undefined
  vehicleNumber?: string | null | undefined
  certificateDetails?: string | null | undefined
  warrantyCardNumber?: string | null | undefined
  isInsured?: boolean | undefined
  insuredValue?: number | null | undefined
  insurancePolicyRef?: string | null | undefined
  courierName?: string | null | undefined
  trackingNumber?: string | null | undefined
  expectedDeliveryDate?: string | null | undefined
  notes?: string | null | undefined
  generateGatePass?: boolean | undefined
  items?: CreateDeliveryNoteItemInput[] | undefined
}

export interface TransitDispatchDto {
  id: string
  dispatchNumber: string
  transferNumber: string
  transferId?: string | null | undefined
  stockTransferId?: string | null
  companyId: string
  sourceBranchId?: string
  destBranchId?: string
  sourceBranch: string
  sourceWarehouse: string
  destinationBranch: string
  destinationWarehouse: string
  securitySealNo: string
  transportMode: 'ARMORED_VAN' | 'SECURED_COURIER' | 'HAND_CARRY_ESCORT'
  custodianName: string
  vehicleNumber?: string | null | undefined
  transportReference?: string | null
  itemCount: number
  grossWeightGrams: number
  fineWeightGrams: number
  dispatchedAt: string
  expectedArrival?: string | undefined
  receivedAt?: string | null
  receivingUserId?: string | null
  discrepancyReported?: boolean
  discrepancyNotes?: string | null
  status: 'PREPARING' | 'READY_FOR_DISPATCH' | 'IN_TRANSIT' | 'DELIVERED' | 'CANCELLED'
  gatePassNo?: string | null
  notes?: string | null | undefined
  createdAt?: string | undefined
  updatedAt?: string | undefined
  items?: Array<{
    id: string
    name: string
    quantity: number
    grossWeight: number
    fineWeight: number
    receivedQuantity?: number | null
    damagedQuantity?: number | null
    missingQuantity?: number | null
    conditionStatus: string
  }>
}

export interface CargoConsignmentDto {
  id: string
  consignmentNumber: string
  companyId: string
  branchId?: string | null | undefined
  sourceType: 'CUSTOMER_DELIVERY' | 'INTER_BRANCH_TRANSFER'
  deliveryNoteId?: string | null | undefined
  transitDispatchId?: string | null | undefined
  carrierName: string
  carrierType?: string | null | undefined
  transportMode: string
  awbTrackingNumber: string
  vehicleNumber?: string | null | undefined
  driverName?: string | null | undefined
  driverContact?: string | null | undefined
  transporterContact?: string | null | undefined
  bookingReference?: string | null | undefined
  origin: string
  destination: string
  cargoType: 'GOLD_BULLION' | 'CERTIFIED_DIAMONDS' | 'HIGH_JEWELLERY' | 'ARTISAN_JOB_CASTINGS' | string
  declaredValue: number
  insuredValue: number
  insuranceCompany?: string | null | undefined
  insurancePolicyNumber?: string | null | undefined
  insurancePolicyRef: string
  insurancePremium?: number | null | undefined
  policyStartDate?: string | null | undefined
  policyEndDate?: string | null | undefined
  coverageDocRef?: string | null | undefined
  insuranceExceptionRecorded?: boolean | undefined
  insuranceExceptionReason?: string | null | undefined
  packageCount: number
  packageType?: string | null | undefined
  packageIdentificationNo?: string | null | undefined
  securityBagNumber?: string | null | undefined
  securityBagSeal: string
  sealVerifiedAtDispatch: boolean
  packagePhotosRef?: string | null | undefined
  jewelleryPackingDocRef?: string | null | undefined
  handoverUserId?: string | null | undefined
  handoverUserName?: string | null | undefined
  transporterAcknowledged?: boolean | undefined
  transporterAcknowledgedAt?: string | null | undefined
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
  expectedPickupDate?: string | null | undefined
  expectedDeliveryDate?: string | null | undefined
  actualDeliveryDate?: string | null | undefined
  recipientName: string
  recipientContact?: string | null | undefined
  sealVerifiedAtReceipt?: boolean | null | undefined
  packageConditionAtReceipt?: string | null | undefined
  receivedPackageCount?: number | null | undefined
  discrepancyDetails?: string | null | undefined
  receivingUserId?: string | null | undefined
  receivingUserName?: string | null | undefined
  recipientSignatureData?: string | null | undefined
  proofOfDeliveryRef?: string | null | undefined
  claimStatus: 'NONE' | 'PENDING' | 'APPROVED' | 'REJECTED' | 'SETTLED'
  claimReference?: string | null | undefined
  claimAmount?: number | null | undefined
  claimReason?: string | null | undefined
  notes?: string | null | undefined
  createdAt?: string | undefined
  updatedAt?: string | undefined

  // Populated Source Details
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

export interface EligibleDeliveryNoteSourceDto {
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

export interface EligibleTransitDispatchSourceDto {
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

export interface EligibleCargoSourcesResponseDto {
  deliveryNotes: EligibleDeliveryNoteSourceDto[]
  transitDispatches: EligibleTransitDispatchSourceDto[]
}

export interface CreateCargoConsignmentInput {
  companyId: string
  branchId?: string | null
  sourceType: 'CUSTOMER_DELIVERY' | 'INTER_BRANCH_TRANSFER'
  deliveryNoteId?: string | null
  transitDispatchId?: string | null
  carrierName: string
  carrierType?: string | null
  transportMode?: string
  awbTrackingNumber: string
  vehicleNumber?: string | null
  driverName?: string | null
  driverContact?: string | null
  transporterContact?: string | null
  bookingReference?: string | null
  origin: string
  destination: string
  cargoType?: string
  declaredValue: number
  insuredValue: number
  insuranceCompany?: string | null
  insurancePolicyNumber?: string | null
  insurancePolicyRef?: string | null
  insurancePremium?: number | null
  policyStartDate?: string | null
  policyEndDate?: string | null
  coverageDocRef?: string | null
  insuranceExceptionRecorded?: boolean
  insuranceExceptionReason?: string | null
  packageCount?: number
  packageType?: string | null
  packageIdentificationNo?: string | null
  securityBagNumber?: string | null
  securityBagSeal: string
  sealVerifiedAtDispatch?: boolean
  packagePhotosRef?: string | null
  jewelleryPackingDocRef?: string | null
  handoverUserId?: string | null
  handoverUserName?: string | null
  transporterAcknowledged?: boolean
  status?: string
  expectedPickupDate?: string | null
  expectedDeliveryDate?: string | null
  recipientName: string
  recipientContact?: string | null
  notes?: string | null
}

export interface UpdateCargoStatusInput {
  status: CargoConsignmentDto['status']
  locationName?: string | null
  notes?: string | null
  changedByName?: string | null
  sealVerifiedAtReceipt?: boolean
  packageConditionAtReceipt?: string | null
  receivedPackageCount?: number
  discrepancyDetails?: string | null
  recipientName?: string | null
  recipientContact?: string | null
  recipientSignatureData?: string | null
  proofOfDeliveryRef?: string | null
  transporterAcknowledged?: boolean
  handoverUserName?: string | null
}

export interface LogisticsSummaryDto {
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
