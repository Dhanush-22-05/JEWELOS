import { z } from 'zod'

export const generateTagSchema = z.object({
  inventoryItemId: z.string().trim().min(1, 'Inventory item ID is required'),
  huid: z
    .string()
    .trim()
    .regex(/^[A-Z0-9]{6}$/i, 'HUID must be exactly 6 alphanumeric characters (e.g. AB1234)')
    .optional()
    .or(z.literal('')),
  tagNumber: z.string().trim().max(100).optional().or(z.literal('')),
  prefix: z.string().trim().max(10).optional().default('TAG'),
})

export const generateBatchTagSchema = z.object({
  items: z.array(generateTagSchema).min(1, 'At least one inventory item is required'),
  prefix: z.string().trim().max(10).optional().default('TAG'),
})

export const recordPrintSchema = z.object({
  tagIds: z.array(z.string().trim().min(1)).min(1, 'At least one tag ID is required'),
})

export const assignHuidSchema = z.object({
  huid: z
    .string()
    .trim()
    .regex(/^[A-Z0-9]{6}$/i, 'BIS Hallmark Unique ID (HUID) must be exactly 6 alphanumeric characters (e.g. AB12CD)')
    .optional()
    .nullable()
    .or(z.literal('')),
  mode: z.enum(['ASSIGN_OFFICIAL', 'GENERATE_INTERNAL']).optional().default('ASSIGN_OFFICIAL'),
})

export const listTagsQuerySchema = z.object({
  page: z.coerce.number().int().positive().optional().default(1),
  limit: z.coerce.number().int().positive().max(100).optional().default(20),
  search: z.string().trim().optional(),
  q: z.string().trim().optional(),
  branchId: z.string().trim().optional(),
  category: z.string().trim().optional(),
  metal: z.string().trim().optional(),
  purity: z.string().trim().optional(),
  status: z.string().trim().optional(),
  isPrinted: z
    .enum(['true', 'false', 'ALL'])
    .optional()
    .transform((val) => (val === 'true' ? true : val === 'false' ? false : undefined)),
  startDate: z.string().trim().optional(),
  endDate: z.string().trim().optional(),
  sortBy: z.enum(['createdAt', 'tagNumber', 'price', 'grossWeight']).optional().default('createdAt'),
  sortOrder: z.enum(['asc', 'desc']).optional().default('desc'),
})

export const resolveTagParamSchema = z.object({
  code: z.string().trim().min(1, 'Tag, Barcode, SKU or HUID code is required'),
})
