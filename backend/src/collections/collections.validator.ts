import { z } from 'zod'

export const createCollectionSchema = z.object({
  code: z.string().trim().min(1).max(50).optional(),
  name: z.string().trim().min(1, 'Collection name is required').max(150),
  description: z.string().trim().max(1000).optional().nullable(),
  season: z.enum(['FESTIVE', 'WEDDING', 'SPRING_SUMMER', 'AUTUMN_WINTER', 'ALL_SEASON']).default('ALL_SEASON'),
  year: z.coerce.number().int().min(2000).max(2100).default(() => new Date().getFullYear()),
  status: z.enum(['ACTIVE', 'UPCOMING', 'INACTIVE', 'ARCHIVED']).default('ACTIVE'),
  imageUrl: z.string().trim().optional().nullable(),
  bannerUrl: z.string().trim().optional().nullable(),
  startDate: z.coerce.date().optional().nullable(),
  endDate: z.coerce.date().optional().nullable(),
  theme: z.string().trim().max(100).optional().nullable(),
  companyId: z.string().trim().optional(),
  branchId: z.string().trim().optional().nullable(),
  designIds: z.array(z.string().trim()).optional(),
})

export const updateCollectionSchema = createCollectionSchema.partial()

export const addDesignsSchema = z.object({
  designIds: z.array(z.string().trim()).min(1, 'At least one design ID must be provided'),
  notes: z.string().trim().max(500).optional().nullable(),
})

export const collectionQuerySchema = z.object({
  query: z.string().trim().optional(),
  season: z.string().trim().optional(),
  year: z.coerce.number().int().optional(),
  status: z.string().trim().optional(),
  companyId: z.string().trim().optional(),
  branchId: z.string().trim().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
})

