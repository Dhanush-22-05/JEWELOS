import type { Prisma } from '@prisma/client'

export interface SupplierDto {
  name: string
  businessName?: string
  contactPerson?: string
  phone: string
  alternatePhone?: string
  email?: string
  address?: string
  city?: string
  state?: string
  country?: string
  pincode?: string
  gstin?: string
  panNo?: string
  supplierType?: string
  status?: string
  paymentTerms?: string
  creditLimit?: number
  bankDetails?: Record<string, unknown>
  notes?: string
  companyId?: string
  branchId?: string
}

export type SupplierRecord = Prisma.SupplierGetPayload<{
  include: {
    company: { select: { id: true; name: true } }
    branch: { select: { id: true; name: true } }
  }
}>

export interface VendorRateContractDto {
  supplierId: string
  title: string
  metalType?: string
  purity?: string
  rateType?: string
  rateValue?: number
  mcPerGram?: number
  wastagePercent?: number
  minOrderQty?: number
  maxOrderQty?: number
  startDate: string | Date
  endDate: string | Date
  status?: string
  terms?: string
  notes?: string
  companyId?: string
  branchId?: string
}

export type VendorRateContractRecord = Prisma.VendorRateContractGetPayload<{
  include: {
    supplier: { select: { id: true; name: true; phone: true; businessName: true; gstin: true } }
    company: { select: { id: true; name: true } }
    branch: { select: { id: true; name: true } }
  }
}>


