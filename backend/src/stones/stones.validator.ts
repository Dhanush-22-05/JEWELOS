import { z } from 'zod'

export const CreateDiamondSchema = z.object({
  sku: z.string().max(50, 'Diamond SKU cannot exceed 50 characters').optional(),
  barcode: z.string().optional(),
  name: z.string().max(150).optional(),
  diamondType: z.enum(['NATURAL', 'LAB_GROWN']).optional().default('NATURAL'),
  shape: z.string().min(1, 'Shape is required'),
  cut: z.string().min(1, 'Cut grade is required'),
  color: z.string().min(1, 'Color grade is required'),
  clarity: z.string().min(1, 'Clarity grade is required'),
  carat: z.number({
    error: 'Carat weight must be a valid number.',
  })
    .min(0.01, 'Carat weight must be between 0.01 and 100 carats.')
    .max(100, 'Carat weight must be between 0.01 and 100 carats.'),
  numberOfStones: z.number().int().min(1).optional().default(1),
  lotNumber: z.string().optional().nullable(),
  ratePerCarat: z.number().nonnegative().optional().nullable(),
  sellingPricePerCarat: z.number().nonnegative().optional().nullable(),
  category: z.string().optional().nullable(),
  designName: z.string().optional().nullable(),
  brand: z.string().optional().nullable(),
  description: z.string().optional().nullable(),
  supplierDesignCode: z.string().optional().nullable(),
  dimensions: z.string().optional(),
  polish: z.string().optional(),
  symmetry: z.string().optional(),
  fluorescence: z.string().optional(),
  laserInscription: z.string().optional(),
  origin: z.string().optional(),
  treatment: z.string().optional(),
  certificateNumber: z.string().optional(),
  certificateIssuer: z.string().optional(),
  certificateDate: z.string().optional(),
  costPrice: z.number().nonnegative().optional(),
  sellingPrice: z.number().nonnegative().optional(),
  supplierId: z.string().optional().nullable(),
  supplierName: z.string().optional().nullable(),
  purchaseDate: z.string().optional().nullable(),
  purchaseInvoiceNo: z.string().optional().nullable(),
  taxRate: z.number().nonnegative().max(100).optional(),
  taxAmount: z.number().nonnegative().optional(),
  makingCharge: z.number().nonnegative().optional(),
  warehouseId: z.string().optional().nullable(),
  notes: z.string().optional().nullable(),
})

export const CreateDiamondCertificationSchema = z.object({
  diamondId: z.string().min(1, 'Please select an existing diamond from inventory.'),
  certificateNumber: z.string().min(1, 'Certificate number is required.').max(100, 'Certificate number cannot exceed 100 characters.'),
  certificateIssuer: z.enum(['GIA', 'IGI', 'HRD', 'SGL', 'IN_HOUSE']),
  issueDate: z.string().optional(),
  verificationDate: z.string().optional(),
  certificateUrl: z.string().url('Certificate URL must be a valid URL.').optional().or(z.literal('')),
  laserInscription: z.string().optional(),
  certifiedCarat: z.number({
    error: 'Certified carat weight must be a valid number.',
  })
    .min(0.01, 'Certified carat weight must be between 0.01 and 100 carats.')
    .max(100, 'Certified carat weight must be between 0.01 and 100 carats.'),
  certifiedColor: z.string().min(1, 'Certified color grade is required.'),
  certifiedClarity: z.string().min(1, 'Certified clarity grade is required.'),
  certifiedCut: z.string().min(1, 'Certified cut grade is required.'),
  certifiedPolish: z.string().optional(),
  certifiedSymmetry: z.string().optional(),
  certifiedFluorescence: z.string().optional(),
  notes: z.string().optional(),
})

export const CreateDiamondGradingSchema = z.object({
  diamondId: z.string().min(1),
  carat: z.number({
    error: 'Carat weight must be a valid number.',
  })
    .min(0.01, 'Carat weight must be between 0.01 and 100 carats.')
    .max(100, 'Carat weight must be between 0.01 and 100 carats.'),
  color: z.string().min(1),
  clarity: z.string().min(1),
  cut: z.string().min(1),
  polish: z.string().optional(),
  symmetry: z.string().optional(),
  fluorescence: z.string().optional(),
  measurements: z.string().optional(),
  gradingDate: z.string().optional(),
  graderName: z.string().optional(),
  certificationId: z.string().optional(),
  notes: z.string().optional(),
})

export const CreateDiamondReceiptSchema = z.object({
  supplierId: z.string().optional(),
  purchaseOrderId: z.string().optional(),
  diamondId: z.string().min(1),
  certificationId: z.string().optional(),
  carat: z.number({
    error: 'Carat weight must be a valid number.',
  })
    .min(0.01, 'Carat weight must be between 0.01 and 100 carats.')
    .max(100, 'Carat weight must be between 0.01 and 100 carats.'),
  shape: z.string().optional(),
  color: z.string().optional(),
  clarity: z.string().optional(),
  cut: z.string().optional(),
  quantity: z.number().int().positive().default(1),
  ratePerCarat: z.number().nonnegative().optional(),
  taxRate: z.number().nonnegative().max(100).optional(),
  warehouseId: z.string().min(1),
  locationId: z.string().optional(),
  productId: z.string().optional(),
  notes: z.string().optional(),
})

export const CreateDiamondIssueSchema = z.object({
  diamondId: z.string().optional(),
  inventoryItemId: z.string().optional(),
  carat: z.number().positive(),
  quantity: z.number().int().positive().default(1),
  sourceWarehouseId: z.string().min(1),
  destination: z.enum(['MANUFACTURING', 'DESIGN', 'SETTING', 'BRANCH', 'DEPARTMENT', 'OTHER']),
  recipientName: z.string().optional(),
  employeeId: z.string().optional(),
  purpose: z.string().optional(),
  notes: z.string().optional(),
})

export const CreateGemstoneSchema = z.object({
  code: z.string().max(50).optional(),
  barcode: z.string().max(50).optional(),
  name: z.string().min(1, 'Gemstone name is required.'),
  variety: z.string().optional(),
  color: z.string().optional(),
  origin: z.string().optional(),
  treatment: z.string().optional(),
  qualityGrade: z.string().optional(),
  shape: z.string().optional(),
  clarity: z.string().optional(),
  cut: z.string().optional(),
  carat: z.number().positive().optional(),
  quantity: z.number().positive().optional(),
  warehouseId: z.string().optional(),
  batchLot: z.string().optional(),
  trackingType: z.string().optional(),
  certificationNumber: z.string().optional(),
  certificationIssuer: z.string().optional(),
  certificationDate: z.string().optional(),
  unit: z.string().optional(),
  ratePerUnit: z.number().nonnegative().optional(),
  costPrice: z.number().nonnegative().optional(),
  sellingPrice: z.number().nonnegative().optional(),
})

export const CreateGemstoneReceiptSchema = z.object({
  supplierId: z.string().optional(),
  gemstoneId: z.string().min(1),
  variety: z.string().optional(),
  origin: z.string().optional(),
  treatment: z.string().optional(),
  carat: z.number().positive(),
  quantity: z.number().positive().default(1),
  ratePerCarat: z.number().nonnegative().optional(),
  taxRate: z.number().nonnegative().max(100).optional(),
  warehouseId: z.string().min(1),
  locationId: z.string().optional(),
  productId: z.string().optional(),
  notes: z.string().optional(),
})

export const CreateGemstoneIssueSchema = z.object({
  gemstoneId: z.string().optional(),
  inventoryItemId: z.string().optional(),
  carat: z.number().positive(),
  quantity: z.number().positive().default(1),
  sourceWarehouseId: z.string().min(1),
  destination: z.string().min(1),
  recipientName: z.string().optional(),
  employeeId: z.string().optional(),
  purpose: z.string().optional(),
  notes: z.string().optional(),
})

export const DiamondFilterSchema = z.object({
  shape: z.string().optional(),
  color: z.string().optional(),
  clarity: z.string().optional(),
  cut: z.string().optional(),
  caratMin: z.coerce.number().optional(),
  caratMax: z.coerce.number().optional(),
  status: z.string().optional(),
  warehouseId: z.string().optional(),
  certificateNumber: z.string().optional(),
  laserInscription: z.string().optional(),
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(25),
})

export const GemstoneFilterSchema = z.object({
  name: z.string().optional(),
  variety: z.string().optional(),
  origin: z.string().optional(),
  treatment: z.string().optional(),
  status: z.string().optional(),
  warehouseId: z.string().optional(),
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(25),
})

export const CreateReadyMadeDiamondJewellerySchema = z.object({
  productId: z.string().uuid('Invalid product master ID').optional().nullable(),
  sku: z.string().max(60, 'Design code or SKU cannot exceed 60 characters').optional().nullable(),
  barcode: z.string().max(60, 'Barcode cannot exceed 60 characters').optional().nullable(),
  productCategory: z.string().optional().default('Diamond Jewellery'),
  productType: z.string({
    error: 'Product type is required (e.g. Ring, Necklace, Earrings, Bracelet, Pendant, Bangles, Chain, Other).',
  }).min(1, 'Product type is required.'),
  name: z.string({
    error: 'Product name is required.',
  }).min(1, 'Product name is required.').max(200, 'Product name cannot exceed 200 characters.'),
  designName: z.string().max(150).optional().nullable(),
  brand: z.string().max(100).optional().nullable(),
  description: z.string().max(1000).optional().nullable(),
  metalType: z.string({
    error: 'Metal type is required (e.g. GOLD, PLATINUM, SILVER).',
  }).min(1, 'Metal type is required.'),
  purity: z.string({
    error: 'Metal purity is required (e.g. 18K, 14K, 22K, 950).',
  }).min(1, 'Metal purity is required.'),
  grossWeight: z.number({
    error: 'Gross weight must be a valid positive number in grams.',
  }).positive('Gross weight must be greater than 0.'),
  netWeight: z.number({
    error: 'Net metal weight must be a valid positive number in grams.',
  }).positive('Net metal weight must be greater than 0.'),
  diamondCarat: z.number({
    error: 'Total diamond weight must be a valid number in carats.',
  }).min(0, 'Total diamond weight cannot be negative.').max(500, 'Total diamond weight cannot exceed 500 carats.'),
  diamondStoneCount: z.number().int('Stone count must be a whole number.').min(0).optional().nullable(),
  diamondQuality: z.string().max(60).optional().nullable(),
  certificateIssuer: z.string().max(60).optional().nullable(),
  certificateNumber: z.string().max(100).optional().nullable(),
  certificateDate: z.string().optional().nullable(),
  makingCharge: z.number().min(0, 'Making charges cannot be negative.').optional().nullable(),
  wastagePercent: z.number().min(0, 'Wastage percentage cannot be negative.').max(100).optional().nullable(),
  taxRate: z.number().min(0).max(100).optional().nullable().default(3),
  taxAmount: z.number().min(0).optional().nullable(),
  supplierId: z.string().optional().nullable(),
  supplierName: z.string().max(150).optional().nullable(),
  purchaseInvoiceNo: z.string().max(100).optional().nullable(),
  purchaseDate: z.string().optional().nullable(),
  purchaseReference: z.string().max(200).optional().nullable(),
  quantity: z.number({
    error: 'Quantity received must be at least 1.',
  }).int('Quantity must be an integer.').min(1, 'Quantity must be at least 1 piece.').max(1000, 'Quantity cannot exceed 1000 pieces in a single stock entry.'),
  unitCost: z.number({
    error: 'Purchase cost per piece must be a valid number.',
  }).min(0, 'Purchase cost per piece cannot be negative.'),
  totalCost: z.number().min(0).optional().nullable(),
  sellingPrice: z.number().min(0, 'Selling price cannot be negative.').optional().nullable(),
  warehouseId: z.string().optional().nullable(),
  notes: z.string().max(1000).optional().nullable(),
})


