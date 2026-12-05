import { z } from 'zod'

export const createDesignSchema = z.object({
  designNumber: z.string().trim().min(1).max(50).optional(),
  name: z.string().trim().min(1, 'Design name is required').max(150),
  description: z.string().trim().max(1000).optional().nullable(),
  category: z.string().trim().min(1, 'Category is required').max(100),
  categoryId: z.string().trim().optional().nullable(),
  metal: z.string().trim().min(1, 'Metal is required').max(50),
  purity: z.string().trim().min(1, 'Purity is required').max(50),
  style: z.string().trim().max(100).optional().nullable(),
  status: z.enum(['ACTIVE', 'DEVELOPMENT', 'ARCHIVED', 'INACTIVE']).default('ACTIVE'),
  expectedGrossWeight: z.coerce.number().min(0).default(0),
  expectedNetWeight: z.coerce.number().min(0).default(0),
  laborChargePerGram: z.coerce.number().min(0).default(0),
  makingChargeType: z.enum(['PER_GRAM', 'FIXED', 'PERCENTAGE']).default('PER_GRAM'),
  mainImage: z.string().trim().optional().nullable(),
  gallery: z.array(z.string().trim()).default([]),
  metadata: z.record(z.string(), z.unknown()).optional().nullable(),
  companyId: z.string().trim().optional(),
  branchId: z.string().trim().optional().nullable(),
})

export const updateDesignSchema = createDesignSchema.partial()

export const designQuerySchema = z.object({
  query: z.string().trim().optional(),
  category: z.string().trim().optional(),
  metal: z.string().trim().optional(),
  style: z.string().trim().optional(),
  status: z.string().trim().optional(),
  companyId: z.string().trim().optional(),
  branchId: z.string().trim().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
})
