import { z } from 'zod'

export const publicSubmitFeedbackSchema = z.object({
  token: z.string().min(1, 'Feedback token is required'),
  rating: z.number().int().min(1, 'Rating must be at least 1 star').max(5, 'Rating cannot exceed 5 stars'),
  category: z.enum([
    'PRODUCT_QUALITY',
    'SIZING_CUSTOMIZATION',
    'BILLING_PRICING',
    'CUSTOMER_SERVICE',
    'DELIVERY_DELAY',
    'OTHER',
  ]).default('OTHER'),
  comments: z.string().max(2000, 'Comments cannot exceed 2000 characters').optional().nullable(),
})

export const generateFeedbackLinkSchema = z.object({
  invoiceId: z.string().optional(),
  invoiceNumber: z.string().optional(),
  customerId: z.string().optional(),
  customerName: z.string().min(1, 'Customer name is required'),
  customerMobile: z.string().min(10, 'Valid customer mobile is required'),
  customerEmail: z.string().email().optional().or(z.literal('')).nullable(),
  companyId: z.string().optional(),
  branchId: z.string().optional().nullable(),
})

export const sendFeedbackLinkSchema = z.object({
  token: z.string().optional(),
  ticketNumber: z.string().optional(),
  feedbackId: z.string().optional(),
  channel: z.enum(['WHATSAPP', 'EMAIL', 'BOTH']),
  customerMobile: z.string().optional(),
  customerEmail: z.string().email().optional().or(z.literal('')).nullable(),
  customerName: z.string().optional(),
  invoiceNumber: z.string().optional(),
  productName: z.string().optional(),
  feedbackUrl: z.string().optional(),
})

export const manageFeedbackTicketSchema = z.object({
  status: z.enum(['OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED']).optional(),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'URGENT']).optional(),
  assignedToEmployeeId: z.string().optional().nullable(),
  assignedToEmployeeName: z.string().optional().nullable(),
  internalNotes: z.string().max(3000).optional().nullable(),
  staffResponse: z.string().max(3000).optional().nullable(),
}).strict() // Rejects any extra keys like rating or comments so staff cannot alter customer rating

