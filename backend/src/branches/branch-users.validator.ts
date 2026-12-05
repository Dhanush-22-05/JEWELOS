import { z } from 'zod'

export const addBranchUserSchema = z.object({
  params: z.object({
    id: z.string().trim().min(1, 'Branch ID is required'),
  }),
  body: z.object({
    name: z
      .string()
      .trim()
      .min(2, 'Full name must be at least 2 characters')
      .max(100, 'Full name cannot exceed 100 characters'),
    email: z
      .string()
      .trim()
      .toLowerCase()
      .email('A valid email address is required'),
    phone: z
      .string()
      .trim()
      .regex(/^[0-9+\s\-()]{7,20}$/, 'Please enter a valid phone number')
      .optional()
      .or(z.literal('')),
    role: z.enum(['ADMIN', 'MANAGER', 'EMPLOYEE']),
  }),
})

export const updateBranchUserRoleSchema = z.object({
  params: z.object({
    id: z.string().trim().min(1, 'Branch ID is required'),
    userId: z.string().trim().min(1, 'User ID is required'),
  }),
  body: z.object({
    role: z.enum(['ADMIN', 'MANAGER', 'EMPLOYEE']),
  }),
})

export const branchUserParamsSchema = z.object({
  params: z.object({
    id: z.string().trim().min(1, 'Branch ID is required'),
    userId: z.string().trim().min(1, 'User ID is required'),
  }),
})

export const branchUsersQuerySchema = z.object({
  params: z.object({
    id: z.string().trim().min(1, 'Branch ID is required'),
  }),
  query: z
    .object({
      search: z.string().trim().optional(),
      role: z.enum(['ADMIN', 'MANAGER', 'EMPLOYEE']).optional(),
      status: z.enum(['ACTIVE', 'PENDING_SETUP']).optional(),
    })
    .optional(),
})

// ─────────────────────────────────────────────────────────────────────────────
// BRANCH LEADER (ADMIN & MANAGER) HIRING VALIDATORS
// ─────────────────────────────────────────────────────────────────────────────

export const hireBranchLeaderSchema = z.object({
  params: z.object({
    id: z.string().trim().min(1, 'Branch ID is required'),
  }),
  body: z.object({
    name: z
      .string()
      .trim()
      .min(2, 'Full name must be at least 2 characters')
      .max(100, 'Full name cannot exceed 100 characters'),
    email: z
      .string()
      .trim()
      .toLowerCase()
      .email('A valid email address is required'),
    phone: z
      .string()
      .trim()
      .regex(
        /^\+?[0-9\s\-()]{8,20}$/,
        'Please enter a valid WhatsApp phone number with country code (e.g. +91 9876543210)',
      ),
    designation: z.enum(['Branch Administrator', 'Branch Manager']),
  }),
})

export const branchLeaderParamsSchema = z.object({
  params: z.object({
    id: z.string().trim().min(1, 'Branch ID is required'),
    onboardingId: z.string().trim().min(1, 'Onboarding ID is required'),
  }),
})

export const verifyBranchLeaderDocumentSchema = z.object({
  params: z.object({
    id: z.string().trim().min(1, 'Branch ID is required'),
    onboardingId: z.string().trim().min(1, 'Onboarding ID is required'),
    docId: z.string().trim().min(1, 'Document ID is required'),
  }),
  body: z.object({
    action: z.enum(['APPROVE', 'REJECT']),
    rejectionReason: z.string().min(3, 'Rejection reason must be at least 3 characters.').max(500).optional(),
  }).refine(data => data.action !== 'REJECT' || (data.rejectionReason && data.rejectionReason.trim().length > 0), {
    message: 'Rejection reason is required when rejecting a document.',
    path: ['rejectionReason'],
  }),
})

export const reviewBranchLeaderSchema = z.object({
  params: z.object({
    id: z.string().trim().min(1, 'Branch ID is required'),
    onboardingId: z.string().trim().min(1, 'Onboarding ID is required'),
  }),
  body: z.object({
    decision: z.enum(['APPROVE', 'REJECT', 'CORRECTION_REQUESTED']),
    reason: z.string().trim().max(500).optional(),
  }).refine(data => data.decision === 'APPROVE' || (data.reason && data.reason.trim().length > 0), {
    message: 'Reason is required when rejecting or requesting corrections.',
    path: ['reason'],
  }),
})


