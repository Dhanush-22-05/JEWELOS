import { randomBytes, createHash, randomInt } from 'node:crypto'
import bcrypt from 'bcryptjs'
import { Prisma } from '@prisma/client'
import { prisma } from '../lib/prisma'
import {
  BadRequestError,
  ConflictError,
  NotFoundError,
  ForbiddenError,
  TooManyRequestsError,
} from '../common/errors/app-error'
import type {
  CreateOnboardingInviteDto,
  UpdateBankDetailsDto,
  UpdateProfileDto,
  HireEmployeeDto,
  DocumentType,
} from './onboarding.types'
import {
  VALID_DOCUMENT_TYPES,
  DOCUMENT_SIZE_LIMITS,
  IFSC_REGEX,
  ACTIVE_ONBOARDING_STATUSES,
} from './onboarding.types'
import {
  onboardingNotificationService,
  getAppBaseUrl,
  validateGoogleFormUrl,
  isPlaceholderGoogleFormUrl,
  type InvitationDeliveryResult,
} from './onboarding-notification.service'

// ============================================================
// Phone Normalization
// ============================================================
export function normalizePhone(raw: string): string {
  // Strip all non-digits except a leading +
  let cleaned = raw.replace(/[\s\-.()+]/g, '')
  // If starts with 91 and has 12 digits, strip 91
  if (cleaned.startsWith('91') && cleaned.length === 12) {
    cleaned = cleaned.slice(2)
  }
  // If starts with 0 and has 11 digits, strip 0
  if (cleaned.startsWith('0') && cleaned.length === 11) {
    cleaned = cleaned.slice(1)
  }
  return cleaned
}

// ============================================================
// Mask bank account number (show only last 4)
// ============================================================
export function maskAccountNumber(accountNumber: string): string {
  if (accountNumber.length <= 4) return accountNumber
  return 'X'.repeat(accountNumber.length - 4) + accountNumber.slice(-4)
}

// ============================================================
// Create audit log entry
// ============================================================
async function addAuditLog(
  onboardingId: string,
  action: string,
  performedBy?: string,
  performedByName?: string,
  details?: Prisma.InputJsonValue,
  reason?: string,
) {
  await prisma.onboardingAuditLog.create({
    data: {
      onboardingId,
      action,
      ...(performedBy != null ? { performedBy } : {}),
      ...(performedByName != null ? { performedByName } : {}),
      details: details ?? Prisma.JsonNull,
      ...(reason != null ? { reason } : {}),
    },
  })
}

// ============================================================
// Check if all required docs are uploaded (latest)
// ============================================================
export async function getDocumentStatus(onboardingId: string) {
  const docs = await prisma.onboardingDocument.findMany({
    where: { onboardingId, isLatest: true },
    select: { id: true, documentType: true, status: true, rejectionReason: true, version: true, fileName: true, fileSize: true, mimeType: true, verifiedAt: true, createdAt: true },
  })
  const uploaded = new Set(docs.map(d => d.documentType))
  const allUploaded = VALID_DOCUMENT_TYPES.every(t => uploaded.has(t))
  const allApproved = VALID_DOCUMENT_TYPES.every(t =>
    docs.some(d => d.documentType === t && d.status === 'APPROVED'),
  )
  const anyRejected = docs.some(d => d.status === 'REJECTED')
  return { allUploaded, allApproved, anyRejected, docs }
}

// ============================================================
// SERVICE CLASS
// ============================================================
export class OnboardingService {
  // ----------------------------------------------------------
  // Create Invitation
  // ----------------------------------------------------------
  async createInvite(dto: CreateOnboardingInviteDto) {
    const normalizedPhone = normalizePhone(dto.phone)
    const emailLower = dto.email.toLowerCase().trim()

    // Duplicate email checks
    const [existingUserEmail, existingEmployeeEmail, existingOnboardingEmail] = await Promise.all([
      prisma.user.findFirst({ where: { email: { equals: emailLower, mode: 'insensitive' } }, select: { id: true } }),
      prisma.employee.findFirst({ where: { email: { equals: emailLower, mode: 'insensitive' }, companyId: dto.companyId }, select: { id: true } }),
      prisma.employeeOnboarding.findFirst({
        where: {
          email: { equals: emailLower, mode: 'insensitive' },
          companyId: dto.companyId,
          status: { in: ACTIVE_ONBOARDING_STATUSES },
        },
        select: { id: true },
      }),
    ])

    if (existingUserEmail || existingEmployeeEmail || existingOnboardingEmail) {
      throw new ConflictError('This email address is already registered or has an active onboarding request.')
    }

    // Duplicate phone checks
    const [existingEmployeePhone, existingOnboardingPhone] = await Promise.all([
      prisma.employee.findFirst({ where: { phone: normalizedPhone, companyId: dto.companyId }, select: { id: true } }),
      prisma.employeeOnboarding.findFirst({
        where: {
          normalizedPhone,
          companyId: dto.companyId,
          status: { in: ACTIVE_ONBOARDING_STATUSES },
        },
        select: { id: true },
      }),
    ])

    if (existingEmployeePhone || existingOnboardingPhone) {
      throw new ConflictError('This phone number is already registered or has an active onboarding request.')
    }

    // Validate department and designation belong to company
    const [dept, desig] = await Promise.all([
      prisma.department.findFirst({ where: { id: dto.departmentId, companyId: dto.companyId }, select: { id: true } }),
      prisma.designation.findFirst({ where: { id: dto.designationId, companyId: dto.companyId }, select: { id: true } }),
    ])
    if (!dept) throw new BadRequestError('Department not found in this company.')
    if (!desig) throw new BadRequestError('Designation not found in this company.')

    // Generate token
    const rawToken = randomBytes(32).toString('base64url')
    const tokenHash = createHash('sha256').update(rawToken).digest('hex')
    const tokenExpiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000) // 7 days

    const onboarding = await prisma.employeeOnboarding.create({
      data: {
        companyId: dto.companyId,
        ...(dto.branchId != null ? { branchId: dto.branchId } : {}),
        departmentId: dto.departmentId,
        designationId: dto.designationId,
        workerCategory: dto.workerCategory || 'PERMANENT_EMPLOYEE',
        name: dto.name.trim(),
        email: emailLower,
        phone: dto.phone.trim(),
        normalizedPhone,
        tokenHash,
        tokenExpiresAt,
        emailDeliveryStatus: 'PENDING',
        whatsappDeliveryStatus: 'PENDING',
        invitationSentAt: null,
        status: 'ONBOARDING_INVITED',
        ...(dto.createdBy != null ? { createdBy: dto.createdBy } : {}),
      },
      include: {
        department: { select: { id: true, name: true } },
        designation: { select: { id: true, name: true } },
      },
    })

    await addAuditLog(onboarding.id, 'ONBOARDING_CREATED', dto.createdBy, undefined, {
      name: dto.name,
      email: emailLower,
      departmentId: dto.departmentId,
      designationId: dto.designationId,
    })

    // Return unhashed token once, NEVER log it
    // Invitation is created but not dispatched yet; explicit send is required
    return {
      onboarding,
      token: rawToken,
      tokenExpiresAt,
      delivery: {
        email: { status: 'PENDING' as const, message: 'Invitation record created. Click Send Invitation Link to dispatch.' },
        whatsapp: { status: 'PENDING' as const, message: 'Invitation record created. Click Send Invitation Link to dispatch.' },
      },
    }
  }

  // ----------------------------------------------------------
  // Send Email OTP
  // ----------------------------------------------------------
  async sendEmailOtp(onboardingId: string, companyId?: string) {
    const record = await this._getAndValidate(onboardingId, companyId)
    return this._sendOtp(record.id, 'EMAIL', record.email, record.name, record.companyId)
  }

  // ----------------------------------------------------------
  // Send Phone OTP
  // ----------------------------------------------------------
  async sendPhoneOtp(onboardingId: string, companyId?: string) {
    const record = await this._getAndValidate(onboardingId, companyId)
    return this._sendOtp(record.id, 'PHONE', record.normalizedPhone, record.name, record.companyId)
  }

  private async _sendOtp(
    onboardingId: string,
    type: 'EMAIL' | 'PHONE',
    target: string,
    candidateName?: string,
    companyId?: string,
  ) {
    const now = new Date()
    const oneHourAgo = new Date(now.getTime() - 60 * 60 * 1000)

    // Rate limit: max 3 OTPs per hour per target+type
    const recentCount = await prisma.onboardingOtp.count({
      where: {
        onboardingId,
        type,
        target,
        createdAt: { gte: oneHourAgo },
      },
    })
    if (recentCount >= 3) {
      throw new BadRequestError('Too many OTP requests. Please wait before requesting another OTP.')
    }

    // Check resend cooldown
    const latestOtp = await prisma.onboardingOtp.findFirst({
      where: { onboardingId, type, verifiedAt: null },
      orderBy: { createdAt: 'desc' },
      select: { resendAvailableAt: true },
    })
    if (latestOtp && latestOtp.resendAvailableAt > now) {
      const cooldownSeconds = Math.ceil((latestOtp.resendAvailableAt.getTime() - now.getTime()) / 1000)
      throw new BadRequestError(`Please wait ${cooldownSeconds} seconds before requesting another OTP.`)
    }

    // Generate new 6-digit OTP
    const rawOtp = randomInt(100000, 999999).toString()
    const otpHash = createHash('sha256').update(rawOtp).digest('hex')
    const expiresAt = new Date(now.getTime() + 10 * 60 * 1000)      // 10 minutes
    const resendAvailableAt = new Date(now.getTime() + 60 * 1000)   // 60 seconds

    // For EMAIL: Dispatch via verified SMTP/configured provider BEFORE persisting DB record or invalidating old OTPs
    if (type === 'EMAIL') {
      let companyName = 'JewelOS'
      if (companyId) {
        const comp = await prisma.company.findUnique({
          where: { id: companyId },
          select: { name: true },
        })
        if (comp?.name) companyName = comp.name
      }

      const emailResult = await onboardingNotificationService.sendEmailOtp(
        target,
        candidateName || 'Candidate',
        rawOtp,
        companyName,
      )

      if (emailResult.status !== 'SENT') {
        throw new BadRequestError(emailResult.message || 'Failed to dispatch email verification code.')
      }
    }

    // Invalidate old OTPs only after successful dispatch
    await prisma.onboardingOtp.updateMany({
      where: { onboardingId, type, verifiedAt: null, expiresAt: { gt: now } },
      data: { expiresAt: now },
    })

    await prisma.onboardingOtp.create({
      data: {
        onboardingId,
        type,
        target,
        otpHash,
        expiresAt,
        resendAvailableAt,
        attempts: 0,
      },
    })

    await addAuditLog(onboardingId, type === 'EMAIL' ? 'EMAIL_OTP_SENT' : 'PHONE_OTP_SENT', undefined, undefined, {
      type,
    })

    // Return delivery status without logging OTP
    return {
      cooldownSeconds: 60,
      otpSentAt: now,
      message: `OTP sent to ${type === 'EMAIL' ? 'email' : 'phone'}. Valid for 10 minutes.`,
    }
  }

  // ----------------------------------------------------------
  // Verify Email OTP
  // ----------------------------------------------------------
  async verifyEmailOtp(onboardingId: string, otp: string, companyId?: string) {
    const record = await this._getAndValidate(onboardingId, companyId)
    await this._verifyOtp(record.id, 'EMAIL', otp)

    const nextStatus = record.phoneVerified ? 'CONTACT_VERIFIED' : 'CONTACT_VERIFICATION_PENDING'
    await prisma.employeeOnboarding.update({
      where: { id: record.id },
      data: {
        emailVerified: true,
        emailVerifiedAt: new Date(),
        status: record.status === 'ONBOARDING_INVITED' ? nextStatus : record.status,
      },
    })

    await addAuditLog(record.id, 'EMAIL_VERIFIED', undefined, undefined, { email: record.email })
    return { verified: true }
  }

  // ----------------------------------------------------------
  // Verify Phone OTP
  // ----------------------------------------------------------
  async verifyPhoneOtp(onboardingId: string, otp: string, companyId?: string) {
    const record = await this._getAndValidate(onboardingId, companyId)
    await this._verifyOtp(record.id, 'PHONE', otp)

    const nextStatus = record.emailVerified ? 'CONTACT_VERIFIED' : 'CONTACT_VERIFICATION_PENDING'
    await prisma.employeeOnboarding.update({
      where: { id: record.id },
      data: {
        phoneVerified: true,
        phoneVerifiedAt: new Date(),
        status: record.status === 'ONBOARDING_INVITED' ? nextStatus : record.status,
      },
    })

    await addAuditLog(record.id, 'PHONE_VERIFIED', undefined, undefined, { phone: record.normalizedPhone })
    return { verified: true }
  }

  private async _verifyOtp(onboardingId: string, type: 'EMAIL' | 'PHONE', otp: string) {
    const now = new Date()
    const latestOtp = await prisma.onboardingOtp.findFirst({
      where: { onboardingId, type, verifiedAt: null, expiresAt: { gt: now } },
      orderBy: { createdAt: 'desc' },
    })

    if (!latestOtp) {
      throw new BadRequestError('OTP has expired or does not exist. Please request a new OTP.')
    }

    if (latestOtp.attempts >= 5) {
      throw new BadRequestError('Maximum OTP attempts exceeded. Please request a new OTP.')
    }

    // Increment attempts first (prevent timing attacks)
    await prisma.onboardingOtp.update({
      where: { id: latestOtp.id },
      data: { attempts: { increment: 1 } },
    })

    const inputHash = createHash('sha256').update(otp).digest('hex')
    if (inputHash !== latestOtp.otpHash) {
      const attemptsLeft = 5 - (latestOtp.attempts + 1)
      await addAuditLog(onboardingId, type === 'EMAIL' ? 'EMAIL_OTP_FAILED' : 'PHONE_OTP_FAILED', undefined, undefined, {
        attemptsLeft,
      })
      throw new BadRequestError(`Invalid OTP. ${attemptsLeft} attempt${attemptsLeft !== 1 ? 's' : ''} remaining.`)
    }

    await prisma.onboardingOtp.update({
      where: { id: latestOtp.id },
      data: { verifiedAt: now },
    })
  }

  // ----------------------------------------------------------
  // Update Profile (Candidate)
  // ----------------------------------------------------------
  async updateProfile(dto: UpdateProfileDto, companyId?: string) {
    const record = await this._getAndValidate(dto.onboardingId, companyId)

    const updates: Prisma.EmployeeOnboardingUpdateInput = {}
    let emailChanged = false
    let phoneChanged = false

    if (dto.name && dto.name.trim() !== record.name) {
      updates.name = dto.name.trim()
    }

    if (dto.email) {
      const emailLower = dto.email.toLowerCase().trim()
      if (emailLower !== record.email.toLowerCase()) {
        // Check uniqueness
        const [existingUser, existingEmp, existingOnb] = await Promise.all([
          prisma.user.findFirst({ where: { email: { equals: emailLower, mode: 'insensitive' } }, select: { id: true } }),
          prisma.employee.findFirst({ where: { email: { equals: emailLower, mode: 'insensitive' }, companyId: record.companyId }, select: { id: true } }),
          prisma.employeeOnboarding.findFirst({
            where: {
              email: { equals: emailLower, mode: 'insensitive' },
              companyId: record.companyId,
              status: { in: ACTIVE_ONBOARDING_STATUSES },
              id: { not: record.id },
            },
            select: { id: true },
          }),
        ])

        if (existingUser || existingEmp || existingOnb) {
          throw new ConflictError('This email address is already registered or in use by another onboarding.')
        }

        updates.email = emailLower
        updates.emailVerified = false
        updates.emailVerifiedAt = null
        emailChanged = true
      }
    }

    if (dto.phone) {
      const normalizedPhone = normalizePhone(dto.phone)
      if (normalizedPhone !== record.normalizedPhone) {
        const [existingEmp, existingOnb] = await Promise.all([
          prisma.employee.findFirst({ where: { phone: normalizedPhone, companyId: record.companyId }, select: { id: true } }),
          prisma.employeeOnboarding.findFirst({
            where: {
              normalizedPhone,
              companyId: record.companyId,
              status: { in: ACTIVE_ONBOARDING_STATUSES },
              id: { not: record.id },
            },
            select: { id: true },
          }),
        ])

        if (existingEmp || existingOnb) {
          throw new ConflictError('This phone number is already registered or in use by another onboarding.')
        }

        updates.phone = dto.phone.trim()
        updates.normalizedPhone = normalizedPhone
        updates.phoneVerified = false
        updates.phoneVerifiedAt = null
        phoneChanged = true
      }
    }

    if (dto.password) {
      updates.passwordHash = await bcrypt.hash(dto.password, 10)
    }

    if (emailChanged || phoneChanged) {
      updates.status = 'CONTACT_VERIFICATION_PENDING'
    }

    const updated = await prisma.employeeOnboarding.update({
      where: { id: record.id },
      data: updates,
    })

    if (emailChanged) {
      await addAuditLog(record.id, 'EMAIL_CHANGED', undefined, undefined, { newEmail: updates.email as string })
    }
    if (phoneChanged) {
      await addAuditLog(record.id, 'PHONE_CHANGED', undefined, undefined, { newPhone: updates.normalizedPhone as string })
    }
    if (dto.name && dto.name.trim() !== record.name) {
      await addAuditLog(record.id, 'NAME_UPDATED', undefined, undefined, { newName: dto.name })
    }
    if (dto.password) {
      await addAuditLog(record.id, 'ONBOARDING_PASSWORD_SET', undefined, undefined, {})
    }

    return this._maskResponse(updated)
  }

  // ----------------------------------------------------------
  // Upload Document
  // ----------------------------------------------------------
  async uploadDocument(
    onboardingId: string,
    documentType: DocumentType,
    fileName: string,
    fileSize: number,
    mimeType: string,
    filePath: string,
    companyId?: string,
  ) {
    const record = await this._getAndValidate(onboardingId, companyId)

    if (!VALID_DOCUMENT_TYPES.includes(documentType)) {
      throw new BadRequestError(`Invalid document type: ${documentType}`)
    }

    const limits = DOCUMENT_SIZE_LIMITS[documentType]
    if (fileSize < limits.min || fileSize > limits.max) {
      const minKB = Math.round(limits.min / 1024)
      const maxKB = Math.round(limits.max / 1024)
      throw new BadRequestError(
        `File size for ${documentType} must be between ${minKB}KB and ${maxKB}KB. Uploaded: ${Math.round(fileSize / 1024)}KB (${fileSize} bytes)`,
      )
    }

    // Get existing version for this documentType
    const existing = await prisma.onboardingDocument.findFirst({
      where: { onboardingId, documentType, isLatest: true },
      select: { id: true, version: true },
    })

    const isReplace = !!existing
    const newVersion = existing ? existing.version + 1 : 1

    // Mark previous document version as not latest
    if (existing) {
      await prisma.onboardingDocument.update({
        where: { id: existing.id },
        data: { isLatest: false },
      })
    }

    const isCorrection =
      record.status === 'CORRECTION_REQUIRED' ||
      record.status === 'REUPLOAD_REQUIRED' ||
      record.status === 'CORRECTIONS_IN_PROGRESS'

    const doc = await prisma.onboardingDocument.create({
      data: {
        onboardingId,
        documentType,
        fileName,
        fileSize,
        mimeType,
        filePath,
        status: 'PENDING_VERIFICATION',
        version: newVersion,
        isLatest: true,
        correctionRound: record.correctionRound || 0,
      },
    })

    // Update status if currently in correction mode or contact verified
    if (isCorrection) {
      await prisma.employeeOnboarding.update({
        where: { id: onboardingId },
        data: { status: 'CORRECTIONS_IN_PROGRESS' },
      })
    } else if (record.status === 'CONTACT_VERIFIED') {
      await prisma.employeeOnboarding.update({
        where: { id: onboardingId },
        data: { status: 'DOCUMENTS_IN_PROGRESS' },
      })
    }

    await addAuditLog(
      onboardingId,
      isReplace ? 'DOCUMENT_REPLACED' : 'DOCUMENT_UPLOADED',
      undefined,
      undefined,
      { documentType, version: newVersion, fileName, fileSize, correctionRound: record.correctionRound || 0 },
    )

    return doc
  }

  // ----------------------------------------------------------
  // Verify Document (HR/Manager)
  // ----------------------------------------------------------
  async verifyDocument(
    onboardingId: string,
    documentId: string,
    action: 'APPROVE' | 'REJECT',
    rejectionReason: string | undefined,
    verifiedById: string,
    companyId?: string,
  ) {
    const record = await this._getAndValidate(onboardingId, companyId)

    const doc = await prisma.onboardingDocument.findFirst({
      where: { id: documentId, onboardingId, isLatest: true },
    })
    if (!doc) throw new NotFoundError('Document not found or is not the latest version.')

    if (action === 'REJECT' && (!rejectionReason || rejectionReason.trim().length === 0)) {
      throw new BadRequestError('Rejection reason is required when rejecting a document.')
    }

    await prisma.onboardingDocument.update({
      where: { id: documentId },
      data: {
        status: action === 'APPROVE' ? 'APPROVED' : 'REJECTED',
        rejectionReason: action === 'REJECT' ? (rejectionReason ?? null) : null,
        verifiedAt: new Date(),
        verifiedById,
      },
    })

    await addAuditLog(
      onboardingId,
      action === 'APPROVE' ? 'DOCUMENT_APPROVED' : 'DOCUMENT_REJECTED',
      verifiedById,
      undefined,
      { documentId, documentType: doc.documentType },
      action === 'REJECT' ? rejectionReason : undefined,
    )

    // Recompute overall verification state
    const { allApproved, anyRejected } = await getDocumentStatus(onboardingId)

    if (anyRejected) {
      const isAlreadyInCorrection =
        record.status === 'CORRECTION_REQUIRED' ||
        record.status === 'REUPLOAD_REQUIRED' ||
        record.status === 'CORRECTIONS_IN_PROGRESS'
      const nextCorrectionRound = isAlreadyInCorrection ? (record.correctionRound || 0) : (record.correctionRound || 0) + 1

      await prisma.employeeOnboarding.update({
        where: { id: onboardingId },
        data: {
          verificationStatus: 'REUPLOAD_REQUIRED',
          status: 'CORRECTION_REQUIRED',
          correctionRound: nextCorrectionRound,
        },
      })

      await addAuditLog(
        onboardingId,
        'CORRECTION_REQUESTED',
        verifiedById,
        undefined,
        {
          documentId,
          documentType: doc.documentType,
          correctionRound: nextCorrectionRound,
          rejectionReason,
        },
        rejectionReason,
      )
    } else if (allApproved) {
      // If all documents are approved, mark as ready or under verification
      await prisma.employeeOnboarding.update({
        where: { id: onboardingId },
        data: { verificationStatus: 'PENDING' },
      })
    }

    return { success: true, action }
  }

  // ----------------------------------------------------------
  // Update Bank Details
  // ----------------------------------------------------------
  async updateBankDetails(dto: UpdateBankDetailsDto, companyId?: string) {
    await this._getAndValidate(dto.onboardingId, companyId)

    if (!IFSC_REGEX.test(dto.ifscCode.toUpperCase())) {
      throw new BadRequestError('Invalid IFSC code. Format must be: XXXX0XXXXXX (11 chars)')
    }

    const maskedAccountNumber = maskAccountNumber(dto.accountNumber)

    const bankDetails = {
      accountHolderName: dto.accountHolderName,
      maskedAccountNumber,
      accountNumber: dto.accountNumber,
      ifscCode: dto.ifscCode.toUpperCase(),
      bankName: dto.bankName,
      branchName: dto.branchName,
    }

    await prisma.employeeOnboarding.update({
      where: { id: dto.onboardingId },
      data: { bankDetails },
    })

    await addAuditLog(dto.onboardingId, 'BANK_DETAILS_VERIFIED', undefined, undefined, {
      ifscCode: dto.ifscCode.toUpperCase(),
      bankName: dto.bankName,
      branchName: dto.branchName,
    })

    return {
      accountHolderName: dto.accountHolderName,
      maskedAccountNumber,
      ifscCode: dto.ifscCode.toUpperCase(),
      bankName: dto.bankName,
      branchName: dto.branchName,
    }
  }

  // ----------------------------------------------------------
  // Set Password
  // ----------------------------------------------------------
  async setPassword(onboardingId: string, password: string, companyId?: string) {
    await this._getAndValidate(onboardingId, companyId)

    const passwordHash = await bcrypt.hash(password, 10)

    await prisma.employeeOnboarding.update({
      where: { id: onboardingId },
      data: { passwordHash },
    })

    await addAuditLog(onboardingId, 'ONBOARDING_PASSWORD_SET', undefined, undefined, {})

    return { success: true }
  }

  // ----------------------------------------------------------
  // Submit Onboarding
  // ----------------------------------------------------------
  async submitOnboarding(onboardingId: string, companyId?: string) {
    const record = await this._getAndValidate(onboardingId, companyId)

    if (!record.emailVerified) throw new BadRequestError('Email must be verified before submission.')
    if (!record.phoneVerified) throw new BadRequestError('Phone must be verified before submission.')
    if (!record.passwordHash) throw new BadRequestError('Password must be set before submission.')
    if (!record.bankDetails) throw new BadRequestError('Bank details must be provided before submission.')

    const { allUploaded } = await getDocumentStatus(onboardingId)
    if (!allUploaded) {
      throw new BadRequestError('All 6 required documents must be uploaded before submission.')
    }

    await prisma.employeeOnboarding.update({
      where: { id: onboardingId },
      data: { status: 'SUBMITTED', submittedAt: new Date() },
    })

    await addAuditLog(onboardingId, 'ONBOARDING_SUBMITTED', undefined, undefined, {})

    return { success: true, status: 'SUBMITTED' }
  }

  // ----------------------------------------------------------
  // Submit Corrections (Candidate resubmits after re-uploading rejected documents)
  // ----------------------------------------------------------
  async submitCorrections(onboardingId: string, comments?: string, companyId?: string) {
    const record = await this._getAndValidate(onboardingId, companyId)

    if (
      record.status !== 'CORRECTION_REQUIRED' &&
      record.status !== 'REUPLOAD_REQUIRED' &&
      record.status !== 'CORRECTIONS_IN_PROGRESS'
    ) {
      throw new BadRequestError('Onboarding is not currently awaiting corrections.')
    }

    // Fetch all latest documents
    const latestDocs = await prisma.onboardingDocument.findMany({
      where: { onboardingId, isLatest: true },
    })

    // Check if any document is still in REJECTED state
    const stillRejected = latestDocs.filter(d => d.status === 'REJECTED')
    if (stillRejected.length > 0) {
      const names = stillRejected.map(d => d.documentType).join(', ')
      throw new BadRequestError(`Please re-upload all rejected documents before submitting corrections. Remaining: ${names}`)
    }

    // Check that all 6 required documents are present as latest
    const uploadedTypes = new Set(latestDocs.map(d => d.documentType))
    const missing = VALID_DOCUMENT_TYPES.filter(t => !uploadedTypes.has(t))
    if (missing.length > 0) {
      throw new BadRequestError(`All 6 required documents must be uploaded. Missing: ${missing.join(', ')}`)
    }

    const updated = await prisma.employeeOnboarding.update({
      where: { id: onboardingId },
      data: {
        status: 'RESUBMITTED',
        verificationStatus: 'PENDING',
      },
    })

    await addAuditLog(onboardingId, 'CORRECTIONS_SUBMITTED', undefined, undefined, {
      correctionRound: record.correctionRound,
      comments: comments || null,
    })

    return this._maskResponse(updated)
  }

  // ----------------------------------------------------------
  // Record Google Form Submission
  // ----------------------------------------------------------
  async recordGoogleFormResponse(
    identifier: { onboardingId?: string; email?: string; token?: string },
    responseId?: string,
    submittedAt?: Date | string,
    companyId?: string,
  ) {
    let whereClause: Prisma.EmployeeOnboardingWhereInput = {}
    if (identifier.onboardingId) {
      whereClause.id = identifier.onboardingId
      if (companyId) whereClause.companyId = companyId
    } else if (identifier.token) {
      const tokenHash = createHash('sha256').update(identifier.token).digest('hex')
      whereClause.OR = [{ tokenHash }, { tokenHash: identifier.token }]
    } else if (identifier.email) {
      whereClause.email = { equals: identifier.email.toLowerCase().trim(), mode: 'insensitive' }
      if (companyId) whereClause.companyId = companyId
    } else {
      throw new BadRequestError('Onboarding ID, token, or email is required to associate Google Form response.')
    }

    const record = await prisma.employeeOnboarding.findFirst({
      where: whereClause,
    })

    if (!record) {
      throw new NotFoundError('Onboarding record not found for the provided identifier.')
    }

    // Idempotent: If already submitted with the same responseId, return success without duplicate side-effects
    if (record.googleFormSubmitted && responseId && record.googleFormResponseId === responseId) {
      return this._maskResponse(record)
    }

    const parsedSubmittedAt = submittedAt ? new Date(submittedAt) : new Date()
    const finalResponseId = responseId || record.googleFormResponseId || `GF-${Date.now()}`

    const updated = await prisma.employeeOnboarding.update({
      where: { id: record.id },
      data: {
        googleFormSubmitted: true,
        googleFormResponseId: finalResponseId,
        googleFormSubmittedAt: parsedSubmittedAt,
      },
    })

    await addAuditLog(record.id, 'GOOGLE_FORM_SUBMITTED', undefined, undefined, {
      responseId: finalResponseId,
      submittedAt: parsedSubmittedAt.toISOString(),
    })

    return this._maskResponse(updated)
  }

  // ----------------------------------------------------------
  // Verify Onboarding (Overall Manager Verification)
  // ----------------------------------------------------------
  async verifyOnboarding(onboardingId: string, reviewedBy: string, companyId?: string) {
    const record = await this._getAndValidate(onboardingId, companyId)

    if (!record.emailVerified) throw new BadRequestError('Email is not verified.')
    if (!record.phoneVerified) throw new BadRequestError('Phone is not verified.')
    if (!record.bankDetails) throw new BadRequestError('Bank details are missing.')

    const { allApproved, anyRejected } = await getDocumentStatus(onboardingId)
    if (!allApproved || anyRejected) {
      throw new BadRequestError('All 6 required documents must be approved before marking onboarding as verified.')
    }

    await prisma.employeeOnboarding.update({
      where: { id: onboardingId },
      data: {
        verificationStatus: 'VERIFIED',
        status: 'VERIFIED',
        reviewedAt: new Date(),
        reviewedById: reviewedBy,
      },
    })

    await addAuditLog(onboardingId, 'ONBOARDING_VERIFIED', reviewedBy, undefined, {})

    return { success: true, status: 'VERIFIED' }
  }

  // ----------------------------------------------------------
  // Reject Onboarding
  // ----------------------------------------------------------
  async rejectOnboarding(onboardingId: string, reason: string, rejectedBy: string, companyId?: string) {
    await this._getAndValidate(onboardingId, companyId)

    await prisma.employeeOnboarding.update({
      where: { id: onboardingId },
      data: {
        status: 'REJECTED',
        verificationStatus: 'REJECTED',
        rejectionReason: reason,
        reviewedAt: new Date(),
        reviewedById: rejectedBy,
      },
    })

    await addAuditLog(onboardingId, 'ONBOARDING_REJECTED', rejectedBy, undefined, {}, reason)

    return { success: true, status: 'REJECTED' }
  }

  // ----------------------------------------------------------
  // Delete Onboarding (Rejected Only)
  // ----------------------------------------------------------
  async deleteOnboarding(onboardingId: string, companyId?: string, deletedBy?: string) {
    const record = await prisma.employeeOnboarding.findFirst({
      where: {
        id: onboardingId,
        ...(companyId ? { companyId } : {}),
      },
    })
    if (!record) {
      throw new NotFoundError('Onboarding record not found.')
    }
    if (record.status === 'HIRED' || record.employeeId) {
      throw new ConflictError('Cannot delete onboarding record for a hired employee.')
    }
    if (record.status !== 'REJECTED') {
      throw new BadRequestError('Only rejected onboarding applications can be deleted.')
    }

    // Cascade deletes documents, otps, and audit logs automatically (configured in Prisma schema)
    await prisma.employeeOnboarding.delete({
      where: { id: onboardingId },
    })

    return { success: true, message: 'Onboarding application deleted successfully.' }
  }

  // ----------------------------------------------------------
  // Hire Employee
  // ----------------------------------------------------------
  async hireEmployee(dto: HireEmployeeDto, hiredBy: string, companyId?: string) {
    const record = await this._getAndValidate(dto.onboardingId, companyId, true)

    if (record.verificationStatus !== 'VERIFIED') {
      throw new BadRequestError('Cannot hire employee: onboarding verification is not complete.')
    }

    if (record.status === 'HIRED' || record.employeeId) {
      throw new ConflictError('Employee has already been hired from this onboarding record.')
    }

    const dateOfJoining = dto.dateOfJoining ? new Date(dto.dateOfJoining) : new Date()

    const employee = await prisma.employee.create({
      data: {
        name: record.name,
        email: record.email,
        phone: record.normalizedPhone,
        departmentId: record.departmentId,
        designationId: record.designationId,
        companyId: record.companyId,
        ...(record.branchId != null ? { branchId: record.branchId } : {}),
        dateOfJoining,
        employmentType: record.workerCategory || 'PERMANENT_EMPLOYEE',
        status: 'ACTIVE',
      },
    })

    await prisma.employeeOnboarding.update({
      where: { id: dto.onboardingId },
      data: {
        status: 'HIRED',
        hiredAt: new Date(),
        employeeId: employee.id,
      },
    })

    // If onboarding was linked to a Recruitment JobCandidate, mark candidate as HIRED and link employeeId
    const linkedCandidate = await prisma.jobCandidate.findFirst({
      where: { onboardingId: dto.onboardingId },
    })
    if (linkedCandidate) {
      const history = Array.isArray(linkedCandidate.statusHistory)
        ? [...(linkedCandidate.statusHistory as any[])]
        : []
      history.push({
        stage: 'HIRED',
        timestamp: new Date().toISOString(),
        changedBy: hiredBy,
        notes: `Onboarding completed successfully. Employee record created (ID: ${employee.id}).`,
      })

      await prisma.jobCandidate.update({
        where: { id: linkedCandidate.id },
        data: {
          stage: 'HIRED',
          employeeId: employee.id,
          statusHistory: history,
        },
      })
    }

    // If onboarding is for a Branch Leader (Administrator or Manager), provision/activate User account and UserBranchMembership
    if (record.branchId) {
      const designation = await prisma.designation.findUnique({
        where: { id: record.designationId },
        select: { name: true },
      })
      const desigName = (designation?.name || '').toLowerCase()
      const isLeader =
        desigName.includes('branch administrator') ||
        desigName.includes('branch manager') ||
        desigName.includes('administrator') ||
        desigName.includes('manager')

      if (isLeader) {
        const targetRoleCode = desigName.includes('admin') ? 'ADMIN' : 'MANAGER'
        const role = await prisma.role.findFirst({
          where: { companyId: record.companyId, code: targetRoleCode },
        })

        if (role) {
          const emailLower = record.email.toLowerCase().trim()
          let user = await prisma.user.findUnique({
            where: { email: emailLower },
          })

          if (!user) {
            user = await prisma.user.create({
              data: {
                name: record.name,
                email: emailLower,
                password: record.passwordHash || null,
                role: targetRoleCode,
                mustSetPassword: false,
              },
            })
          } else {
            await prisma.user.update({
              where: { id: user.id },
              data: {
                ...(record.passwordHash ? { password: record.passwordHash } : {}),
                mustSetPassword: false,
              },
            })
          }

          await prisma.userBranchMembership.upsert({
            where: {
              userId_branchId_roleId: {
                userId: user.id,
                branchId: record.branchId,
                roleId: role.id,
              },
            },
            create: {
              userId: user.id,
              companyId: record.companyId,
              branchId: record.branchId,
              roleId: role.id,
            },
            update: {},
          })

          await prisma.securityAuditEvent.create({
            data: {
              userId: hiredBy,
              actor: hiredBy,
              action: 'BRANCH_USER_HIRED_AND_PROVISIONED',
              targetType: 'USER',
              targetId: user.id,
              details: {
                branchId: record.branchId,
                roleCode: targetRoleCode,
                designation: designation?.name,
                onboardingId: record.id,
              },
            },
          })
        }
      }
    }

    await addAuditLog(dto.onboardingId, 'EMPLOYEE_HIRED', hiredBy, undefined, {
      employeeId: employee.id,
      name: employee.name,
      dateOfJoining: dateOfJoining.toISOString(),
    })

    return employee
  }

  // ----------------------------------------------------------
  // Get Onboarding by ID (Manager/Admin access)
  // ----------------------------------------------------------
  async getOnboarding(id: string, companyId?: string) {
    const record = await prisma.employeeOnboarding.findFirst({
      where: {
        id,
        ...(companyId ? { companyId } : {}),
      },
      include: {
        department: { select: { id: true, name: true } },
        designation: { select: { id: true, name: true } },
        documents: {
          where: { isLatest: true },
          select: {
            id: true,
            documentType: true,
            fileName: true,
            fileSize: true,
            mimeType: true,
            status: true,
            rejectionReason: true,
            version: true,
            verifiedAt: true,
            createdAt: true,
          },
        },
        auditLogs: {
          orderBy: { createdAt: 'desc' },
          take: 50,
          select: { id: true, action: true, performedBy: true, performedByName: true, details: true, reason: true, createdAt: true },
        },
      },
    })

    if (!record) throw new NotFoundError('Onboarding record not found.')

    let branch: { id: string; name: string; code: string } | null = null
    if (record.branchId) {
      const b = await prisma.branch.findUnique({
        where: { id: record.branchId },
        select: { id: true, name: true },
      })
      if (b) {
        branch = { id: b.id, name: b.name, code: b.name.slice(0, 3).toUpperCase() }
      }
    }

    return this._maskResponse({ ...record, branch })
  }

  // ----------------------------------------------------------
  // Get Onboarding by Token (Candidate Access)
  // ----------------------------------------------------------
  async getOnboardingByToken(token: string) {
    const tokenHash = createHash('sha256').update(token).digest('hex')
    const record = await prisma.employeeOnboarding.findFirst({
      where: {
        OR: [{ tokenHash }, { tokenHash: token }],
      },
      include: {
        department: { select: { id: true, name: true } },
        designation: { select: { id: true, name: true } },
        documents: {
          where: { isLatest: true },
          select: {
            id: true,
            documentType: true,
            fileName: true,
            fileSize: true,
            mimeType: true,
            status: true,
            rejectionReason: true,
            version: true,
            createdAt: true,
          },
        },
      },
    })
    if (!record) {
      // Check OnboardingInvite table
      const invite = await prisma.onboardingInvite.findFirst({
        where: {
          OR: [{ tokenHash }, { tokenHash: token }],
        },
        include: {
          company: { select: { id: true, name: true } },
          branch: { select: { id: true, name: true, status: true } },
          authorizedRole: { select: { id: true, code: true, name: true } },
        },
      })

      if (invite) {
        if (invite.expiresAt < new Date()) throw new BadRequestError('This onboarding link has expired.')
        if (invite.status === 'ACCEPTED' || invite.usedAt) throw new BadRequestError('This onboarding process has been completed.')

        return {
          id: invite.id,
          name: invite.candidateName || '',
          email: invite.candidateEmail || '',
          phone: '',
          status: 'ONBOARDING_INVITED',
          verificationStatus: 'VERIFIED',
          emailVerified: true,
          phoneVerified: true,
          hasPassword: false,
          passwordHash: null,
          tokenExpiresAt: invite.expiresAt,
          branchId: invite.branchId,
          branch: { id: invite.branch.id, name: invite.branch.name, code: invite.branch.name.slice(0, 3).toUpperCase() },
          department: null,
          designation: { id: invite.authorizedRole.id, name: invite.authorizedRole.name },
          documents: [],
          bankDetails: null,
          googleFormConfigured: false,
          googleFormUrl: null,
          isInvite: true,
        }
      }

      throw new NotFoundError('Invalid or expired onboarding link.')
    }
    if (record.tokenExpiresAt < new Date()) throw new BadRequestError('This onboarding link has expired.')
    if (record.status === 'HIRED') throw new BadRequestError('This onboarding process has been completed.')

    let branch: { id: string; name: string; code: string } | null = null
    if (record.branchId) {
      const b = await prisma.branch.findUnique({
        where: { id: record.branchId },
        select: { id: true, name: true },
      })
      if (b) {
        branch = { id: b.id, name: b.name, code: b.name.slice(0, 3).toUpperCase() }
      }
    }

    return this._maskResponse({ ...record, branch })
  }

  // ----------------------------------------------------------
  // List Onboardings
  // ----------------------------------------------------------
  async listOnboardings(
    companyId: string,
    filters: {
      status?: string
      search?: string
      page?: number
      limit?: number
    },
  ) {
    const page = Math.max(1, filters.page ?? 1)
    const limit = Math.min(100, Math.max(1, filters.limit ?? 25))
    const skip = (page - 1) * limit

    const where: Prisma.EmployeeOnboardingWhereInput = {
      companyId,
      ...(filters.status ? { status: filters.status } : {}),
      ...(filters.search
        ? {
            OR: [
              { name: { contains: filters.search, mode: 'insensitive' as const } },
              { email: { contains: filters.search, mode: 'insensitive' as const } },
              { phone: { contains: filters.search } },
            ],
          }
        : {}),
    }

    const [total, items] = await Promise.all([
      prisma.employeeOnboarding.count({ where }),
      prisma.employeeOnboarding.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
        include: {
          department: { select: { id: true, name: true } },
          designation: { select: { id: true, name: true } },
          documents: {
            where: { isLatest: true },
            select: {
              id: true,
              documentType: true,
              status: true,
            },
          },
        },
      }),
    ])

    return {
      items: items.map(r => this._maskResponse(r)),
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
    }
  }

  // ----------------------------------------------------------
  // Send Invitation (Explicit Initial Dispatch)
  // ----------------------------------------------------------
  async sendInvitation(onboardingId: string, companyId?: string, clientToken?: string) {
    const record = await this._getAndValidate(onboardingId, companyId)
    if (record.status === 'HIRED' || record.employeeId) {
      throw new ConflictError('Cannot send invitation: Employee is already hired.')
    }
    if (record.status === 'REJECTED') {
      throw new BadRequestError('Cannot send invitation: Onboarding has been rejected.')
    }

    const now = Date.now()
    const oneHourAgo = new Date(now - 60 * 60 * 1000)
    const recentLogs = await prisma.onboardingAuditLog.findMany({
      where: {
        onboardingId,
        action: { in: ['INVITATION_SENT', 'INVITATION_RESENT'] },
        createdAt: { gte: oneHourAgo },
      },
      orderBy: { createdAt: 'asc' },
      select: { createdAt: true },
    })

    // Cooldown check: min 30s between consecutive sends
    if (recentLogs.length > 0) {
      const lastAction = recentLogs[recentLogs.length - 1]
      if (lastAction) {
        const minCooldownMs = 30 * 1000
        const nextAvailable = new Date(lastAction.createdAt.getTime() + minCooldownMs)
        if (nextAvailable.getTime() > now) {
          const retryAfterSeconds = Math.max(1, Math.ceil((nextAvailable.getTime() - now) / 1000))
          throw new TooManyRequestsError(
            `Please wait ${retryAfterSeconds} seconds before requesting another invitation.`,
            retryAfterSeconds,
          )
        }
      }
    }

    // Rate limit: max 3 per hour
    if (recentLogs.length >= 3) {
      const oldestLog = recentLogs[0]
      if (oldestLog) {
        const oldestEligible = new Date(oldestLog.createdAt.getTime() + 60 * 60 * 1000)
        const retryAfterSeconds = Math.max(1, Math.ceil((oldestEligible.getTime() - now) / 1000))
        throw new TooManyRequestsError(
          `Too many send requests. Please wait ${retryAfterSeconds} seconds before requesting another invitation.`,
          retryAfterSeconds,
        )
      }
    }

    let activeToken = clientToken
    let tokenExpiresAt = record.tokenExpiresAt
    let tokenHashToSave = record.tokenHash

    const isClientTokenValid =
      Boolean(clientToken) &&
      createHash('sha256').update(clientToken!).digest('hex') === record.tokenHash &&
      record.tokenExpiresAt > new Date()

    if (!isClientTokenValid) {
      activeToken = randomBytes(32).toString('base64url')
      tokenHashToSave = createHash('sha256').update(activeToken!).digest('hex')
      tokenExpiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
    }

    const company = await prisma.company.findUnique({
      where: { id: record.companyId },
      select: { name: true },
    })

    const delivery = await onboardingNotificationService.deliverInvitation({
      name: record.name,
      email: record.email,
      phone: record.normalizedPhone,
      token: activeToken!,
      tokenExpiresAt,
      companyName: company?.name || 'JewelOS',
    })

    const updatedRecord = await prisma.employeeOnboarding.update({
      where: { id: onboardingId },
      data: {
        tokenHash: tokenHashToSave,
        tokenExpiresAt,
        emailDeliveryStatus: delivery.email.status,
        whatsappDeliveryStatus: delivery.whatsapp.status,
        invitationSentAt: new Date(),
      },
      include: {
        department: { select: { id: true, name: true } },
        designation: { select: { id: true, name: true } },
      },
    })

    await addAuditLog(onboardingId, 'INVITATION_SENT', undefined, undefined, {
      emailStatus: delivery.email.status,
      whatsappStatus: delivery.whatsapp.status,
    })

    return {
      token: activeToken!,
      tokenExpiresAt,
      delivery,
      onboarding: this._maskResponse(updatedRecord),
    }
  }

  // ----------------------------------------------------------
  // Resend Invitation
  // ----------------------------------------------------------
  async resendInvitation(onboardingId: string, companyId?: string) {
    const record = await this._getAndValidate(onboardingId, companyId)
    if (record.status === 'HIRED' || record.employeeId) {
      throw new ConflictError('Cannot resend invitation: Employee is already hired.')
    }
    if (record.status === 'REJECTED') {
      throw new BadRequestError('Cannot resend invitation: Onboarding has been rejected.')
    }

    const now = Date.now()
    const oneHourAgo = new Date(now - 60 * 60 * 1000)
    const recentLogs = await prisma.onboardingAuditLog.findMany({
      where: {
        onboardingId,
        action: { in: ['INVITATION_SENT', 'INVITATION_RESENT'] },
        createdAt: { gte: oneHourAgo },
      },
      orderBy: { createdAt: 'asc' },
      select: { createdAt: true },
    })

    // Cooldown check: min 30s between consecutive resends
    if (recentLogs.length > 0) {
      const lastResend = recentLogs[recentLogs.length - 1]
      if (lastResend) {
        const minCooldownMs = 30 * 1000
        const nextAvailable = new Date(lastResend.createdAt.getTime() + minCooldownMs)
        if (nextAvailable.getTime() > now) {
          const retryAfterSeconds = Math.max(1, Math.ceil((nextAvailable.getTime() - now) / 1000))
          throw new TooManyRequestsError(
            `Please wait ${retryAfterSeconds} seconds before requesting another invitation.`,
            retryAfterSeconds,
          )
        }
      }
    }

    // Rate limit: max 3 per hour
    if (recentLogs.length >= 3) {
      const oldestLog = recentLogs[0]
      if (oldestLog) {
        const oldestEligible = new Date(oldestLog.createdAt.getTime() + 60 * 60 * 1000)
        const retryAfterSeconds = Math.max(1, Math.ceil((oldestEligible.getTime() - now) / 1000))
        throw new TooManyRequestsError(
          `Too many resend requests. Please wait ${retryAfterSeconds} seconds before requesting another invitation.`,
          retryAfterSeconds,
        )
      }
    }

    const rawToken = randomBytes(32).toString('base64url')
    const tokenHash = createHash('sha256').update(rawToken).digest('hex')
    const tokenExpiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)

    const company = await prisma.company.findUnique({
      where: { id: record.companyId },
      select: { name: true },
    })

    const delivery = await onboardingNotificationService.deliverInvitation({
      name: record.name,
      email: record.email,
      phone: record.normalizedPhone,
      token: rawToken,
      tokenExpiresAt,
      companyName: company?.name || 'JewelOS',
    })

    const updatedRecord = await prisma.employeeOnboarding.update({
      where: { id: onboardingId },
      data: {
        tokenHash,
        tokenExpiresAt,
        emailDeliveryStatus: delivery.email.status,
        whatsappDeliveryStatus: delivery.whatsapp.status,
        invitationSentAt: new Date(),
      },
      include: {
        department: { select: { id: true, name: true } },
        designation: { select: { id: true, name: true } },
      },
    })

    await addAuditLog(onboardingId, 'INVITATION_RESENT', undefined, undefined, {
      emailStatus: delivery.email.status,
      whatsappStatus: delivery.whatsapp.status,
    })

    return {
      token: rawToken,
      tokenExpiresAt,
      delivery,
      onboarding: this._maskResponse(updatedRecord),
    }
  }

  // ----------------------------------------------------------
  // Retry Email Delivery (Independent Channel Retry)
  // ----------------------------------------------------------
  async retryEmailDelivery(onboardingId: string, companyId?: string, clientToken?: string) {
    const record = await this._getAndValidate(onboardingId, companyId)
    if (record.status === 'HIRED' || record.employeeId) {
      throw new ConflictError('Cannot retry invitation: Employee is already hired.')
    }
    if (record.status === 'REJECTED') {
      throw new BadRequestError('Cannot retry invitation: Onboarding has been rejected.')
    }

    const now = Date.now()
    const oneHourAgo = new Date(now - 60 * 60 * 1000)
    const recentEmailLogs = await prisma.onboardingAuditLog.findMany({
      where: {
        onboardingId,
        action: { in: ['EMAIL_DELIVERY_RETRIED', 'INVITATION_RESENT'] },
        createdAt: { gte: oneHourAgo },
      },
      orderBy: { createdAt: 'asc' },
      select: { createdAt: true },
    })

    // Cooldown check: min 15s between consecutive email retries
    if (recentEmailLogs.length > 0) {
      const lastRetry = recentEmailLogs[recentEmailLogs.length - 1]
      if (lastRetry) {
        const minCooldownMs = 15 * 1000
        const nextAvailable = new Date(lastRetry.createdAt.getTime() + minCooldownMs)
        if (nextAvailable.getTime() > now) {
          const retryAfterSeconds = Math.max(1, Math.ceil((nextAvailable.getTime() - now) / 1000))
          throw new TooManyRequestsError(
            `Please wait ${retryAfterSeconds} seconds before retrying email delivery.`,
            retryAfterSeconds,
          )
        }
      }
    }

    // Rate limit: max 5 per hour
    if (recentEmailLogs.length >= 5) {
      const oldestLog = recentEmailLogs[0]
      if (oldestLog) {
        const oldestEligible = new Date(oldestLog.createdAt.getTime() + 60 * 60 * 1000)
        const retryAfterSeconds = Math.max(1, Math.ceil((oldestEligible.getTime() - now) / 1000))
        throw new TooManyRequestsError(
          `Too many email retry attempts. Please wait ${retryAfterSeconds} seconds.`,
          retryAfterSeconds,
        )
      }
    }

    let activeToken = clientToken
    let tokenExpiresAt = record.tokenExpiresAt

    // Check if client provided token matches current tokenHash and is unexpired
    const isClientTokenValid =
      Boolean(clientToken) &&
      createHash('sha256').update(clientToken!).digest('hex') === record.tokenHash &&
      record.tokenExpiresAt > new Date()

    if (!isClientTokenValid) {
      activeToken = randomBytes(32).toString('base64url')
      const tokenHash = createHash('sha256').update(activeToken).digest('hex')
      tokenExpiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
      await prisma.employeeOnboarding.update({
        where: { id: onboardingId },
        data: { tokenHash, tokenExpiresAt },
      })
    }

    const company = await prisma.company.findUnique({
      where: { id: record.companyId },
      select: { name: true },
    })

    const appBaseUrl = getAppBaseUrl()
    const onboardingUrl = `${appBaseUrl}/onboarding/${activeToken}`
    const expiryFormatted = tokenExpiresAt.toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    })

    const deliveryResult = await onboardingNotificationService.sendEmailInvitation(
      {
        name: record.name,
        email: record.email,
        phone: record.normalizedPhone,
        token: activeToken!,
        tokenExpiresAt,
        companyName: company?.name || 'JewelOS',
      },
      onboardingUrl,
      expiryFormatted,
    )

    const updatedRecord = await prisma.employeeOnboarding.update({
      where: { id: onboardingId },
      data: {
        emailDeliveryStatus: deliveryResult.status,
        invitationSentAt: new Date(),
      },
      include: {
        department: { select: { id: true, name: true } },
        designation: { select: { id: true, name: true } },
      },
    })

    await addAuditLog(onboardingId, 'EMAIL_DELIVERY_RETRIED', undefined, undefined, {
      status: deliveryResult.status,
      recipient: deliveryResult.recipient,
      message: deliveryResult.message,
    })

    return {
      channel: 'email' as const,
      delivery: deliveryResult,
      onboarding: this._maskResponse(updatedRecord),
      token: activeToken,
      tokenExpiresAt,
    }
  }

  // ----------------------------------------------------------
  // Retry WhatsApp Delivery (Independent Channel Retry)
  // ----------------------------------------------------------
  async retryWhatsAppDelivery(onboardingId: string, companyId?: string, clientToken?: string) {
    const record = await this._getAndValidate(onboardingId, companyId)
    if (record.status === 'HIRED' || record.employeeId) {
      throw new ConflictError('Cannot retry invitation: Employee is already hired.')
    }
    if (record.status === 'REJECTED') {
      throw new BadRequestError('Cannot retry invitation: Onboarding has been rejected.')
    }

    const now = Date.now()
    const oneHourAgo = new Date(now - 60 * 60 * 1000)
    const recentWaLogs = await prisma.onboardingAuditLog.findMany({
      where: {
        onboardingId,
        action: { in: ['WHATSAPP_DELIVERY_RETRIED', 'INVITATION_RESENT'] },
        createdAt: { gte: oneHourAgo },
      },
      orderBy: { createdAt: 'asc' },
      select: { createdAt: true },
    })

    // Cooldown check: min 15s between consecutive WhatsApp retries
    if (recentWaLogs.length > 0) {
      const lastRetry = recentWaLogs[recentWaLogs.length - 1]
      if (lastRetry) {
        const minCooldownMs = 15 * 1000
        const nextAvailable = new Date(lastRetry.createdAt.getTime() + minCooldownMs)
        if (nextAvailable.getTime() > now) {
          const retryAfterSeconds = Math.max(1, Math.ceil((nextAvailable.getTime() - now) / 1000))
          throw new TooManyRequestsError(
            `Please wait ${retryAfterSeconds} seconds before retrying WhatsApp delivery.`,
            retryAfterSeconds,
          )
        }
      }
    }

    // Rate limit: max 5 per hour
    if (recentWaLogs.length >= 5) {
      const oldestLog = recentWaLogs[0]
      if (oldestLog) {
        const oldestEligible = new Date(oldestLog.createdAt.getTime() + 60 * 60 * 1000)
        const retryAfterSeconds = Math.max(1, Math.ceil((oldestEligible.getTime() - now) / 1000))
        throw new TooManyRequestsError(
          `Too many WhatsApp retry attempts. Please wait ${retryAfterSeconds} seconds.`,
          retryAfterSeconds,
        )
      }
    }

    let activeToken = clientToken
    let tokenExpiresAt = record.tokenExpiresAt

    const isClientTokenValid =
      Boolean(clientToken) &&
      createHash('sha256').update(clientToken!).digest('hex') === record.tokenHash &&
      record.tokenExpiresAt > new Date()

    if (!isClientTokenValid) {
      activeToken = randomBytes(32).toString('base64url')
      const tokenHash = createHash('sha256').update(activeToken).digest('hex')
      tokenExpiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
      await prisma.employeeOnboarding.update({
        where: { id: onboardingId },
        data: { tokenHash, tokenExpiresAt },
      })
    }

    const company = await prisma.company.findUnique({
      where: { id: record.companyId },
      select: { name: true },
    })

    const appBaseUrl = getAppBaseUrl()
    const onboardingUrl = `${appBaseUrl}/onboarding/${activeToken}`
    const expiryFormatted = tokenExpiresAt.toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    })

    const deliveryResult = await onboardingNotificationService.sendWhatsAppInvitation(
      {
        name: record.name,
        email: record.email,
        phone: record.normalizedPhone,
        token: activeToken!,
        tokenExpiresAt,
        companyName: company?.name || 'JewelOS',
      },
      onboardingUrl,
      expiryFormatted,
    )

    const updatedRecord = await prisma.employeeOnboarding.update({
      where: { id: onboardingId },
      data: {
        whatsappDeliveryStatus: deliveryResult.status,
        invitationSentAt: new Date(),
      },
      include: {
        department: { select: { id: true, name: true } },
        designation: { select: { id: true, name: true } },
      },
    })

    await addAuditLog(onboardingId, 'WHATSAPP_DELIVERY_RETRIED', undefined, undefined, {
      status: deliveryResult.status,
      recipient: deliveryResult.recipient,
      message: deliveryResult.message,
    })

    return {
      channel: 'whatsapp' as const,
      delivery: deliveryResult,
      onboarding: this._maskResponse(updatedRecord),
      token: activeToken,
      tokenExpiresAt,
    }
  }

  // ----------------------------------------------------------
  // Record Manual WhatsApp Chat Link Opened (Click to Chat Fallback)
  // ----------------------------------------------------------
  async recordManualWhatsAppOpened(
    onboardingId: string,
    companyId?: string,
    performedBy?: string,
    performedByName?: string,
  ) {
    const record = await this._getAndValidate(onboardingId, companyId)
    if (record.status === 'HIRED' || record.employeeId) {
      throw new ConflictError('Cannot update invitation: Employee is already hired.')
    }
    if (record.status === 'REJECTED') {
      throw new BadRequestError('Cannot update invitation: Onboarding has been rejected.')
    }

    // Do not downgrade if already officially SENT or SENT_TO_PROVIDER
    const isAlreadySent = record.whatsappDeliveryStatus === 'SENT' || record.whatsappDeliveryStatus === 'SENT_TO_PROVIDER'
    const newStatus = isAlreadySent ? record.whatsappDeliveryStatus : 'WAITING_MANUAL_SEND'

    const updatedRecord = await prisma.employeeOnboarding.update({
      where: { id: onboardingId },
      data: {
        whatsappDeliveryStatus: newStatus,
      },
      include: {
        department: { select: { id: true, name: true } },
        designation: { select: { id: true, name: true } },
        documents: {
          where: { isLatest: true },
          select: {
            id: true,
            documentType: true,
            fileName: true,
            fileSize: true,
            mimeType: true,
            status: true,
            rejectionReason: true,
            version: true,
            verifiedAt: true,
            createdAt: true,
          },
        },
        auditLogs: {
          orderBy: { createdAt: 'desc' },
          take: 50,
          select: { id: true, action: true, performedBy: true, performedByName: true, details: true, reason: true, createdAt: true },
        },
      },
    })

    await addAuditLog(onboardingId, 'WHATSAPP_MANUAL_CHAT_OPENED', performedBy, performedByName, {
      previousStatus: record.whatsappDeliveryStatus,
      newStatus,
      note: 'HR opened WhatsApp Click to Chat fallback link.',
    })

    return this._maskResponse(updatedRecord)
  }

  // ----------------------------------------------------------
  // Check email availability
  // ----------------------------------------------------------
  async checkEmailAvailability(email: string, companyId: string) {
    const emailLower = email.toLowerCase().trim()
    const [user, employee, onboarding] = await Promise.all([
      prisma.user.findFirst({ where: { email: { equals: emailLower, mode: 'insensitive' } }, select: { id: true } }),
      prisma.employee.findFirst({ where: { email: { equals: emailLower, mode: 'insensitive' }, companyId }, select: { id: true } }),
      prisma.employeeOnboarding.findFirst({
        where: { email: { equals: emailLower, mode: 'insensitive' }, companyId, status: { in: ACTIVE_ONBOARDING_STATUSES } },
        select: { id: true },
      }),
    ])
    return { available: !user && !employee && !onboarding }
  }

  // ----------------------------------------------------------
  // Check phone availability
  // ----------------------------------------------------------
  async checkPhoneAvailability(phone: string, companyId: string) {
    const normalized = normalizePhone(phone)
    const [employee, onboarding] = await Promise.all([
      prisma.employee.findFirst({ where: { phone: normalized, companyId }, select: { id: true } }),
      prisma.employeeOnboarding.findFirst({
        where: { normalizedPhone: normalized, companyId, status: { in: ACTIVE_ONBOARDING_STATUSES } },
        select: { id: true },
      }),
    ])
    return { available: !employee && !onboarding }
  }

  // ----------------------------------------------------------
  // Document History
  // ----------------------------------------------------------
  async getDocumentHistory(onboardingId: string, companyId?: string) {
    await this._getAndValidate(onboardingId, companyId)
    return prisma.onboardingDocument.findMany({
      where: { onboardingId },
      orderBy: [{ documentType: 'asc' }, { version: 'desc' }],
      select: {
        id: true,
        documentType: true,
        fileName: true,
        fileSize: true,
        mimeType: true,
        status: true,
        rejectionReason: true,
        version: true,
        isLatest: true,
        verifiedAt: true,
        createdAt: true,
      },
    })
  }

  // ----------------------------------------------------------
  // Private helpers
  // ----------------------------------------------------------
  private async _getAndValidate(
    onboardingId: string,
    companyId?: string,
    includeHired = false,
  ) {
    const record = await prisma.employeeOnboarding.findFirst({
      where: {
        id: onboardingId,
        ...(companyId ? { companyId } : {}),
      },
    })
    if (!record) throw new NotFoundError('Onboarding record not found.')
    if (!includeHired && record.status === 'REJECTED') {
      throw new BadRequestError('This onboarding has been rejected.')
    }
    return record
  }

  private _maskResponse<T extends { bankDetails?: unknown; tokenHash?: string }>(record: T): T & {
    googleFormConfigured: boolean
    googleFormUrl: string | null
    onboardingPortalUrl: string | null
  } {
    const formUrlResult = validateGoogleFormUrl()
    const appBaseUrl = getAppBaseUrl()
    const onboardingPortalUrl = record.tokenHash ? `${appBaseUrl}/onboarding/${record.tokenHash}` : null
    const rawFormUrl = formUrlResult.valid && formUrlResult.url ? formUrlResult.url : null
    const isPlaceholder = isPlaceholderGoogleFormUrl(rawFormUrl)
    const resolvedFormUrl = rawFormUrl && !isPlaceholder ? rawFormUrl : null
    const extra = {
      googleFormConfigured: Boolean(resolvedFormUrl),
      googleFormUrl: resolvedFormUrl,
      onboardingPortalUrl,
    }
    if (record.bankDetails && typeof record.bankDetails === 'object') {
      const bd = record.bankDetails as Record<string, unknown>
      const { accountNumber: _acct, ...safeBankDetails } = bd
      return { ...record, ...extra, bankDetails: safeBankDetails }
    }
    return { ...record, ...extra }
  }

  // ----------------------------------------------------------
  // Serve document file securely
  // ----------------------------------------------------------
  async getDocumentFilePath(
    onboardingId: string,
    documentId: string,
    companyId?: string,
  ): Promise<{ filePath: string; mimeType: string; fileName: string }> {
    await this._getAndValidate(onboardingId, companyId)
    const doc = await prisma.onboardingDocument.findFirst({
      where: { id: documentId, onboardingId },
      select: { filePath: true, mimeType: true, fileName: true },
    })
    if (!doc) throw new NotFoundError('Document not found.')
    return doc
  }
}

export const onboardingService = new OnboardingService()
