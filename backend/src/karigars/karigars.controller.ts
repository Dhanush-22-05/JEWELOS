import type { NextFunction, Request, Response } from 'express'
import { createSuccessResponse } from '../common/types/api-response'
import { ForbiddenError } from '../common/errors/app-error'
import {
  extractRequestedBranchId,
  isOrganizationAdmin,
  isUserAuthorizedForBranch,
  type AuthenticatedUser,
} from '../middleware/authorization'
import { karigarsService, KarigarsService } from './karigars.service'
import {
  karigarListQuerySchema,
  ledgerListHttpSchema,
  settlementListHttpSchema,
} from './karigars.validator'

function getScope(req: Request, res: Response) {
  const user = res.locals.authenticatedUser as AuthenticatedUser | undefined
  if (!user) throw new ForbiddenError('Authentication required.')
  const companies = Array.from(new Set(user.grants.map(grant => grant.companyId).filter(Boolean)))
  const requestedCompanyId = typeof req.query.companyId === 'string'
    ? req.query.companyId
    : typeof req.body?.companyId === 'string' ? req.body.companyId : undefined
  if (requestedCompanyId && !companies.includes(requestedCompanyId)) {
    throw new ForbiddenError('You do not have permission to access this company.')
  }
  const companyId = requestedCompanyId ?? companies[0]
  if (!companyId) throw new ForbiddenError('No authorized company found for this user.')

  const requestedBranchId = extractRequestedBranchId(req) ??
    (typeof req.body?.branchId === 'string' ? req.body.branchId : undefined)
  if (requestedBranchId && !isUserAuthorizedForBranch(user, requestedBranchId)) {
    throw new ForbiddenError('You do not have permission to access this branch.')
  }
  return {
    companyId,
    branchId: requestedBranchId ?? (isOrganizationAdmin(user) ? undefined : user.grants.find(grant => grant.companyId === companyId)?.branchId),
    userId: user.id,
  }
}

export class KarigarsController {
  constructor(private readonly service: KarigarsService = karigarsService) {}

  list = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const options = karigarListQuerySchema.parse(req.query)
      res.json(createSuccessResponse(await this.service.list(getScope(req, res), options)))
    } catch (error) { next(error) }
  }

  getById = async (req: Request, res: Response, next: NextFunction) => {
    try { res.json(createSuccessResponse(await this.service.getById(req.params.id as string, getScope(req, res)))) }
    catch (error) { next(error) }
  }

  create = async (req: Request, res: Response, next: NextFunction) => {
    try { res.status(201).json(createSuccessResponse(await this.service.create(getScope(req, res), req.body), 'Karigar created.')) }
    catch (error) { next(error) }
  }

  update = async (req: Request, res: Response, next: NextFunction) => {
    try { res.json(createSuccessResponse(await this.service.update(req.params.id as string, getScope(req, res), req.body), 'Karigar updated.')) }
    catch (error) { next(error) }
  }

  setStatus = async (req: Request, res: Response, next: NextFunction) => {
    try { res.json(createSuccessResponse(await this.service.update(req.params.id as string, getScope(req, res), { status: req.body.status }), 'Karigar status updated.')) }
    catch (error) { next(error) }
  }

  lookups = async (req: Request, res: Response, next: NextFunction) => {
    try { res.json(createSuccessResponse(await this.service.lookups(getScope(req, res)))) }
    catch (error) { next(error) }
  }

  permanentCandidates = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const search = typeof req.query.search === 'string' ? req.query.search : undefined
      res.json(createSuccessResponse(await this.service.listEmployeeCandidates(getScope(req, res), search)))
    } catch (error) { next(error) }
  }

  assignEmployee = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const employeeId = req.params.employeeId as string
      res.status(201).json(createSuccessResponse(await this.service.assignEmployeeAsKarigar(getScope(req, res), employeeId, req.body), 'Permanent employee assigned as manufacturing Karigar.'))
    } catch (error) { next(error) }
  }

  unassignEmployee = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const employeeId = req.params.employeeId as string
      res.json(createSuccessResponse(await this.service.removeEmployeeKarigarAssignment(getScope(req, res), employeeId), 'Permanent employee Karigar assignment removed.'))
    } catch (error) { next(error) }
  }

  ledger = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const options = ledgerListHttpSchema.shape.query.parse(req.query)
      res.json(createSuccessResponse(await this.service.ledger(getScope(req, res), options)))
    } catch (error) { next(error) }
  }

  issue = async (req: Request, res: Response, next: NextFunction) => {
    try { res.status(201).json(createSuccessResponse(await this.service.issue(getScope(req, res), req.body), 'Material issued to Karigar.')) }
    catch (error) { next(error) }
  }

  returnMaterial = async (req: Request, res: Response, next: NextFunction) => {
    try { res.status(201).json(createSuccessResponse(await this.service.returnMaterial(getScope(req, res), req.body), 'Material return recorded.')) }
    catch (error) { next(error) }
  }

  settlements = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const options = settlementListHttpSchema.shape.query.parse(req.query)
      res.json(createSuccessResponse(await this.service.settlements(getScope(req, res), options)))
    } catch (error) { next(error) }
  }

  eligibleJobCards = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const karigarId = req.params.karigarId as string
      res.json(createSuccessResponse(await this.service.getEligibleJobCards(getScope(req, res), karigarId)))
    } catch (error) { next(error) }
  }

  createSettlement = async (req: Request, res: Response, next: NextFunction) => {
    try { res.status(201).json(createSuccessResponse(await this.service.createSettlement(getScope(req, res), req.body), 'Artisan settlement created.')) }
    catch (error) { next(error) }
  }

  recordPayment = async (req: Request, res: Response, next: NextFunction) => {
    try { res.status(201).json(createSuccessResponse(await this.service.recordPayment(getScope(req, res), req.params.id as string, req.body), 'Payment recorded.')) }
    catch (error) { next(error) }
  }

  wastageLimits = async (req: Request, res: Response, next: NextFunction) => {
    try { res.json(createSuccessResponse(await this.service.wastageLimits(getScope(req, res)))) }
    catch (error) { next(error) }
  }

  createWastageLimit = async (req: Request, res: Response, next: NextFunction) => {
    try { res.status(201).json(createSuccessResponse(await this.service.saveWastageLimit(getScope(req, res), undefined, req.body), 'Wastage limit created.')) }
    catch (error) { next(error) }
  }

  updateWastageLimit = async (req: Request, res: Response, next: NextFunction) => {
    try { res.json(createSuccessResponse(await this.service.saveWastageLimit(getScope(req, res), req.params.id as string, req.body), 'Wastage limit updated.')) }
    catch (error) { next(error) }
  }

  wastageRecords = async (req: Request, res: Response, next: NextFunction) => {
    try { res.json(createSuccessResponse(await this.service.wastageRecords(getScope(req, res)))) }
    catch (error) { next(error) }
  }

  wastageDashboard = async (req: Request, res: Response, next: NextFunction) => {
    try { res.json(createSuccessResponse(await this.service.wastageDashboard(getScope(req, res)))) }
    catch (error) { next(error) }
  }

  recordWastage = async (req: Request, res: Response, next: NextFunction) => {
    try { res.status(201).json(createSuccessResponse(await this.service.recordWastage(getScope(req, res), req.body), 'Wastage recorded.')) }
    catch (error) { next(error) }
  }

  approveWastage = async (req: Request, res: Response, next: NextFunction) => {
    try { res.json(createSuccessResponse(await this.service.approveWastage(getScope(req, res), req.params.id as string, req.body.approvalStatus, req.body.reason), 'Wastage review recorded.')) }
    catch (error) { next(error) }
  }

  recoverWastage = async (req: Request, res: Response, next: NextFunction) => {
    try { res.status(201).json(createSuccessResponse(await this.service.recoverWastage(getScope(req, res), req.params.id as string, req.body), 'Approved wastage recovered into inventory.')) }
    catch (error) { next(error) }
  }
}

export const karigarsController = new KarigarsController()
