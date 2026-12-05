import { z } from 'zod'

export const createCompanySchema = z.object({
  body: z.object({
    name: z.string().min(2, 'Company name must be at least 2 characters').max(100),
    initialBranchName: z.string().min(2).max(100).optional(),
  }),
})

export const updateCompanySchema = z.object({
  params: z.object({
    id: z.string().min(1, 'Company ID is required'),
  }),
  body: z.object({
    name: z.string().min(2).max(100).optional(),
    status: z.enum(['ACTIVE', 'INACTIVE']).optional(),
  }),
})

export const createBranchSchema = z.object({
  params: z.object({
    companyId: z.string().min(1, 'Company ID is required'),
  }),
  body: z.object({
    name: z.string().min(2, 'Branch name must be at least 2 characters').max(100),
    status: z.enum(['ACTIVE', 'INACTIVE']).optional().default('ACTIVE'),
  }),
})

export const updateBranchSchema = z.object({
  params: z.object({
    companyId: z.string().min(1, 'Company ID is required'),
    branchId: z.string().min(1, 'Branch ID is required'),
  }),
  body: z.object({
    name: z.string().min(2).max(100).optional(),
    status: z.enum(['ACTIVE', 'INACTIVE']).optional(),
  }),
})

