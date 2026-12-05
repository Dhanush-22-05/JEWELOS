import { z } from 'zod'

export const createWarehouseSchema = z.object({
  name: z.string().trim().min(1, 'Warehouse name is required').max(150),
  description: z.string().trim().max(500).optional(),
  address: z.string().trim().max(255).optional(),
  city: z.string().trim().max(100).optional(),
  state: z.string().trim().max(100).optional(),
  status: z.enum(['ACTIVE', 'INACTIVE']).optional().default('ACTIVE'),
  companyId: z.string().trim().optional(),
  branchId: z.string().trim().min(1, 'Branch ID is required'),
})

export const updateWarehouseSchema = z.object({
  name: z.string().trim().min(1, 'Warehouse name is required').max(150).optional(),
  description: z.string().trim().max(500).optional(),
  address: z.string().trim().max(255).optional(),
  city: z.string().trim().max(100).optional(),
  state: z.string().trim().max(100).optional(),
  status: z.enum(['ACTIVE', 'INACTIVE']).optional(),
  branchId: z.string().trim().min(1, 'Branch ID cannot be empty').optional(),
})

export const createWarehouseLocationSchema = z.object({
  warehouseId: z.string().trim().min(1, 'Warehouse ID is required'),
  zone: z.string().trim().max(50).nullable().optional(),
  rack: z.string().trim().max(50).nullable().optional(),
  bin: z.string().trim().min(1, 'Bin code is required').max(50),
  barcode: z.string().trim().max(100).nullable().optional(),
  description: z.string().trim().max(255).nullable().optional(),
  status: z.enum(['ACTIVE', 'INACTIVE']).optional().default('ACTIVE'),
})

export const createBarcodeBinSchema = z.object({
  warehouseId: z.string().trim().min(1, 'Warehouse ID is required'),
  bin: z.string().trim().max(50).nullable().optional(),
  zone: z.string().trim().max(50).nullable().optional(),
  rack: z.string().trim().max(50).nullable().optional(),
  barcode: z.string().trim().max(100).nullable().optional(),
  description: z.string().trim().max(255).nullable().optional(),
  status: z.enum(['ACTIVE', 'INACTIVE']).optional().default('ACTIVE'),
})

export const moveStockLocationSchema = z
  .object({
    productBarcode: z.string().trim().min(1, 'Product barcode or identifier is required'),
    destinationWarehouseId: z.string().trim().optional(),
    destinationBinBarcode: z.string().trim().optional(),
    notes: z.string().trim().max(500).optional(),
  })
  .refine(
    (data) => Boolean(data.destinationWarehouseId?.trim() || data.destinationBinBarcode?.trim()),
    { message: 'Destination warehouse is required.' }
  )

export const bulkAssignStockLocationSchema = z.object({
  destinationBinBarcode: z.string().trim().min(1, 'Destination bin barcode is required'),
  inventoryItemIds: z.array(z.string().trim().min(1)).optional(),
  productBarcodes: z.array(z.string().trim().min(1)).optional(),
  notes: z.string().trim().max(500).optional(),
}).refine(
  (data) => (data.inventoryItemIds && data.inventoryItemIds.length > 0) || (data.productBarcodes && data.productBarcodes.length > 0),
  { message: 'At least one inventory item ID or product barcode must be provided.' }
)

export const updateWarehouseLocationSchema = z.object({
  warehouseId: z.string().trim().min(1, 'Warehouse ID cannot be empty').optional(),
  zone: z.string().trim().max(50).nullable().optional(),
  rack: z.string().trim().max(50).nullable().optional(),
  bin: z.string().trim().min(1, 'Bin code is required').max(50).optional(),
  barcode: z.string().trim().max(100).nullable().optional(),
  description: z.string().trim().max(255).nullable().optional(),
  status: z.enum(['ACTIVE', 'INACTIVE']).optional(),
  notes: z.string().trim().max(500).nullable().optional(),
})
