import { Router, type Request, type Response } from 'express'
import { Prisma } from '@prisma/client'
import { createHash, createHmac, randomBytes } from 'node:crypto'
import * as path from 'node:path'
import * as fs from 'node:fs'
import multer from 'multer'
import bcrypt from 'bcryptjs'
import { prisma } from '../lib/prisma'
import { verifySupabaseAccessToken } from '../auth/supabase-user'
import { isSupportedSupabaseAdminKey, supabaseAdminHeaders } from '../auth/supabase-admin-headers'
import { applicantRoleAllowed, formForRole, isInviteAvailable, isManagementRole, mayIssueRoleInvite, mayProvisionRole, reviewerCanAccessBranch, sanitizeAuditReason, validatePublicAppUrl, verificationFallback } from '../auth/onboarding-policy'
import { applicantFields } from '../auth/onboarding-input'
import { consumeRateLimit, type RateLimitWindowStore } from '../auth/onboarding-rate-limit'
import { requireAuth } from '../middleware/require-auth'
import type { AuthenticatedUser } from '../middleware/authorization'
import { onboardingNotificationService, maskEmail } from '../onboarding/onboarding-notification.service'

export const onboardingRoutes = Router()

export const MANDATORY_ONBOARDING_DOCUMENTS = [
  'PASSPORT_PHOTO',
  'AADHAAR_FRONT',
  'AADHAAR_BACK',
  'PAN_FRONT',
  'PAN_BACK',
  'BANK_BOOK',
] as const

export type OnboardingDocumentType = (typeof MANDATORY_ONBOARDING_DOCUMENTS)[number]

export interface StoredDocument {
  id: string
  documentType: OnboardingDocumentType
  fileName: string
  fileSize: number
  mimeType: string
  filePath: string
  status: 'PENDING' | 'VERIFIED' | 'REJECTED'
  rejectionReason: string | null
  uploadedAt: string
  verifiedAt: string | null
  verifiedById: string | null
}

const UPLOAD_BASE_DIR = path.resolve(process.cwd(), 'uploads', 'onboarding')
if (!fs.existsSync(UPLOAD_BASE_DIR)) {
  fs.mkdirSync(UPLOAD_BASE_DIR, { recursive: true })
}

const documentStorage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    const uploadDir = path.join(UPLOAD_BASE_DIR, 'applications')
    fs.mkdirSync(uploadDir, { recursive: true })
    cb(null, uploadDir)
  },
  filename: (_req, file, cb) => {
    const safeName = file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_')
    const uniqueName = `${Date.now()}-${randomBytes(8).toString('hex')}-${safeName}`
    cb(null, uniqueName)
  },
})

const documentUpload = multer({
  storage: documentStorage,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB
  fileFilter: (_req, file, cb) => {
    const allowed = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
    if (allowed.includes(file.mimetype)) {
      cb(null, true)
    } else {
      cb(new Error('INVALID_MIME_TYPE'))
    }
  },
})

const INVITE_TTL_MS = 48 * 60 * 60 * 1000
const ACTIVATION_TTL_MS = 24 * 60 * 60 * 1000
const RETENTION_MS = 30 * 24 * 60 * 60 * 1000
const rateLimitStore: RateLimitWindowStore = {
  async increment(input) {
    const row = await prisma.onboardingRateLimitWindow.upsert({
      where: { scope_keyHash_windowStart: {
        scope: input.scope, keyHash: input.keyHash, windowStart: input.windowStart,
      } },
      create: { ...input, attempts: 1 },
      update: { attempts: { increment: 1 } },
      select: { attempts: true },
    })
    return row.attempts
  },
}

type SafeAuditDetails = Record<string, string | number | boolean | null>

function digest(value: string) {
  return createHash('sha256').update(value).digest('hex')
}

function applicantEmailHash(companyId: string, email: string) {
  const key = process.env.ONBOARDING_HASH_KEY
  if (!key || Buffer.byteLength(key) < 32) throw new Error('ONBOARDING_HASH_KEY is not configured')
  return createHmac('sha256', key).update(companyId + '\0' + email).digest('hex')
}

function hasHashKey() {
  const key = process.env.ONBOARDING_HASH_KEY
  return Boolean(key && Buffer.byteLength(key) >= 32)
}

function publicAppUrl() {
  const url = process.env.PUBLIC_APP_URL || process.env.FRONTEND_URL || process.env.APP_BASE_URL || 'http://localhost:5174'
  return validatePublicAppUrl(url) || url.replace(/\/$/, '')
}

function isReviewer(user: AuthenticatedUser | undefined) {
  return Boolean(user?.grants.some(grant => grant.roleCode === 'OWNER'
    || grant.roleCode === 'ADMIN'
    || grant.roleCode === 'MANAGER'))
}

function isGlobalOwner(user: AuthenticatedUser) {
  return user.grants.some(grant => grant.roleCode === 'OWNER')
}

function isOrgAdminUser(user: AuthenticatedUser, companyId: string) {
  return isGlobalOwner(user) || user.grants.some(grant => grant.roleCode === 'OWNER' || (grant.companyId === companyId && grant.roleCode === 'ADMIN' && !grant.branchId))
}

function canReviewBranch(user: AuthenticatedUser, companyId: string, branchId: string) {
  if (isGlobalOwner(user)) return true
  return reviewerCanAccessBranch(user.grants, companyId, branchId)
}

function scopedBranchWhere(user: AuthenticatedUser) {
  if (user.grants.some(grant => grant.roleCode === 'OWNER')) return {}
  const globalCompanyIds = [...new Set(user.grants
    .filter(grant => grant.roleCode === 'OWNER' || (grant.roleCode === 'ADMIN' && !grant.branchId))
    .map(grant => grant.companyId))]
  const branchTerms = user.grants
    .filter(grant => grant.branchId && (grant.roleCode === 'ADMIN' || grant.roleCode === 'MANAGER'))
    .map(grant => ({ id: grant.branchId!, companyId: grant.companyId }))
  return { OR: [
    ...(globalCompanyIds.length ? [{ companyId: { in: globalCompanyIds } }] : []),
    ...branchTerms,
  ] }
}

function scopedApplicationWhere(user: AuthenticatedUser) {
  if (user.grants.some(grant => grant.roleCode === 'OWNER')) return {}
  const globalCompanyIds = [...new Set(user.grants
    .filter(grant => grant.roleCode === 'OWNER' || (grant.roleCode === 'ADMIN' && !grant.branchId))
    .map(grant => grant.companyId))]
  const branchTerms = user.grants
    .filter(grant => grant.branchId && (grant.roleCode === 'ADMIN' || grant.roleCode === 'MANAGER'))
    .map(grant => ({ companyId: grant.companyId, branchId: grant.branchId! }))
  return { OR: [
    ...(globalCompanyIds.length ? [{ companyId: { in: globalCompanyIds } }] : []),
    ...branchTerms,
  ] }
}

async function rateAllowed(
  req: Request,
  res: Response,
  scope: string,
  limit: number,
  windowMs: number,
  identity?: string,
) {
  if (!hasHashKey()) {
    res.status(503).json({ code: 'ONBOARDING_UNAVAILABLE', message: 'Secure onboarding configuration is incomplete.', status: 503 })
    return false
  }
  const source = identity ?? req.ip ?? req.socket.remoteAddress ?? ''
  const allowed = await consumeRateLimit(
    rateLimitStore, process.env.ONBOARDING_HASH_KEY ?? '', scope, source, limit, windowMs,
  )
  if (allowed) return true
  res.set('Retry-After', String(Math.ceil(windowMs / 1000)))
    .status(429)
    .json({ code: 'RATE_LIMITED', message: 'Too many attempts. Try again later.', status: 429 })
  return false
}

async function recordAudit(
  tx: Prisma.TransactionClient,
  actorId: string | null,
  actorLabel: string,
  action: string,
  targetType: string,
  targetId: string,
  details?: SafeAuditDetails,
) {
  await tx.securityAuditEvent.create({ data: {
    userId: actorId,
    actor: actorLabel,
    action,
    targetType,
    targetId,
    ...(details ? { details: details as Prisma.InputJsonObject } : {}),
  } })
}

function respondInvalid(res: Response) {
  res.status(400).json({ code: 'INVALID_REQUEST', message: 'Please review the submitted information and try again.', status: 400 })
}

function supabaseAdminConfig() {
  const url = process.env.SUPABASE_URL?.replace(/\/$/, '')
  const secretKey = process.env.SUPABASE_SECRET_KEY?.trim() || process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
  if (!url || !secretKey || !isSupportedSupabaseAdminKey(secretKey)) return null
  return { url, secretKey }
}

async function updateSupabasePassword(accessToken: string, password: string) {
  const url = process.env.SUPABASE_URL?.replace(/\/$/, '')
  const publishableKey = process.env.SUPABASE_PUBLISHABLE_KEY
  if (!url || !publishableKey) throw new Error('AUTH_PROVIDER_UNAVAILABLE')
  const response = await fetch(url + '/auth/v1/user', {
    method: 'PUT',
    headers: { apikey: publishableKey, Authorization: 'Bearer ' + accessToken, 'Content-Type': 'application/json' },
    body: JSON.stringify({ password }),
    signal: AbortSignal.timeout(10000),
  })
  if (!response.ok) throw new Error('PASSWORD_UPDATE_FAILED')
  await response.body?.cancel()
}

async function recordActivationFailure(code: string, userId?: string) {
  try {
    await prisma.securityAuditEvent.create({ data: {
      userId: userId ?? null,
      actor: 'candidate',
      action: 'ONBOARDING_ACCOUNT_ACTIVATION_FAILED',
      targetType: userId ? 'USER' : 'ONBOARDING_ACTIVATION',
      targetId: userId ?? 'unknown',
      details: { failureCode: code } as Prisma.InputJsonObject,
    } })
  } catch { /* Do not expose audit failures or authentication details. */ }
}

type AdminAuthUser = { id: string; email?: string; email_confirmed_at?: string | null }

async function findAuthUserByEmail(email: string): Promise<AdminAuthUser | null> {
  const config = supabaseAdminConfig()
  if (!config) return null
  const headers = supabaseAdminHeaders(config.secretKey)
  for (let page = 1; page <= 100; page += 1) {
    const url = config.url + '/auth/v1/admin/users?page=' + page + '&per_page=1000'
    const response = await fetch(url, { headers, signal: AbortSignal.timeout(10000) })
    if (!response.ok) throw new Error('AUTH_ADMIN_UNAVAILABLE')
    const result = await response.json() as { users?: AdminAuthUser[] }
    const users = Array.isArray(result.users) ? result.users : []
    const match = users.find(user => typeof user.email === 'string' && user.email.trim().toLowerCase() === email)
    if (match) return match
    if (users.length < 1000) return null
  }
  throw new Error('AUTH_USER_LOOKUP_LIMIT')
}

async function sendInviteEmail(email: string, redirectTo: string) {
  const config = supabaseAdminConfig()
  if (!config) throw new Error('AUTH_ADMIN_NOT_CONFIGURED')
  const inviteUrl = config.url + '/auth/v1/invite?redirect_to=' + encodeURIComponent(redirectTo)
  const headers = supabaseAdminHeaders(config.secretKey, true)
  const inviteResponse = await fetch(inviteUrl, {
    method: 'POST', headers, body: JSON.stringify({ email }), signal: AbortSignal.timeout(12000),
  })
  if (inviteResponse.ok) {
    const result = await inviteResponse.json() as { id?: string; user?: { id?: string } }
    const id = result.id ?? result.user?.id
    if (typeof id !== 'string') throw new Error('AUTH_ADMIN_UNAVAILABLE')
    return { id, emailed: true }
  }

  const existing = await findAuthUserByEmail(email)
  if (!existing) throw new Error('AUTH_INVITE_FAILED')
  const continuation = redirectTo
  const followupUrl = existing.email_confirmed_at
    ? config.url + '/auth/v1/recover?redirect_to=' + encodeURIComponent(continuation)
    : config.url + '/auth/v1/resend?type=signup&redirect_to=' + encodeURIComponent(continuation)
  const followupBody = existing.email_confirmed_at ? { email } : { type: 'signup', email }
  const followup = await fetch(followupUrl, {
    method: 'POST', headers, body: JSON.stringify(followupBody), signal: AbortSignal.timeout(12000),
  })
  if (!followup.ok) throw new Error('AUTH_EMAIL_DELIVERY_FAILED')
  return { id: existing.id, emailed: true }
}

async function getApprovedApplication(applicationId: string) {
  return prisma.onboardingApplication.findUnique({
    where: { id: applicationId },
    include: { invite: { select: { authorizedRoleCode: true } } },
  })
}

async function prepareProvisioningUser(applicationId: string, actor: AuthenticatedUser) {
  return prisma.$transaction(async tx => {
    await tx.$queryRawUnsafe('SELECT "id" FROM "OnboardingApplication" WHERE "id" = $1 FOR UPDATE', applicationId)
    const app = await tx.onboardingApplication.findUnique({
      where: { id: applicationId },
      include: { invite: { select: { authorizedRoleCode: true } } },
    })
    if (!app || app.status !== 'APPROVED' || !canReviewBranch(actor, app.companyId, app.branchId)) throw new Error('NOT_PROVISIONABLE')
    if (['ADMIN', 'MANAGER'].includes(app.invite.authorizedRoleCode) && !isGlobalOwner(actor)) throw new Error('ROLE_NOT_ALLOWED')
    if (app.provisioningUserId) {
      const linked = await tx.user.findUnique({ where: { id: app.provisioningUserId } })
      if (!linked || linked.email !== app.email) throw new Error('ACCOUNT_INCONSISTENT')
      if (!linked.mustSetPassword) return { app, user: linked, activationToken: null as string | null }
      const activationToken = randomBytes(32).toString('base64url')
      const user = await tx.user.update({ where: { id: linked.id }, data: {
        activationTokenHash: digest(activationToken),
        activationExpiresAt: new Date(Date.now() + ACTIVATION_TTL_MS),
      } })
      return { app, user, activationToken }
    }
    const existing = await tx.user.findUnique({ where: { email: app.email }, select: { id: true } })
    if (existing) throw new Error('ACCOUNT_EXISTS')
    const role = await tx.role.findFirst({ where: { companyId: app.companyId, code: app.invite.authorizedRoleCode } })
    if (!role || !applicantRoleAllowed(role.code) || role.code !== app.requestedRole) throw new Error('ROLE_NOT_ALLOWED')
    const activationToken = randomBytes(32).toString('base64url')
    const user = await tx.user.create({ data: {
      email: app.email,
      name: app.name,
      password: null,
      authUserId: null,
      role: role.code,
      mustSetPassword: true,
      activationTokenHash: digest(activationToken),
      activationExpiresAt: new Date(Date.now() + ACTIVATION_TTL_MS),
    } })
    if (role.code === 'ADMIN') {
      await tx.userCompanyMembership.create({ data: { userId: user.id, companyId: app.companyId, roleId: role.id } })
    } else {
      await tx.userBranchMembership.create({ data: { userId: user.id, companyId: app.companyId, branchId: app.branchId, roleId: role.id } })
    }
    await tx.onboardingApplication.update({ where: { id: app.id }, data: { provisioningUserId: user.id } })
    await recordAudit(tx, actor.id, actor.id, 'ONBOARDING_ROLE_ASSIGNED', 'ONBOARDING_APPLICATION', app.id, {
      roleCode: role.code, branchId: app.branchId,
    })
    return { app, user, activationToken }
  })
}

async function deliverActivation(applicationId: string, actor: AuthenticatedUser) {
  const prepared = await prepareProvisioningUser(applicationId, actor)
  if (!prepared.activationToken) return { activationStatus: 'ACTIVE' as const }
  if (!supabaseAdminConfig()) {
    try { await prisma.securityAuditEvent.create({ data: {
      userId: actor.id, actor: actor.id, action: 'ONBOARDING_AUTH_INVITE_FAILED',
      targetType: 'ONBOARDING_APPLICATION', targetId: applicationId,
      details: { failureCode: 'AUTH_ADMIN_NOT_CONFIGURED' },
    } }) } catch { /* Do not expose audit failures. */ }
    return { activationStatus: 'BLOCKED_AUTH_CONFIGURATION' as const }
  }
  const base = publicAppUrl()
  if (!base) {
    try { await prisma.securityAuditEvent.create({ data: {
      userId: actor.id, actor: actor.id, action: 'ONBOARDING_AUTH_INVITE_FAILED',
      targetType: 'ONBOARDING_APPLICATION', targetId: applicationId,
      details: { failureCode: 'PUBLIC_APP_URL_NOT_CONFIGURED' },
    } }) } catch { /* Do not expose audit failures. */ }
    return { activationStatus: 'BLOCKED_APP_URL_CONFIGURATION' as const }
  }
  const redirectTo = base + '/onboarding/activate?token=' + encodeURIComponent(prepared.activationToken)
  try {
    const authIdentity = await sendInviteEmail(prepared.app.email, redirectTo)
    await prisma.$transaction(async tx => {
      const otherOwner = await tx.user.findUnique({ where: { authUserId: authIdentity.id }, select: { id: true } })
      if (otherOwner && otherOwner.id !== prepared.user.id) throw new Error('AUTH_IDENTITY_MISMATCH')
      const owner = await tx.user.findUnique({ where: { id: prepared.user.id }, select: { authUserId: true } })
      if (owner?.authUserId && owner.authUserId !== authIdentity.id) throw new Error('AUTH_IDENTITY_MISMATCH')
      await tx.user.update({ where: { id: prepared.user.id }, data: { authUserId: authIdentity.id } })
      await recordAudit(tx, actor.id, actor.id, 'ONBOARDING_AUTH_INVITE_SENT', 'ONBOARDING_APPLICATION', applicationId, {
        roleCode: prepared.app.requestedRole,
      })
    })
    return { activationStatus: 'EMAIL_SENT' as const }
  } catch (error) {
    const kind = error instanceof Error ? error.message : 'UNKNOWN'
    try {
      await prisma.securityAuditEvent.create({ data: {
        userId: actor.id, actor: actor.id, action: 'ONBOARDING_AUTH_INVITE_FAILED',
        targetType: 'ONBOARDING_APPLICATION', targetId: applicationId,
        details: { failureCode: kind.slice(0, 48) } as Prisma.InputJsonObject,
      } })
    } catch { /* Audit failure does not expose provider details. */ }
    if (kind === 'AUTH_ADMIN_NOT_CONFIGURED') return { activationStatus: 'BLOCKED_AUTH_CONFIGURATION' as const }
    if (kind === 'AUTH_IDENTITY_MISMATCH' || kind === 'ACCOUNT_INCONSISTENT') return { activationStatus: 'REQUIRES_RECONCILIATION' as const }
    return { activationStatus: 'EMAIL_FAILED' as const }
  }
}

onboardingRoutes.get('/public/corrections/:token', async (req, res) => {
  if (!await rateAllowed(req, res, 'correction-link-read', 20, 60 * 60 * 1000)) return
  try {
    const application = await prisma.onboardingApplication.findFirst({
      where: { correctionTokenHash: digest(req.params.token), correctionExpiresAt: { gt: new Date() }, status: 'CORRECTION_REQUESTED' },
      include: { company: { select: { name: true } }, branch: { select: { id: true, name: true } }, invite: { select: { authorizedRoleCode: true, authorizedRole: { select: { code: true, name: true } } } } },
    })
    if (!application) { res.status(410).json({ code: 'CORRECTION_UNAVAILABLE', message: 'This correction link has expired or was already used.', status: 410 }); return }
    res.set('Cache-Control', 'no-store').json({
      formType: formForRole(application.invite.authorizedRoleCode),
      company: application.company.name,
      branch: application.branch.name,
      branchId: application.branch.id,
      role: { code: application.invite.authorizedRole.code, name: application.invite.authorizedRole.name },
      name: application.name,
      email: application.email,
      phone: application.phone,
      address: application.address,
      emergencyContactName: application.emergencyContactName,
      emergencyContactPhone: application.emergencyContactPhone,
      employmentDetails: application.employmentDetails,
    })
  } catch {
    res.status(503).json({ code: 'ONBOARDING_UNAVAILABLE', message: 'Correction details are temporarily unavailable.', status: 503 })
  }
})

onboardingRoutes.get('/public/:formType/:token', async (req, res) => {
  const formType = req.params.formType
  const token = req.params.token
  if (!hasHashKey()) {
    res.status(503).json({ code: 'ONBOARDING_UNAVAILABLE', message: 'Secure onboarding configuration is incomplete.', status: 503 })
    return
  }
  if (!await rateAllowed(req, res, 'public-link-read', 120, 15 * 60 * 1000)) return
  if (!['employee', 'watchman', 'manager', 'admin'].includes(formType) || !token) {
    res.status(404).json({ code: 'NOT_FOUND', message: 'Registration link not found.', status: 404 })
    return
  }
  try {
    const invite = await prisma.onboardingInvite.findFirst({
      where: { OR: [{ tokenHash: digest(token) }, { tokenHash: token }] },
      include: { company: { select: { name: true } }, branch: { select: { name: true, status: true } }, authorizedRole: { select: { code: true, name: true } } },
    })
    if (!invite || !isInviteAvailable(invite) || invite.branch.status !== 'ACTIVE'
        || formForRole(invite.authorizedRole.code) !== formType) {
      res.status(410).json({ code: 'INVITE_UNAVAILABLE', message: 'This registration link has expired or is unavailable.', status: 410 })
      return
    }
    res.set('Cache-Control', 'no-store').json({
      formType,
      company: invite.company.name,
      companyId: invite.companyId,
      branch: invite.branch.name,
      branchId: invite.branchId,
      role: { code: invite.authorizedRole.code, name: invite.authorizedRole.name },
      candidateName: invite.candidateName ?? '',
      candidateEmail: invite.candidateEmail ?? '',
      expiresAt: invite.expiresAt,
    })
  } catch {
    res.status(503).json({ code: 'ONBOARDING_UNAVAILABLE', message: 'Registration is temporarily unavailable.', status: 503 })
  }
})

onboardingRoutes.get('/:formType', async (req, res, next) => {
  const formType = String(req.params.formType || '')
  if (!['admin', 'manager', 'employee', 'watchman'].includes(formType)) {
    return next()
  }
  const token = typeof req.query.invite === 'string' ? req.query.invite : typeof req.query.token === 'string' ? req.query.token : ''
  if (!token) {
    return next()
  }
  if (!hasHashKey()) {
    res.status(503).json({ code: 'ONBOARDING_UNAVAILABLE', message: 'Secure onboarding configuration is incomplete.', status: 503 })
    return
  }
  if (!await rateAllowed(req, res, 'public-link-read', 120, 15 * 60 * 1000)) return
  try {
    const invite = await prisma.onboardingInvite.findFirst({
      where: { OR: [{ tokenHash: digest(token) }, { tokenHash: token }] },
      include: { company: { select: { name: true } }, branch: { select: { name: true, status: true } }, authorizedRole: { select: { code: true, name: true } } },
    })
    if (!invite || !isInviteAvailable(invite) || invite.branch.status !== 'ACTIVE'
        || formForRole(invite.authorizedRole.code) !== formType) {
      res.status(410).json({ code: 'INVITE_UNAVAILABLE', message: 'This registration link has expired or is unavailable.', status: 410 })
      return
    }
    res.set('Cache-Control', 'no-store').json({
      formType,
      company: invite.company.name,
      companyId: invite.companyId,
      branch: invite.branch.name,
      branchId: invite.branchId,
      role: { code: invite.authorizedRole.code, name: invite.authorizedRole.name },
      candidateName: invite.candidateName ?? '',
      candidateEmail: invite.candidateEmail ?? '',
      expiresAt: invite.expiresAt,
    })
  } catch {
    res.status(503).json({ code: 'ONBOARDING_UNAVAILABLE', message: 'Registration is temporarily unavailable.', status: 503 })
  }
})

onboardingRoutes.post('/public/:formType/:token/documents', documentUpload.single('file'), async (req, res) => {
  const formType = String(req.params.formType || '')
  const token = String(req.params.token || '')
  try {
    if (!['employee', 'watchman', 'manager', 'admin'].includes(formType) || !token) {
      res.status(404).json({ code: 'NOT_FOUND', message: 'Registration link not found.', status: 404 })
      return
    }
    const invite = await prisma.onboardingInvite.findFirst({
      where: { OR: [{ tokenHash: digest(token) }, { tokenHash: token }] },
      include: { branch: { select: { status: true } }, authorizedRole: { select: { code: true } } },
    })
    if (!invite || !isInviteAvailable(invite) || invite.branch.status !== 'ACTIVE'
        || formForRole(invite.authorizedRole.code) !== formType) {
      res.status(410).json({ code: 'INVITE_UNAVAILABLE', message: 'This registration link has expired or was already used.', status: 410 })
      return
    }
    if (!req.file) {
      res.status(400).json({ code: 'NO_FILE', message: 'No file uploaded.', status: 400 })
      return
    }
    const documentType = req.body.documentType as string
    if (!documentType || !MANDATORY_ONBOARDING_DOCUMENTS.includes(documentType as any)) {
      res.status(400).json({ code: 'INVALID_DOCUMENT_TYPE', message: `Invalid document type. Must be one of: ${MANDATORY_ONBOARDING_DOCUMENTS.join(', ')}`, status: 400 })
      return
    }

    const docId = 'doc_' + randomBytes(8).toString('hex')
    res.status(201).json({
      id: docId,
      documentType,
      fileName: req.file.originalname,
      fileSize: req.file.size,
      mimeType: req.file.mimetype,
      filePath: req.file.path,
      status: 'PENDING',
      rejectionReason: null,
      uploadedAt: new Date().toISOString(),
    })
  } catch {
    res.status(500).json({ code: 'UPLOAD_FAILED', message: 'File upload failed.', status: 500 })
  }
})

onboardingRoutes.post('/public/:formType/:token/applications', async (req, res) => {
  const formType = req.params.formType
  const token = req.params.token
  try {
    if (!hasHashKey()) {
      res.status(503).json({ code: 'ONBOARDING_UNAVAILABLE', message: 'Secure application storage is not configured.', status: 503 })
      return
    }
    if (!await rateAllowed(req, res, 'public-application-submit', 20, 60 * 60 * 1000)) return
    if (!['employee', 'watchman', 'manager', 'admin'].includes(formType) || !token) {
      res.status(404).json({ code: 'NOT_FOUND', message: 'Registration link not found.', status: 404 })
      return
    }
    const invite = await prisma.onboardingInvite.findFirst({
      where: { OR: [{ tokenHash: digest(token) }, { tokenHash: token }] },
      include: { branch: { select: { status: true } }, authorizedRole: { select: { code: true } } },
    })
    if (!invite || !isInviteAvailable(invite) || invite.branch.status !== 'ACTIVE'
        || formForRole(invite.authorizedRole.code) !== formType) {
      res.status(410).json({ code: 'INVITE_UNAVAILABLE', message: 'This registration link has expired or was already used.', status: 410 })
      return
    }
    const body = req.body as Record<string, unknown>
    const fields = applicantFields(body, formType)
    if (!fields || body.consent !== true || body.branchConfirmed !== true) { respondInvalid(res); return }

    const password = typeof body.password === 'string' ? body.password : ''
    const confirmPassword = typeof body.confirmPassword === 'string' ? body.confirmPassword : ''
    if (!password || password.length < 12 || Buffer.byteLength(password, 'utf8') > 72 || password !== confirmPassword) {
      res.status(400).json({ code: 'INVALID_PASSWORD', message: 'Please provide a matching password with at least 12 characters and no more than 72 bytes.', status: 400 })
      return
    }
    const passwordHash = await bcrypt.hash(password, 10)

    // Process documents if provided
    const rawDocs = Array.isArray(body.documents) ? body.documents : []
    const validDocs: StoredDocument[] = rawDocs.filter((d: any) =>
      d && typeof d.documentType === 'string' && MANDATORY_ONBOARDING_DOCUMENTS.includes(d.documentType as any)
    ).map((d: any) => ({
      id: typeof d.id === 'string' && d.id ? d.id : 'doc_' + randomBytes(8).toString('hex'),
      documentType: d.documentType,
      fileName: typeof d.fileName === 'string' && d.fileName ? d.fileName : 'document',
      fileSize: typeof d.fileSize === 'number' ? d.fileSize : 0,
      mimeType: typeof d.mimeType === 'string' ? d.mimeType : 'application/octet-stream',
      filePath: typeof d.filePath === 'string' ? d.filePath : '',
      status: 'PENDING',
      rejectionReason: null,
      uploadedAt: typeof d.uploadedAt === 'string' ? d.uploadedAt : new Date().toISOString(),
      verifiedAt: null,
      verifiedById: null,
    }))

    const combinedEmploymentDetails: Prisma.InputJsonObject = {
      ...(typeof fields.employmentDetails === 'object' && fields.employmentDetails ? fields.employmentDetails : {}),
      documents: validDocs as unknown as Prisma.InputJsonValue,
    }

    const emailHash = applicantEmailHash(invite.companyId, fields.email)
    const created = await prisma.$transaction(async tx => {
      const claimed = await tx.onboardingInvite.updateMany({
        where: { id: invite.id, usedAt: null, revokedAt: null, expiresAt: { gt: new Date() } },
        data: { usedAt: new Date(), status: 'ACCEPTED' },
      })
      if (claimed.count !== 1) throw new Error('INVITE_CLAIMED')
      const application = await tx.onboardingApplication.create({ data: {
        inviteId: invite.id,
        companyId: invite.companyId,
        branchId: invite.branchId,
        name: fields.name,
        email: fields.email,
        phone: fields.phone,
        address: fields.address,
        emergencyContactName: fields.emergencyContactName,
        emergencyContactPhone: fields.emergencyContactPhone,
        employmentDetails: combinedEmploymentDetails,
        applicantEmailHash: emailHash,
        requestedRole: invite.authorizedRole.code,
        passwordHash,
        consentAt: new Date(),
        status: 'PENDING',
        verificationStatus: verificationFallback(),
        documentReviewStatus: validDocs.length > 0 ? 'PENDING_REVIEW' : 'NOT_COLLECTED',
        deleteAfter: new Date(Date.now() + RETENTION_MS),
      }, select: { id: true, submittedAt: true, status: true, verificationStatus: true } })
      await recordAudit(tx, null, 'candidate', 'ONBOARDING_APPLICATION_SUBMITTED', 'ONBOARDING_APPLICATION', application.id, {
        roleCode: invite.authorizedRole.code, branchId: invite.branchId, documentCount: validDocs.length,
      })
      return application
    })
    res.status(201).json({ id: created.id, status: created.status, submittedAt: created.submittedAt, verificationStatus: created.verificationStatus })
  } catch (error) {
    if (error instanceof Error && error.message === 'INVITE_CLAIMED') {
      res.status(410).json({ code: 'INVITE_UNAVAILABLE', message: 'This registration link has expired or was already used.', status: 410 })
      return
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      res.status(409).json({ code: 'DUPLICATE_APPLICATION', message: 'An application already exists for this email address.', status: 409 })
      return
    }
    res.status(503).json({ code: 'ONBOARDING_UNAVAILABLE', message: 'Application could not be securely saved.', status: 503 })
  }
})

onboardingRoutes.post('/public/corrections/:token', async (req, res) => {
  try {
    if (!hasHashKey()) { res.status(503).json({ code: 'ONBOARDING_UNAVAILABLE', message: 'Secure application storage is not configured.', status: 503 }); return }
    if (!await rateAllowed(req, res, 'correction-submit', 20, 60 * 60 * 1000)) return
    const application = await prisma.onboardingApplication.findFirst({
      where: { correctionTokenHash: digest(req.params.token), correctionExpiresAt: { gt: new Date() }, status: 'CORRECTION_REQUESTED' },
      include: { invite: { select: { authorizedRoleCode: true } } },
    })
    if (!application) { res.status(410).json({ code: 'CORRECTION_UNAVAILABLE', message: 'This correction link has expired or was already used.', status: 410 }); return }
    const formType = formForRole(application.invite.authorizedRoleCode)
    const body = req.body as Record<string, unknown>
    const fields = formType ? applicantFields(body, formType) : null
    if (!fields || fields.email !== application.email || body.consent !== true || body.branchConfirmed !== true) { respondInvalid(res); return }
    const tokenHash = digest(req.params.token)
    await prisma.$transaction(async tx => {
      const updated = await tx.onboardingApplication.updateMany({
        where: { id: application.id, correctionTokenHash: tokenHash, correctionExpiresAt: { gt: new Date() }, status: 'CORRECTION_REQUESTED' },
        data: {
          name: fields.name, phone: fields.phone, address: fields.address,
          emergencyContactName: fields.emergencyContactName, emergencyContactPhone: fields.emergencyContactPhone,
          employmentDetails: fields.employmentDetails as Prisma.InputJsonObject,
          status: 'PENDING', reviewReason: null, reviewedBy: null, reviewedAt: null, submittedAt: new Date(),
          correctionTokenHash: null, correctionExpiresAt: null,
        },
      })
      if (updated.count !== 1) throw new Error('CORRECTION_CLAIMED')
      await recordAudit(tx, null, 'candidate', 'ONBOARDING_CORRECTION_SUBMITTED', 'ONBOARDING_APPLICATION', application.id, {
        roleCode: application.invite.authorizedRoleCode, branchId: application.branchId,
      })
    })
    res.status(200).json({ status: 'PENDING' })
  } catch (error) {
    if (error instanceof Error && error.message === 'CORRECTION_CLAIMED') { res.status(410).json({ code: 'CORRECTION_UNAVAILABLE', message: 'This correction link has already been used.', status: 410 }); return }
    res.status(503).json({ code: 'ONBOARDING_UNAVAILABLE', message: 'Correction could not be securely saved.', status: 503 })
  }
})

onboardingRoutes.post('/public/activate', async (req, res) => {
  const body = req.body as { token?: unknown; password?: unknown; confirmPassword?: unknown } | undefined
  const activationToken = typeof body?.token === 'string' && body.token.length <= 128 ? body.token : ''
  const password = typeof body?.password === 'string' ? body.password : ''
  const confirmPassword = typeof body?.confirmPassword === 'string' ? body.confirmPassword : ''
  const accessToken = req.get('authorization')?.match(/^Bearer\s+(\S+)$/i)?.[1]
  if (!activationToken || !accessToken) { res.status(401).json({ code: 'UNAUTHORIZED', message: 'A verified activation session is required.', status: 401 }); return }
  if (!hasHashKey()) {
    res.status(503).json({ code: 'ONBOARDING_UNAVAILABLE', message: 'Secure onboarding configuration is incomplete.', status: 503 })
    return
  }
  if (!await rateAllowed(req, res, 'account-activation', 5, 60 * 60 * 1000)) return
  if (password.length < 12 || Buffer.byteLength(password, 'utf8') > 72 || confirmPassword !== password) {
    res.status(400).json({ code: 'INVALID_PASSWORD', message: 'Use a matching password with at least 12 characters and no more than 72 UTF-8 bytes.', status: 400 })
    return
  }
  let activationUserId: string | undefined
  try {
    const authUser = await verifySupabaseAccessToken(accessToken)
    if (!authUser?.emailConfirmed) {
      await recordActivationFailure('EMAIL_UNCONFIRMED')
      res.status(401).json({ code: 'EMAIL_VERIFICATION_REQUIRED', message: 'Confirm your email before activating this account.', status: 401 }); return
    }
    const activationHash = digest(activationToken)
    const user = await prisma.user.findFirst({ where: {
      activationTokenHash: activationHash,
      activationExpiresAt: { gt: new Date() },
      mustSetPassword: true,
      email: authUser.email,
      authUserId: authUser.id,
    }, select: { id: true } })
    if (!user) {
      await recordActivationFailure('TOKEN_UNAVAILABLE')
      res.status(410).json({ code: 'ACTIVATION_UNAVAILABLE', message: 'This account setup link has expired or was already used.', status: 410 }); return
    }
    activationUserId = user.id
    await updateSupabasePassword(accessToken, password)
    await prisma.$transaction(async tx => {
      const updated = await tx.user.updateMany({ where: {
        id: user.id, authUserId: authUser.id, activationTokenHash: activationHash,
        activationExpiresAt: { gt: new Date() }, mustSetPassword: true,
      }, data: {
        mustSetPassword: false, activationTokenHash: null, activationExpiresAt: null,
        tokenVersion: { increment: 1 },
      } })
      if (updated.count !== 1) throw new Error('ACTIVATION_CLAIMED')
      await recordAudit(tx, user.id, user.id, 'ONBOARDING_ACCOUNT_ACTIVATED', 'USER', user.id)
    })
    res.status(204).end()
  } catch (error) {
    if (error instanceof Error && error.message === 'ACTIVATION_CLAIMED') {
      await recordActivationFailure('TOKEN_ALREADY_USED', activationUserId)
      res.status(410).json({ code: 'ACTIVATION_UNAVAILABLE', message: 'This account setup link has already been used.', status: 410 }); return
    }
    if (error instanceof Error && error.message === 'PASSWORD_UPDATE_FAILED') {
      await recordActivationFailure('PASSWORD_REJECTED', activationUserId)
      res.status(400).json({ code: 'INVALID_PASSWORD', message: 'Supabase could not accept this password. Review the password policy and try again.', status: 400 }); return
    }
    await recordActivationFailure('AUTH_PROVIDER_UNAVAILABLE', activationUserId)
    res.status(503).json({ code: 'AUTH_PROVIDER_UNAVAILABLE', message: 'Account activation is temporarily unavailable.', status: 503 })
  }
})

onboardingRoutes.use(requireAuth)
onboardingRoutes.use((req, res, next) => {
  if (!isReviewer(res.locals.authenticatedUser as AuthenticatedUser | undefined)) {
    res.status(403).json({ code: 'FORBIDDEN', message: 'You do not have permission to access onboarding.', status: 403 })
    return
  }
  next()
})

onboardingRoutes.get('/branches', async (_req, res) => {
  const user = res.locals.authenticatedUser as AuthenticatedUser
  const rawBranches = await prisma.branch.findMany({
    where: { ...scopedBranchWhere(user), status: 'ACTIVE' },
    select: { id: true, companyId: true, name: true, createdAt: true, company: { select: { id: true, name: true } } },
    orderBy: [{ companyId: 'asc' }, { createdAt: 'asc' }],
  })

  // Deduplicate branches with identical normalized names within company
  const seenKeys = new Set<string>()
  const branches = rawBranches.filter(b => {
    const key = `${b.companyId}:${b.name.trim().toLowerCase()}`
    if (seenKeys.has(key)) return false
    seenKeys.add(key)
    return true
  })

  const companyIds = [...new Set(branches.map(branch => branch.companyId))]
  const roles = await prisma.role.findMany({
    where: { companyId: { in: companyIds }, code: { in: ['ADMIN', 'MANAGER'] } },
    select: { companyId: true, code: true, name: true },
    orderBy: { name: 'asc' },
  })

  // Identify Main Branch per company:
  // Explicitly matching 'main', 'head office', 'flagship', 'hq', OR earliest created branch
  const mainBranchIds = new Set<string>()
  for (const cid of companyIds) {
    const cBranches = branches.filter(b => b.companyId === cid)
    const explicit = cBranches.find(b => /\b(main|head office|flagship|hq)\b/i.test(b.name))
    if (explicit) {
      mainBranchIds.add(explicit.id)
    } else if (cBranches[0]) {
      mainBranchIds.add(cBranches[0].id)
    }
  }

  const mapped = branches.map(branch => {
    let branchRoles = roles.filter(role => role.companyId === branch.companyId
      && isManagementRole(role.code)
      && mayIssueRoleInvite(role.code, user.grants, branch.companyId, branch.id))

    if (branchRoles.length === 0) {
      const candidates = [
        { code: 'MANAGER', name: 'Branch Manager' },
        { code: 'ADMIN', name: 'Branch Admin' },
      ]
      branchRoles = candidates
        .filter(r => mayIssueRoleInvite(r.code, user.grants, branch.companyId, branch.id))
        .map(r => ({ companyId: branch.companyId, code: r.code, name: r.name }))
    }

    return {
      id: branch.id,
      companyId: branch.companyId,
      name: branch.name,
      isMain: mainBranchIds.has(branch.id),
      company: branch.company,
      roles: branchRoles,
    }
  })

  // Sort: Main Branch first within company, then other branches alphabetically
  mapped.sort((a, b) => {
    if (a.companyId !== b.companyId) return a.companyId.localeCompare(b.companyId)
    if (a.isMain && !b.isMain) return -1
    if (!a.isMain && b.isMain) return 1
    return a.name.localeCompare(b.name)
  })

  res.set('Cache-Control', 'no-store').json(mapped)
})

onboardingRoutes.post('/invites', async (req, res) => {
  const user = res.locals.authenticatedUser as AuthenticatedUser
  if (!await rateAllowed(req, res, 'reviewer-invite-create', 10, 60 * 60 * 1000, user.id)) return
  const body = req.body as { companyId?: unknown; branchId?: unknown; roleCode?: unknown; candidateName?: unknown; candidateEmail?: unknown }
  let companyId = typeof body.companyId === 'string' ? body.companyId.trim() : ''
  const branchId = typeof body.branchId === 'string' ? body.branchId.trim() : ''
  if (!companyId && branchId) {
    const b = await prisma.branch.findUnique({ where: { id: branchId }, select: { companyId: true } })
    if (b) companyId = b.companyId
  }
  const roleCode = typeof body.roleCode === 'string' ? body.roleCode.trim() : ''
  const candidateName = typeof body.candidateName === 'string' ? body.candidateName.trim().slice(0, 120) : ''
  const candidateEmail = typeof body.candidateEmail === 'string' ? body.candidateEmail.trim().toLowerCase().slice(0, 254) : ''

  // 1. Strict Role Verification: Only ADMIN and MANAGER are supported in this onboarding module
  if (!isManagementRole(roleCode)) {
    res.status(400).json({
      code: 'INVALID_ROLE',
      message: 'This onboarding module only handles Branch Manager and Branch Admin onboarding. Regular employee hiring is managed in the Recruitment module.',
      status: 400,
    })
    return
  }

  // 2. Candidate name and candidate email are required
  if (!candidateName || !candidateEmail) {
    res.status(400).json({
      code: 'INVALID_REQUEST',
      message: 'Candidate name and candidate email are required to issue an onboarding invitation.',
      status: 400,
    })
    return
  }

  // 3. Permission and Tenant Scoping
  if (!companyId || !branchId || !mayIssueRoleInvite(roleCode, user.grants, companyId, branchId)) {
    res.status(403).json({ code: 'FORBIDDEN', message: 'You cannot create an invitation for that role and branch.', status: 403 })
    return
  }

  // 4. Prevent cross-company branch assignments: verify branch belongs to companyId and is ACTIVE
  const branch = await prisma.branch.findFirst({
    where: { id: branchId, companyId, status: 'ACTIVE' },
    select: { id: true, name: true, company: { select: { id: true, name: true } } },
  })
  if (!branch) {
    res.status(400).json({
      code: 'INVALID_BRANCH',
      message: 'The selected branch does not exist or does not belong to the authorized company.',
      status: 400,
    })
    return
  }

  // 5. Prevent duplicate active invitations for the same candidate email at the same branch
  const existingPending = await prisma.onboardingInvite.findFirst({
    where: {
      candidateEmail: { equals: candidateEmail, mode: 'insensitive' },
      branchId,
      usedAt: null,
      revokedAt: null,
      expiresAt: { gt: new Date() },
    },
    select: { id: true, expiresAt: true, authorizedRoleCode: true },
  })
  if (existingPending) {
    res.status(409).json({
      code: 'DUPLICATE_INVITATION',
      message: `An active invitation already exists for candidate '${candidateEmail}' at this branch (expires ${existingPending.expiresAt.toLocaleString()}). Revoke the existing invitation before sending a new one.`,
      status: 409,
    })
    return
  }
  const base = publicAppUrl()
  if (!base || !hasHashKey()) {
    res.status(503).json({ code: 'ONBOARDING_UNAVAILABLE', message: 'Secure onboarding configuration is incomplete.', status: 503 })
    return
  }
  try {
    const [branch, role] = await Promise.all([
      prisma.branch.findFirst({ where: { id: branchId, companyId, status: 'ACTIVE' }, select: { id: true, name: true, company: { select: { name: true } } } }),
      prisma.role.findFirst({ where: { companyId, code: roleCode }, select: { id: true, name: true } }),
    ])
    if (!branch || !role) { respondInvalid(res); return }
    const formType = formForRole(roleCode)
    if (!formType) { respondInvalid(res); return }
    const token = randomBytes(32).toString('base64url')
    const expiresAt = new Date(Date.now() + INVITE_TTL_MS)
    const registrationUrl = base + '/onboarding/' + formType + '?invite=' + encodeURIComponent(token)

    const invite = await prisma.$transaction(async tx => {
      const created = await tx.onboardingInvite.create({ data: {
        tokenHash: digest(token),
        companyId,
        branchId,
        authorizedRoleCode: roleCode,
        candidateName: candidateName || null,
        candidateEmail: candidateEmail || null,
        deliveryStatus: 'PENDING',
        status: 'PENDING',
        createdBy: user.id,
        expiresAt,
      }, select: { id: true } })
      await recordAudit(tx, user.id, user.id, 'ONBOARDING_INVITE_CREATED', 'ONBOARDING_INVITE', created.id, {
        roleCode,
        branchId,
        candidateEmail: candidateEmail ? maskEmail(candidateEmail) : null,
      })
      return created
    })

    let deliveryStatus = 'PENDING'
    let deliveryError: string | null = null

    if (candidateEmail) {
      try {
        const deliveryResult = await onboardingNotificationService.sendEmailInvitation(
          {
            name: candidateName || 'Candidate',
            email: candidateEmail,
            phone: '',
            token,
            tokenExpiresAt: expiresAt,
            companyName: branch.company.name,
          },
          registrationUrl,
          expiresAt.toLocaleString(),
        )

        if (deliveryResult.status === 'SENT' || deliveryResult.status === 'SENT_TO_PROVIDER') {
          deliveryStatus = 'SENT'
        } else if (deliveryResult.status === 'FAILED') {
          deliveryStatus = 'FAILED'
          deliveryError = deliveryResult.message || 'Email delivery failed'
        } else {
          deliveryStatus = deliveryResult.status
          deliveryError = deliveryResult.message || null
        }
      } catch (err) {
        deliveryStatus = 'FAILED'
        deliveryError = err instanceof Error ? err.message : 'Email delivery failed'
      }

      await prisma.onboardingInvite.update({
        where: { id: invite.id },
        data: { deliveryStatus, deliveryError },
      })
    }

    res.status(201).json({
      id: invite.id,
      url: registrationUrl,
      expiresAt,
      candidateName: candidateName || undefined,
      candidateEmail: candidateEmail || undefined,
      deliveryStatus,
      deliveryError,
    })
  } catch {
    res.status(503).json({ code: 'ONBOARDING_UNAVAILABLE', message: 'Could not create a registration link.', status: 503 })
  }
})

onboardingRoutes.get('/invites', async (_req, res) => {
  const user = res.locals.authenticatedUser as AuthenticatedUser
  try {
    const invites = await prisma.onboardingInvite.findMany({
      where: scopedApplicationWhere(user),
      select: {
        id: true,
        companyId: true,
        branchId: true,
        authorizedRoleCode: true,
        candidateName: true,
        candidateEmail: true,
        deliveryStatus: true,
        deliveryError: true,
        status: true,
        createdAt: true,
        expiresAt: true,
        usedAt: true,
        revokedAt: true,
        branch: { select: { id: true, name: true } },
      },
      orderBy: { createdAt: 'desc' },
    })

    const now = new Date()
    res.set('Cache-Control', 'no-store').json(invites.map(invite => {
      let computedStatus: 'ACTIVE' | 'USED' | 'EXPIRED' | 'REVOKED' = 'ACTIVE'
      if (invite.revokedAt) {
        computedStatus = 'REVOKED'
      } else if (invite.usedAt) {
        computedStatus = 'USED'
      } else if (new Date(invite.expiresAt).getTime() < now.getTime()) {
        computedStatus = 'EXPIRED'
      }
      return {
        ...invite,
        status: computedStatus,
      }
    }))
  } catch {
    res.status(503).json({ code: 'ONBOARDING_UNAVAILABLE', message: 'Could not load invitations.', status: 503 })
  }
})

onboardingRoutes.post('/invites/:id/revoke', async (req, res) => {
  const user = res.locals.authenticatedUser as AuthenticatedUser
  try {
    const invite = await prisma.onboardingInvite.findUnique({ where: { id: req.params.id }, select: { id: true, companyId: true, branchId: true, usedAt: true, revokedAt: true } })
    if (!invite || !canReviewBranch(user, invite.companyId, invite.branchId)) { res.status(404).json({ code: 'NOT_FOUND', message: 'Invitation not found.', status: 404 }); return }
    if (invite.usedAt) { res.status(409).json({ code: 'INVITE_ALREADY_USED', message: 'A submitted invitation cannot be revoked.', status: 409 }); return }
    await prisma.$transaction(async tx => {
      await tx.onboardingInvite.updateMany({ where: { id: invite.id, usedAt: null, revokedAt: null }, data: { revokedAt: new Date() } })
      await recordAudit(tx, user.id, user.id, 'ONBOARDING_INVITE_REVOKED', 'ONBOARDING_INVITE', invite.id)
    })
    res.status(204).end()
  } catch { res.status(503).json({ code: 'ONBOARDING_UNAVAILABLE', message: 'Invitation could not be revoked.', status: 503 }) }
})

onboardingRoutes.get('/applications', async (_req, res) => {
  const user = res.locals.authenticatedUser as AuthenticatedUser
  try {
    const applications = await prisma.onboardingApplication.findMany({
      where: scopedApplicationWhere(user),
      select: {
        id: true,
        companyId: true,
        branchId: true,
        name: true,
        email: true,
        phone: true,
        address: true,
        requestedRole: true,
        employmentDetails: true,
        status: true,
        verificationStatus: true,
        documentReviewStatus: true,
        submittedAt: true,
        reviewedAt: true,
        reviewReason: true,
        provisioningUserId: true,
        company: { select: { id: true, name: true } },
        branch: { select: { id: true, name: true } },
        invite: {
          select: {
            candidateName: true,
            candidateEmail: true,
            deliveryStatus: true,
            deliveryError: true,
          },
        },
      },
      orderBy: { submittedAt: 'desc' },
    })

    res.set('Cache-Control', 'no-store').json(applications.map(application => {
      let activationStatus = 'PENDING_REVIEW'
      if (application.status === 'APPROVED') {
        activationStatus = application.provisioningUserId ? 'ACTIVE' : 'PROVISIONING_REQUIRED'
      } else if (application.status === 'REJECTED') {
        activationStatus = 'NOT_CREATED'
      } else if (application.status === 'CORRECTION_REQUESTED') {
        activationStatus = 'CORRECTION_REQUESTED'
      }

      const docs = (((application.employmentDetails as any)?.documents) || []) as StoredDocument[]
      const verifiedDocsCount = docs.filter(d => d.status === 'VERIFIED').length

      return {
        ...application,
        activationStatus,
        documentCount: docs.length,
        verifiedDocumentCount: verifiedDocsCount,
        mandatoryTotal: MANDATORY_ONBOARDING_DOCUMENTS.length,
        documents: docs.map(d => ({
          id: d.id,
          documentType: d.documentType,
          fileName: d.fileName,
          fileSize: d.fileSize,
          mimeType: d.mimeType,
          status: d.status,
          rejectionReason: d.rejectionReason,
          uploadedAt: d.uploadedAt,
          verifiedAt: d.verifiedAt,
        })),
      }
    }))
  } catch {
    res.status(503).json({ code: 'ONBOARDING_UNAVAILABLE', message: 'Applications are temporarily unavailable.', status: 503 })
  }
})

onboardingRoutes.get('/applications/:id/audit', async (req, res) => {
  const user = res.locals.authenticatedUser as AuthenticatedUser
  try {
    const app = await prisma.onboardingApplication.findUnique({ where: { id: req.params.id }, select: { id: true, companyId: true, branchId: true } })
    if (!app || !canReviewBranch(user, app.companyId, app.branchId)) { res.status(404).json({ code: 'NOT_FOUND', message: 'Application not found.', status: 404 }); return }
    const history = await prisma.securityAuditEvent.findMany({
      where: { targetType: 'ONBOARDING_APPLICATION', targetId: app.id },
      select: { id: true, action: true, actor: true, details: true, createdAt: true, user: { select: { name: true } } },
      orderBy: { createdAt: 'asc' },
    })
    res.set('Cache-Control', 'no-store').json(history)
  } catch { res.status(503).json({ code: 'ONBOARDING_UNAVAILABLE', message: 'Audit history is temporarily unavailable.', status: 503 }) }
})

onboardingRoutes.get('/applications/:id/documents', async (req, res) => {
  const user = res.locals.authenticatedUser as AuthenticatedUser
  try {
    const app = await prisma.onboardingApplication.findUnique({
      where: { id: req.params.id },
      select: { id: true, companyId: true, branchId: true, employmentDetails: true },
    })
    if (!app || !canReviewBranch(user, app.companyId, app.branchId)) {
      res.status(404).json({ code: 'NOT_FOUND', message: 'Application not found.', status: 404 })
      return
    }
    const docs = (((app.employmentDetails as any)?.documents) || []) as StoredDocument[]
    res.set('Cache-Control', 'no-store').json(docs.map(d => ({
      id: d.id,
      documentType: d.documentType,
      fileName: d.fileName,
      fileSize: d.fileSize,
      mimeType: d.mimeType,
      status: d.status,
      rejectionReason: d.rejectionReason,
      uploadedAt: d.uploadedAt,
      verifiedAt: d.verifiedAt,
    })))
  } catch {
    res.status(503).json({ code: 'ONBOARDING_UNAVAILABLE', message: 'Documents are temporarily unavailable.', status: 503 })
  }
})

onboardingRoutes.get('/applications/:id/documents/:docId/file', async (req, res) => {
  const user = res.locals.authenticatedUser as AuthenticatedUser
  try {
    const app = await prisma.onboardingApplication.findUnique({
      where: { id: req.params.id },
      select: { id: true, companyId: true, branchId: true, employmentDetails: true },
    })
    if (!app || !canReviewBranch(user, app.companyId, app.branchId)) {
      res.status(404).json({ code: 'NOT_FOUND', message: 'Application not found.', status: 404 })
      return
    }
    const docs = (((app.employmentDetails as any)?.documents) || []) as StoredDocument[]
    const doc = docs.find(d => d.id === req.params.docId)
    if (!doc || !doc.filePath || !fs.existsSync(doc.filePath)) {
      res.status(404).json({ code: 'NOT_FOUND', message: 'Document file not found.', status: 404 })
      return
    }

    const resolvedPath = path.resolve(doc.filePath)
    if (!resolvedPath.startsWith(UPLOAD_BASE_DIR)) {
      res.status(403).json({ code: 'FORBIDDEN', message: 'Access denied.', status: 403 })
      return
    }

    const download = req.query.download === 'true'
    res.setHeader('Content-Type', doc.mimeType || 'application/octet-stream')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Content-Disposition', `${download ? 'attachment' : 'inline'}; filename="${encodeURIComponent(doc.fileName)}"`)
    fs.createReadStream(resolvedPath).pipe(res)
  } catch {
    res.status(503).json({ code: 'ONBOARDING_UNAVAILABLE', message: 'Document could not be retrieved.', status: 503 })
  }
})

onboardingRoutes.post('/applications/:id/start-review', async (req, res) => {
  const user = res.locals.authenticatedUser as AuthenticatedUser
  try {
    const app = await prisma.onboardingApplication.findUnique({
      where: { id: req.params.id },
      select: { id: true, companyId: true, branchId: true, status: true, requestedRole: true },
    })
    if (!app || !canReviewBranch(user, app.companyId, app.branchId)) {
      res.status(404).json({ code: 'NOT_FOUND', message: 'Application not found.', status: 404 })
      return
    }

    if (app.status === 'PENDING') {
      await prisma.$transaction(async tx => {
        await tx.onboardingApplication.update({
          where: { id: app.id },
          data: { status: 'UNDER_REVIEW', reviewedBy: user.id, reviewedAt: new Date() },
        })
        await recordAudit(tx, user.id, user.id, 'ONBOARDING_REVIEW_STARTED', 'ONBOARDING_APPLICATION', app.id, {
          roleCode: app.requestedRole, branchId: app.branchId,
        })
      })
    }

    res.set('Cache-Control', 'no-store').json({ id: app.id, status: 'UNDER_REVIEW' })
  } catch {
    res.status(503).json({ code: 'ONBOARDING_UNAVAILABLE', message: 'Could not start review.', status: 503 })
  }
})

onboardingRoutes.post('/applications/:id/documents/:docId/verify', async (req, res) => {
  const user = res.locals.authenticatedUser as AuthenticatedUser
  try {
    const app = await prisma.onboardingApplication.findUnique({
      where: { id: req.params.id },
      select: { id: true, companyId: true, branchId: true, status: true, requestedRole: true, employmentDetails: true },
    })
    if (!app || !canReviewBranch(user, app.companyId, app.branchId)) {
      res.status(404).json({ code: 'NOT_FOUND', message: 'Application not found.', status: 404 })
      return
    }

    const details = (app.employmentDetails as any) || {}
    const docs = (details.documents || []) as StoredDocument[]
    const docIndex = docs.findIndex(d => d.id === req.params.docId)
    if (docIndex === -1) {
      res.status(404).json({ code: 'NOT_FOUND', message: 'Document not found.', status: 404 })
      return
    }

    const cur = docs[docIndex]!
    const updatedDoc: StoredDocument = {
      id: cur.id,
      documentType: cur.documentType,
      fileName: cur.fileName,
      fileSize: cur.fileSize,
      mimeType: cur.mimeType,
      filePath: cur.filePath,
      uploadedAt: cur.uploadedAt,
      status: 'VERIFIED',
      verifiedAt: new Date().toISOString(),
      verifiedById: user.id,
      rejectionReason: null,
    }
    docs[docIndex] = updatedDoc

    const allVerified = MANDATORY_ONBOARDING_DOCUMENTS.every(type =>
      docs.some(d => d.documentType === type && d.status === 'VERIFIED')
    )

    await prisma.$transaction(async tx => {
      await tx.onboardingApplication.update({
        where: { id: app.id },
        data: {
          employmentDetails: { ...details, documents: docs },
          status: app.status === 'PENDING' ? 'UNDER_REVIEW' : app.status,
          documentReviewStatus: allVerified ? 'VERIFIED' : 'UNDER_REVIEW',
        },
      })
      await recordAudit(tx, user.id, user.id, 'ONBOARDING_DOCUMENT_VERIFIED', 'ONBOARDING_APPLICATION', app.id, {
        documentId: req.params.docId,
        documentType: updatedDoc.documentType,
        branchId: app.branchId,
      })
    })

    res.set('Cache-Control', 'no-store').json({
      id: req.params.docId,
      status: 'VERIFIED',
      verifiedAt: updatedDoc.verifiedAt,
      allVerified,
    })
  } catch {
    res.status(503).json({ code: 'ONBOARDING_UNAVAILABLE', message: 'Document verification failed.', status: 503 })
  }
})

onboardingRoutes.post('/applications/:id/documents/:docId/reject', async (req, res) => {
  const user = res.locals.authenticatedUser as AuthenticatedUser
  const body = req.body as { reason?: unknown }
  const reason = typeof body.reason === 'string' ? body.reason.trim() : ''
  if (reason.length < 3 || reason.length > 500) {
    res.status(400).json({ code: 'INVALID_REQUEST', message: 'A rejection reason between 3 and 500 characters is required.', status: 400 })
    return
  }

  try {
    const app = await prisma.onboardingApplication.findUnique({
      where: { id: req.params.id },
      select: { id: true, companyId: true, branchId: true, status: true, requestedRole: true, employmentDetails: true },
    })
    if (!app || !canReviewBranch(user, app.companyId, app.branchId)) {
      res.status(404).json({ code: 'NOT_FOUND', message: 'Application not found.', status: 404 })
      return
    }

    const details = (app.employmentDetails as any) || {}
    const docs = (details.documents || []) as StoredDocument[]
    const docIndex = docs.findIndex(d => d.id === req.params.docId)
    if (docIndex === -1) {
      res.status(404).json({ code: 'NOT_FOUND', message: 'Document not found.', status: 404 })
      return
    }

    const cur = docs[docIndex]!
    const updatedDoc: StoredDocument = {
      id: cur.id,
      documentType: cur.documentType,
      fileName: cur.fileName,
      fileSize: cur.fileSize,
      mimeType: cur.mimeType,
      filePath: cur.filePath,
      uploadedAt: cur.uploadedAt,
      status: 'REJECTED',
      rejectionReason: reason,
      verifiedAt: new Date().toISOString(),
      verifiedById: user.id,
    }
    docs[docIndex] = updatedDoc

    await prisma.$transaction(async tx => {
      await tx.onboardingApplication.update({
        where: { id: app.id },
        data: {
          employmentDetails: { ...details, documents: docs },
          status: app.status === 'PENDING' ? 'UNDER_REVIEW' : app.status,
          documentReviewStatus: 'REJECTED',
        },
      })
      await recordAudit(tx, user.id, user.id, 'ONBOARDING_DOCUMENT_REJECTED', 'ONBOARDING_APPLICATION', app.id, {
        documentId: req.params.docId,
        documentType: updatedDoc.documentType,
        reason,
        branchId: app.branchId,
      })
    })

    res.set('Cache-Control', 'no-store').json({
      id: req.params.docId,
      status: 'REJECTED',
      rejectionReason: reason,
    })
  } catch {
    res.status(503).json({ code: 'ONBOARDING_UNAVAILABLE', message: 'Document rejection failed.', status: 503 })
  }
})

onboardingRoutes.post('/applications/:id/review', async (req, res) => {
  const user = res.locals.authenticatedUser as AuthenticatedUser
  if (!await rateAllowed(req, res, 'reviewer-application-review', 60, 60 * 60 * 1000, user.id)) return
  const body = req.body as { decision?: unknown; reason?: unknown; approvedRole?: unknown }
  const decision = typeof body.decision === 'string' ? body.decision : ''
  const reason = typeof body.reason === 'string' ? body.reason.trim() : ''
  if (!['APPROVE', 'REJECT', 'CORRECTION_REQUESTED'].includes(decision) || reason.length < 3 || reason.length > 500) { respondInvalid(res); return }
  const base = publicAppUrl()
  if (decision === 'CORRECTION_REQUESTED' && !base) { res.status(503).json({ code: 'ONBOARDING_UNAVAILABLE', message: 'Secure correction links are not configured.', status: 503 }); return }
  let correctionUrl: string | undefined
  try {
    const result = await prisma.$transaction(async tx => {
      await tx.$queryRawUnsafe('SELECT "id" FROM "OnboardingApplication" WHERE "id" = $1 FOR UPDATE', req.params.id)
      const app = await tx.onboardingApplication.findUnique({ where: { id: req.params.id }, include: { invite: { select: { authorizedRoleCode: true } } } })
      if (!app || !['PENDING', 'UNDER_REVIEW'].includes(app.status) || !canReviewBranch(user, app.companyId, app.branchId)) throw new Error('NOT_REVIEWABLE')

      if (decision === 'REJECT') {
        const updated = await tx.onboardingApplication.updateMany({ where: { id: app.id, status: { in: ['PENDING', 'UNDER_REVIEW'] } }, data: { status: 'REJECTED', reviewReason: reason, reviewedBy: user.id, reviewedAt: new Date() } })
        if (updated.count !== 1) throw new Error('NOT_REVIEWABLE')
        await recordAudit(tx, user.id, user.id, 'ONBOARDING_REJECTED', 'ONBOARDING_APPLICATION', app.id, {
          roleCode: app.requestedRole, branchId: app.branchId, reason: sanitizeAuditReason(reason, app),
        })
        return { id: app.id, status: 'REJECTED', activationStatus: 'NOT_CREATED' }
      }

      if (decision === 'CORRECTION_REQUESTED') {
        const formType = formForRole(app.invite.authorizedRoleCode)
        if (!formType) throw new Error('ROLE_NOT_ALLOWED')
        const token = randomBytes(32).toString('base64url')
        const expiry = new Date(Date.now() + INVITE_TTL_MS)
        const updated = await tx.onboardingApplication.updateMany({ where: { id: app.id, status: { in: ['PENDING', 'UNDER_REVIEW'] } }, data: {
          status: 'CORRECTION_REQUESTED', reviewReason: reason, reviewedBy: user.id, reviewedAt: new Date(),
          correctionTokenHash: digest(token), correctionExpiresAt: expiry,
        } })
        if (updated.count !== 1) throw new Error('NOT_REVIEWABLE')
        await recordAudit(tx, user.id, user.id, 'ONBOARDING_CORRECTION_REQUESTED', 'ONBOARDING_APPLICATION', app.id, {
          roleCode: app.requestedRole, branchId: app.branchId, reason: sanitizeAuditReason(reason, app),
        })
        correctionUrl = base + '/onboarding/' + formType + '?correction=' + encodeURIComponent(token)
        return { id: app.id, status: 'CORRECTION_REQUESTED', correctionExpiresAt: expiry }
      }

      // APPROVE DECISION: Check mandatory documents
      const details = (app.employmentDetails as any) || {}
      const docs = (details.documents || []) as StoredDocument[]
      const verifiedDocTypes = new Set(docs.filter(d => d.status === 'VERIFIED').map(d => d.documentType))
      const missingOrUnverified = MANDATORY_ONBOARDING_DOCUMENTS.filter(t => !verifiedDocTypes.has(t))
      if (missingOrUnverified.length > 0) {
        throw new Error('MANDATORY_DOCUMENTS_UNVERIFIED:' + missingOrUnverified.join(', '))
      }

      const roleCode = typeof body.approvedRole === 'string' ? body.approvedRole : app.requestedRole
      const elevated = ['ADMIN', 'MANAGER'].includes(app.invite.authorizedRoleCode)
      const reviewerRoles = user.grants.filter(grant => grant.companyId === app.companyId && !grant.branchId).map(grant => grant.roleCode ?? '')
      if (!mayProvisionRole(decision, roleCode, app.invite.authorizedRoleCode, reviewerRoles)
          || app.requestedRole !== app.invite.authorizedRoleCode
          || (elevated && !isOrgAdminUser(user, app.companyId))) throw new Error('ROLE_NOT_ALLOWED')

      // Ensure Role exists
      let role = await tx.role.findFirst({
        where: { companyId: app.companyId, code: roleCode },
      })
      if (!role) {
        role = await tx.role.findFirst({
          where: { code: roleCode },
        })
      }
      if (!role) {
        role = await tx.role.create({
          data: {
            companyId: app.companyId,
            name: roleCode,
            code: roleCode,
            description: `${roleCode} role`,
          },
        })
      }

      // Provision or update User
      let provisionedUser = await tx.user.findFirst({
        where: { email: { equals: app.email, mode: 'insensitive' } },
      })

      if (provisionedUser) {
        provisionedUser = await tx.user.update({
          where: { id: provisionedUser.id },
          data: {
            name: app.name,
            password: app.passwordHash || provisionedUser.password,
            role: roleCode,
            mustSetPassword: false,
            activationTokenHash: null,
            activationExpiresAt: null,
            tokenVersion: { increment: 1 },
          },
        })
      } else {
        provisionedUser = await tx.user.create({
          data: {
            email: app.email.toLowerCase().trim(),
            name: app.name,
            password: app.passwordHash,
            role: roleCode,
            mustSetPassword: false,
          },
        })
      }

      // Provision UserBranchMembership & CompanyMembership if ADMIN
      if (roleCode === 'ADMIN') {
        await tx.userCompanyMembership.upsert({
          where: {
            userId_companyId_roleId: {
              userId: provisionedUser.id,
              companyId: app.companyId,
              roleId: role.id,
            },
          },
          create: {
            userId: provisionedUser.id,
            companyId: app.companyId,
            roleId: role.id,
          },
          update: {},
        })
      }
      await tx.userBranchMembership.upsert({
        where: {
          userId_branchId_roleId: {
            userId: provisionedUser.id,
            branchId: app.branchId,
            roleId: role.id,
          },
        },
        create: {
          userId: provisionedUser.id,
          companyId: app.companyId,
          branchId: app.branchId,
          roleId: role.id,
        },
        update: {},
      })

      // Provision or update Employee record
      const emergencyContact = (app.emergencyContactName || app.emergencyContactPhone) ? {
        name: app.emergencyContactName,
        phone: app.emergencyContactPhone,
      } : undefined

      const existingEmployee = await tx.employee.findFirst({
        where: {
          companyId: app.companyId,
          OR: [
            { email: { equals: app.email, mode: 'insensitive' } },
            { phone: app.phone },
          ],
        },
      })

      if (existingEmployee) {
        await tx.employee.update({
          where: { id: existingEmployee.id },
          data: {
            name: app.name,
            email: app.email,
            phone: app.phone,
            branchId: app.branchId,
            address: app.address || existingEmployee.address,
            emergencyContact: (emergencyContact ?? existingEmployee.emergencyContact) as Prisma.InputJsonValue,
            status: 'ACTIVE',
          },
        })
      } else {
        await tx.employee.create({
          data: {
            name: app.name,
            email: app.email,
            phone: app.phone,
            companyId: app.companyId,
            branchId: app.branchId,
            address: app.address,
            emergencyContact: emergencyContact as Prisma.InputJsonValue,
            status: 'ACTIVE',
          },
        })
      }

      // Mark application as APPROVED and VERIFIED
      const updated = await tx.onboardingApplication.updateMany({
        where: { id: app.id, status: { in: ['PENDING', 'UNDER_REVIEW'] } },
        data: {
          status: 'APPROVED',
          verificationStatus: 'VERIFIED',
          documentReviewStatus: 'VERIFIED',
          provisioningUserId: provisionedUser.id,
          reviewReason: reason,
          reviewedBy: user.id,
          reviewedAt: new Date(),
        },
      })
      if (updated.count !== 1) throw new Error('NOT_REVIEWABLE')

      await recordAudit(tx, user.id, user.id, 'ONBOARDING_APPROVED', 'ONBOARDING_APPLICATION', app.id, {
        roleCode: app.requestedRole,
        branchId: app.branchId,
        provisionedUserId: provisionedUser.id,
        reason: sanitizeAuditReason(reason, app),
      })

      return {
        id: app.id,
        status: 'APPROVED',
        verificationStatus: 'VERIFIED',
        provisioningUserId: provisionedUser.id,
        activationStatus: 'ACTIVE',
      }
    })

    res.set('Cache-Control', 'no-store').json({ ...result, ...(correctionUrl ? { correctionUrl } : {}) })
  } catch (error) {
    const code = error instanceof Error ? error.message : ''
    if (code.startsWith('MANDATORY_DOCUMENTS_UNVERIFIED:')) {
      const missing = code.split(':')[1]
      res.status(400).json({
        code: 'MANDATORY_DOCUMENTS_UNVERIFIED',
        message: `All 6 mandatory documents must be verified before approval. Missing or unverified: ${missing}`,
        status: 400,
      })
      return
    }
    const status = code === 'NOT_REVIEWABLE' ? 404 : code === 'ROLE_NOT_ALLOWED' ? 403 : 400
    res.status(status).json({ code: status === 404 ? 'NOT_FOUND' : status === 403 ? 'FORBIDDEN' : 'INVALID_REQUEST', message: status === 403 ? 'You cannot approve this role.' : 'The application could not be reviewed.', status })
  }
})

onboardingRoutes.post('/applications/:id/provision', async (req, res) => {
  const user = res.locals.authenticatedUser as AuthenticatedUser
  if (!await rateAllowed(req, res, 'reviewer-provision-retry', 5, 60 * 60 * 1000, user.id)) return
  try {
    const app = await getApprovedApplication(req.params.id)
    if (!app || !canReviewBranch(user, app.companyId, app.branchId)) { res.status(404).json({ code: 'NOT_FOUND', message: 'Application not found.', status: 404 }); return }
    if (['ADMIN', 'MANAGER'].includes(app.invite.authorizedRoleCode) && !isOrgAdminUser(user, app.companyId)) {
      res.status(403).json({ code: 'FORBIDDEN', message: 'You cannot provision this role.', status: 403 }); return
    }
    res.set('Cache-Control', 'no-store').json({ id: app.id, status: app.status, activationStatus: app.provisioningUserId ? 'ACTIVE' : 'PROVISIONING_REQUIRED' })
  } catch {
    res.status(503).json({ code: 'ONBOARDING_UNAVAILABLE', message: 'Account setup could not be retried.', status: 503 })
  }
})
