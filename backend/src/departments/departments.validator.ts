import { z } from 'zod'

export const createDepartmentSchema = z.object({
  body: z.object({
    name: z.string().min(2, 'Department name is required').max(100),
    description: z.string().max(500).nullish(),
    status: z.enum(['ACTIVE', 'INACTIVE']).optional().default('ACTIVE'),
    companyId: z.string().min(1, 'Company ID is required').nullish(),
  }),
})

export const updateDepartmentSchema = z.object({
  params: z.object({  
    id: z.string().min(1, 'Department ID is required'),
  }),
  body: z.object({
    name: z.string().min(2).max(100).optional(),
    description: z.string().max(500).nullish(),
    status: z.enum(['ACTIVE', 'INACTIVE']).optional(),
  }),
})

export const deleteDepartmentSchema = z.object({
  params: z.object({
    id: z.string().min(1, 'Department ID is required'),
  }),
})



