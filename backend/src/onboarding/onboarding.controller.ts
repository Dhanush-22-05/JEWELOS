import type { Request, Response, NextFunction } from 'express'
import * as path from 'node:path'
import { onboardingService } from './onboarding.service'
import { createSuccessResponse } from '../common/types/api-response'
import { BadRequestError, ForbiddenError } from '../common/errors/app-error'
import { buildTenantScopeTerms, type AuthenticatedUser } from '../middleware/authorization'
import { StandardPermissions } from '../common/constants/permissions'
import type { DocumentType } from './onboarding.types'
import { VALID_DOCUMENT_TYPES } from './onboarding.types'
import { getAppBaseUrl } from './onboarding-notification.service'

// Helper: get companyId from authenticated user (first active grant)
export function getCompanyIdFromUser(res: Response): string {
  const user = res.locals.authenticatedUser as AuthenticatedUser | undefined
  if (!user) throw new ForbiddenError('Authentication required.')
  const companyId = user.grants[0]?.companyId
  if (!companyId) throw new ForbiddenError('No company access found.')
  return companyId
}

// Helper: check user has HR permission in the target company
export function assertHrPermission(res: Response, targetCompanyId?: string) {
  const user = res.locals.authenticatedUser as AuthenticatedUser | undefined
  if (!user) throw new ForbiddenError('Authentication required.')
  const terms = buildTenantScopeTerms(
    user.grants,
    StandardPermissions.HR_VIEW,
    targetCompanyId ? { companyId: targetCompanyId } : {},
  )
  if (!terms) throw new ForbiddenError('You do not have permission to manage onboarding.')
}

// ============================================================
// HR / Admin Handlers (JWT-protected)
// ============================================================

export async function createInvite(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const user = res.locals.authenticatedUser as AuthenticatedUser | undefined
    const companyId = typeof req.body.companyId === 'string' ? req.body.companyId : user?.grants?.[0]?.companyId
    if (!companyId) throw new BadRequestError('A valid Company ID is required.')
    assertHrPermission(res, companyId)

    const { token, tokenExpiresAt, onboarding, delivery } = await onboardingService.createInvite({
      ...req.body,
      companyId,
      branchId: typeof req.body.branchId === 'string' ? req.body.branchId : user?.grants?.[0]?.branchId,
      createdBy: user?.id,
    })

    const appBaseUrl = getAppBaseUrl()

    // Return link format /onboarding/<token> and fullOnboardingUrl
    res.status(201).json(
      createSuccessResponse(
        {
          onboarding,
          onboardingLink: `/onboarding/${token}`,
          fullOnboardingUrl: `${appBaseUrl}/onboarding/${token}`,
          token,
          tokenExpiresAt,
          delivery,
        },
        'Onboarding invitation created successfully.',
        { requestId: req.id },
      ),
    )
  } catch (err) {
    next(err)
  }
}

export async function listOnboardings(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const companyId = typeof req.query.companyId === 'string' ? req.query.companyId : getCompanyIdFromUser(res)
    const status = typeof req.query.status === 'string' ? req.query.status : undefined
    const search = typeof req.query.search === 'string' ? req.query.search : undefined
    const page = req.query.page ? Number(req.query.page) : 1
    const limit = req.query.limit ? Number(req.query.limit) : 25

    const result = await onboardingService.listOnboardings(companyId, {
      ...(status !== undefined ? { status } : {}),
      ...(search !== undefined ? { search } : {}),
      page,
      limit,
    })
    res.json(createSuccessResponse(result.items, 'Onboarding records retrieved.', { ...result.meta, requestId: req.id }))
  } catch (err) {
    next(err)
  }
}

export async function getOnboardingById(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const id = String(req.params.id)
    const companyId = typeof req.query.companyId === 'string' ? req.query.companyId : getCompanyIdFromUser(res)
    const record = await onboardingService.getOnboarding(id, companyId)
    res.json(createSuccessResponse(record, 'Onboarding record retrieved.', { requestId: req.id }))
  } catch (err) {
    next(err)
  }
}

export async function getOnboardingDocuments(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const id = String(req.params.id)
    const companyId = typeof req.query.companyId === 'string' ? req.query.companyId : getCompanyIdFromUser(res)
    const docs = await onboardingService.getDocumentHistory(id, companyId)
    res.json(createSuccessResponse(docs, 'Onboarding documents retrieved.', { requestId: req.id }))
  } catch (err) {
    next(err)
  }
}

export async function sendInvitation(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const id = String(req.params.id)
    const companyId = getCompanyIdFromUser(res)
    assertHrPermission(res, companyId)
    const clientToken = typeof req.body?.token === 'string' ? req.body.token : undefined
    const result = await onboardingService.sendInvitation(id, companyId, clientToken)
    const appBaseUrl = getAppBaseUrl()
    res.json(createSuccessResponse(
      {
        token: result.token,
        tokenExpiresAt: result.tokenExpiresAt,
        onboardingLink: `/onboarding/${result.token}`,
        fullOnboardingUrl: `${appBaseUrl}/onboarding/${result.token}`,
        delivery: result.delivery,
        onboarding: result.onboarding,
      },
      'Invitation sent successfully.',
      { requestId: req.id },
    ))
  } catch (err) {
    next(err)
  }
}

export async function resendInvitation(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const id = String(req.params.id)
    const companyId = getCompanyIdFromUser(res)
    assertHrPermission(res, companyId)
    const result = await onboardingService.resendInvitation(id, companyId)
    const appBaseUrl = getAppBaseUrl()
    res.json(createSuccessResponse(
      {
        token: result.token,
        tokenExpiresAt: result.tokenExpiresAt,
        onboardingLink: `/onboarding/${result.token}`,
        fullOnboardingUrl: `${appBaseUrl}/onboarding/${result.token}`,
        delivery: result.delivery,
        onboarding: result.onboarding,
      },
      'Invitation resent successfully.',
      { requestId: req.id },
    ))
  } catch (err) {
    next(err)
  }
}

export async function retryEmailDelivery(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const id = String(req.params.id)
    const companyId = getCompanyIdFromUser(res)
    assertHrPermission(res, companyId)
    const clientToken = typeof req.body.token === 'string' ? req.body.token : undefined
    const result = await onboardingService.retryEmailDelivery(id, companyId, clientToken)
    const appBaseUrl = getAppBaseUrl()
    res.json(createSuccessResponse(
      {
        channel: 'email',
        delivery: result.delivery,
        token: result.token,
        tokenExpiresAt: result.tokenExpiresAt,
        onboardingLink: `/onboarding/${result.token}`,
        fullOnboardingUrl: `${appBaseUrl}/onboarding/${result.token}`,
        onboarding: result.onboarding,
      },
      result.delivery.status === 'SENT' ? 'Email invitation sent.' : result.delivery.message || 'Email retry attempted.',
      { requestId: req.id },
    ))
  } catch (err) {
    next(err)
  }
}

export async function retryWhatsAppDelivery(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const id = String(req.params.id)
    const companyId = getCompanyIdFromUser(res)
    assertHrPermission(res, companyId)
    const clientToken = typeof req.body.token === 'string' ? req.body.token : undefined
    const result = await onboardingService.retryWhatsAppDelivery(id, companyId, clientToken)
    const appBaseUrl = getAppBaseUrl()
    res.json(createSuccessResponse(
      {
        channel: 'whatsapp',
        delivery: result.delivery,
        token: result.token,
        tokenExpiresAt: result.tokenExpiresAt,
        onboardingLink: `/onboarding/${result.token}`,
        fullOnboardingUrl: `${appBaseUrl}/onboarding/${result.token}`,
        onboarding: result.onboarding,
      },
      result.delivery.status === 'SENT' ? 'WhatsApp invitation sent.' : result.delivery.message || 'WhatsApp retry attempted.',
      { requestId: req.id },
    ))
  } catch (err) {
    next(err)
  }
}

export async function recordManualWhatsAppOpened(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const id = String(req.params.id)
    const companyId = getCompanyIdFromUser(res)
    assertHrPermission(res, companyId)
    const user = res.locals.authenticatedUser as AuthenticatedUser | undefined
    const result = await onboardingService.recordManualWhatsAppOpened(
      id,
      companyId,
      user?.id,
    )
    res.json(createSuccessResponse(
      result,
      'Manual WhatsApp invitation link opened.',
      { requestId: req.id },
    ))
  } catch (err) {
    next(err)
  }
}

export async function hrVerifyDocument(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const user = res.locals.authenticatedUser as AuthenticatedUser | undefined
    if (!user) throw new ForbiddenError('Authentication required.')
    const id = String(req.params.id)
    const documentId = String(req.params.documentId ?? req.params.docId)
    const companyId = getCompanyIdFromUser(res)
    const { action, rejectionReason } = req.body

    const result = await onboardingService.verifyDocument(
      id,
      documentId,
      action,
      rejectionReason,
      user.id,
      companyId,
    )
    res.json(createSuccessResponse(result, `Document ${action === 'APPROVE' ? 'approved' : 'rejected'}.`, { requestId: req.id }))
  } catch (err) {
    next(err)
  }
}

export async function verifyOnboarding(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const user = res.locals.authenticatedUser as AuthenticatedUser | undefined
    if (!user) throw new ForbiddenError('Authentication required.')
    const id = String(req.params.id)
    const companyId = getCompanyIdFromUser(res)
    const result = await onboardingService.verifyOnboarding(id, user.id, companyId)
    res.json(createSuccessResponse(result, 'Onboarding verified successfully.', { requestId: req.id }))
  } catch (err) {
    next(err)
  }
}

export async function rejectOnboarding(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const user = res.locals.authenticatedUser as AuthenticatedUser | undefined
    if (!user) throw new ForbiddenError('Authentication required.')
    const id = String(req.params.id)
    const companyId = getCompanyIdFromUser(res)
    const result = await onboardingService.rejectOnboarding(id, req.body.reason, user.id, companyId)
    res.json(createSuccessResponse(result, 'Onboarding rejected.', { requestId: req.id }))
  } catch (err) {
    next(err)
  }
}

export async function deleteOnboarding(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const user = res.locals.authenticatedUser as AuthenticatedUser | undefined
    if (!user) throw new ForbiddenError('Authentication required.')
    const id = String(req.params.id)
    const companyId = getCompanyIdFromUser(res)
    assertHrPermission(res, companyId)
    const result = await onboardingService.deleteOnboarding(id, companyId, user.id)
    res.json(createSuccessResponse(result, 'Onboarding application deleted successfully.', { requestId: req.id }))
  } catch (err) {
    next(err)
  }
}

export async function hireEmployee(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const user = res.locals.authenticatedUser as AuthenticatedUser | undefined
    if (!user) throw new ForbiddenError('Authentication required.')
    const id = String(req.params.id)
    const companyId = getCompanyIdFromUser(res)
    assertHrPermission(res, companyId)
    const employee = await onboardingService.hireEmployee(
      { onboardingId: id, dateOfJoining: req.body.dateOfJoining },
      user.id,
      companyId,
    )
    res.status(201).json(createSuccessResponse(employee, 'Employee hired successfully.', { requestId: req.id }))
  } catch (err) {
    next(err)
  }
}

export async function checkEmailAvailability(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const email = typeof req.query.email === 'string' ? req.query.email : ''
    const companyId = typeof req.query.companyId === 'string' ? req.query.companyId : getCompanyIdFromUser(res)
    const result = await onboardingService.checkEmailAvailability(email, companyId)
    res.json(createSuccessResponse(result))
  } catch (err) {
    next(err)
  }
}

export async function checkPhoneAvailability(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const phone = typeof req.query.phone === 'string' ? req.query.phone : ''
    const companyId = typeof req.query.companyId === 'string' ? req.query.companyId : getCompanyIdFromUser(res)
    const result = await onboardingService.checkPhoneAvailability(phone, companyId)
    res.json(createSuccessResponse(result))
  } catch (err) {
    next(err)
  }
}

// HR — serve document file securely
export async function serveDocument(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const id = String(req.params.id)
    const documentId = String(req.params.documentId ?? req.params.docId)
    const companyId = getCompanyIdFromUser(res)
    const { filePath, mimeType, fileName } = await onboardingService.getDocumentFilePath(
      id,
      documentId,
      companyId,
    )

    res.setHeader('Content-Type', mimeType)
    res.setHeader('Content-Disposition', `inline; filename="${fileName}"`)
    res.sendFile(path.resolve(filePath))
  } catch (err) {
    next(err)
  }
}

// ============================================================
// Public / Candidate Handlers (Authenticated by Token in URL/Header)
// ============================================================

export async function candidateGetOnboarding(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const rawParam = typeof req.params.token === 'string' ? req.params.token : ''
    const queryToken = (typeof req.query.invite === 'string' ? req.query.invite : typeof req.query.token === 'string' ? req.query.token : '')
    const isRoleForm = ['admin', 'manager', 'employee', 'watchman'].includes(rawParam.toLowerCase())
    const token = (isRoleForm && queryToken ? queryToken : (!isRoleForm ? rawParam : '')) || queryToken || (res.locals.onboardingToken as string) || ''
    const record = token
      ? await onboardingService.getOnboardingByToken(token)
      : await onboardingService.getOnboarding(res.locals.onboardingId as string)
    res.json(createSuccessResponse(record, 'Onboarding details retrieved.', { requestId: req.id }))
  } catch (err) {
    next(err)
  }
}

export async function candidateGetStatus(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const rawParam = typeof req.params.token === 'string' ? req.params.token : ''
    const queryToken = (typeof req.query.invite === 'string' ? req.query.invite : typeof req.query.token === 'string' ? req.query.token : '')
    const isRoleForm = ['admin', 'manager', 'employee', 'watchman'].includes(rawParam.toLowerCase())
    const token = (isRoleForm && queryToken ? queryToken : (!isRoleForm ? rawParam : '')) || queryToken || (res.locals.onboardingToken as string) || ''
    const record = token
      ? await onboardingService.getOnboardingByToken(token)
      : await onboardingService.getOnboarding(res.locals.onboardingId as string)

    res.json(
      createSuccessResponse(
        {
          id: record.id,
          name: record.name,
          email: record.email,
          phone: record.phone,
          status: record.status,
          verificationStatus: record.verificationStatus,
          emailVerified: record.emailVerified,
          phoneVerified: record.phoneVerified,
          hasPassword: Boolean((record as any).passwordHash || (record as any).hasPassword),
          hasBankDetails: Boolean((record as any).bankDetails || (record as any).hasBankDetails),
          documents: (record as any).documents || [],
          tokenExpiresAt: record.tokenExpiresAt,
        },
        'Onboarding status retrieved.',
        { requestId: req.id },
      ),
    )
  } catch (err) {
    next(err)
  }
}

export async function candidateSendEmailOtp(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const onboardingId = res.locals.onboardingId as string
    const result = await onboardingService.sendEmailOtp(onboardingId)
    res.json(createSuccessResponse(result, 'Email OTP sent.', { requestId: req.id }))
  } catch (err) {
    next(err)
  }
}

export async function candidateVerifyEmailOtp(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const onboardingId = res.locals.onboardingId as string
    const result = await onboardingService.verifyEmailOtp(onboardingId, req.body.otp)
    res.json(createSuccessResponse(result, 'Email verified successfully.', { requestId: req.id }))
  } catch (err) {
    next(err)
  }
}

export async function candidateSendPhoneOtp(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const onboardingId = res.locals.onboardingId as string
    const result = await onboardingService.sendPhoneOtp(onboardingId)
    res.json(createSuccessResponse(result, 'Phone OTP sent.', { requestId: req.id }))
  } catch (err) {
    next(err)
  }
}

export async function candidateVerifyPhoneOtp(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const onboardingId = res.locals.onboardingId as string
    const result = await onboardingService.verifyPhoneOtp(onboardingId, req.body.otp)
    res.json(createSuccessResponse(result, 'Phone verified successfully.', { requestId: req.id }))
  } catch (err) {
    next(err)
  }
}

export async function candidateUpdateProfile(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const onboardingId = res.locals.onboardingId as string
    const result = await onboardingService.updateProfile({
      onboardingId,
      name: req.body.name,
      email: req.body.email,
      phone: req.body.phone,
      password: req.body.password,
      confirmPassword: req.body.confirmPassword,
    })
    res.json(createSuccessResponse(result, 'Profile updated successfully.', { requestId: req.id }))
  } catch (err) {
    next(err)
  }
}

export async function candidateUploadDocument(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const onboardingId = res.locals.onboardingId as string

    if (!req.file) {
      throw new BadRequestError('No file uploaded.')
    }

    const documentType = req.body.documentType as DocumentType
    if (!VALID_DOCUMENT_TYPES.includes(documentType)) {
      throw new BadRequestError(`Invalid document type. Must be one of: ${VALID_DOCUMENT_TYPES.join(', ')}`)
    }

    const doc = await onboardingService.uploadDocument(
      onboardingId,
      documentType,
      req.file.originalname,
      req.file.size,
      req.file.mimetype,
      req.file.path,
    )

    res.status(201).json(createSuccessResponse(doc, 'Document uploaded successfully.', { requestId: req.id }))
  } catch (err) {
    next(err)
  }
}

export async function candidateUpdateBankDetails(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const onboardingId = res.locals.onboardingId as string
    const { accountNumber, accountNumberConfirm } = req.body

    if (accountNumber !== accountNumberConfirm) {
      throw new BadRequestError('Account numbers do not match.')
    }

    const result = await onboardingService.updateBankDetails({
      onboardingId,
      accountHolderName: req.body.accountHolderName,
      accountNumber: req.body.accountNumber,
      ifscCode: req.body.ifscCode,
      bankName: req.body.bankName,
      branchName: req.body.branchName,
    })

    res.json(createSuccessResponse(result, 'Bank details saved.', { requestId: req.id }))
  } catch (err) {
    next(err)
  }
}

export async function candidateSetPassword(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const onboardingId = res.locals.onboardingId as string
    const result = await onboardingService.setPassword(onboardingId, req.body.password)
    res.json(createSuccessResponse(result, 'Password set successfully.', { requestId: req.id }))
  } catch (err) {
    next(err)
  }
}

export async function candidateSubmitOnboarding(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const onboardingId = res.locals.onboardingId as string
    const result = await onboardingService.submitOnboarding(onboardingId)
    res.json(createSuccessResponse(result, 'Onboarding submitted for review.', { requestId: req.id }))
  } catch (err) {
    next(err)
  }
}

export async function candidateSubmitCorrections(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const onboardingId = res.locals.onboardingId as string
    const result = await onboardingService.submitCorrections(onboardingId, req.body?.comments)
    res.json(createSuccessResponse(result, 'Corrections submitted for HR review.', { requestId: req.id }))
  } catch (err) {
    next(err)
  }
}

export async function candidateRecordGoogleForm(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const onboardingId = res.locals.onboardingId as string
    const result = await onboardingService.recordGoogleFormResponse(
      { onboardingId },
      req.body?.responseId,
      req.body?.submittedAt,
    )
    res.json(createSuccessResponse(result, 'Google Form response recorded.', { requestId: req.id }))
  } catch (err) {
    next(err)
  }
}

export async function webhookRecordGoogleForm(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { email, onboardingId, token, responseId, submittedAt } = req.body || {}
    const result = await onboardingService.recordGoogleFormResponse(
      { email, onboardingId, token },
      responseId,
      submittedAt,
    )
    res.json(createSuccessResponse(result, 'Google Form response recorded successfully via webhook.', { requestId: req.id }))
  } catch (err) {
    next(err)
  }
}

export async function hrRecordGoogleForm(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const user = res.locals.authenticatedUser as AuthenticatedUser | undefined
    if (!user) throw new ForbiddenError('Authentication required.')
    const id = String(req.params.id)
    const companyId = getCompanyIdFromUser(res)
    const result = await onboardingService.recordGoogleFormResponse(
      { onboardingId: id },
      req.body?.responseId,
      req.body?.submittedAt,
      companyId,
    )
    res.json(createSuccessResponse(result, 'Google Form response recorded by HR.', { requestId: req.id }))
  } catch (err) {
    next(err)
  }
}

