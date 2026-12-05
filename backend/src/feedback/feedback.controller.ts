import type { Request, Response, NextFunction } from 'express'
import type { Prisma } from '@prisma/client'
import { feedbackService, FeedbackService } from './feedback.service'
import { createSuccessResponse } from '../common/types/api-response'
import { buildTenantScopeTerms, extractRequestedBranchId, type AuthenticatedUser } from '../middleware/authorization'
import { ForbiddenError } from '../common/errors/app-error'
import { StandardPermissions } from '../common/constants/permissions'
import {
  publicSubmitFeedbackSchema,
  generateFeedbackLinkSchema,
  sendFeedbackLinkSchema,
  manageFeedbackTicketSchema,
} from './feedback.validation'

export class FeedbackController {
  constructor(private readonly service: FeedbackService = feedbackService) {}

  private extractTenantScope(req: Request, res: Response, permission: string): Prisma.CustomerFeedbackWhereInput {
    const user = res.locals.authenticatedUser as AuthenticatedUser | undefined
    if (!user) {
      throw new ForbiddenError('Authentication required.')
    }

    const companyId = typeof req.query.companyId === 'string' ? req.query.companyId.trim() : undefined
    const branchId = extractRequestedBranchId(req)

    const terms = buildTenantScopeTerms(user.grants, permission, {
      ...(companyId ? { companyId } : {}),
      ...(branchId ? { branchId } : {}),
    })

    if (!terms) {
      throw new ForbiddenError('You do not have permission to access feedback in this scope.')
    }

    const userCompanyIds = Array.from(new Set(user.grants.map(g => g.companyId).filter(Boolean)))
    const normalizedTerms = terms.map(term => {
      const termWithCompany: Prisma.CustomerFeedbackWhereInput = { ...term }
      if (!termWithCompany.companyId) {
        if (userCompanyIds.length === 1 && userCompanyIds[0]) {
          termWithCompany.companyId = userCompanyIds[0]
        } else if (userCompanyIds.length > 1) {
          termWithCompany.companyId = { in: userCompanyIds }
        }
      }
      return termWithCompany
    })

    return { OR: normalizedTerms }
  }

  // ─── Public Endpoints (Customer-Facing) ────────────────────────────────────
  getPublicFeedbackByToken = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const token = req.params.token as string
      const result = await this.service.getPublicFeedbackView(token)
      res.json(createSuccessResponse(result, 'Feedback invitation retrieved successfully.'))
    } catch (err) {
      next(err)
    }
  }

  submitCustomerFeedback = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const token = req.params.token || req.body?.token
      const body = publicSubmitFeedbackSchema.parse({
        ...req.body,
        token,
      })
      const result = await this.service.submitCustomerFeedback({
        token: body.token,
        rating: body.rating,
        category: body.category,
        comments: body.comments ?? undefined,
      })
      res.status(201).json(createSuccessResponse(result, 'Your feedback has been received. Thank you!'))
    } catch (err) {
      next(err)
    }
  }

  // ─── Staff Management Endpoints (Authenticated) ───────────────────────────
  generateFeedbackLink = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const user = res.locals.authenticatedUser as AuthenticatedUser
      const body = generateFeedbackLinkSchema.parse(req.body)

      const grantWithComp = user.grants?.find(g => Boolean(g.companyId))
      const companyId = body.companyId || grantWithComp?.companyId || user.grants?.[0]?.companyId || ''
      const grantWithBranch = user.grants?.find(g => Boolean(g.branchId))
      const branchId = body.branchId || grantWithBranch?.branchId || undefined

      const payload: any = {
        customerName: body.customerName,
        customerMobile: body.customerMobile,
        companyId,
      }
      if (branchId) payload.branchId = branchId
      if (body.customerEmail) payload.customerEmail = body.customerEmail
      if (body.invoiceId) payload.invoiceId = body.invoiceId
      if (body.invoiceNumber) payload.invoiceNumber = body.invoiceNumber
      if (body.customerId) payload.customerId = body.customerId

      const result = await this.service.generateFeedbackLink(payload, user.id)

      res.status(201).json(createSuccessResponse(result, 'Feedback link generated successfully.'))
    } catch (err) {
      next(err)
    }
  }

  sendFeedbackLink = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const user = res.locals.authenticatedUser as AuthenticatedUser
      const body = sendFeedbackLinkSchema.parse(req.body)
      const staffName = user?.name || 'Staff'
      const result = await this.service.sendFeedbackLink(body, { id: user.id, name: staffName })
      res.json(createSuccessResponse(result, 'Feedback invitation dispatched successfully.'))
    } catch (err) {
      next(err)
    }
  }

  listFeedbacks = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const scope = this.extractTenantScope(req, res, StandardPermissions.CUSTOMERS_VIEW)
      const status = typeof req.query.status === 'string' ? req.query.status : undefined
      const category = typeof req.query.category === 'string' ? req.query.category : undefined
      const feedbackType = typeof req.query.feedbackType === 'string' ? req.query.feedbackType : undefined
      const search = typeof req.query.search === 'string' ? req.query.search : undefined

      const options: any = {}
      if (status) options.status = status
      if (category) options.category = category
      if (feedbackType) options.feedbackType = feedbackType
      if (search) options.search = search

      const result = await this.service.listFeedbacks(scope, options)
      res.json(createSuccessResponse(result, 'Customer feedbacks retrieved successfully.'))
    } catch (err) {
      next(err)
    }
  }

  getMetrics = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const scope = this.extractTenantScope(req, res, StandardPermissions.CUSTOMERS_VIEW)
      const result = await this.service.getMetrics(scope)
      res.json(createSuccessResponse(result, 'Feedback metrics retrieved successfully.'))
    } catch (err) {
      next(err)
    }
  }

  manageTicket = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const user = res.locals.authenticatedUser as AuthenticatedUser
      const id = req.params.id as string
      const scope = this.extractTenantScope(req, res, StandardPermissions.CUSTOMERS_UPDATE)
      const body = manageFeedbackTicketSchema.parse(req.body)

      const payload: any = {}
      if (body.status) payload.status = body.status
      if (body.priority) payload.priority = body.priority
      if (body.assignedToEmployeeId !== undefined) payload.assignedToEmployeeId = body.assignedToEmployeeId
      if (body.assignedToEmployeeName !== undefined) payload.assignedToEmployeeName = body.assignedToEmployeeName
      if (body.internalNotes !== undefined) payload.internalNotes = body.internalNotes
      if (body.staffResponse !== undefined) payload.staffResponse = body.staffResponse

      const staffName = 'Staff Member'
      const result = await this.service.manageTicket(
        id,
        scope,
        payload,
        { id: user.id, name: staffName }
      )

      res.json(createSuccessResponse(result, 'Feedback ticket updated successfully.'))
    } catch (err) {
      next(err)
    }
  }

  getAuditHistory = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const id = req.params.id as string
      const scope = this.extractTenantScope(req, res, StandardPermissions.CUSTOMERS_VIEW)
      const result = await this.service.getAuditHistory(id, scope)
      res.json(createSuccessResponse(result, 'Ticket audit history retrieved successfully.'))
    } catch (err) {
      next(err)
    }
  }
}

export const feedbackController = new FeedbackController()

