import { z } from 'zod'

export const createCadModelSchema = z.object({
  cadNumber: z.string().trim().min(1).max(50).optional(),
  name: z.string().trim().min(1, 'Name is required').max(150),
  version: z.string().trim().default('v1.0'),
  designId: z.string().trim().optional().nullable(),
  software: z.string().trim().max(100).optional().nullable(),
  description: z.string().trim().max(1000).optional().nullable(),
  metalWeightEstimate: z.coerce.number().min(0).optional().nullable(),
  diamondWeightEstimate: z.coerce.number().min(0).optional().nullable(),
  gemstoneWeightEstimate: z.coerce.number().min(0).optional().nullable(),
  previewUrl: z.string().trim().optional().nullable(),
  companyId: z.string().trim().optional(),
  branchId: z.string().trim().optional().nullable(),
})

export const updateCadModelSchema = z.object({
  name: z.string().trim().min(1).max(150).optional(),
  version: z.string().trim().optional(),
  designId: z.string().trim().optional().nullable(),
  software: z.string().trim().max(100).optional().nullable(),
  description: z.string().trim().max(1000).optional().nullable(),
  metalWeightEstimate: z.coerce.number().min(0).optional().nullable(),
  diamondWeightEstimate: z.coerce.number().min(0).optional().nullable(),
  gemstoneWeightEstimate: z.coerce.number().min(0).optional().nullable(),
  previewUrl: z.string().trim().optional().nullable(),
})

export const updateCadStatusSchema = z.object({
  status: z.enum(['PENDING', 'APPROVED', 'REJECTED', 'REVISED']),
  approvalNotes: z.string().trim().max(500).optional().nullable(),
})

export const cadQuerySchema = z.object({
  query: z.string().trim().optional(),
  designId: z.string().trim().optional(),
  fileFormat: z.string().trim().optional(),
  status: z.string().trim().optional(),
  software: z.string().trim().optional(),
  companyId: z.string().trim().optional(),
  branchId: z.string().trim().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
})

