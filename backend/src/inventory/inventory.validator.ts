import { z } from 'zod'

export const stockReceiptSchema = z.object({
  sku: z.string().trim().max(100).optional(),
  barcode: z.string().trim().max(100).optional(),
  itemCode: z.string().trim().max(100).optional(),
  itemCodeReservationId: z.string().trim().max(100).optional(),
  itemCodeType: z.string().trim().min(1).max(50).optional(),
  name: z.string().trim().min(1, 'Item name is required').max(200),
  itemType: z.enum([
    'JEWELLERY', 'RING', 'NECKLACE', 'BANGLE', 'CHAIN', 'EARRINGS', 'BRACELET', 'PENDANT',
    'ANKLET', 'MANGALSUTRA', 'NOSE_PIN', 'TOE_RING', 'COIN', 'GOLD_BULLION',
    'SILVER_BULLION', 'PLATINUM_BULLION', 'DIAMOND', 'GEMSTONE', 'RAW_MATERIAL',
    'CONSUMABLE', 'OTHER',
  ]).optional().default('JEWELLERY'),
  productId: z.string().trim().optional(),
  requireCatalogueLinkage: z.boolean().optional(),
  categoryId: z.string().trim().optional(),
  companyId: z.string().trim().optional(),
  branchId: z.string().trim().optional(),
  warehouseId: z.string().trim().optional(),
  warehouseName: z.string().trim().max(150).optional(),
  locationId: z.string().trim().optional(),
  batchLot: z.string().trim().max(100).optional(),
  serialNumber: z.string().trim().max(100).optional(),
  purity: z.string().trim().max(50).optional(),
  grossWeight: z.number().nonnegative('Gross weight cannot be negative'),
  netWeight: z.number().nonnegative('Net weight cannot be negative'),
  fineWeight: z.number().nonnegative().optional(),
  stoneWeight: z.number().nonnegative().optional(),
  quantity: z.number().positive('Quantity must be greater than 0').default(1),
  unit: z.string().trim().max(20).optional().default('PIECE'),
  costPrice: z.number().nonnegative().optional().default(0),
  sellingPrice: z.number().nonnegative().optional().default(0),
  wastageWeight: z.number().nonnegative().optional(),
  movementType: z.enum([
    'RECEIPT',
    'OPENING_BALANCE',
    'PRODUCTION_OUTPUT',
    'REPAIR_RECEIPT',
    'SALE_RETURN',
    'METAL_RETURN',
    'KARIGAR_RETURN',
    'PRODUCTION_RETURN',
    'REFINING_RETURN',
  ]).optional().default('RECEIPT'),
  referenceType: z.string().trim().max(50).optional(),
  referenceId: z.string().trim().max(100).optional(),
  reason: z.string().trim().max(255).optional(),
  notes: z.string().trim().max(500).optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
  huid: z
    .string()
    .trim()
    .regex(/^[A-Z0-9]{6}$/i, 'HUID must be a 6-character alphanumeric code')
    .optional()
    .or(z.literal('')),
  tagNumber: z.string().trim().max(100).optional(),
  generateTag: z.boolean().optional(),
}).refine(data => data.grossWeight >= data.netWeight, {
  message: 'Gross weight must be greater than or equal to net weight',
  path: ['grossWeight'],
}).refine(data => Boolean(data.warehouseId || data.warehouseName), {
  message: 'Warehouse selection or custom warehouse name is required',
  path: ['warehouseId'],
}).refine(data => !data.requireCatalogueLinkage || Boolean(data.productId), {
  message: 'Please select a product from the Product Catalogue',
  path: ['productId'],
})

export const stockIssueSchema = z.object({
  inventoryItemId: z.string().trim().optional(),
  productId: z.string().trim().optional(),
  warehouseId: z.string().trim().min(1, 'Warehouse ID is required'),
  locationId: z.string().trim().optional(),
  quantity: z.number().positive('Quantity must be greater than 0'),
  grossWeight: z.number().nonnegative().optional(),
  netWeight: z.number().nonnegative().optional(),
  fineWeight: z.number().nonnegative().optional(),
  wastageWeight: z.number().nonnegative().optional(),
  movementType: z.enum(['ISSUE', 'SALE', 'PRODUCTION_ISSUE', 'REPAIR_ISSUE', 'PURCHASE_RETURN']).optional().default('ISSUE'),
  referenceType: z.string().trim().max(50).optional(),
  referenceId: z.string().trim().max(100).optional(),
  reason: z.string().trim().min(1, 'Reason is required').max(255),
  notes: z.string().trim().max(500).optional(),
})

export const stockTransferRequestSchema = z.object({
  companyId: z.string().trim().optional(),
  transferType: z.enum(['INTRA_BRANCH', 'INTER_BRANCH']).default('INTRA_BRANCH'),
  directDispatch: z.boolean().optional(),
  sourceBranchId: z.string().trim().optional(),
  sourceWarehouseId: z.string().trim().optional(),
  sourceLocationId: z.string().trim().optional(),
  destBranchId: z.string().trim().optional(),
  destWarehouseId: z.string().trim().optional(),
  destLocationId: z.string().trim().optional(),
  reason: z.string().trim().min(1, 'Transfer reason is required').max(255),
  expectedArrivalAt: z.string().datetime().optional(),
  notes: z.string().trim().max(1000).optional(),
  items: z.array(z.object({
    inventoryItemId: z.string().trim().optional(),
    productId: z.string().trim().optional(),
    requestedSku: z.string().trim().optional(),
    requestedName: z.string().trim().optional(),
    quantity: z.number().positive('Quantity must be positive'),
    grossWeight: z.number().nonnegative().optional(),
    netWeight: z.number().nonnegative().optional(),
    fineWeight: z.number().nonnegative().optional(),
  })).min(1, 'At least one item is required in the transfer request'),
}).superRefine((data, ctx) => {
  if (data.transferType === 'INTRA_BRANCH') {
    if (!data.sourceWarehouseId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Source warehouse is required for intra-branch transfers',
        path: ['sourceWarehouseId'],
      })
    }
    if (!data.destWarehouseId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Destination warehouse is required for intra-branch transfers',
        path: ['destWarehouseId'],
      })
    }
    if (data.sourceWarehouseId && data.destWarehouseId && data.sourceWarehouseId === data.destWarehouseId) {
      if (!data.sourceLocationId || !data.destLocationId || data.sourceLocationId === data.destLocationId) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Choose different warehouses or distinct source and destination locations',
          path: ['destWarehouseId'],
        })
      }
    }
  }

  if (data.transferType === 'INTER_BRANCH') {
    if (data.sourceBranchId && data.destBranchId && data.sourceBranchId === data.destBranchId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Inter-branch transfers require different source and destination branches',
        path: ['destBranchId'],
      })
    }
  }

  const itemsWithId = data.items.map(item => item.inventoryItemId).filter(Boolean)
  if (new Set(itemsWithId).size !== itemsWithId.length) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'An inventory item can only be selected once',
      path: ['items'],
    })
  }

  if (data.expectedArrivalAt && new Date(data.expectedArrivalAt) <= new Date()) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'Expected arrival must be in the future',
      path: ['expectedArrivalAt'],
    })
  }
})

export const stockTransferApproveSchema = z.object({
  sourceWarehouseId: z.string().trim().optional(),
  sourceLocationId: z.string().trim().optional(),
  items: z.array(z.object({
    transferItemId: z.string().trim().optional(),
    inventoryItemId: z.string().trim().min(1, 'Inventory item ID is required for allocation'),
    quantity: z.number().positive().optional(),
  })).optional(),
}).optional()

export const stockTransferAllocateSchema = z.object({
  sourceWarehouseId: z.string().trim().min(1, 'Supplying warehouse is required'),
  sourceLocationId: z.string().trim().optional().nullable(),
  items: z.array(z.object({
    transferItemId: z.string().trim().min(1, 'Transfer item ID is required'),
    inventoryItemId: z.string().trim().min(1, 'Inventory item ID is required for allocation'),
    quantity: z.number().positive().optional(),
    grossWeight: z.number().positive().optional(),
    netWeight: z.number().positive().optional(),
    fineWeight: z.number().positive().optional(),
  })).min(1, 'At least one item must be allocated'),
})

export const stockTransferReasonSchema = z.object({
  reason: z.string().trim().min(1, 'A reason is required').max(500),
})

export const stockTransferReceiveSchema = z.object({
  discrepancyNotes: z.string().trim().max(1000).optional(),
  items: z.array(z.object({
    transferItemId: z.string().trim().min(1),
    receivedQuantity: z.number().nonnegative(),
    damagedQuantity: z.number().nonnegative().optional().default(0),
  })).optional(),
}).superRefine((data, ctx) => {
  if (data.items && new Set(data.items.map(item => item.transferItemId)).size !== data.items.length) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'Receipt details may only contain each transfer item once.',
      path: ['items'],
    })
  }
  if (data.items?.some(item => item.damagedQuantity > 0) && !data.discrepancyNotes?.trim()) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'A reason is required when reporting damaged items.',
      path: ['discrepancyNotes'],
    })
  }
}).default({})

export const stockAdjustmentSchema = z.object({
  companyId: z.string().trim().optional(),
  branchId: z.string().trim().optional(),
  warehouseId: z.string().trim().optional(),
  warehouseName: z.string().trim().optional(),
  locationId: z.string().trim().optional(),
  inventoryItemId: z.string().trim().optional(),
  productId: z.string().trim().optional(),
  adjustmentType: z.enum(['INCREASE', 'DECREASE']),
  quantity: z.number().nonnegative('Adjustment quantity cannot be negative').default(1),
  grossWeight: z.number().nonnegative('Gross weight cannot be negative').optional(),
  stoneWeight: z.number().nonnegative('Stone weight cannot be negative').optional(),
  netWeight: z.number().nonnegative('Net weight cannot be negative').optional(),
  fineWeight: z.number().nonnegative('Fine weight cannot be negative').optional(),
  reason: z.string().trim().min(1, 'Adjustment reason is required').max(255),
  notes: z.string().trim().max(2000).optional(),
}).refine(data => Boolean(data.warehouseId || data.warehouseName), {
  message: 'Warehouse ID or warehouse name is required',
  path: ['warehouseId'],
}).refine(data => ((data.quantity ?? 1) > 0 || (data.grossWeight && data.grossWeight > 0)), {
  message: 'Either adjustment quantity or weight must be greater than 0',
  path: ['quantity'],
})

export const updateStockAdjustmentSchema = z.object({
  reason: z.string().trim().min(1, 'Adjustment reason cannot be empty').max(255).optional(),
  notes: z.string().trim().max(2000).optional().nullable(),
  status: z.enum(['PENDING', 'APPROVED', 'REJECTED']).optional(),
  adjustmentType: z.enum(['INCREASE', 'DECREASE']).optional(),
  quantity: z.number().nonnegative('Adjustment quantity cannot be negative').optional(),
  grossWeight: z.number().nonnegative('Gross weight cannot be negative').optional(),
  stoneWeight: z.number().nonnegative('Stone weight cannot be negative').optional(),
  netWeight: z.number().nonnegative('Net weight cannot be negative').optional(),
  fineWeight: z.number().nonnegative('Fine weight cannot be negative').optional(),
})

export const stockCountSessionSchema = z.object({
  companyId: z.string().trim().optional(),
  branchId: z.string().trim().optional(),
  warehouseId: z.string().trim().optional(),
  warehouseName: z.string().trim().optional(),
  notes: z.string().trim().max(500).optional(),
  items: z.array(z.object({
    inventoryItemId: z.string().trim().optional(),
    productId: z.string().trim().optional(),
    locationId: z.string().trim().optional(),
    countedQuantity: z.number().nonnegative('Counted quantity cannot be negative'),
    countedGrossWeight: z.number().nonnegative().optional(),
    notes: z.string().trim().max(255).optional(),
  })).optional(),
}).refine(data => Boolean((data.warehouseId && data.warehouseId.trim().length > 0) || (data.warehouseName && data.warehouseName.trim().length > 0)), {
  message: 'Warehouse ID or Warehouse Name is required',
  path: ['warehouseId'],
})

export const stockCountItemSchema = z.object({
  inventoryItemId: z.string().trim().optional(),
  productId: z.string().trim().optional(),
  locationId: z.string().trim().optional(),
  countedQuantity: z.number().nonnegative('Counted quantity cannot be negative'),
  countedGrossWeight: z.number().nonnegative().optional(),
  notes: z.string().trim().max(255).optional(),
})

export const lowStockThresholdSchema = z.object({
  companyId: z.string().trim().optional(),
  branchId: z.string().trim().optional(),
  warehouseId: z.string().trim().optional(),
  productId: z.string().trim().min(1, 'Product ID is required'),
  minQuantity: z.number().nonnegative('Minimum quantity cannot be negative'),
  maxQuantity: z.number().positive().optional(),
  reorderQuantity: z.number().nonnegative('Reorder quantity cannot be negative'),
  minGrossWeight: z.number().nonnegative().optional(),
  status: z.enum(['ACTIVE', 'INACTIVE']).optional().default('ACTIVE'),
})

export const updateStockCountItemSchema = z.object({
  countedQuantity: z.number().nonnegative('Counted quantity cannot be negative'),
  countedGrossWeight: z.number().nonnegative().optional(),
  notes: z.string().trim().max(255).optional(),
})

export const createReadyMadeJewellerySchema = z.object({
  sku: z.string().max(60, 'Design code or SKU cannot exceed 60 characters').optional().nullable(),
  barcode: z.string().max(60, 'Barcode cannot exceed 60 characters').optional().nullable(),
  productCategory: z.string().optional().default('Jewellery'),
  productType: z.string({
    error: 'Product article type is required (e.g. Ring, Necklace, Earrings, Bracelet, Pendant, Bangles, Chain, Other).',
  }).min(1, 'Product article type is required.'),
  name: z.string({
    error: 'Product name is required.',
  }).min(1, 'Product name is required.').max(200, 'Product name cannot exceed 200 characters.'),
  designName: z.string().max(150).optional().nullable(),
  brand: z.string().max(100).optional().nullable(),
  description: z.string().max(1000).optional().nullable(),
  metalType: z.string({
    error: 'Metal type is required (e.g. GOLD, SILVER, PLATINUM, DIAMOND).',
  }).min(1, 'Metal type is required.'),
  purity: z.string({
    error: 'Metal purity is required (e.g. 22K, 18K, 916, 925, 999).',
  }).min(1, 'Metal purity is required.'),
  grossWeight: z.number({
    error: 'Gross weight must be a valid positive number in grams.',
  }).positive('Gross weight must be greater than 0.'),
  netWeight: z.number({
    error: 'Net metal weight must be a valid positive number in grams.',
  }).positive('Net metal weight must be greater than 0.'),
  stoneWeight: z.number().min(0, 'Stone weight cannot be negative.').optional().nullable(),
  diamondCarat: z.number().min(0, 'Diamond weight cannot be negative.').max(500).optional().nullable(),
  diamondStoneCount: z.number().int('Stone count must be an integer.').min(0).optional().nullable(),
  diamondQuality: z.string().max(60).optional().nullable(),
  certificateIssuer: z.string().max(60).optional().nullable(),
  certificateNumber: z.string().max(100).optional().nullable(),
  certificateDate: z.string().optional().nullable(),
  makingCharge: z.number().min(0, 'Making charges cannot be negative.').optional().nullable(),
  makingChargeType: z.string().optional().nullable(),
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
  huid: z.string().max(12).optional().nullable(),
  unit: z.string().optional().nullable(),
  productId: z.string().optional().nullable(),
  notes: z.string().max(1000).optional().nullable(),
})

export const createGenericMaterialSchema = z.object({
  materialCategory: z.enum([
    'GOLD_BULLION',
    'SILVER_BULLION',
    'PLATINUM_BULLION',
    'RAW_MATERIAL',
    'CONSUMABLE',
  ], {
    error: 'Valid material category is required (GOLD_BULLION, SILVER_BULLION, PLATINUM_BULLION, RAW_MATERIAL, or CONSUMABLE).',
  }),
  name: z.string().trim().min(1, 'Material name is required').max(200),
  sku: z.string().trim().max(100).optional().nullable(),
  productId: z.string().trim().optional().nullable(),
  description: z.string().trim().max(1000).optional().nullable(),
  brand: z.string().trim().max(100).optional().nullable(),
  notes: z.string().trim().max(1000).optional().nullable(),
  image: z.string().trim().max(500).optional().nullable(),

  // Bullion
  metalType: z.enum(['GOLD', 'SILVER', 'PLATINUM']).optional().nullable(),
  purity: z.string().trim().max(60).optional().nullable(),
  materialForm: z.string().trim().max(60).optional().nullable(),
  assayCertificate: z.string().trim().max(100).optional().nullable(),
  assayerName: z.string().trim().max(100).optional().nullable(),
  grossWeight: z.number().min(0, 'Gross weight cannot be negative').optional().nullable(),
  fineWeight: z.number().min(0, 'Fine weight cannot be negative').optional().nullable(),
  weightUnit: z.enum(['GRAM', 'KG']).optional().nullable(),

  // Workshop Raw Materials
  materialType: z.string().trim().max(100).optional().nullable(),
  grade: z.string().trim().max(100).optional().nullable(),
  quantity: z.number().positive('Quantity must be greater than 0').optional().nullable(),
  unit: z.enum(['GRAM', 'KG', 'PIECE', 'MILLILITRE', 'LITRE', 'METRE', 'ROLL', 'PACKET']).optional().nullable(),
  reorderLevel: z.number().min(0).optional().nullable(),

  // Supplier & Purchase
  supplierId: z.string().trim().optional().nullable(),
  supplierName: z.string().trim().max(150).optional().nullable(),
  purchaseInvoiceNo: z.string().trim().max(100).optional().nullable(),
  purchaseDate: z.string().trim().optional().nullable(),
  purchaseType: z.enum(['SUPPLIER_PURCHASE', 'OPENING_STOCK', 'STOCK_ADJUSTMENT', 'INTERNAL_TRANSFER']).optional().default('SUPPLIER_PURCHASE'),
  purchaseRate: z.number().min(0).optional().nullable(),
  subtotal: z.number().min(0).optional().nullable(),
  taxRate: z.number().min(0).max(100).optional().nullable(),
  taxAmount: z.number().min(0).optional().nullable(),
  otherCharges: z.number().min(0).optional().nullable(),
  totalCost: z.number().min(0).optional().nullable(),
  unitCost: z.number().min(0).optional().nullable(),
  sellingPrice: z.number().min(0).optional().nullable(),

  // Warehouse & Stock
  warehouseId: z.string().trim().optional().nullable(),
  warehouseName: z.string().trim().max(150).optional().nullable(),
  locationId: z.string().trim().optional().nullable(),
  batchLot: z.string().trim().max(100).optional().nullable(),
  supplierLotNo: z.string().trim().max(100).optional().nullable(),
  barcode: z.string().trim().max(100).optional().nullable(),
  customBarcode: z.string().trim().max(100).optional().nullable(),
  idempotencyKey: z.string().trim().max(150).optional().nullable(),
}).superRefine((data, ctx) => {
  const isBullion = ['GOLD_BULLION', 'SILVER_BULLION', 'PLATINUM_BULLION'].includes(data.materialCategory)
  if (isBullion) {
    if (!data.grossWeight || data.grossWeight <= 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Gross weight is required and must be greater than zero for bullion materials.',
        path: ['grossWeight'],
      })
    }
  } else {
    if (!data.quantity || data.quantity <= 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Quantity must be greater than zero for workshop raw materials.',
        path: ['quantity'],
      })
    }
  }
})
