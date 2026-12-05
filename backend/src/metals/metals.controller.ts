import type { Request, Response } from 'express'
import path from 'path'
import fs from 'fs'
import { ZodError } from 'zod'
import { metalsService, MetalsService } from './metals.service'
import {
  createMetalRateSchema,
  createBatchMetalRatesSchema,
  approveMetalRateSchema,
  updateMetalRateSchema,
  createMetalReceiptSchema,
  createMetalIssueSchema,
  createMetalMeltingSchema,
  updateMetalMeltingSchema,
  approveMetalMeltingSchema,
  rejectMetalMeltingSchema,
  startMetalMeltingSchema,
  completeMetalMeltingSchema,
  postMetalMeltingSchema,
  cancelMetalMeltingSchema,
  createMeltingAttachmentSchema,
  createMetalRefiningSchema,
  createRefiningBatchSchema,
  dispatchRefiningBatchSchema,
  receiveRefinedMetalSchema,
  transitionRefiningStatusSchema,
  closeRefiningBatchSchema,
  cancelRefiningBatchSchema,
  postRefiningAccountingSchema,
} from './metals.validator'
import { createSuccessResponse, createErrorResponse } from '../common/types/api-response'
import {
  extractRequestedBranchId,
  hasPermission,
  isOrganizationAdmin,
  isUserAuthorizedForBranch,
  type AuthenticatedUser,
} from '../middleware/authorization'
import { StandardPermissions } from '../common/constants/permissions'
import { ForbiddenError } from '../common/errors/app-error'

interface AuthContext {
  userId?: string
  userName?: string
  companyId: string
  branchId?: string
}

function getParam(req: Request, name: string): string {
  const val = req.params[name]
  return Array.isArray(val) ? (val[0] || '') : (typeof val === 'string' ? val : '')
}

function extractIdempotencyKey(req: Request): string | undefined {
  return (
    (typeof req.headers['x-idempotency-key'] === 'string' && req.headers['x-idempotency-key'].trim()) ||
    (typeof req.body?.idempotencyKey === 'string' && req.body.idempotencyKey.trim()) ||
    undefined
  )
}

function getAuthContext(req: Request, res: Response): AuthContext {
  const user = res.locals.authenticatedUser as AuthenticatedUser | undefined
  if (!user) throw new ForbiddenError('Authentication required.')

  const userCompanyIds = Array.from(new Set(user.grants.map((g) => g.companyId).filter(Boolean)))
  const requestedCompanyId =
    (typeof req.query.companyId === 'string' && req.query.companyId.trim()) ||
    (typeof req.body?.companyId === 'string' && req.body.companyId.trim()) ||
    (typeof req.headers['x-company-id'] === 'string' && (req.headers['x-company-id'] as string).trim()) ||
    undefined

  if (requestedCompanyId && !userCompanyIds.includes(requestedCompanyId)) {
    throw new ForbiddenError('You do not have permission to access data in this company.')
  }

  const companyId = requestedCompanyId || userCompanyIds[0] || ''
  if (!companyId) {
    throw new ForbiddenError('No authorized company found for this user.')
  }

  const bodyBranch =
    typeof req.body?.branchId === 'string' &&
    !['all', '__all__', '__company__', 'null', 'undefined'].includes(req.body.branchId.trim().toLowerCase())
      ? req.body.branchId.trim()
      : undefined

  const requestedBranchId = extractRequestedBranchId(req) || bodyBranch || undefined

  if (requestedBranchId) {
    if (!isUserAuthorizedForBranch(user, requestedBranchId)) {
      throw new ForbiddenError('You do not have permission to access this branch.')
    }
  }

  const branchId = requestedBranchId || (isOrganizationAdmin(user) ? undefined : user.grants[0]?.branchId)

  return {
    userId: user.id,
    userName: user.name || user.email || user.id,
    companyId,
    branchId,
  }
}

function getAuthenticatedUser(res: Response): AuthenticatedUser {
  const user = res.locals.authenticatedUser as AuthenticatedUser | undefined
  if (!user) throw new ForbiddenError('Authentication required.')
  return user
}

function isUserAuthorizedForMeltingApproval(user: AuthenticatedUser): boolean {
  return (
    isOrganizationAdmin(user) ||
    hasPermission(user, StandardPermissions.METALS_APPROVE) ||
    hasPermission(user, StandardPermissions.APPROVALS_APPROVE) ||
    hasPermission(user, StandardPermissions.METAL_RATES_APPROVE)
  )
}

function parseBranchScope(companyId: string, branchId?: string) {
  return {
    companyId,
    ...(branchId ? { OR: [{ branchId }, { branchId: null }] } : {}),
  }
}

function getMeltingActor(req: Request, res: Response) {
  const ctx = getAuthContext(req, res)
  return {
    userId: ctx.userId,
    actorName: ctx.userName,
    companyId: ctx.companyId,
    branchId: ctx.branchId,
    ip: req.ip,
    device: typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'] : undefined,
  }
}

function handleError(err: any, res: Response, defaultMessage: string) {
  if (err instanceof ForbiddenError || err.statusCode === 403) {
    return res.status(403).json(createErrorResponse(err.message, 'FORBIDDEN'))
  }

  if (err instanceof ZodError || err?.name === 'ZodError') {
    const errorDetails = err.issues?.map((i: any) => ({
      field: i.path?.join('.'),
      message: i.message,
      code: i.code,
    }))
    const readableMessage =
      err.issues?.map((i: any) => i.message).filter(Boolean).join('; ') ||
      err.message ||
      'Validation failed.'
    return res.status(400).json(createErrorResponse(readableMessage, 'VALIDATION_ERROR', errorDetails))
  }

  const rawMsg = String(err?.message || '') + ' ' + String(err?.detail || '')
  if (
    err?.code === '22003' ||
    rawMsg.includes('numeric field overflow') ||
    rawMsg.includes('PostgresError{code: "22003"') ||
    rawMsg.includes('precision 12, scale 4')
  ) {
    return res.status(400).json(
      createErrorResponse(
        'A weight or rate value exceeds the maximum allowable database limit (< 100,000,000 g). Please verify the entered weights.',
        'NUMERIC_OVERFLOW'
      )
    )
  }

  let message = err?.message || defaultMessage
  if (typeof message === 'string' && (message.trim().startsWith('[') || message.trim().startsWith('{'))) {
    try {
      const parsed = JSON.parse(message)
      if (Array.isArray(parsed) && parsed.length > 0 && parsed[0]?.message) {
        message = parsed.map((p: any) => (p.path?.length ? `${p.path.join('.')}: ` : '') + p.message).join('; ')
      }
    } catch {
      // not JSON
    }
  }

  if (
    typeof message === 'string' &&
    (message.includes('ConnectorError') ||
      message.includes('Invalid `prisma.') ||
      message.includes('QueryError') ||
      message.includes('PostgresError') ||
      message.includes('PrismaClient'))
  ) {
    message = 'Database operation failed due to invalid data input. Please verify the entered weights and values.'
  }

  let status = typeof err.statusCode === 'number' ? err.statusCode : 400
  if (typeof err.statusCode !== 'number' && typeof message === 'string') {
    if (message.includes('_NOT_FOUND:') || message.startsWith('NOT_FOUND:')) status = 404
    else if (message.startsWith('FORBIDDEN:') || message.startsWith('UNAUTHORIZED_')) status = 403
    else if (
      message.includes('ALREADY_DISPATCHED:') ||
      message.includes('DUPLICATE_POSTING:') ||
      message.startsWith('CONFLICT:')
    ) {
      status = 409
    } else if (
      message.includes('ASSAY_EVIDENCE_REQUIRED:') ||
      message.includes('CLOSURE_EXPLANATION_REQUIRED:') ||
      message.includes('CANCEL_BLOCKED_HAS_RETURNS:') ||
      message.includes('INVALID_PURITY_FOR_METAL:') ||
      message.includes('INVALID_STATUS_TRANSITION:') ||
      message.includes('INVALID_RECEIVE_STATE:') ||
      message.includes('INVALID_STATE:') ||
      message.includes('PURITY_UPGRADE_NOT_ALLOWED:') ||
      message.includes('INSUFFICIENT_STOCK:') ||
      message.includes('ITEM_NOT_AVAILABLE:') ||
      message.includes('OVER_RECOVERY_REQUIRES_EXPLANATION:') ||
      message.includes('VARIANCE_') ||
      message.includes('SUPPORTING_EVIDENCE_REQUIRED:') ||
      message.includes('REVERSAL_BLOCKED:') ||
      message.includes('INACTIVE_DESTINATION:') ||
      message.includes('INVALID_DESTINATION:') ||
      message.includes('BRANCH_MISMATCH:') ||
      message.includes('INVALID_LOCATION:')
    ) {
      status = 422
    }
  }
  return res.status(status).json(createErrorResponse(message, err?.errorCode || err?.code || 'BAD_REQUEST'))
}

export class MetalsController {
  constructor(private readonly service: MetalsService = metalsService) {}

  // ─── Rates ─────────────────────────────────────────────────────────────
  createRate = async (req: Request, res: Response) => {
    try {
      const { companyId, branchId, userId } = getAuthContext(req, res)
      const input = createMetalRateSchema.parse({
        ...req.body,
        companyId,
        branchId: req.body.branchId !== undefined ? req.body.branchId : branchId,
      })
      const rate = await this.service.createRate(input, userId)
      return res.status(201).json(createSuccessResponse(rate, 'Metal rate created successfully.'))
    } catch (err: any) {
      return handleError(err, res, 'Failed to create metal rate.')
    }
  }

  createBatchRates = async (req: Request, res: Response) => {
    try {
      const { companyId, branchId, userId } = getAuthContext(req, res)
      const input = createBatchMetalRatesSchema.parse({
        ...req.body,
        companyId,
        branchId: req.body.branchId !== undefined ? req.body.branchId : branchId,
      })
      const rates = await this.service.createBatchRates(input, userId)
      return res.status(201).json(createSuccessResponse(rates, 'Batch metal rates published successfully.'))
    } catch (err: any) {
      return handleError(err, res, 'Failed to publish batch metal rates.')
    }
  }

  approveRate = async (req: Request, res: Response) => {
    try {
      const { companyId, userId } = getAuthContext(req, res)
      const rateId = req.params.rateId || req.params.id
      const input = approveMetalRateSchema.parse({ rateId, companyId })
      const approved = await this.service.approveRate(input.rateId, input.companyId, userId)
      return res.status(200).json(createSuccessResponse(approved, 'Metal rate approved successfully.'))
    } catch (err: any) {
      return handleError(err, res, 'Failed to approve metal rate.')
    }
  }

  updateRate = async (req: Request, res: Response) => {
    try {
      const { companyId, branchId, userId } = getAuthContext(req, res)
      const rateId = req.params.rateId || req.params.id
      const input = updateMetalRateSchema.parse({
        ...req.body,
        companyId,
        rateId,
        branchId: req.body.branchId !== undefined ? req.body.branchId : branchId,
      })
      const updated = await this.service.updateDraftRate(input, userId)
      return res.status(200).json(createSuccessResponse(updated, 'Draft metal rate updated successfully.'))
    } catch (err: any) {
      return handleError(err, res, 'Failed to update draft metal rate.')
    }
  }

  listRates = async (req: Request, res: Response) => {
    try {
      const { companyId, branchId } = getAuthContext(req, res)
      const metalType = req.query.metalType as string | undefined
      const status = req.query.status as string | undefined
      const filterBranch = branchId

      const rates = await this.service.listRates({
        companyId,
        ...(filterBranch ? { OR: [{ branchId: filterBranch }, { branchId: null }] } : {}),
        metalType: metalType ? (metalType as any) : undefined,
        status: status ? (status as any) : undefined,
      })
      return res.status(200).json(createSuccessResponse(rates))
    } catch (err: any) {
      return handleError(err, res, 'Failed to list metal rates.')
    }
  }

  getLatestRate = async (req: Request, res: Response) => {
    try {
      const { companyId } = getAuthContext(req, res)
      const metalType = (req.query.metalType as string) || 'GOLD'
      const purity = (req.query.purity as string) || '22K'

      const rate = await this.service.getLatestApprovedRate(companyId, metalType, purity)
      return res.status(200).json(createSuccessResponse(rate))
    } catch (err: any) {
      return handleError(err, res, 'Failed to fetch latest rate.')
    }
  }

  // ─── Receipts ──────────────────────────────────────────────────────────
  createReceipt = async (req: Request, res: Response) => {
    try {
      const { companyId, branchId, userId } = getAuthContext(req, res)
      const idempotencyKey =
        (typeof req.headers['x-idempotency-key'] === 'string' && req.headers['x-idempotency-key'].trim()) ||
        (typeof req.body?.idempotencyKey === 'string' && req.body.idempotencyKey.trim()) ||
        undefined
      const input = createMetalReceiptSchema.parse({
        ...req.body,
        companyId,
        branchId: req.body.branchId !== undefined ? req.body.branchId : branchId,
        idempotencyKey,
      })
      const receipt = await this.service.createReceipt(input, userId)
      return res.status(201).json(createSuccessResponse(receipt, 'Metal receipt processed successfully.'))
    } catch (err: any) {
      return handleError(err, res, 'Failed to process metal receipt.')
    }
  }

  listReceipts = async (req: Request, res: Response) => {
    try {
      const { companyId, branchId } = getAuthContext(req, res)
      const filterBranch = branchId
      const receipts = await this.service.listReceipts({
        companyId,
        ...(filterBranch ? { OR: [{ branchId: filterBranch }, { branchId: null }] } : {}),
      })
      return res.status(200).json(createSuccessResponse(receipts))
    } catch (err: any) {
      return handleError(err, res, 'Failed to list metal receipts.')
    }
  }

  // ─── Issues ────────────────────────────────────────────────────────────
  createIssue = async (req: Request, res: Response) => {
    try {
      const { companyId, branchId, userId } = getAuthContext(req, res)
      const idempotencyKey =
        (typeof req.headers['x-idempotency-key'] === 'string' && req.headers['x-idempotency-key'].trim()) ||
        (typeof req.body?.idempotencyKey === 'string' && req.body.idempotencyKey.trim()) ||
        undefined
      const input = createMetalIssueSchema.parse({
        ...req.body,
        companyId,
        branchId: req.body.branchId !== undefined ? req.body.branchId : branchId,
        idempotencyKey,
      })
      const issue = await this.service.createIssue(input, userId)
      return res.status(201).json(createSuccessResponse(issue, 'Metal issue recorded successfully.'))
    } catch (err: any) {
      return handleError(err, res, 'Failed to issue metal.')
    }
  }

  listIssues = async (req: Request, res: Response) => {
    try {
      const { companyId, branchId } = getAuthContext(req, res)
      const filterBranch = branchId
      const issues = await this.service.listIssues({
        companyId,
        ...(filterBranch ? { OR: [{ branchId: filterBranch }, { branchId: null }] } : {}),
      })
      return res.status(200).json(createSuccessResponse(issues))
    } catch (err: any) {
      return handleError(err, res, 'Failed to list metal issues.')
    }
  }

  // ─── Melting ───────────────────────────────────────────────────────────
  previewNextMeltingNumber = async (req: Request, res: Response) => {
    try {
      const { companyId } = getAuthContext(req, res)
      const data = await this.service.previewNextMeltingNumber(companyId)
      return res.status(200).json(createSuccessResponse(data))
    } catch (err: any) {
      return handleError(err, res, 'Failed to generate next melting batch number preview.')
    }
  }

  getMeltingLookups = async (req: Request, res: Response) => {
    try {
      const { companyId, branchId } = getAuthContext(req, res)
      const lookups = await this.service.getMeltingLookups(companyId, branchId)
      return res.status(200).json(createSuccessResponse(lookups))
    } catch (err: any) {
      return handleError(err, res, 'Failed to fetch melting lookups.')
    }
  }

  createMelting = async (req: Request, res: Response) => {
    try {
      const actor = getMeltingActor(req, res)
      const idempotencyKey = extractIdempotencyKey(req)
      const input = createMetalMeltingSchema.parse({
        ...req.body,
        companyId: actor.companyId,
        branchId: req.body.branchId !== undefined ? req.body.branchId : actor.branchId,
        idempotencyKey,
      })
      const melting = await this.service.createMelting(input, req.body.operatorName || actor.actorName, actor)
      const msg =
        input.workflowMode === 'DRAFT'
          ? 'Melting batch saved as draft.'
          : input.workflowMode === 'PENDING_APPROVAL'
            ? 'Melting batch created and submitted for approval.'
            : 'Melting transaction completed.'
      return res.status(201).json(createSuccessResponse(melting, msg))
    } catch (err: any) {
      return handleError(err, res, 'Failed to create melting batch.')
    }
  }

  listMeltings = async (req: Request, res: Response) => {
    try {
      const { companyId, branchId } = getAuthContext(req, res)
      const meltings = await this.service.listMeltings(parseBranchScope(companyId, branchId))
      return res.status(200).json(createSuccessResponse(meltings))
    } catch (err: any) {
      return handleError(err, res, 'Failed to list melting records.')
    }
  }

  getMeltingById = async (req: Request, res: Response) => {
    try {
      const user = getAuthenticatedUser(res)
      const { companyId, branchId } = getAuthContext(req, res)
      const id = getParam(req, 'id')
      if (!id) return res.status(400).json(createErrorResponse('Melting batch ID is required.'))
      const batch = await this.service.getMeltingById(id, parseBranchScope(companyId, branchId))
      if (!batch) {
        return res.status(404).json(createErrorResponse('Melting batch not found.', 'NOT_FOUND'))
      }
      if (batch.branchId && !isUserAuthorizedForBranch(user, batch.branchId)) {
        throw new ForbiddenError('You do not have permission to access a melting batch in this branch.')
      }
      return res.status(200).json(createSuccessResponse(batch))
    } catch (err: any) {
      return handleError(err, res, 'Failed to fetch melting batch details.')
    }
  }

  private async verifyBatchBranchAccess(id: string, companyId: string, branchId: string | undefined, user: AuthenticatedUser) {
    const batch = await this.service.getMeltingById(id, parseBranchScope(companyId, branchId))
    if (!batch) {
      throw new Error('NOT_FOUND: Melting batch not found in the active company or branch scope.')
    }
    if (batch.branchId && !isUserAuthorizedForBranch(user, batch.branchId)) {
      throw new ForbiddenError('You do not have permission to access a melting batch in this branch.')
    }
    return batch
  }

  updateMelting = async (req: Request, res: Response) => {
    try {
      const user = getAuthenticatedUser(res)
      const actor = getMeltingActor(req, res)
      const id = getParam(req, 'id')
      if (!id) return res.status(400).json(createErrorResponse('Melting batch ID is required.'))
      await this.verifyBatchBranchAccess(id, actor.companyId, actor.branchId, user)
      const input = updateMetalMeltingSchema.parse({
        ...req.body,
        meltingId: id,
        companyId: actor.companyId,
        branchId: req.body.branchId !== undefined ? req.body.branchId : actor.branchId,
      })
      const updated = await this.service.updateMeltingBatch(input, actor)
      return res.status(200).json(createSuccessResponse(updated, 'Melting draft updated successfully.'))
    } catch (err: any) {
      return handleError(err, res, 'Failed to update melting batch.')
    }
  }

  submitMelting = async (req: Request, res: Response) => {
    try {
      const user = getAuthenticatedUser(res)
      const actor = getMeltingActor(req, res)
      const id = getParam(req, 'id')
      if (!id) return res.status(400).json(createErrorResponse('Melting batch ID is required.'))
      await this.verifyBatchBranchAccess(id, actor.companyId, actor.branchId, user)
      const submitted = await this.service.submitMeltingBatch(actor.companyId, id, actor)
      return res.status(200).json(createSuccessResponse(submitted, 'Melting batch submitted for approval.'))
    } catch (err: any) {
      return handleError(err, res, 'Failed to submit melting batch.')
    }
  }

  approveMelting = async (req: Request, res: Response) => {
    try {
      const user = getAuthenticatedUser(res)
      if (!isUserAuthorizedForMeltingApproval(user)) {
        throw new ForbiddenError('Only authorized approvers can approve a melting batch.')
      }
      const actor = getMeltingActor(req, res)
      const id = getParam(req, 'id')
      if (!id) return res.status(400).json(createErrorResponse('Melting batch ID is required.'))
      await this.verifyBatchBranchAccess(id, actor.companyId, actor.branchId, user)
      const input = approveMetalMeltingSchema.parse({ ...req.body, companyId: actor.companyId })
      const approved = await this.service.approveMeltingBatch(actor.companyId, id, actor, {
        approvalNotes: input.approvalNotes,
        confirmVarianceOverride: input.confirmVarianceOverride,
        varianceExplanation: input.varianceExplanation,
      })
      return res.status(200).json(createSuccessResponse(approved, 'Melting batch approved cleanly.'))
    } catch (err: any) {
      return handleError(err, res, 'Failed to approve melting batch.')
    }
  }

  rejectMelting = async (req: Request, res: Response) => {
    try {
      const user = getAuthenticatedUser(res)
      if (!isUserAuthorizedForMeltingApproval(user)) {
        throw new ForbiddenError('Only authorized approvers can reject a melting batch.')
      }
      const actor = getMeltingActor(req, res)
      const id = getParam(req, 'id')
      if (!id) return res.status(400).json(createErrorResponse('Melting batch ID is required.'))
      await this.verifyBatchBranchAccess(id, actor.companyId, actor.branchId, user)
      const input = rejectMetalMeltingSchema.parse({ ...req.body, companyId: actor.companyId })
      const rejected = await this.service.rejectMeltingBatch(actor.companyId, id, actor, input.reason)
      return res.status(200).json(createSuccessResponse(rejected, 'Melting batch rejected.'))
    } catch (err: any) {
      return handleError(err, res, 'Failed to reject melting batch.')
    }
  }

  startMelting = async (req: Request, res: Response) => {
    try {
      const user = getAuthenticatedUser(res)
      const actor = getMeltingActor(req, res)
      const id = getParam(req, 'id')
      if (!id) return res.status(400).json(createErrorResponse('Melting batch ID is required.'))
      await this.verifyBatchBranchAccess(id, actor.companyId, actor.branchId, user)
      const input = startMetalMeltingSchema.parse({ ...req.body, companyId: actor.companyId })
      const started = await this.service.startMeltingBatch(actor.companyId, id, actor, {
        furnaceId: input.furnaceId,
        operatorEmployeeId: input.operatorEmployeeId,
        operatorName: input.operatorName,
        startTime: input.startTime,
      })
      return res.status(200).json(createSuccessResponse(started, 'Melting process started.'))
    } catch (err: any) {
      return handleError(err, res, 'Failed to start melting process.')
    }
  }

  completeMelting = async (req: Request, res: Response) => {
    try {
      const user = getAuthenticatedUser(res)
      const actor = getMeltingActor(req, res)
      const id = getParam(req, 'id')
      if (!id) return res.status(400).json(createErrorResponse('Melting batch ID is required.'))
      await this.verifyBatchBranchAccess(id, actor.companyId, actor.branchId, user)
      const input = completeMetalMeltingSchema.parse({
        ...req.body,
        meltingId: id,
        companyId: actor.companyId,
      })
      const completed = await this.service.completeMeltingBatch(input, actor)
      return res.status(200).json(createSuccessResponse(completed, 'Melting batch completed with actual measurements. Ready for review & posting.'))
    } catch (err: any) {
      return handleError(err, res, 'Failed to complete melting batch.')
    }
  }

  postMelting = async (req: Request, res: Response) => {
    try {
      const user = getAuthenticatedUser(res)
      if (!isUserAuthorizedForMeltingApproval(user)) {
        throw new ForbiddenError('Only authorized approvers can post a melting batch to inventory and ledger.')
      }
      const actor = getMeltingActor(req, res)
      const id = getParam(req, 'id')
      if (!id) return res.status(400).json(createErrorResponse('Melting batch ID is required.'))
      await this.verifyBatchBranchAccess(id, actor.companyId, actor.branchId, user)
      const input = postMetalMeltingSchema.parse({
        ...req.body,
        companyId: actor.companyId,
        idempotencyKey: extractIdempotencyKey(req),
      })
      const posted = await this.service.postMeltingBatch(actor.companyId, id, actor, {
        approveVariance: input.approveVariance,
        varianceExplanation: input.varianceExplanation,
        notes: input.notes,
        idempotencyKey: input.idempotencyKey,
      })
      return res.status(200).json(
        createSuccessResponse(posted, posted.isDuplicate ? 'Batch already posted (idempotent replay).' : 'Melting batch posted to Inventory & Metal Ledger.')
      )
    } catch (err: any) {
      return handleError(err, res, 'Failed to post melting batch.')
    }
  }

  cancelMelting = async (req: Request, res: Response) => {
    try {
      const user = getAuthenticatedUser(res)
      const isApprover = isUserAuthorizedForMeltingApproval(user)
      const actor = getMeltingActor(req, res)
      const id = getParam(req, 'id')
      if (!id) return res.status(400).json(createErrorResponse('Melting batch ID is required.'))
      await this.verifyBatchBranchAccess(id, actor.companyId, actor.branchId, user)
      const input = cancelMetalMeltingSchema.parse({ ...req.body, companyId: actor.companyId })
      const cancelled = await this.service.cancelMeltingBatch(actor.companyId, id, actor, input.reason, isApprover)
      return res.status(200).json(createSuccessResponse(cancelled, 'Melting batch cancelled cleanly.'))
    } catch (err: any) {
      return handleError(err, res, 'Failed to cancel melting batch.')
    }
  }

  uploadMeltingAttachments = async (req: Request, res: Response) => {
    try {
      getAuthContext(req, res)
      const files = Array.isArray(req.files) ? req.files : (req.file ? [req.file] : [])
      if (files.length === 0) {
        return res.status(400).json(createErrorResponse('At least one attachment file is required.', 'VALIDATION_ERROR'))
      }
      const rawCategory = typeof req.body?.category === 'string' ? req.body.category.trim().toUpperCase() : 'OTHER'
      const category = ['WEIGHING_SLIP', 'ASSAY_REPORT', 'PHOTOGRAPH', 'OTHER'].includes(rawCategory)
        ? (rawCategory as 'WEIGHING_SLIP' | 'ASSAY_REPORT' | 'PHOTOGRAPH' | 'OTHER')
        : 'OTHER'
      const notes = typeof req.body?.notes === 'string' && req.body.notes.trim() ? req.body.notes.trim() : undefined

      const uploaded = files.map((file) => ({
        category,
        fileName: file.filename,
        originalName: file.originalname,
        mimeType: file.mimetype,
        fileSize: file.size,
        fileUrl: `/api/v1/metals/melting/attachments/file/${file.filename}`,
        ...(notes ? { notes } : {}),
      }))
      return res.status(201).json(createSuccessResponse(uploaded, `${uploaded.length} file(s) uploaded cleanly.`))
    } catch (err: any) {
      return handleError(err, res, 'Failed to upload melting attachment(s).')
    }
  }

  attachMeltingDocuments = async (req: Request, res: Response) => {
    try {
      const user = getAuthenticatedUser(res)
      const actor = getMeltingActor(req, res)
      const id = getParam(req, 'id')
      if (!id) return res.status(400).json(createErrorResponse('Melting batch ID is required.'))
      await this.verifyBatchBranchAccess(id, actor.companyId, actor.branchId, user)

      const files = Array.isArray(req.files) ? req.files : (req.file ? [req.file] : [])
      let attachmentsPayload: any[] = []
      if (files.length > 0) {
        const rawCategory = typeof req.body?.category === 'string' ? req.body.category.trim().toUpperCase() : 'OTHER'
        const category = ['WEIGHING_SLIP', 'ASSAY_REPORT', 'PHOTOGRAPH', 'OTHER'].includes(rawCategory) ? rawCategory : 'OTHER'
        const notes = typeof req.body?.notes === 'string' && req.body.notes.trim() ? req.body.notes.trim() : undefined
        attachmentsPayload = files.map((f) => ({
          category,
          fileName: f.filename,
          originalName: f.originalname,
          mimeType: f.mimetype,
          fileSize: f.size,
          fileUrl: `/api/v1/metals/melting/attachments/file/${f.filename}`,
          ...(notes ? { notes } : {}),
        }))
      } else if (Array.isArray(req.body?.attachments)) {
        attachmentsPayload = req.body.attachments
      }

      if (attachmentsPayload.length === 0) {
        return res.status(400).json(createErrorResponse('No attachments supplied.', 'VALIDATION_ERROR'))
      }

      const validated = attachmentsPayload.map((a) => createMeltingAttachmentSchema.parse(a))
      const created = await this.service.addMeltingAttachments(actor.companyId, id, actor, validated)
      return res.status(201).json(createSuccessResponse(created, 'Attachments linked to melting batch.'))
    } catch (err: any) {
      const files = Array.isArray(req.files) ? req.files : (req.file ? [req.file] : [])
      for (const f of files) {
        if (f?.path && fs.existsSync(f.path)) {
          try { fs.unlinkSync(f.path) } catch { /* ignore */ }
        }
      }
      return handleError(err, res, 'Failed to attach documents to melting batch.')
    }
  }

  downloadMeltingAttachment = async (req: Request, res: Response) => {
    try {
      const user = getAuthenticatedUser(res)
      const { companyId } = getAuthContext(req, res)
      const attachmentId = getParam(req, 'attachmentId')
      if (!attachmentId) return res.status(400).json(createErrorResponse('Attachment ID or filename is required.'))
      const doc = await this.service.getMeltingAttachmentForDownload(attachmentId, companyId)
      if (!doc) {
        return res.status(404).json(createErrorResponse('Melting attachment not found.', 'NOT_FOUND'))
      }
      if (doc.melting?.branchId && !isUserAuthorizedForBranch(user, doc.melting.branchId)) {
        throw new ForbiddenError('You do not have permission to access attachments in this branch.')
      }
      const filePath = path.resolve(process.cwd(), 'uploads', 'melting', path.basename(doc.fileName))
      if (!fs.existsSync(filePath)) {
        return res.status(404).json(createErrorResponse('Attachment file was not found on server storage.', 'FILE_NOT_FOUND'))
      }
      return res.download(filePath, doc.originalName || doc.fileName)
    } catch (err: any) {
      return handleError(err, res, 'Failed to download melting attachment.')
    }
  }

  // ─── Refining ──────────────────────────────────────────────────────────
  createRefining = async (req: Request, res: Response) => {
    try {
      const { companyId, branchId, userId } = getAuthContext(req, res)
      const idempotencyKey =
        (typeof req.headers['x-idempotency-key'] === 'string' && req.headers['x-idempotency-key'].trim()) ||
        (typeof req.body?.idempotencyKey === 'string' && req.body.idempotencyKey.trim()) ||
        undefined
      const input = createMetalRefiningSchema.parse({
        ...req.body,
        companyId,
        branchId: req.body.branchId !== undefined ? req.body.branchId : branchId,
        idempotencyKey,
      })
      const refining = await this.service.createRefining(input, req.body.refinerVendorName || userId)
      return res.status(201).json(createSuccessResponse(refining, 'Refining transaction completed.'))
    } catch (err: any) {
      return handleError(err, res, 'Failed to execute refining.')
    }
  }

  listRefinings = async (req: Request, res: Response) => {
    try {
      const { companyId, branchId } = getAuthContext(req, res)
      const filterBranch = branchId
      const refinings = await this.service.listRefinings({
        companyId,
        ...(filterBranch ? { OR: [{ branchId: filterBranch }, { branchId: null }] } : {}),
      })
      return res.status(200).json(createSuccessResponse(refinings))
    } catch (err: any) {
      return handleError(err, res, 'Failed to list refining records.')
    }
  }

  createRefiningBatch = async (req: Request, res: Response) => {
    try {
      const { companyId, branchId, userId, userName } = getAuthContext(req, res)
      const idempotencyKey = extractIdempotencyKey(req)
      const input = createRefiningBatchSchema.parse({
        ...req.body,
        companyId,
        branchId: req.body.branchId !== undefined ? req.body.branchId : branchId,
        createdById: req.body.createdById || userId,
        createdByName: req.body.createdByName || userName,
        idempotencyKey,
      })
      const result = await this.service.createRefiningBatch(input)
      return res.status(result.isDuplicate ? 200 : 201).json(
        createSuccessResponse(result, result.isDuplicate ? 'Duplicate refining batch prevented.' : 'Refining batch created successfully.')
      )
    } catch (err: any) {
      return handleError(err, res, 'Failed to create refining batch.')
    }
  }

  getRefiningBatchDetails = async (req: Request, res: Response) => {
    try {
      const { companyId } = getAuthContext(req, res)
      const id = getParam(req, 'id')
      if (!id) return res.status(400).json(createErrorResponse('Batch identifier is required.'))
      const batch = await this.service.getRefiningBatchDetails(companyId, id)
      return res.status(200).json(createSuccessResponse(batch))
    } catch (err: any) {
      return handleError(err, res, 'Failed to load refining batch details.')
    }
  }

  dispatchRefiningBatch = async (req: Request, res: Response) => {
    try {
      const { companyId, userId, userName } = getAuthContext(req, res)
      const id = getParam(req, 'id')
      if (!id) return res.status(400).json(createErrorResponse('Batch ID is required.'))
      const idempotencyKey = extractIdempotencyKey(req)
      const input = dispatchRefiningBatchSchema.parse({
        ...req.body,
        companyId,
        dispatchedById: req.body.dispatchedById || userId,
        dispatchedByName: req.body.dispatchedByName || userName,
        idempotencyKey,
      })
      const result = await this.service.dispatchRefiningBatch(id, input)
      return res.status(200).json(createSuccessResponse(result, 'Refining batch dispatched to refinery.'))
    } catch (err: any) {
      return handleError(err, res, 'Failed to dispatch refining batch.')
    }
  }

  receiveRefinedMetal = async (req: Request, res: Response) => {
    try {
      const { companyId, branchId, userId, userName } = getAuthContext(req, res)
      const id = getParam(req, 'id')
      if (!id) return res.status(400).json(createErrorResponse('Batch ID is required.'))
      const idempotencyKey = extractIdempotencyKey(req)
      const input = receiveRefinedMetalSchema.parse({
        ...req.body,
        companyId,
        branchId: req.body.branchId !== undefined ? req.body.branchId : branchId,
        receivedById: req.body.receivedById || userId,
        receivedByName: req.body.receivedByName || userName,
        idempotencyKey,
      })
      const result = await this.service.receiveRefinedMetal(id, input)
      return res.status(result.isDuplicate ? 200 : 201).json(
        createSuccessResponse(result, result.isDuplicate ? 'Duplicate refining receipt prevented.' : 'Refined metal received into vault.')
      )
    } catch (err: any) {
      return handleError(err, res, 'Failed to receive refined metal.')
    }
  }

  transitionRefiningStatus = async (req: Request, res: Response) => {
    try {
      const { companyId, userId, userName } = getAuthContext(req, res)
      const id = getParam(req, 'id')
      if (!id) return res.status(400).json(createErrorResponse('Batch ID is required.'))
      const input = transitionRefiningStatusSchema.parse({
        ...req.body,
        companyId,
        actorId: req.body.actorId || userId,
        actorName: req.body.actorName || userName,
      })
      const updated = await this.service.transitionRefiningStatus(id, input)
      return res.status(200).json(createSuccessResponse(updated, `Refining status updated to ${updated.status}.`))
    } catch (err: any) {
      return handleError(err, res, 'Failed to update refining batch status.')
    }
  }

  closeRefiningBatch = async (req: Request, res: Response) => {
    try {
      const { companyId, userId, userName } = getAuthContext(req, res)
      const id = getParam(req, 'id')
      if (!id) return res.status(400).json(createErrorResponse('Batch ID is required.'))
      const idempotencyKey = extractIdempotencyKey(req)
      const input = closeRefiningBatchSchema.parse({
        ...req.body,
        companyId,
        closureApprovedById: req.body.closureApprovedById || userId,
        closureApprovedByName: req.body.closureApprovedByName || userName,
        idempotencyKey,
      })
      const result = await this.service.closeRefiningBatch(id, input)
      return res.status(200).json(createSuccessResponse(result, 'Refining batch reconciled and closed cleanly.'))
    } catch (err: any) {
      return handleError(err, res, 'Failed to close refining batch.')
    }
  }

  cancelRefiningBatch = async (req: Request, res: Response) => {
    try {
      const { companyId, userId, userName } = getAuthContext(req, res)
      const id = getParam(req, 'id')
      if (!id) return res.status(400).json(createErrorResponse('Batch ID is required.'))
      const input = cancelRefiningBatchSchema.parse({
        ...req.body,
        companyId,
        actorId: req.body.actorId || userId,
        actorName: req.body.actorName || userName,
      })
      const cancelled = await this.service.cancelRefiningBatch(id, input)
      return res.status(200).json(createSuccessResponse(cancelled, 'Refining batch cancelled and stock reversed cleanly.'))
    } catch (err: any) {
      return handleError(err, res, 'Failed to cancel refining batch.')
    }
  }

  postRefiningAccounting = async (req: Request, res: Response) => {
    try {
      const { companyId, branchId, userId } = getAuthContext(req, res)
      const id = getParam(req, 'id')
      if (!id) return res.status(400).json(createErrorResponse('Batch ID is required.'))
      const input = postRefiningAccountingSchema.parse({
        ...req.body,
        companyId,
        branchId: req.body.branchId !== undefined ? req.body.branchId : branchId,
      })
      const result = await this.service.postRefiningAccounting(id, { ...input, userId })
      return res.status(200).json(
        createSuccessResponse(result, result.alreadyPosted ? 'Refining expenses already posted to accounting.' : 'Refining expenses posted to accounting and vendor ledger.')
      )
    } catch (err: any) {
      return handleError(err, res, 'Failed to post refining expenses to accounting.')
    }
  }

  getRefiningReports = async (req: Request, res: Response) => {
    try {
      const { companyId, branchId } = getAuthContext(req, res)
      const metalType = typeof req.query.metalType === 'string' && req.query.metalType ? req.query.metalType : undefined
      const supplierId = typeof req.query.supplierId === 'string' && req.query.supplierId ? req.query.supplierId : undefined
      const status = typeof req.query.status === 'string' && req.query.status ? req.query.status : undefined
      const search = typeof req.query.search === 'string' && req.query.search ? req.query.search.trim() : undefined
      const report = await this.service.getRefiningReports(companyId, branchId, { metalType, supplierId, status, search })
      return res.status(200).json(createSuccessResponse(report))
    } catch (err: any) {
      return handleError(err, res, 'Failed to load refining operations reports.')
    }
  }

  uploadRefiningDocument = async (req: Request, res: Response) => {
    try {
      const { companyId, userId, userName } = getAuthContext(req, res)
      const refiningId = getParam(req, 'id')
      if (!refiningId) return res.status(400).json(createErrorResponse('Batch ID is required.'))
      if (!req.file) return res.status(400).json(createErrorResponse('Document file is required.', 'VALIDATION_ERROR'))

      const documentType =
        typeof req.body?.documentType === 'string' && req.body.documentType.trim()
          ? req.body.documentType.trim().toUpperCase()
          : 'OTHER'
      const returnId =
        typeof req.body?.returnId === 'string' && req.body.returnId.trim()
          ? req.body.returnId.trim()
          : undefined

      const doc = await this.service.attachRefiningDocument({
        companyId,
        refiningId,
        returnId,
        documentType,
        fileName: req.file.originalname,
        storedName: req.file.filename,
        mimeType: req.file.mimetype,
        fileSize: req.file.size,
        fileUrl: `/api/v1/metals/refining/documents/file/${req.file.filename}`,
        uploadedById: userId,
        uploadedByName: userName,
      })

      return res.status(201).json(createSuccessResponse(doc, 'Refining document uploaded successfully.'))
    } catch (err: any) {
      if (req.file && fs.existsSync(req.file.path)) {
        try { fs.unlinkSync(req.file.path) } catch { /* ignore */ }
      }
      return handleError(err, res, 'Failed to upload refining document.')
    }
  }

  downloadRefiningDocument = async (req: Request, res: Response) => {
    try {
      const { companyId } = getAuthContext(req, res)
      const filename = getParam(req, 'filename')
      if (!filename) return res.status(400).json(createErrorResponse('Filename is required.'))
      const doc = await this.service.getRefiningDocumentForDownload(companyId, filename)
      const filePath = path.resolve(process.cwd(), 'uploads', 'refining', doc.storedName)
      if (!fs.existsSync(filePath)) {
        return res.status(404).json(createErrorResponse('Document file was not found on server storage.', 'FILE_NOT_FOUND'))
      }
      return res.download(filePath, doc.fileName)
    } catch (err: any) {
      return handleError(err, res, 'Failed to download refining document.')
    }
  }

  // ─── Old Gold End-to-End Workflow & Traceability ──────────────────────────
  getEligibleMeltingScrap = async (req: Request, res: Response) => {
    try {
      const { companyId, branchId } = getAuthContext(req, res)
      const items = await this.service.getEligibleMeltingScrap(companyId, branchId || undefined)
      return res.status(200).json(createSuccessResponse(items))
    } catch (err: any) {
      return handleError(err, res, 'Failed to fetch eligible melting scrap.')
    }
  }

  getEligibleRefiningBars = async (req: Request, res: Response) => {
    try {
      const { companyId, branchId } = getAuthContext(req, res)
      const bars = await this.service.getEligibleRefiningBars(companyId, branchId || undefined)
      return res.status(200).json(createSuccessResponse(bars))
    } catch (err: any) {
      return handleError(err, res, 'Failed to fetch eligible refining molten bars.')
    }
  }

  getTraceability = async (req: Request, res: Response) => {
    try {
      const { companyId } = getAuthContext(req, res)
      const rawId = req.params.identifier
      const identifier = Array.isArray(rawId) ? rawId[0] : (rawId as string)
      if (!identifier) {
        return res.status(400).json(createErrorResponse('Missing identifier for traceability.'))
      }
      const graph = await this.service.getTraceability(companyId, identifier)
      return res.status(200).json(createSuccessResponse(graph))
    } catch (err: any) {
      return handleError(err, res, 'Failed to build old gold traceability lineage.')
    }
  }
}

export const metalsController = new MetalsController()
