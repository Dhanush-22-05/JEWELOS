import { z } from 'zod'
import { IFSC_REGEX } from './onboarding.types'

export const createOnboardingInviteSchema = z.object({
  body: z.object({
    name: z.string().min(2, 'Name must be at least 2 characters.').max(100),
    email: z.string().email('A valid email address is required.'),
    phone: z.string().min(7, 'Phone number is required.').max(20),
    departmentId: z.string().min(1, 'A valid Department is required.'),
    designationId: z.string().min(1, 'A valid Designation is required.'),
    workerCategory: z.enum(['PERMANENT_EMPLOYEE', 'CONTRACT_WORKER']).optional(),
    companyId: z.string().min(1, 'A valid Company ID is required.').optional(),
    branchId: z.string().min(1).nullish(),
  }),
})

export const sendOtpSchema = z.object({
  body: z.object({
    type: z.enum(['EMAIL', 'PHONE']),
  }),
})

export const verifyOtpSchema = z.object({
  body: z.object({
    type: z.enum(['EMAIL', 'PHONE']),
    otp: z.string().length(6, 'OTP must be exactly 6 digits.').regex(/^\d{6}$/, 'OTP must be numeric.'),
  }),
})

export const updateProfileSchema = z.object({
  body: z.object({
    name: z.string().min(2, 'Name must be at least 2 characters.').max(100).optional(),
    email: z.string().email('A valid email address is required.').optional(),
    phone: z.string().min(7, 'Phone number is required.').max(20).optional(),
    password: z.string().min(8, 'Password must be at least 8 characters.').max(128).optional(),
    confirmPassword: z.string().optional(),
  }).refine(data => {
    if (data.password || data.confirmPassword) {
      return data.password === data.confirmPassword
    }
    return true
  }, {
    message: 'Passwords do not match.',
    path: ['confirmPassword'],
  }),
})

export const bankDetailsSchema = z.object({
  body: z.object({
    accountHolderName: z.string().min(2, 'Account holder name is required.').max(100),
    accountNumber: z.string().min(9, 'Account number must be at least 9 digits.').max(18).regex(/^\d+$/, 'Account number must be numeric.'),
    accountNumberConfirm: z.string(),
    ifscCode: z.string().regex(IFSC_REGEX, 'Invalid IFSC code. Format: XXXX0XXXXXX'),
    bankName: z.string().min(2, 'Bank name is required.').max(100),
    branchName: z.string().min(2, 'Branch name is required.').max(100),
  }).refine(data => data.accountNumber === data.accountNumberConfirm, {
    message: 'Account numbers do not match.',
    path: ['accountNumberConfirm'],
  }),
})

export const setPasswordSchema = z.object({
  body: z.object({
    password: z.string().min(8, 'Password must be at least 8 characters.').max(128),
    confirmPassword: z.string().optional(),
  }).refine(data => {
    if (data.confirmPassword !== undefined) {
      return data.password === data.confirmPassword
    }
    return true
  }, {
    message: 'Passwords do not match.',
    path: ['confirmPassword'],
  }),
})

export const verifyDocumentSchema = z.object({
  body: z.object({
    action: z.enum(['APPROVE', 'REJECT']),
    rejectionReason: z.string().min(5, 'Rejection reason must be at least 5 characters.').max(500).optional(),
  }).refine(data => data.action !== 'REJECT' || (data.rejectionReason && data.rejectionReason.trim().length > 0), {
    message: 'Rejection reason is required when rejecting a document.',
    path: ['rejectionReason'],
  }),
})

export const hireEmployeeSchema = z.object({
  body: z.object({
    dateOfJoining: z.string().datetime().optional().or(z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional()),
  }).optional(),
})

export const rejectOnboardingSchema = z.object({
  body: z.object({
    reason: z.string().min(5, 'Rejection reason must be at least 5 characters.').max(500),
  }),
})

export const checkEmailSchema = z.object({
  query: z.object({
    email: z.string().email(),
    companyId: z.string().min(1).optional(),
  }),
})

export const checkPhoneSchema = z.object({
  query: z.object({
    phone: z.string().min(7).max(20),
    companyId: z.string().min(1).optional(),
  }),
})

export const recordGoogleFormSubmissionSchema = z.object({
  body: z.object({
    responseId: z.string().max(200).optional(),
    submittedAt: z.string().datetime().optional().or(z.string().regex(/^\d{4}-\d{2}-\d{2}/).optional()),
    email: z.string().email().optional(),
  }),
})

export const submitCorrectionsSchema = z.object({
  body: z.object({
    comments: z.string().max(1000).optional(),
  }).optional(),
})

