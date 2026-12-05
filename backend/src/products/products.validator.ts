import { z } from 'zod'

export const createCategorySchema = z.object({
  body: z.object({
    name: z.string().min(2, 'Category name is required').max(100),
    description: z.string().max(500).optional(),
    status: z.enum(['ACTIVE', 'INACTIVE']).optional().default('ACTIVE'),
    companyId: z.string().optional(),
    parentCategoryId: z.string().optional(),
  }),
})

export const updateCategorySchema = z.object({
  params: z.object({
    id: z.string().min(1, 'Category ID is required'),
  }),
  body: z.object({
    name: z.string().min(2).max(100).optional(),
    description: z.string().max(500).optional(),
    status: z.enum(['ACTIVE', 'INACTIVE']).optional(),
    parentCategoryId: z.string().optional(),
  }),
})

export const createProductSchema = z.object({
  body: z
    .object({
      sku: z.string().min(2).max(50).optional(),
      barcode: z.string().max(50).optional(),
      name: z.string().min(2, 'Product name is required').max(150),
      description: z.string().max(1000).optional(),
      productType: z
        .enum(['JEWELLERY', 'GOLD_BULLION', 'SILVER_BULLION', 'PLATINUM_BULLION', 'DIAMOND', 'GEMSTONE', 'RAW_MATERIAL', 'CONSUMABLE'])
        .optional()
        .default('JEWELLERY'),
      categoryId: z.string().optional().nullable(),
      collection: z.string().max(100).optional().nullable(),
      brand: z.string().max(100).optional().nullable(),
      metalType: z.string().max(50).optional().default('GOLD'),
      purity: z.string().min(1).max(20).optional().default('22K'),
      grossWeight: z.number().nonnegative('Gross weight must be non-negative').optional().default(0),
      netWeight: z.number().nonnegative('Net weight must be non-negative').optional().default(0),
      fineWeight: z.number().nonnegative().optional(),
      stoneWeight: z.number().nonnegative().optional().default(0),
      makingCharge: z.number().nonnegative().optional().default(0),
      makingChargeType: z.enum(['PERCENTAGE', 'PER_GRAM', 'FIXED']).optional().default('PER_GRAM'),
      labourCharge: z.number().nonnegative().optional().default(0),
      wastagePercent: z.number().nonnegative().optional().default(0),
      taxRate: z.number().min(0).max(100).optional().default(3.0),
      hsnCode: z.string().max(20).optional().default('7113'),
      costPrice: z.number().nonnegative().optional().default(0),
      sellingPrice: z.number().nonnegative().optional().default(0),
      status: z.enum(['ACTIVE', 'INACTIVE', 'DISCONTINUED']).optional().default('ACTIVE'),
      unit: z.string().max(20).optional().default('PIECE'),
      diamondClarity: z.string().max(50).optional().nullable(),
      diamondColor: z.string().max(50).optional().nullable(),
      diamondCut: z.string().max(50).optional().nullable(),
      diamondShape: z.string().max(50).optional().nullable(),
      diamondCarat: z.number().nonnegative().optional().nullable(),
      gemstoneType: z.string().max(100).optional().nullable(),
      certificateNumber: z.string().max(100).optional().nullable(),
      certificateIssuer: z.string().max(100).optional().nullable(),
      metadata: z.record(z.string(), z.unknown()).optional().nullable(),
      companyId: z.string().optional(),
      branchId: z.string().optional(),
    })
    .refine((data) => data.netWeight <= data.grossWeight, {
      message: 'Net weight cannot exceed gross weight',
      path: ['netWeight'],
    }),
})

export const updateProductSchema = z.object({
  params: z.object({
    id: z.string().min(1, 'Product ID is required'),
  }),
  body: z
    .object({
      sku: z.string().min(2).max(50).optional(),
      barcode: z.string().max(50).optional().nullable(),
      name: z.string().min(2).max(150).optional(),
      description: z.string().max(1000).optional().nullable(),
      productType: z
        .enum(['JEWELLERY', 'GOLD_BULLION', 'SILVER_BULLION', 'PLATINUM_BULLION', 'DIAMOND', 'GEMSTONE', 'RAW_MATERIAL', 'CONSUMABLE'])
        .optional(),
      categoryId: z.string().optional().nullable(),
      collection: z.string().max(100).optional().nullable(),
      brand: z.string().max(100).optional().nullable(),
      metalType: z.string().max(50).optional(),
      purity: z.string().min(1).max(20).optional(),
      grossWeight: z.number().nonnegative().optional(),
      netWeight: z.number().nonnegative().optional(),
      fineWeight: z.number().nonnegative().optional(),
      stoneWeight: z.number().nonnegative().optional(),
      makingCharge: z.number().nonnegative().optional(),
      makingChargeType: z.enum(['PERCENTAGE', 'PER_GRAM', 'FIXED']).optional(),
      labourCharge: z.number().nonnegative().optional(),
      wastagePercent: z.number().nonnegative().optional(),
      taxRate: z.number().min(0).max(100).optional(),
      hsnCode: z.string().max(20).optional().nullable(),
      costPrice: z.number().nonnegative().optional(),
      sellingPrice: z.number().nonnegative().optional(),
      status: z.enum(['ACTIVE', 'INACTIVE', 'DISCONTINUED']).optional(),
      unit: z.string().max(20).optional(),
      diamondClarity: z.string().max(50).optional().nullable(),
      diamondColor: z.string().max(50).optional().nullable(),
      diamondCut: z.string().max(50).optional().nullable(),
      diamondShape: z.string().max(50).optional().nullable(),
      diamondCarat: z.number().nonnegative().optional().nullable(),
      gemstoneType: z.string().max(100).optional().nullable(),
      certificateNumber: z.string().max(100).optional().nullable(),
      certificateIssuer: z.string().max(100).optional().nullable(),
      metadata: z.record(z.string(), z.unknown()).optional().nullable(),
    })
    .refine(
      (data) => {
        if (data.grossWeight !== undefined && data.netWeight !== undefined) {
          return data.netWeight <= data.grossWeight
        }
        return true
      },
      {
        message: 'Net weight cannot exceed gross weight',
        path: ['netWeight'],
      }
    ),
})

export const listProductsQuerySchema = z.object({
  query: z.object({
    page: z.coerce.number().min(1).optional().default(1),
    limit: z.coerce.number().min(1).max(1000).optional().default(25),
    search: z.string().optional(),
    categoryId: z.string().optional(),
    status: z.enum(['ACTIVE', 'INACTIVE', 'DISCONTINUED']).optional(),
    metalType: z.string().optional(),
    purity: z.string().optional(),
    productType: z.string().optional(),
    masterType: z.enum(['PRODUCT', 'MATERIAL']).optional(),
    sortBy: z.enum(['createdAt', 'sku', 'name', 'sellingPrice', 'grossWeight', 'costPrice']).optional(),
    sortOrder: z.enum(['asc', 'desc']).optional(),
    companyId: z.string().optional(),
    branchId: z.string().optional(),
  }),
})
