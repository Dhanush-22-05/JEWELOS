import { Router } from 'express'
import multer from 'multer'
import * as path from 'node:path'
import * as fs from 'node:fs'
import { createHash } from 'node:crypto'
import type { RequestHandler, Request, Response, NextFunction } from 'express'
import { prisma } from '../lib/prisma'
import { requireAuth } from '../middleware/require-auth'
import { requirePermission } from '../middleware/authorization'
import { StandardPermissions } from '../common/constants/permissions'
import { validateRequest } from '../common/middleware/validate'
import {
  createOnboardingInviteSchema,
  sendOtpSchema,
  verifyOtpSchema,
  updateProfileSchema,
  bankDetailsSchema,
  setPasswordSchema,
  verifyDocumentSchema,
  hireEmployeeSchema,
  rejectOnboardingSchema,
  checkEmailSchema,
  checkPhoneSchema,
  recordGoogleFormSubmissionSchema,
  submitCorrectionsSchema,
} from './onboarding.validator'
import {
  createInvite,
  listOnboardings,
  getOnboardingById,
  getOnboardingDocuments,
  sendInvitation,
  resendInvitation,
  deleteOnboarding,
  retryEmailDelivery,
  retryWhatsAppDelivery,
  recordManualWhatsAppOpened,
  hrVerifyDocument,
  verifyOnboarding,
  rejectOnboarding,
  hireEmployee,
  checkEmailAvailability,
  checkPhoneAvailability,
  serveDocument,
  candidateGetOnboarding,
  candidateGetStatus,
  candidateSendEmailOtp,
  candidateVerifyEmailOtp,
  candidateSendPhoneOtp,
  candidateVerifyPhoneOtp,
  candidateUpdateProfile,
  candidateUploadDocument,
  candidateUpdateBankDetails,
  candidateSetPassword,
  candidateSubmitOnboarding,
  candidateSubmitCorrections,
  candidateRecordGoogleForm,
  webhookRecordGoogleForm,
  hrRecordGoogleForm,
} from './onboarding.controller'

// ============================================================
// Token Validation Middleware for Public Onboarding Routes
// ============================================================
export const requireTokenParam: RequestHandler = async (req: Request, res: Response, next: NextFunction) => {
  const authHeader = req.headers.authorization || ''
  const bearerToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : ''
  const rawParam = typeof req.params.token === 'string' ? req.params.token : ''
  const queryToken = (typeof req.query.invite === 'string' ? req.query.invite : typeof req.query.token === 'string' ? req.query.token : '')

  const isRoleForm = ['admin', 'manager', 'employee', 'watchman'].includes(rawParam.toLowerCase())
  const isNamedSubpath = ['applications', 'branches', 'steps', 'company', 'public', 'invites', 'activate', 'review'].includes(rawParam.toLowerCase())

  if (isNamedSubpath && !queryToken) {
    return next('route')
  }

  const token = (isRoleForm && queryToken ? queryToken : (!isRoleForm ? rawParam : '')) || queryToken || bearerToken

  if (!token) {
    if (isRoleForm) {
      return next('route')
    }
    res.status(401).json({ code: 'UNAUTHORIZED', message: 'Onboarding token is required.' })
    return
  }

  res.locals.onboardingToken = token
  const tokenHash = createHash('sha256').update(token).digest('hex')

  try {
    const record = await prisma.employeeOnboarding.findFirst({
      where: {
        OR: [{ tokenHash }, { tokenHash: token }],
      },
      select: { id: true, tokenExpiresAt: true, status: true },
    })

    if (!record) {
      // Check OnboardingInvite table as well
      const invite = await prisma.onboardingInvite.findFirst({
        where: {
          OR: [{ tokenHash }, { tokenHash: token }],
        },
        select: { id: true, expiresAt: true, status: true, usedAt: true },
      })

      if (invite) {
        if (invite.expiresAt < new Date()) {
          res.status(410).json({ code: 'TOKEN_EXPIRED', message: 'This onboarding link has expired or is invalid.' })
          return
        }
        if (invite.status === 'ACCEPTED' || invite.usedAt) {
          res.status(410).json({ code: 'ALREADY_COMPLETED', message: 'This onboarding process has already been completed.' })
          return
        }
        res.locals.onboardingId = invite.id
        res.locals.isInvite = true
        return next()
      }

      res.status(410).json({ code: 'TOKEN_EXPIRED', message: 'This onboarding link has expired or is invalid.' })
      return
    }

    if (record.tokenExpiresAt < new Date()) {
      res.status(410).json({ code: 'TOKEN_EXPIRED', message: 'This onboarding link has expired or is invalid.' })
      return
    }

    if (record.status === 'HIRED') {
      res.status(410).json({ code: 'ALREADY_COMPLETED', message: 'This onboarding process has already been completed.' })
      return
    }

    res.locals.onboardingId = record.id
    next()
  } catch (err) {
    next(err)
  }
}

// ============================================================
// Multer Configuration
// ============================================================
const UPLOAD_BASE = path.resolve(process.cwd(), 'uploads', 'onboarding')

const storage = multer.diskStorage({
  destination: (req: Request, _file, cb) => {
    const onboardingId = res_locals_onboardingId(req)
    const dir = path.join(UPLOAD_BASE, onboardingId)
    fs.mkdirSync(dir, { recursive: true })
    cb(null, dir)
  },
  filename: (_req: Request, file, cb) => {
    const timestamp = Date.now()
    const ext = path.extname(file.originalname).toLowerCase()
    cb(null, `${timestamp}${ext}`)
  },
})

function res_locals_onboardingId(req: any): string {
  return req.res?.locals?.onboardingId || 'temp'
}

const upload = multer({
  storage,
  limits: { fileSize: 1048576 }, // 1MB envelope max
  fileFilter: (_req, file, cb) => {
    const allowed = ['image/jpeg', 'image/jpg', 'image/png', 'application/pdf']
    if (allowed.includes(file.mimetype)) {
      cb(null, true)
    } else {
      cb(new Error('Only JPEG, PNG, and PDF files are allowed.'))
    }
  },
})

// ============================================================
// ADMIN / MANAGER ROUTER: /api/v1/employees/onboarding
// ============================================================
export const employeeOnboardingAdminRoutes = Router()

employeeOnboardingAdminRoutes.use(
  requireAuth,
  requirePermission(StandardPermissions.HR_VIEW),
)

employeeOnboardingAdminRoutes.post('/invite', validateRequest(createOnboardingInviteSchema), createInvite)
employeeOnboardingAdminRoutes.get('/', listOnboardings)
employeeOnboardingAdminRoutes.get('/check-email', checkEmailAvailability)
employeeOnboardingAdminRoutes.get('/check-phone', checkPhoneAvailability)
employeeOnboardingAdminRoutes.get('/:id', getOnboardingById)
employeeOnboardingAdminRoutes.get('/:id/documents', getOnboardingDocuments)
employeeOnboardingAdminRoutes.get('/:id/documents/:documentId/file', serveDocument)
employeeOnboardingAdminRoutes.get('/:id/documents/:docId/file', serveDocument)
employeeOnboardingAdminRoutes.post('/:id/verify', verifyOnboarding)
employeeOnboardingAdminRoutes.post(
  '/:id/documents/:documentId/verify',
  validateRequest(verifyDocumentSchema),
  hrVerifyDocument,
)
employeeOnboardingAdminRoutes.post(
  '/:id/documents/:docId/verify',
  validateRequest(verifyDocumentSchema),
  hrVerifyDocument,
)
employeeOnboardingAdminRoutes.post('/:id/reject', validateRequest(rejectOnboardingSchema), rejectOnboarding)
employeeOnboardingAdminRoutes.post('/:id/send-invite', sendInvitation)
employeeOnboardingAdminRoutes.post('/:id/resend-invite', resendInvitation)
employeeOnboardingAdminRoutes.post('/:id/retry-email', retryEmailDelivery)
employeeOnboardingAdminRoutes.post('/:id/retry-whatsapp', retryWhatsAppDelivery)
employeeOnboardingAdminRoutes.post('/:id/manual-whatsapp-opened', recordManualWhatsAppOpened)
employeeOnboardingAdminRoutes.post('/:id/hire', validateRequest(hireEmployeeSchema), hireEmployee)
employeeOnboardingAdminRoutes.post(
  '/:id/google-form-response',
  validateRequest(recordGoogleFormSubmissionSchema),
  hrRecordGoogleForm,
)
employeeOnboardingAdminRoutes.delete('/:id', requirePermission(StandardPermissions.HR_DELETE), deleteOnboarding)

// ============================================================
// PUBLIC ONBOARDING ROUTER: /api/v1/onboarding/:token/...
// ============================================================
export const publicEmployeeOnboardingRoutes = Router()

// Public availability checks & webhooks
publicEmployeeOnboardingRoutes.get('/check-email', checkEmailAvailability)
publicEmployeeOnboardingRoutes.get('/check-phone', checkPhoneAvailability)
publicEmployeeOnboardingRoutes.post(
  '/google-form/webhook',
  validateRequest(recordGoogleFormSubmissionSchema),
  webhookRecordGoogleForm,
)

// Token-parameterized routes
publicEmployeeOnboardingRoutes.get('/:token', requireTokenParam, candidateGetOnboarding)
publicEmployeeOnboardingRoutes.get('/:token/status', requireTokenParam, candidateGetStatus)
publicEmployeeOnboardingRoutes.post(
  '/:token/send-email-otp',
  requireTokenParam,
  candidateSendEmailOtp,
)
publicEmployeeOnboardingRoutes.post(
  '/:token/send-phone-otp',
  requireTokenParam,
  candidateSendPhoneOtp,
)
publicEmployeeOnboardingRoutes.post(
  '/:token/verify-email-otp',
  requireTokenParam,
  validateRequest(verifyOtpSchema),
  candidateVerifyEmailOtp,
)
publicEmployeeOnboardingRoutes.post(
  '/:token/verify-phone-otp',
  requireTokenParam,
  validateRequest(verifyOtpSchema),
  candidateVerifyPhoneOtp,
)
publicEmployeeOnboardingRoutes.put(
  '/:token/profile',
  requireTokenParam,
  validateRequest(updateProfileSchema),
  candidateUpdateProfile,
)
publicEmployeeOnboardingRoutes.post(
  '/:token/documents',
  requireTokenParam,
  upload.single('file'),
  candidateUploadDocument,
)
publicEmployeeOnboardingRoutes.put(
  '/:token/bank-details',
  requireTokenParam,
  validateRequest(bankDetailsSchema),
  candidateUpdateBankDetails,
)
publicEmployeeOnboardingRoutes.post(
  '/:token/password',
  requireTokenParam,
  validateRequest(setPasswordSchema),
  candidateSetPassword,
)
publicEmployeeOnboardingRoutes.post(
  '/:token/submit',
  requireTokenParam,
  candidateSubmitOnboarding,
)
publicEmployeeOnboardingRoutes.post(
  '/:token/submit-corrections',
  requireTokenParam,
  validateRequest(submitCorrectionsSchema),
  candidateSubmitCorrections,
)
publicEmployeeOnboardingRoutes.post(
  '/:token/google-form-response',
  requireTokenParam,
  validateRequest(recordGoogleFormSubmissionSchema),
  candidateRecordGoogleForm,
)

