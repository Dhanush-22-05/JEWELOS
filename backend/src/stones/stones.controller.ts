import type { Request, Response } from 'express'
import { ZodError } from 'zod'
import { stonesService } from './stones.service'
import {
  extractRequestedBranchId,
  isOrganizationAdmin,
  isUserAuthorizedForBranch,
  type AuthenticatedUser,
} from '../middleware/authorization'
import { ForbiddenError } from '../common/errors/app-error'
import { createSuccessResponse, createErrorResponse } from '../common/types/api-response'
import {
  CreateDiamondSchema,
  CreateDiamondCertificationSchema,
  CreateDiamondGradingSchema,
  CreateDiamondReceiptSchema,
  CreateDiamondIssueSchema,
  CreateGemstoneSchema,
  CreateGemstoneReceiptSchema,
  CreateGemstoneIssueSchema,
  DiamondFilterSchema,
  GemstoneFilterSchema,
  CreateReadyMadeDiamondJewellerySchema,
} from './stones.validator'

export function formatControllerError(
  error: unknown,
  fallbackMessage: string
): { status: number; response: ReturnType<typeof createErrorResponse> } {
  if (error instanceof ZodError) {
    const errorDetails = error.issues.map((i) => ({
      field: i.path.join('.'),
      message: i.message,
      code: i.code,
    }))
    const readableMessage =
      error.issues.map((i) => i.message).join('; ') || 'Validation failed.'
    return {
      status: 400,
      response: createErrorResponse(readableMessage, 'VALIDATION_ERROR', errorDetails),
    }
  }

  if (error instanceof ForbiddenError) {
    return {
      status: error.statusCode || 403,
      response: createErrorResponse(error.message, error.errorCode || 'FORBIDDEN'),
    }
  }

  const err = error as any
  let message = err?.message || fallbackMessage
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

  const status = typeof err?.statusCode === 'number' ? err.statusCode : typeof err?.status === 'number' ? err.status : 400
  return {
    status,
    response: createErrorResponse(message, err?.errorCode || err?.code || 'BAD_REQUEST'),
  }
}

interface AuthContext {
  userId?: string | undefined
  companyId: string
  branchId?: string | undefined
}

function getAuthContext(req: Request, res: Response): AuthContext {
  const user = res.locals.authenticatedUser as AuthenticatedUser | undefined
  if (!user) throw new ForbiddenError('Authentication required.')

  const userCompanyIds = Array.from(new Set(user.grants.map((g) => g.companyId).filter(Boolean)))
  const requestedCompanyId =
    (typeof req.query.companyId === 'string' && req.query.companyId.trim()) ||
    (typeof req.body?.companyId === 'string' && req.body.companyId.trim()) ||
    undefined

  if (requestedCompanyId && !userCompanyIds.includes(requestedCompanyId)) {
    throw new ForbiddenError('You do not have permission to access data in this company.')
  }

  const companyId = requestedCompanyId || userCompanyIds[0] || ''
  if (!companyId) {
    throw new ForbiddenError('No authorized company found for this user.')
  }

  const requestedBranchId =
    extractRequestedBranchId(req) ||
    (typeof req.body?.branchId === 'string' && req.body.branchId.trim()) ||
    undefined

  if (requestedBranchId) {
    if (!isUserAuthorizedForBranch(user, requestedBranchId)) {
      throw new ForbiddenError('You do not have permission to access this branch.')
    }
  }

  const branchId = requestedBranchId || (isOrganizationAdmin(user) ? undefined : user.grants[0]?.branchId)

  return {
    userId: user.id,
    companyId,
    branchId,
  }
}

export const createReadyMadeJewellery = async (req: Request, res: Response) => {
  try {
    const { companyId, branchId, userId } = getAuthContext(req, res)
    const dto = CreateReadyMadeDiamondJewellerySchema.parse(req.body)
    const data = await stonesService.createReadyMadeDiamondJewellery(dto as any, companyId, branchId, userId)
    res.status(201).json(createSuccessResponse(data, 'Ready-made diamond jewellery registered successfully'))
  } catch (error: any) {
    const { status, response } = formatControllerError(error, 'Failed to register ready-made diamond jewellery')
    res.status(status).json(response)
  }
}

export const listReadyMadeJewellery = async (req: Request, res: Response) => {
  try {
    const { companyId, branchId } = getAuthContext(req, res)
    const filters = {
      productType: typeof req.query.productType === 'string' ? req.query.productType : undefined,
      status: typeof req.query.status === 'string' ? req.query.status : undefined,
      search: typeof req.query.search === 'string' ? req.query.search : undefined,
      limit: typeof req.query.limit === 'string' ? req.query.limit : undefined,
    }
    const data = await stonesService.listReadyMadeDiamondJewellery(companyId, branchId, filters)
    res.status(200).json(createSuccessResponse(data))
  } catch (error: any) {
    const { status, response } = formatControllerError(error, 'Failed to list ready-made diamond jewellery')
    res.status(status).json(response)
  }
}

export const listDiamonds = async (req: Request, res: Response) => {
  try {
    const { companyId, branchId } = getAuthContext(req, res)
    const filters = DiamondFilterSchema.partial().parse(req.query)
    const data = await stonesService.listDiamonds(companyId, branchId, filters)
    res.status(200).json(createSuccessResponse(data))
  } catch (error: any) {
    const { status, response } = formatControllerError(error, 'Failed to list diamonds')
    res.status(status).json(response)
  }
}

export const createDiamond = async (req: Request, res: Response) => {
  try {
    const { companyId, branchId } = getAuthContext(req, res)
    const dto = CreateDiamondSchema.parse(req.body)
    const data = await stonesService.createDiamond(dto as any, companyId, branchId)
    res.status(201).json(createSuccessResponse(data, 'Diamond created successfully'))
  } catch (error: any) {
    const { status, response } = formatControllerError(error, 'Failed to create diamond')
    res.status(status).json(response)
  }
}

export const getDiamondById = async (req: Request, res: Response) => {
  try {
    const { companyId } = getAuthContext(req, res)
    const rawId = req.params.id
    const id = Array.isArray(rawId) ? rawId[0] : rawId
    if (!id) throw new Error('Diamond ID is required')
    const data = await stonesService.getDiamondById(id, companyId)
    res.status(200).json(createSuccessResponse(data))
  } catch (error: any) {
    const { status, response } = formatControllerError(error, 'Failed to retrieve diamond')
    res.status(status).json(response)
  }
}

export const updateDiamond = async (req: Request, res: Response) => {
  try {
    const { companyId } = getAuthContext(req, res)
    const rawId = req.params.id
    const id = Array.isArray(rawId) ? rawId[0] : rawId
    if (!id) throw new Error('Diamond ID is required')
    const data = await stonesService.updateDiamond(id, companyId, req.body)
    res.status(200).json(createSuccessResponse(data, 'Diamond updated successfully'))
  } catch (error: any) {
    const { status, response } = formatControllerError(error, 'Failed to update diamond')
    res.status(status).json(response)
  }
}

export const createCertification = async (req: Request, res: Response) => {
  try {
    const { companyId, branchId } = getAuthContext(req, res)
    const dto = CreateDiamondCertificationSchema.parse(req.body)
    const data = await stonesService.createCertification(dto as any, companyId, branchId)
    res.status(201).json(createSuccessResponse(data, 'Diamond certification created successfully'))
  } catch (error: any) {
    const { status, response } = formatControllerError(error, 'Failed to create certification')
    res.status(status).json(response)
  }
}

export const listCertifications = async (req: Request, res: Response) => {
  try {
    const { companyId } = getAuthContext(req, res)
    const diamondId = typeof req.query.diamondId === 'string' ? req.query.diamondId : undefined
    const data = await stonesService.listCertifications(companyId, diamondId)
    res.status(200).json(createSuccessResponse(data))
  } catch (error: any) {
    const { status, response } = formatControllerError(error, 'Failed to list certifications')
    res.status(status).json(response)
  }
}

export const createGrading = async (req: Request, res: Response) => {
  try {
    const { companyId, branchId } = getAuthContext(req, res)
    const dto = CreateDiamondGradingSchema.parse(req.body)
    const data = await stonesService.createGrading(dto as any, companyId, branchId)
    res.status(201).json(createSuccessResponse(data, 'Diamond grading created successfully'))
  } catch (error: any) {
    const { status, response } = formatControllerError(error, 'Failed to create grading')
    res.status(status).json(response)
  }
}

export const listGradings = async (req: Request, res: Response) => {
  try {
    const { companyId } = getAuthContext(req, res)
    const diamondId = typeof req.query.diamondId === 'string' ? req.query.diamondId : undefined
    const data = await stonesService.listGradings(companyId, diamondId)
    res.status(200).json(createSuccessResponse(data))
  } catch (error: any) {
    const { status, response } = formatControllerError(error, 'Failed to list gradings')
    res.status(status).json(response)
  }
}

export const createDiamondReceipt = async (req: Request, res: Response) => {
  try {
    const { companyId, branchId, userId } = getAuthContext(req, res)
    const dto = CreateDiamondReceiptSchema.parse(req.body)
    const data = await stonesService.createDiamondReceipt(dto as any, companyId, branchId, userId)
    res.status(201).json(createSuccessResponse(data, 'Diamond receipt created successfully'))
  } catch (error: any) {
    const { status, response } = formatControllerError(error, 'Failed to create diamond receipt')
    res.status(status).json(response)
  }
}

export const listDiamondReceipts = async (req: Request, res: Response) => {
  try {
    const { companyId, branchId } = getAuthContext(req, res)
    const data = await stonesService.listDiamondReceipts(companyId, branchId)
    res.status(200).json(createSuccessResponse(data))
  } catch (error: any) {
    const { status, response } = formatControllerError(error, 'Failed to list diamond receipts')
    res.status(status).json(response)
  }
}

export const createDiamondIssue = async (req: Request, res: Response) => {
  try {
    const { companyId, branchId, userId } = getAuthContext(req, res)
    const dto = CreateDiamondIssueSchema.parse(req.body)
    const data = await stonesService.createDiamondIssue(dto as any, companyId, branchId, userId)
    res.status(201).json(createSuccessResponse(data, 'Diamond issue created successfully'))
  } catch (error: any) {
    const { status, response } = formatControllerError(error, 'Failed to create diamond issue')
    res.status(status).json(response)
  }
}

export const listDiamondIssues = async (req: Request, res: Response) => {
  try {
    const { companyId, branchId } = getAuthContext(req, res)
    const data = await stonesService.listDiamondIssues(companyId, branchId)
    res.status(200).json(createSuccessResponse(data))
  } catch (error: any) {
    const { status, response } = formatControllerError(error, 'Failed to list diamond issues')
    res.status(status).json(response)
  }
}

export const listGemstones = async (req: Request, res: Response) => {
  try {
    const { companyId, branchId } = getAuthContext(req, res)
    const filters = GemstoneFilterSchema.partial().parse(req.query)
    const data = await stonesService.listGemstones(companyId, branchId, filters)
    res.status(200).json(createSuccessResponse(data))
  } catch (error: any) {
    const { status, response } = formatControllerError(error, 'Failed to list gemstones')
    res.status(status).json(response)
  }
}

export const createGemstone = async (req: Request, res: Response) => {
  try {
    const { companyId, branchId } = getAuthContext(req, res)
    const dto = CreateGemstoneSchema.parse(req.body)
    const data = await stonesService.createGemstone(dto as any, companyId, branchId)
    res.status(201).json(createSuccessResponse(data, 'Gemstone created successfully'))
  } catch (error: any) {
    const { status, response } = formatControllerError(error, 'Failed to create gemstone')
    res.status(status).json(response)
  }
}

export const getGemstoneById = async (req: Request, res: Response) => {
  try {
    const { companyId } = getAuthContext(req, res)
    const rawId = req.params.id
    const id = Array.isArray(rawId) ? rawId[0] : rawId
    if (!id) throw new Error('Gemstone ID is required')
    const data = await stonesService.getGemstoneById(id, companyId)
    res.status(200).json(createSuccessResponse(data))
  } catch (error: any) {
    const { status, response } = formatControllerError(error, 'Failed to retrieve gemstone')
    res.status(status).json(response)
  }
}

export const createGemstoneReceipt = async (req: Request, res: Response) => {
  try {
    const { companyId, branchId, userId } = getAuthContext(req, res)
    const dto = CreateGemstoneReceiptSchema.parse(req.body)
    const data = await stonesService.createGemstoneReceipt(dto as any, companyId, branchId, userId)
    res.status(201).json(createSuccessResponse(data, 'Gemstone receipt created successfully'))
  } catch (error: any) {
    const { status, response } = formatControllerError(error, 'Failed to create gemstone receipt')
    res.status(status).json(response)
  }
}

export const listGemstoneReceipts = async (req: Request, res: Response) => {
  try {
    const { companyId, branchId } = getAuthContext(req, res)
    const data = await stonesService.listGemstoneReceipts(companyId, branchId)
    res.status(200).json(createSuccessResponse(data))
  } catch (error: any) {
    const { status, response } = formatControllerError(error, 'Failed to list gemstone receipts')
    res.status(status).json(response)
  }
}

export const createGemstoneIssue = async (req: Request, res: Response) => {
  try {
    const { companyId, branchId, userId } = getAuthContext(req, res)
    const dto = CreateGemstoneIssueSchema.parse(req.body)
    const data = await stonesService.createGemstoneIssue(dto as any, companyId, branchId, userId)
    res.status(201).json(createSuccessResponse(data, 'Gemstone issue created successfully'))
  } catch (error: any) {
    const { status, response } = formatControllerError(error, 'Failed to create gemstone issue')
    res.status(status).json(response)
  }
}

export const listGemstoneIssues = async (req: Request, res: Response) => {
  try {
    const { companyId, branchId } = getAuthContext(req, res)
    const data = await stonesService.listGemstoneIssues(companyId, branchId)
    res.status(200).json(createSuccessResponse(data))
  } catch (error: any) {
    const { status, response } = formatControllerError(error, 'Failed to list gemstone issues')
    res.status(status).json(response)
  }
}

export const getStoneLedger = async (req: Request, res: Response) => {
  try {
    const { companyId, branchId } = getAuthContext(req, res)
    const stoneType = typeof req.query.stoneType === 'string' ? req.query.stoneType : undefined
    const data = await stonesService.getStoneLedger(companyId, branchId, stoneType)
    res.status(200).json(createSuccessResponse(data))
  } catch (error: any) {
    const { status, response } = formatControllerError(error, 'Failed to retrieve stone ledger')
    res.status(status).json(response)
  }
}

export const getDiamondStock = async (req: Request, res: Response) => {
  try {
    const { companyId, branchId } = getAuthContext(req, res)
    const warehouseId = typeof req.query.warehouseId === 'string' ? req.query.warehouseId : undefined
    const data = await stonesService.getDiamondStockSummary(companyId, branchId, warehouseId)
    res.status(200).json(createSuccessResponse(data))
  } catch (error: any) {
    const { status, response } = formatControllerError(error, 'Failed to retrieve diamond stock')
    res.status(status).json(response)
  }
}

export const getGemstoneStock = async (req: Request, res: Response) => {
  try {
    const { companyId, branchId } = getAuthContext(req, res)
    const warehouseId = typeof req.query.warehouseId === 'string' ? req.query.warehouseId : undefined
    const data = await stonesService.getGemstoneStockSummary(companyId, branchId, warehouseId)
    res.status(200).json(createSuccessResponse(data))
  } catch (error: any) {
    const { status, response } = formatControllerError(error, 'Failed to retrieve gemstone stock')
    res.status(status).json(response)
  }
}

export const getDiamondValuation = async (req: Request, res: Response) => {
  try {
    const { companyId, branchId } = getAuthContext(req, res)
    const stock = await stonesService.getDiamondStockSummary(companyId, branchId)
    const totalCost = stock.reduce((sum, item) => sum + (Number(item._sum.costPrice) || 0), 0)
    res.status(200).json(createSuccessResponse({ stock, valuation: totalCost }))
  } catch (error: any) {
    const { status, response } = formatControllerError(error, 'Failed to calculate diamond valuation')
    res.status(status).json(response)
  }
}

export const getDiamondOverview = async (req: Request, res: Response) => {
  try {
    const { companyId, branchId } = getAuthContext(req, res)
    const data = await stonesService.getDiamondOverviewMetrics(companyId, branchId)
    res.status(200).json(createSuccessResponse(data))
  } catch (error: any) {
    const { status, response } = formatControllerError(error, 'Failed to retrieve diamond overview metrics')
    res.status(status).json(response)
  }
}

export const getDiamondReports = async (req: Request, res: Response) => {
  try {
    const { companyId, branchId } = getAuthContext(req, res)
    const data = await stonesService.getDiamondReports(companyId, branchId)
    res.status(200).json(createSuccessResponse(data))
  } catch (error: any) {
    const { status, response } = formatControllerError(error, 'Failed to retrieve diamond reports')
    res.status(status).json(response)
  }
}

export const getGemstoneValuation = async (req: Request, res: Response) => {
  try {
    const { companyId, branchId } = getAuthContext(req, res)
    const stock = await stonesService.getGemstoneStockSummary(companyId, branchId)
    const totalCost = stock.reduce((sum, item) => sum + (Number(item._sum.costPrice) || 0), 0)
    res.status(200).json(createSuccessResponse({ stock, valuation: totalCost }))
  } catch (error: any) {
    const { status, response } = formatControllerError(error, 'Failed to calculate gemstone valuation')
    res.status(status).json(response)
  }
}

export const calculateDiamondPrice = async (req: Request, res: Response) => {
  try {
    const data = stonesService.calculateDiamondPrice(req.body)
    res.status(200).json(createSuccessResponse(data))
  } catch (error: any) {
    const { status, response } = formatControllerError(error, 'Failed to calculate diamond price')
    res.status(status).json(response)
  }
}

export const calculateGemstonePrice = async (req: Request, res: Response) => {
  try {
    const data = stonesService.calculateGemstonePrice(req.body)
    res.status(200).json(createSuccessResponse(data))
  } catch (error: any) {
    const { status, response } = formatControllerError(error, 'Failed to calculate gemstone price')
    res.status(status).json(response)
  }
}

export const returnDiamond = async (req: Request, res: Response) => {
  try {
    const { companyId, userId } = getAuthContext(req, res)
    const rawId = req.params.id
    const id = Array.isArray(rawId) ? rawId[0] : rawId
    if (!id) throw new Error('Issue ID is required')
    const { returnedQty, condition, notes } = req.body
    const data = await stonesService.returnDiamond(id, companyId, Number(returnedQty || 1), condition || 'GOOD', notes || '', userId)
    res.status(200).json(createSuccessResponse(data, 'Diamond returned successfully'))
  } catch (error: any) {
    const { status, response } = formatControllerError(error, 'Failed to return diamond')
    res.status(status).json(response)
  }
}

export const returnGemstone = async (req: Request, res: Response) => {
  try {
    const { companyId, userId } = getAuthContext(req, res)
    const rawId = req.params.id
    const id = Array.isArray(rawId) ? rawId[0] : rawId
    if (!id) throw new Error('Issue ID is required')
    const { returnedQty, condition, notes } = req.body
    const data = await stonesService.returnGemstone(id, companyId, Number(returnedQty || 1), condition || 'GOOD', notes || '', userId)
    res.status(200).json(createSuccessResponse(data, 'Gemstone returned successfully'))
  } catch (error: any) {
    const { status, response } = formatControllerError(error, 'Failed to return gemstone')
    res.status(status).json(response)
  }
}
