import { z } from 'zod'

export const createBranchSchema = z.object({
  body: z.object({
    name: z.string().trim().min(2, 'Branch name must be at least 2 characters').max(100, 'Branch name cannot exceed 100 characters'),
    code: z
      .string()
      .trim()
      .regex(/^[A-Za-z0-9-_]{2,10}$/, 'Branch code must be 2-10 alphanumeric characters')
      .transform(v => v.toUpperCase())
      .optional(),
    status: z.enum(['ACTIVE', 'INACTIVE']).optional().default('ACTIVE'),
    companyId: z.string().trim().min(1).optional(),
  }),
})

export const updateBranchSchema = z.object({
  params: z.object({
    id: z.string().trim().min(1, 'Branch ID is required'),
  }),
  body: z.object({
    name: z.string().trim().min(2, 'Branch name must be at least 2 characters').max(100, 'Branch name cannot exceed 100 characters').optional(),
    code: z
      .string()
      .trim()
      .regex(/^[A-Za-z0-9-_]{2,10}$/, 'Branch code must be 2-10 alphanumeric characters')
      .transform(v => v.toUpperCase())
      .optional(),
    status: z.enum(['ACTIVE', 'INACTIVE']).optional(),
  }),
})

export const branchParamsSchema = z.object({
  params: z.object({
    id: z.string().trim().min(1, 'Branch ID is required'),
  }),
})

export const branchQuerySchema = z.object({
  query: z.object({
    search: z.string().trim().optional(),
    status: z.enum(['ACTIVE', 'INACTIVE']).optional(),
    companyId: z.string().trim().optional(),
  }),
})

export const updateBranchStatusSchema = z.object({
  params: z.object({
    id: z.string().trim().min(1, 'Branch ID is required'),
  }),
  body: z.object({
    status: z.enum(['ACTIVE', 'INACTIVE']),
  }),
})
