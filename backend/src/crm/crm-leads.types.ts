import { z } from 'zod'

export const CrmLeadStageEnum = z.enum(['LEAD', 'OPPORTUNITY', 'NEGOTIATION', 'WON', 'LOST'])
export const CrmLeadSourceEnum = z.enum(['WALK_IN', 'WEBSITE', 'REFERRAL', 'EXHIBITION', 'PHONE_CALL'])
export const CrmInteractionTypeEnum = z.enum(['CALL', 'STORE_VISIT', 'WHATSAPP', 'EMAIL', 'NOTE', 'QUOTE_SENT'])

export const createCrmLeadSchema = z.object({
  customerId: z.string().optional().nullable(),
  productId: z.string().optional().nullable(),
  productSku: z.string().optional().nullable(),
  customerName: z.string().min(1, 'Customer name is required'),
  mobile: z.string().min(3, 'Customer mobile is required'),
  stage: CrmLeadStageEnum.default('LEAD'),
  productInterest: z.string().min(1, 'Product interest is required'),
  estimatedValue: z.coerce.number().min(0).default(0),
  source: CrmLeadSourceEnum.default('WALK_IN'),
  leadScore: z.coerce.number().int().min(0).max(100).default(50),
  nextFollowUp: z.string().optional().nullable(),
  assignedTo: z.string().optional().nullable(),
  assignedToEmployeeId: z.string().optional().nullable(),
  notes: z.string().optional().nullable(),
})

export type CreateCrmLeadInput = z.infer<typeof createCrmLeadSchema>

export const updateCrmLeadSchema = z.object({
  stage: CrmLeadStageEnum.optional(),
  productInterest: z.string().min(1).optional(),
  estimatedValue: z.coerce.number().min(0).optional(),
  source: CrmLeadSourceEnum.optional(),
  leadScore: z.coerce.number().int().min(0).max(100).optional(),
  nextFollowUp: z.string().optional().nullable(),
  assignedTo: z.string().optional().nullable(),
  assignedToEmployeeId: z.string().optional().nullable(),
  notes: z.string().optional().nullable(),
  lostReason: z.string().optional().nullable(),
})

export type UpdateCrmLeadInput = z.infer<typeof updateCrmLeadSchema>

export const convertCrmLeadSchema = z.object({
  convertedInvoiceId: z.string().min(1, 'A valid completed sales invoice ID is required for conversion'),
  notes: z.string().optional().nullable(),
})

export type ConvertCrmLeadInput = z.infer<typeof convertCrmLeadSchema>

export const addCrmLeadInteractionSchema = z.object({
  type: CrmInteractionTypeEnum.default('CALL'),
  summary: z.string().min(1, 'Interaction summary is required'),
  outcome: z.string().optional().nullable(),
  scheduledAt: z.string().optional().nullable(),
  completedAt: z.string().optional().nullable(),
  performedBy: z.string().optional().nullable(),
  nextFollowUp: z.string().optional().nullable(),
})

export type AddCrmLeadInteractionInput = z.infer<typeof addCrmLeadInteractionSchema>

export const listCrmLeadsQuerySchema = z.object({
  stage: z.string().optional(),
  source: z.string().optional(),
  search: z.string().optional(),
  overdueOnly: z.enum(['true', 'false']).optional(),
  assignedTo: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(500).default(100),
  offset: z.coerce.number().int().min(0).default(0),
})

export type ListCrmLeadsQuery = z.infer<typeof listCrmLeadsQuerySchema>

export interface CrmLeadMetrics {
  totalInquiries: number
  activePipeline: number
  wonCount: number
  lostCount: number
  actualConvertedRevenue: number
  conversionRate: number
  overdueFollowUpCount: number
}
