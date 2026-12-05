import { z } from 'zod'

export const createSupplierSchema = z.object({
  body: z.object({
    name: z.string().min(2, 'Supplier name is required').max(150),
    businessName: z.string().max(150).optional(),
    contactPerson: z.string().max(100).optional(),
    phone: z.string().regex(/^[0-9+ -]{8,20}$/, 'Valid phone number is required'),
    alternatePhone: z.string().regex(/^[0-9+ -]{8,20}$/, 'Valid phone number format').optional().or(z.literal('')),
    email: z.string().email('Valid email is required').optional().or(z.literal('')),
    address: z.string().max(500).optional(),
    city: z.string().max(100).optional(),
    state: z.string().max(100).optional(),
    country: z.string().max(100).optional().default('India'),
    pincode: z.string().regex(/^[0-9]{5,10}$/, 'Valid postal code').optional().or(z.literal('')),
    gstin: z.string().regex(/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/, 'Invalid GSTIN format').optional().or(z.literal('')),
    panNo: z.string().regex(/^[A-Z]{5}[0-9]{4}[A-Z]{1}$/, 'Invalid PAN format').optional().or(z.literal('')),
    supplierType: z.enum(['BULLION_DEALER', 'DIAMOND_MERCHANT', 'MANUFACTURER', 'WHOLESALER', 'ARTISAN', 'OTHER']).optional().default('WHOLESALER'),
    status: z.enum(['ACTIVE', 'INACTIVE']).optional().default('ACTIVE'),
    paymentTerms: z.string().max(200).optional(),
    creditLimit: z.number().nonnegative().optional().default(0),
    bankDetails: z.record(z.string(), z.unknown()).optional(),
    notes: z.string().max(1000).optional(),
    companyId: z.string().optional(),
    branchId: z.string().optional(),
  }),
})

export const updateSupplierSchema = z.object({
  params: z.object({
    id: z.string().min(1, 'Supplier ID is required'),
  }),
  body: z.object({
    name: z.string().min(2).max(150).optional(),
    businessName: z.string().max(150).optional(),
    contactPerson: z.string().max(100).optional(),
    phone: z.string().regex(/^[0-9+ -]{8,20}$/).optional(),
    alternatePhone: z.string().optional(),
    email: z.string().email().optional().or(z.literal('')),
    address: z.string().max(500).optional(),
    city: z.string().max(100).optional(),
    state: z.string().max(100).optional(),
    pincode: z.string().optional(),
    gstin: z.string().optional(),
    panNo: z.string().optional(),
    supplierType: z.enum(['BULLION_DEALER', 'DIAMOND_MERCHANT', 'MANUFACTURER', 'WHOLESALER', 'ARTISAN', 'OTHER']).optional(),
    status: z.enum(['ACTIVE', 'INACTIVE']).optional(),
    paymentTerms: z.string().max(200).optional(),
    creditLimit: z.number().nonnegative().optional(),
    bankDetails: z.record(z.string(), z.unknown()).optional(),
    notes: z.string().max(1000).optional(),
  }),
})

export const createVendorRateContractSchema = z.object({
  body: z.object({
    supplierId: z.string().min(1, 'Supplier is required'),
    title: z.string().min(2, 'Contract title is required').max(200),
    metalType: z.enum(['GOLD', 'SILVER', 'PLATINUM', 'DIAMOND', 'ALL']).default('GOLD'),
    purity: z.string().max(50).optional(),
    rateType: z.enum(['FIXED_RATE', 'MC_DISCOUNT_PERCENT', 'PREMIUM_OVER_SPOT', 'FIXED_MC_PER_GRAM', 'CUSTOM']).default('FIXED_RATE'),
    rateValue: z.number().nonnegative('Rate value must be 0 or positive').default(0),
    mcPerGram: z.number().nonnegative().optional(),
    wastagePercent: z.number().min(0).max(100).optional(),
    minOrderQty: z.number().nonnegative().optional(),
    maxOrderQty: z.number().nonnegative().optional(),
    startDate: z.string().min(1, 'Start date is required'),
    endDate: z.string().min(1, 'End date is required'),
    status: z.enum(['ACTIVE', 'EXPIRED', 'PENDING', 'TERMINATED']).default('ACTIVE'),
    terms: z.string().max(2000).optional(),
    notes: z.string().max(1000).optional(),
    companyId: z.string().optional(),
    branchId: z.string().optional(),
  }),
})

export const updateVendorRateContractSchema = z.object({
  params: z.object({
    id: z.string().min(1, 'Contract ID is required'),
  }),
  body: z.object({
    title: z.string().min(2).max(200).optional(),
    metalType: z.enum(['GOLD', 'SILVER', 'PLATINUM', 'DIAMOND', 'ALL']).optional(),
    purity: z.string().max(50).optional(),
    rateType: z.enum(['FIXED_RATE', 'MC_DISCOUNT_PERCENT', 'PREMIUM_OVER_SPOT', 'FIXED_MC_PER_GRAM', 'CUSTOM']).optional(),
    rateValue: z.number().nonnegative().optional(),
    mcPerGram: z.number().nonnegative().optional(),
    wastagePercent: z.number().min(0).max(100).optional(),
    minOrderQty: z.number().nonnegative().optional(),
    maxOrderQty: z.number().nonnegative().optional(),
    startDate: z.string().optional(),
    endDate: z.string().optional(),
    status: z.enum(['ACTIVE', 'EXPIRED', 'PENDING', 'TERMINATED']).optional(),
    terms: z.string().max(2000).optional(),
    notes: z.string().max(1000).optional(),
  }),
})


