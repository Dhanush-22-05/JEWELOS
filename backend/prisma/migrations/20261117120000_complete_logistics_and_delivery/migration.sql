-- Complete Logistics & Delivery Module Migration
-- Tables: DeliveryNoteItem, TransitDispatch, TransitDispatchItem, InsurancePolicy, ValuableCargo, DeliveryStatusHistory, RecipientVerification, GatePass

ALTER TABLE "DeliveryNote"
  ADD COLUMN IF NOT EXISTS "dispatchedByUserId" TEXT;

-- 1. DeliveryNoteItem
CREATE TABLE IF NOT EXISTS "DeliveryNoteItem" (
    "id" TEXT NOT NULL,
    "deliveryNoteId" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "salesInvoiceItemId" TEXT,
    "productId" TEXT,
    "inventoryItemId" TEXT,
    "sku" TEXT,
    "name" TEXT NOT NULL,
    "quantity" DECIMAL(12, 4) NOT NULL DEFAULT 1,
    "grossWeight" DECIMAL(12, 4) NOT NULL DEFAULT 0,
    "netWeight" DECIMAL(12, 4) NOT NULL DEFAULT 0,
    "fineWeight" DECIMAL(12, 4) NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'DELIVERED',
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DeliveryNoteItem_pkey" PRIMARY KEY ("id")
);

-- 2. TransitDispatch
CREATE TABLE IF NOT EXISTS "TransitDispatch" (
    "id" TEXT NOT NULL,
    "dispatchNumber" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "sourceBranchId" TEXT NOT NULL,
    "destBranchId" TEXT NOT NULL,
    "sourceWarehouseId" TEXT,
    "destWarehouseId" TEXT,
    "stockTransferId" TEXT,
    "transferNumber" TEXT NOT NULL,
    "securitySealNo" TEXT NOT NULL,
    "transportMode" TEXT NOT NULL DEFAULT 'ARMORED_VAN',
    "custodianName" TEXT NOT NULL,
    "vehicleNumber" TEXT,
    "itemCount" INTEGER NOT NULL DEFAULT 0,
    "grossWeightGrams" DECIMAL(12, 4) NOT NULL DEFAULT 0,
    "fineWeightGrams" DECIMAL(12, 4) NOT NULL DEFAULT 0,
    "dispatchedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expectedArrival" TIMESTAMP(3),
    "receivedAt" TIMESTAMP(3),
    "receivingUserId" TEXT,
    "receivingNotes" TEXT,
    "discrepancyReported" BOOLEAN NOT NULL DEFAULT false,
    "discrepancyNotes" TEXT,
    "status" TEXT NOT NULL DEFAULT 'PREPARING',
    "gatePassNo" TEXT NOT NULL,
    "notes" TEXT,
    "dispatchedByUserId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TransitDispatch_pkey" PRIMARY KEY ("id")
);

-- 3. TransitDispatchItem
CREATE TABLE IF NOT EXISTS "TransitDispatchItem" (
    "id" TEXT NOT NULL,
    "transitDispatchId" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "stockTransferItemId" TEXT,
    "inventoryItemId" TEXT,
    "productId" TEXT,
    "sku" TEXT,
    "name" TEXT NOT NULL,
    "quantity" DECIMAL(12, 4) NOT NULL DEFAULT 1,
    "grossWeight" DECIMAL(12, 4) NOT NULL DEFAULT 0,
    "netWeight" DECIMAL(12, 4) NOT NULL DEFAULT 0,
    "fineWeight" DECIMAL(12, 4) NOT NULL DEFAULT 0,
    "receivedQuantity" DECIMAL(12, 4),
    "damagedQuantity" DECIMAL(12, 4),
    "missingQuantity" DECIMAL(12, 4),
    "conditionStatus" TEXT NOT NULL DEFAULT 'INTACT',
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TransitDispatchItem_pkey" PRIMARY KEY ("id")
);

-- 4. InsurancePolicy
CREATE TABLE IF NOT EXISTS "InsurancePolicy" (
    "id" TEXT NOT NULL,
    "policyNumber" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "providerName" TEXT NOT NULL,
    "coverageType" TEXT NOT NULL DEFAULT 'IN_TRANSIT_VALUABLES',
    "sumInsured" DECIMAL(15, 2) NOT NULL,
    "utilizedAmount" DECIMAL(15, 2) NOT NULL DEFAULT 0,
    "startDate" TIMESTAMP(3) NOT NULL,
    "endDate" TIMESTAMP(3) NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "termsAndConditions" TEXT,
    "contactPerson" TEXT,
    "contactPhone" TEXT,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "InsurancePolicy_pkey" PRIMARY KEY ("id")
);

-- 5. ValuableCargo
CREATE TABLE IF NOT EXISTS "ValuableCargo" (
    "id" TEXT NOT NULL,
    "consignmentNumber" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "branchId" TEXT,
    "insurancePolicyId" TEXT,
    "carrierName" TEXT NOT NULL,
    "awbTrackingNumber" TEXT NOT NULL,
    "origin" TEXT NOT NULL,
    "destination" TEXT NOT NULL,
    "cargoType" TEXT NOT NULL DEFAULT 'HIGH_JEWELLERY',
    "shipmentValue" DECIMAL(15, 2) NOT NULL,
    "insuredValue" DECIMAL(15, 2) NOT NULL,
    "securityBagSeal" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'BOOKED',
    "dispatchDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expectedDeliveryDate" TIMESTAMP(3),
    "actualDeliveryDate" TIMESTAMP(3),
    "recipientName" TEXT NOT NULL,
    "recipientContact" TEXT,
    "claimStatus" TEXT NOT NULL DEFAULT 'NONE',
    "claimAmount" DECIMAL(15, 2),
    "claimReason" TEXT,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ValuableCargo_pkey" PRIMARY KEY ("id")
);

-- 6. DeliveryStatusHistory
CREATE TABLE IF NOT EXISTS "DeliveryStatusHistory" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "deliveryNoteId" TEXT,
    "transitDispatchId" TEXT,
    "valuableCargoId" TEXT,
    "previousStatus" TEXT,
    "newStatus" TEXT NOT NULL,
    "changedByUserId" TEXT,
    "changedByName" TEXT,
    "locationName" TEXT,
    "notes" TEXT,
    "timestamp" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DeliveryStatusHistory_pkey" PRIMARY KEY ("id")
);

-- 7. RecipientVerification
CREATE TABLE IF NOT EXISTS "RecipientVerification" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "deliveryNoteId" TEXT NOT NULL,
    "recipientName" TEXT NOT NULL,
    "recipientPhone" TEXT,
    "idProofType" TEXT NOT NULL,
    "idProofNumber" TEXT NOT NULL,
    "verifiedByUserId" TEXT,
    "verifiedByName" TEXT,
    "verificationMethod" TEXT NOT NULL DEFAULT 'DOCUMENT_INSPECTION',
    "signatureData" TEXT,
    "handoverProofNotes" TEXT,
    "verifiedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RecipientVerification_pkey" PRIMARY KEY ("id")
);

-- 8. GatePass
CREATE TABLE IF NOT EXISTS "GatePass" (
    "id" TEXT NOT NULL,
    "gatePassNumber" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "branchId" TEXT,
    "passType" TEXT NOT NULL DEFAULT 'CUSTOMER_DELIVERY',
    "deliveryNoteId" TEXT,
    "transitDispatchId" TEXT,
    "valuableCargoId" TEXT,
    "authorizedByUserId" TEXT,
    "authorizedByName" TEXT,
    "securityOfficerName" TEXT,
    "carrierOrPersonName" TEXT NOT NULL,
    "vehicleNumber" TEXT,
    "sealNumber" TEXT,
    "itemCount" INTEGER NOT NULL DEFAULT 1,
    "grossWeightGrams" DECIMAL(12, 4) NOT NULL DEFAULT 0,
    "validFrom" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "validUntil" TIMESTAMP(3),
    "outTime" TIMESTAMP(3),
    "status" TEXT NOT NULL DEFAULT 'ISSUED',
    "remarks" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GatePass_pkey" PRIMARY KEY ("id")
);

-- Indexes and Unique Constraints
CREATE UNIQUE INDEX IF NOT EXISTS "TransitDispatch_dispatchNumber_key" ON "TransitDispatch"("dispatchNumber");
CREATE UNIQUE INDEX IF NOT EXISTS "InsurancePolicy_policyNumber_key" ON "InsurancePolicy"("policyNumber");
CREATE UNIQUE INDEX IF NOT EXISTS "ValuableCargo_consignmentNumber_key" ON "ValuableCargo"("consignmentNumber");
CREATE UNIQUE INDEX IF NOT EXISTS "GatePass_gatePassNumber_key" ON "GatePass"("gatePassNumber");

CREATE INDEX IF NOT EXISTS "DeliveryNoteItem_deliveryNoteId_idx" ON "DeliveryNoteItem"("deliveryNoteId");
CREATE INDEX IF NOT EXISTS "TransitDispatch_companyId_status_idx" ON "TransitDispatch"("companyId", "status");
CREATE INDEX IF NOT EXISTS "TransitDispatch_sourceBranchId_destBranchId_idx" ON "TransitDispatch"("sourceBranchId", "destBranchId");
CREATE INDEX IF NOT EXISTS "TransitDispatchItem_transitDispatchId_idx" ON "TransitDispatchItem"("transitDispatchId");
CREATE INDEX IF NOT EXISTS "InsurancePolicy_companyId_isActive_idx" ON "InsurancePolicy"("companyId", "isActive");
CREATE INDEX IF NOT EXISTS "ValuableCargo_companyId_branchId_status_idx" ON "ValuableCargo"("companyId", "branchId", "status");
CREATE INDEX IF NOT EXISTS "DeliveryStatusHistory_companyId_idx" ON "DeliveryStatusHistory"("companyId");
CREATE INDEX IF NOT EXISTS "RecipientVerification_deliveryNoteId_idx" ON "RecipientVerification"("deliveryNoteId");
