import { z } from 'zod'

export const createPuritySchema = z.object({
  body: z.object({
    metal: z.enum(['GOLD', 'SILVER', 'PLATINUM']),
    code: z.string().min(1).max(20).transform(s => s.toUpperCase()),
    name: z.string().min(1).max(100),
    purityPercent: z.number().min(0).max(100),
    fineness: z.number().int().min(0).max(1000),
    karat: z.number().min(0).max(24).optional(),
    status: z.enum(['ACTIVE', 'INACTIVE']).optional().default('ACTIVE'),
    companyId: z.string().optional(),
  }),
})

export const createDiamondSchema = z.object({
  body: z.object({
    sku: z.string().max(50).optional(),
    shape: z.enum(['ROUND', 'PRINCESS', 'OVAL', 'CUSHION', 'EMERALD', 'PEAR', 'MARQUISE', 'RADIANT', 'HEART', 'ASSCHER']),
    cut: z.enum(['EXCELLENT', 'VERY_GOOD', 'GOOD', 'FAIR', 'POOR']),
    color: z.enum(['D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M']),
    clarity: z.enum(['FL', 'IF', 'VVS1', 'VVS2', 'VS1', 'VS2', 'SI1', 'SI2', 'I1', 'I2', 'I3']),
    carat: z.number().positive('Carat weight must be positive'),
    dimensions: z.string().max(50).optional(),
    certificateNumber: z.string().max(100).optional(),
    certificateIssuer: z.enum(['GIA', 'IGI', 'HRD', 'SGL', 'IN_HOUSE', 'OTHER']).optional().default('IN_HOUSE'),
    certificateDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    costPrice: z.number().nonnegative().optional().default(0),
    sellingPrice: z.number().nonnegative().optional().default(0),
    status: z.enum(['IN_STOCK', 'MOUNTED', 'SOLD', 'RESERVED']).optional().default('IN_STOCK'),
    companyId: z.string().optional(),
    branchId: z.string().optional(),
  }),
})

export const createGemstoneSchema = z.object({
  body: z.object({
    code: z.string().min(2).max(50).transform(s => s.toUpperCase()),
    name: z.string().min(2).max(100),
    variety: z.string().max(100).optional(),
    color: z.string().max(50).optional(),
    origin: z.string().max(100).optional(),
    treatment: z.string().max(100).optional(),
    qualityGrade: z.string().max(20).optional(),
    unit: z.enum(['CARAT', 'GRAM', 'PIECE']).optional().default('CARAT'),
    ratePerUnit: z.number().nonnegative().optional().default(0),
    status: z.enum(['ACTIVE', 'INACTIVE']).optional().default('ACTIVE'),
    companyId: z.string().optional(),
  }),
})

export const createUomSchema = z.object({
  body: z.object({
    code: z.string().min(1).max(20).transform(s => s.toUpperCase()),
    name: z.string().min(1).max(50),
    symbol: z.string().min(1).max(10),
    baseUnitCode: z.string().max(20).optional(),
    conversionFactor: z.number().positive().optional().default(1),
    status: z.enum(['ACTIVE', 'INACTIVE']).optional().default('ACTIVE'),
  }),
})

