import { z } from 'zod'

export const createDesignationSchema = z.object({
  body: z.object({
    name: z.string().min(2, 'Designation name is required').max(100),
    title: z.string().max(100).nullish(),
    description: z.string().max(500).nullish(),
    status: z.enum(['ACTIVE', 'INACTIVE']).optional().default('ACTIVE'),
    companyId: z.string().min(1).nullish(),
    departmentId: z.string().nullish(),
  }),
})

export const updateDesignationSchema = z.object({
  params: z.object({
    id: z.string().min(1, 'Designation ID is required'),
  }),
  body: z.object({
    name: z.string().min(2).max(100).optional(),
    title: z.string().max(100).nullish(),
    description: z.string().max(500).nullish(),
    status: z.enum(['ACTIVE', 'INACTIVE']).optional(),
    departmentId: z.string().nullish(),
  }),
})

export const deleteDesignationSchema = z.object({
  params: z.object({
    id: z.string().min(1, 'Designation ID is required'),
  }),
})


