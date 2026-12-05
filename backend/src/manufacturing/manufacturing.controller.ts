import type { Request, Response } from 'express'
import { ManufacturingService } from './manufacturing.service'
import {
  extractRequestedBranchId,
  isOrganizationAdmin,
  isUserAuthorizedForBranch,
  type AuthenticatedUser,
} from '../middleware/authorization'
import { ForbiddenError } from '../common/errors/app-error'
import { createSuccessResponse, createErrorResponse } from '../common/types/api-response'
import {
  CreateBomSchema,
  UpdateBomSchema,
  CreateManufacturingOrderSchema,
  UpdateManufacturingOrderSchema,
  IssueMaterialSchema,
  ReturnMaterialSchema,
  CreateJobCardSchema,
  UpdateJobCardSchema,
  CompleteJobCardSchema,
  AssignJobCardSchema,
  CreateWorkOrderSchema,
  UpdateWorkOrderSchema,
  CreateProductionOutputSchema,
  CreateWastageRecoverySchema,
  UpdateProductionOutputQcSchema,
  UpdateWastageDispositionSchema,
} from './manufacturing.validator'

export const manufacturingService = new ManufacturingService()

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

// ==========================================
// BOM CONTROLLERS
// ==========================================

export const listBoms = async (req: Request, res: Response) => {
  try {
    const { companyId, branchId } = getAuthContext(req, res)
    const productId = typeof req.query.productId === 'string' ? req.query.productId : undefined
    const isActive = req.query.isActive !== undefined ? req.query.isActive === 'true' : undefined
    const data = await manufacturingService.getBoms({ companyId, branchId }, { productId, isActive })
    res.status(200).json(createSuccessResponse(data))
  } catch (error: any) {
    res.status(400).json(createErrorResponse(error.message || 'Failed to list BOMs', 'BAD_REQUEST'))
  }
}

export const getBomById = async (req: Request, res: Response) => {
  try {
    const { companyId, branchId } = getAuthContext(req, res)
    const id = req.params.id as string
    const data = await manufacturingService.getBomById(id, companyId, branchId)
    res.status(200).json(createSuccessResponse(data))
  } catch (error: any) {
    res.status(404).json(createErrorResponse(error.message || 'BOM not found', 'NOT_FOUND'))
  }
}

export const createBom = async (req: Request, res: Response) => {
  try {
    const { companyId, branchId } = getAuthContext(req, res)
    const dto = CreateBomSchema.parse(req.body)
    const data = await manufacturingService.createBom(dto, companyId, branchId)
    res.status(201).json(createSuccessResponse(data, 'BOM created successfully'))
  } catch (error: any) {
    res.status(400).json(createErrorResponse(error.message || 'Failed to create BOM', 'BAD_REQUEST'))
  }
}

export const updateBom = async (req: Request, res: Response) => {
  try {
    const { companyId, branchId } = getAuthContext(req, res)
    const id = req.params.id as string
    const dto = UpdateBomSchema.parse(req.body)
    const data = await manufacturingService.updateBom(id, dto, companyId, branchId)
    res.status(200).json(createSuccessResponse(data, 'BOM updated successfully'))
  } catch (error: any) {
    res.status(400).json(createErrorResponse(error.message || 'Failed to update BOM', 'BAD_REQUEST'))
  }
}

export const deleteBom = async (req: Request, res: Response) => {
  try {
    const { companyId, branchId } = getAuthContext(req, res)
    const id = req.params.id as string
    await manufacturingService.deleteBom(id, companyId, branchId)
    res.status(200).json(createSuccessResponse(null, 'BOM deleted successfully'))
  } catch (error: any) {
    res.status(400).json(createErrorResponse(error.message || 'Failed to delete BOM', 'BAD_REQUEST'))
  }
}

// ==========================================
// MANUFACTURING ORDER CONTROLLERS
// ==========================================

export const listOrders = async (req: Request, res: Response) => {
  try {
    const { companyId, branchId } = getAuthContext(req, res)
    const status = typeof req.query.status === 'string' ? req.query.status : undefined
    const priority = typeof req.query.priority === 'string' ? req.query.priority : undefined
    const productId = typeof req.query.productId === 'string' ? req.query.productId : undefined
    const data = await manufacturingService.getManufacturingOrders({ companyId, branchId }, { status, priority, productId })
    res.status(200).json(createSuccessResponse(data))
  } catch (error: any) {
    res.status(400).json(createErrorResponse(error.message || 'Failed to list orders', 'BAD_REQUEST'))
  }
}

export const getOrderById = async (req: Request, res: Response) => {
  try {
    const { companyId, branchId } = getAuthContext(req, res)
    const id = req.params.id as string
    const operation = typeof req.query.operation === 'string' ? req.query.operation : undefined
    const data = await manufacturingService.getManufacturingOrderById(id, companyId, branchId, operation)
    res.status(200).json(createSuccessResponse(data))
  } catch (error: any) {
    res.status(404).json(createErrorResponse(error.message || 'Order not found', 'NOT_FOUND'))
  }
}

export const createOrder = async (req: Request, res: Response) => {
  try {
    const { companyId, branchId, userId } = getAuthContext(req, res)
    const dto = CreateManufacturingOrderSchema.parse(req.body)
    const data = await manufacturingService.createManufacturingOrder(dto, companyId, branchId, userId)
    res.status(201).json(createSuccessResponse(data, 'Manufacturing order created successfully'))
  } catch (error: any) {
    const errorMsg = error?.issues
      ? error.issues.map((i: any) => i.message).join('; ')
      : (error.message || 'Failed to create order')
    res.status(400).json(createErrorResponse(errorMsg, 'BAD_REQUEST'))
  }
}

export const updateOrder = async (req: Request, res: Response) => {
  try {
    const { companyId, branchId } = getAuthContext(req, res)
    const id = req.params.id as string
    const dto = UpdateManufacturingOrderSchema.parse(req.body)
    const data = await manufacturingService.updateManufacturingOrder(id, dto, companyId, branchId)
    res.status(200).json(createSuccessResponse(data, 'Manufacturing order updated successfully'))
  } catch (error: any) {
    const errorMsg = error?.issues
      ? error.issues.map((i: any) => i.message).join('; ')
      : (error.message || 'Failed to update order')
    res.status(400).json(createErrorResponse(errorMsg, 'BAD_REQUEST'))
  }
}

export const uploadReferences = async (req: Request, res: Response) => {
  try {
    const files = req.files as Express.Multer.File[] | undefined
    if (!files || files.length === 0) {
      res.status(400).json(createErrorResponse('No reference files were provided.', 'BAD_REQUEST'))
      return
    }

    const uploadedReferences = files.map((file) => {
      const isVideo = file.mimetype.startsWith('video/')
      return {
        id: `ref_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`,
        fileName: file.originalname,
        fileUrl: `/uploads/manufacturing/references/${file.filename}`,
        fileType: isVideo ? ('VIDEO' as const) : ('IMAGE' as const),
        mimeType: file.mimetype,
        fileSize: file.size,
        uploadedAt: new Date().toISOString(),
      }
    })

    res.status(200).json(createSuccessResponse(uploadedReferences, 'Reference files uploaded successfully'))
  } catch (error: any) {
    res.status(400).json(createErrorResponse(error.message || 'Failed to upload references', 'BAD_REQUEST'))
  }
}

export const addOrderReferences = async (req: Request, res: Response) => {
  try {
    const { companyId, branchId } = getAuthContext(req, res)
    const id = req.params.id as string
    const references = req.body.references
    if (!Array.isArray(references) || references.length === 0) {
      res.status(400).json(createErrorResponse('References array is required.', 'BAD_REQUEST'))
      return
    }
    const data = await manufacturingService.addOrderReferences(id, references, companyId, branchId)
    res.status(200).json(createSuccessResponse(data, 'References added to order successfully'))
  } catch (error: any) {
    res.status(400).json(createErrorResponse(error.message || 'Failed to add references to order', 'BAD_REQUEST'))
  }
}

export const submitOrder = async (req: Request, res: Response) => {
  try {
    const { companyId, branchId, userId } = getAuthContext(req, res)
    const id = req.params.id as string
    const data = await manufacturingService.submitOrder(id, companyId, userId, branchId)
    res.status(200).json(createSuccessResponse(data, 'Manufacturing order submitted successfully'))
  } catch (error: any) {
    res.status(400).json(createErrorResponse(error.message || 'Failed to submit order', 'BAD_REQUEST'))
  }
}

export const approveOrder = async (req: Request, res: Response) => {
  try {
    const { companyId, branchId, userId } = getAuthContext(req, res)
    const id = req.params.id as string
    const data = await manufacturingService.approveOrder(id, companyId, userId, branchId)
    res.status(200).json(createSuccessResponse(data, 'Manufacturing order approved successfully'))
  } catch (error: any) {
    res.status(400).json(createErrorResponse(error.message || 'Failed to approve order', 'BAD_REQUEST'))
  }
}

export const startOrder = async (req: Request, res: Response) => {
  try {
    const { companyId, branchId, userId } = getAuthContext(req, res)
    const id = req.params.id as string
    const data = await manufacturingService.startOrder(id, companyId, userId, branchId)
    res.status(200).json(createSuccessResponse(data, 'Manufacturing order started'))
  } catch (error: any) {
    res.status(400).json(createErrorResponse(error.message || 'Failed to start order', 'BAD_REQUEST'))
  }
}

export const holdOrder = async (req: Request, res: Response) => {
  try {
    const { companyId, branchId, userId } = getAuthContext(req, res)
    const id = req.params.id as string
    const data = await manufacturingService.holdOrder(id, companyId, userId, branchId)
    res.status(200).json(createSuccessResponse(data, 'Manufacturing order placed on hold'))
  } catch (error: any) {
    res.status(400).json(createErrorResponse(error.message || 'Failed to put order on hold', 'BAD_REQUEST'))
  }
}

export const cancelOrder = async (req: Request, res: Response) => {
  try {
    const { companyId, branchId, userId } = getAuthContext(req, res)
    const id = req.params.id as string
    const data = await manufacturingService.cancelOrder(id, companyId, userId, branchId)
    res.status(200).json(createSuccessResponse(data, 'Manufacturing order cancelled'))
  } catch (error: any) {
    res.status(400).json(createErrorResponse(error.message || 'Failed to cancel order', 'BAD_REQUEST'))
  }
}

export const completeOrder = async (req: Request, res: Response) => {
  try {
    const { companyId, branchId, userId } = getAuthContext(req, res)
    const id = req.params.id as string
    const data = await manufacturingService.completeOrder(id, companyId, userId, branchId)
    res.status(200).json(createSuccessResponse(data, 'Manufacturing order completed'))
  } catch (error: any) {
    res.status(400).json(createErrorResponse(error.message || 'Failed to complete order', 'BAD_REQUEST'))
  }
}

// ==========================================
// MATERIAL ISSUE & RETURN CONTROLLERS
// ==========================================

export const listMaterialTransactions = async (req: Request, res: Response) => {
  try {
    const { companyId, branchId } = getAuthContext(req, res)
    const manufacturingOrderId = typeof req.query.manufacturingOrderId === 'string' ? req.query.manufacturingOrderId : undefined
    const jobCardId = typeof req.query.jobCardId === 'string' ? req.query.jobCardId : undefined
    const karigarId = typeof req.query.karigarId === 'string' ? req.query.karigarId : undefined
    const productId = typeof req.query.productId === 'string' ? req.query.productId : undefined
    const warehouseId = typeof req.query.warehouseId === 'string' ? req.query.warehouseId : undefined
    const transactionType = typeof req.query.transactionType === 'string' ? (req.query.transactionType as 'PRODUCTION_ISSUE' | 'PRODUCTION_RETURN') : undefined
    const search = typeof req.query.search === 'string' ? req.query.search : undefined
    const startDate = typeof req.query.startDate === 'string' ? new Date(req.query.startDate) : undefined
    const endDate = typeof req.query.endDate === 'string' ? new Date(req.query.endDate) : undefined
    const limit = typeof req.query.limit === 'string' ? parseInt(req.query.limit, 10) : undefined
    const offset = typeof req.query.offset === 'string' ? parseInt(req.query.offset, 10) : undefined

    const data = await manufacturingService.getMaterialTransactions(
      { companyId, branchId },
      { manufacturingOrderId, jobCardId, karigarId, productId, warehouseId, transactionType, search, startDate, endDate, limit, offset }
    )
    res.status(200).json(createSuccessResponse(data, 'Material transactions fetched successfully'))
  } catch (error: any) {
    res.status(500).json(createErrorResponse(error.message || 'Failed to list material transactions', 'INTERNAL_ERROR'))
  }
}

export const issueMaterial = async (req: Request, res: Response) => {
  try {
    const { companyId, branchId, userId } = getAuthContext(req, res)
    const id = req.params.id as string
    const dto = IssueMaterialSchema.parse(req.body)
    const data = await manufacturingService.issueMaterial(id, dto, companyId, branchId, userId)
    res.status(201).json(createSuccessResponse(data, 'Material issued to manufacturing order successfully'))
  } catch (error: any) {
    res.status(400).json(createErrorResponse(error.message || 'Failed to issue material', 'BAD_REQUEST'))
  }
}

export const issueMaterialDirect = async (req: Request, res: Response) => {
  try {
    const { companyId, branchId, userId } = getAuthContext(req, res)
    const dto = IssueMaterialSchema.parse(req.body)
    const orderId = dto.manufacturingOrderId || (req.params.id as string | undefined)
    const data = await manufacturingService.issueMaterial(orderId, dto, companyId, branchId, userId)
    res.status(201).json(createSuccessResponse(data, 'Material issued successfully'))
  } catch (error: any) {
    res.status(400).json(createErrorResponse(error.message || 'Failed to issue material', 'BAD_REQUEST'))
  }
}

export const returnMaterial = async (req: Request, res: Response) => {
  try {
    const { companyId, branchId, userId } = getAuthContext(req, res)
    const id = req.params.id as string
    const dto = ReturnMaterialSchema.parse(req.body)
    const data = await manufacturingService.returnMaterial(id, dto, companyId, branchId, userId)
    res.status(200).json(createSuccessResponse(data, 'Material returned successfully'))
  } catch (error: any) {
    res.status(400).json(createErrorResponse(error.message || 'Failed to return material', 'BAD_REQUEST'))
  }
}

export const returnMaterialDirect = async (req: Request, res: Response) => {
  try {
    const { companyId, branchId, userId } = getAuthContext(req, res)
    const dto = ReturnMaterialSchema.parse(req.body)
    const orderId = dto.manufacturingOrderId || (req.params.id as string | undefined)
    const data = await manufacturingService.returnMaterial(orderId, dto, companyId, branchId, userId)
    res.status(200).json(createSuccessResponse(data, 'Material returned successfully'))
  } catch (error: any) {
    res.status(400).json(createErrorResponse(error.message || 'Failed to return material', 'BAD_REQUEST'))
  }
}

// ==========================================
// JOB CARD CONTROLLERS
// ==========================================

export const listJobCards = async (req: Request, res: Response) => {
  try {
    const { companyId, branchId } = getAuthContext(req, res)
    const manufacturingOrderId = typeof req.query.manufacturingOrderId === 'string' ? req.query.manufacturingOrderId : undefined
    const employeeId = typeof req.query.employeeId === 'string' ? req.query.employeeId : undefined
    const karigarId = typeof req.query.karigarId === 'string' ? req.query.karigarId : undefined
    const productId = typeof req.query.productId === 'string' ? req.query.productId : undefined
    const status = typeof req.query.status === 'string' ? req.query.status : undefined
    const search = typeof req.query.search === 'string' ? req.query.search : undefined
    const data = await manufacturingService.getJobCards({ companyId, branchId }, { manufacturingOrderId, employeeId, karigarId, productId, status, search })
    res.status(200).json(createSuccessResponse(data))
  } catch (error: any) {
    res.status(400).json(createErrorResponse(error.message || 'Failed to list job cards', 'BAD_REQUEST'))
  }
}

export const getJobCardById = async (req: Request, res: Response) => {
  try {
    const { companyId, branchId } = getAuthContext(req, res)
    const id = req.params.id as string
    const data = await manufacturingService.getJobCardById(id, companyId, branchId)
    res.status(200).json(createSuccessResponse(data))
  } catch (error: any) {
    res.status(404).json(createErrorResponse(error.message || 'Job card not found', 'NOT_FOUND'))
  }
}

export const createJobCard = async (req: Request, res: Response) => {
  try {
    const { companyId, branchId } = getAuthContext(req, res)
    const dto = CreateJobCardSchema.parse(req.body)
    const data = await manufacturingService.createJobCard(dto, companyId, branchId)
    res.status(201).json(createSuccessResponse(data, 'Job card created successfully'))
  } catch (error: any) {
    res.status(400).json(createErrorResponse(error.message || 'Failed to create job card', 'BAD_REQUEST'))
  }
}

export const updateJobCard = async (req: Request, res: Response) => {
  try {
    const { companyId, branchId } = getAuthContext(req, res)
    const id = req.params.id as string
    const dto = UpdateJobCardSchema.parse(req.body)
    const data = await manufacturingService.updateJobCard(id, dto, companyId, branchId)
    res.status(200).json(createSuccessResponse(data, 'Job card updated successfully'))
  } catch (error: any) {
    res.status(400).json(createErrorResponse(error.message || 'Failed to update job card', 'BAD_REQUEST'))
  }
}

export const assignJobCard = async (req: Request, res: Response) => {
  try {
    const { companyId, branchId } = getAuthContext(req, res)
    const id = req.params.id as string
    const dto = AssignJobCardSchema.parse(req.body)
    const data = await manufacturingService.assignJobCard(id, dto, companyId, branchId, dto.notes)
    res.status(200).json(createSuccessResponse(data, 'Karigar assigned to job card successfully'))
  } catch (error: any) {
    res.status(400).json(createErrorResponse(error.message || 'Failed to assign karigar to job card', 'BAD_REQUEST'))
  }
}

export const startJobCard = async (req: Request, res: Response) => {
  try {
    const { companyId, branchId } = getAuthContext(req, res)
    const id = req.params.id as string
    const data = await manufacturingService.startJobCard(id, companyId, branchId)
    res.status(200).json(createSuccessResponse(data, 'Job card started'))
  } catch (error: any) {
    res.status(400).json(createErrorResponse(error.message || 'Failed to start job card', 'BAD_REQUEST'))
  }
}

export const completeJobCard = async (req: Request, res: Response) => {
  try {
    const { companyId, branchId } = getAuthContext(req, res)
    const id = req.params.id as string
    const dto = CompleteJobCardSchema.parse(req.body)
    const data = await manufacturingService.completeJobCard(id, dto, companyId, branchId)
    res.status(200).json(createSuccessResponse(data, 'Job card completed'))
  } catch (error: any) {
    res.status(400).json(createErrorResponse(error.message || 'Failed to complete job card', 'BAD_REQUEST'))
  }
}

export const cancelJobCard = async (req: Request, res: Response) => {
  try {
    const { companyId, branchId } = getAuthContext(req, res)
    const id = req.params.id as string
    const reason = typeof req.body?.reason === 'string' ? req.body.reason : undefined
    const data = await manufacturingService.cancelJobCard(id, companyId, branchId, reason)
    res.status(200).json(createSuccessResponse(data, 'Job card cancelled successfully'))
  } catch (error: any) {
    res.status(400).json(createErrorResponse(error.message || 'Failed to cancel job card', 'BAD_REQUEST'))
  }
}

// ==========================================
// WORK ORDER CONTROLLERS
// ==========================================

export const listWorkOrders = async (req: Request, res: Response) => {
  try {
    const { companyId, branchId } = getAuthContext(req, res)
    const manufacturingOrderId = typeof req.query.manufacturingOrderId === 'string' ? req.query.manufacturingOrderId : undefined
    const status = typeof req.query.status === 'string' ? req.query.status : undefined
    const data = await manufacturingService.getWorkOrders({ companyId, branchId }, { manufacturingOrderId, status })
    res.status(200).json(createSuccessResponse(data))
  } catch (error: any) {
    res.status(400).json(createErrorResponse(error.message || 'Failed to list work orders', 'BAD_REQUEST'))
  }
}

export const getWorkOrderById = async (req: Request, res: Response) => {
  try {
    const { companyId, branchId } = getAuthContext(req, res)
    const id = req.params.id as string
    const data = await manufacturingService.getWorkOrderById(id, companyId, branchId)
    res.status(200).json(createSuccessResponse(data))
  } catch (error: any) {
    res.status(404).json(createErrorResponse(error.message || 'Work order not found', 'NOT_FOUND'))
  }
}

export const createWorkOrder = async (req: Request, res: Response) => {
  try {
    const { companyId, branchId } = getAuthContext(req, res)
    const dto = CreateWorkOrderSchema.parse(req.body)
    const data = await manufacturingService.createWorkOrder(dto, companyId, branchId)
    res.status(201).json(createSuccessResponse(data, 'Work order created successfully'))
  } catch (error: any) {
    res.status(400).json(createErrorResponse(error.message || 'Failed to create work order', 'BAD_REQUEST'))
  }
}

export const updateWorkOrder = async (req: Request, res: Response) => {
  try {
    const { companyId, branchId } = getAuthContext(req, res)
    const id = req.params.id as string
    const dto = UpdateWorkOrderSchema.parse(req.body)
    const data = await manufacturingService.updateWorkOrder(id, dto, companyId, branchId)
    res.status(200).json(createSuccessResponse(data, 'Work order updated successfully'))
  } catch (error: any) {
    res.status(400).json(createErrorResponse(error.message || 'Failed to update work order', 'BAD_REQUEST'))
  }
}

// ==========================================
// PRODUCTION OUTPUT CONTROLLERS
// ==========================================

export const listProductionOutputs = async (req: Request, res: Response) => {
  try {
    const { companyId, branchId } = getAuthContext(req, res)
    const manufacturingOrderId = typeof req.query.manufacturingOrderId === 'string' ? req.query.manufacturingOrderId : undefined
    const productId = typeof req.query.productId === 'string' ? req.query.productId : undefined
    const data = await manufacturingService.getProductionOutputs({ companyId, branchId }, { manufacturingOrderId, productId })
    res.status(200).json(createSuccessResponse(data))
  } catch (error: any) {
    res.status(400).json(createErrorResponse(error.message || 'Failed to list outputs', 'BAD_REQUEST'))
  }
}

export const createProductionOutput = async (req: Request, res: Response) => {
  try {
    const { companyId, branchId, userId } = getAuthContext(req, res)
    const dto = CreateProductionOutputSchema.parse(req.body)
    const data = await manufacturingService.createProductionOutput(dto, companyId, branchId, userId)
    res.status(201).json(createSuccessResponse(data, 'Finished goods production output recorded successfully'))
  } catch (error: any) {
    res.status(400).json(createErrorResponse(error.message || 'Failed to record production output', 'BAD_REQUEST'))
  }
}

export const updateProductionOutputQc = async (req: Request, res: Response) => {
  try {
    const { companyId, branchId } = getAuthContext(req, res)
    const id = req.params.id as string
    const { qcStatus } = UpdateProductionOutputQcSchema.parse(req.body)
    const data = await manufacturingService.updateProductionOutputQc(id, qcStatus, companyId, branchId)
    res.status(200).json(createSuccessResponse(data, 'Production output QC status updated'))
  } catch (error: any) {
    res.status(400).json(createErrorResponse(error.message || 'Failed to update production output QC status', 'BAD_REQUEST'))
  }
}

// ==========================================
// WASTAGE & RECOVERY CONTROLLERS
// ==========================================

export const listWastageRecoveries = async (req: Request, res: Response) => {
  try {
    const { companyId, branchId } = getAuthContext(req, res)
    const manufacturingOrderId = typeof req.query.manufacturingOrderId === 'string' ? req.query.manufacturingOrderId : undefined
    const dispositionStatus = typeof req.query.dispositionStatus === 'string' ? req.query.dispositionStatus : undefined
    const data = await manufacturingService.getWastageRecoveries({ companyId, branchId }, { manufacturingOrderId, dispositionStatus })
    res.status(200).json(createSuccessResponse(data))
  } catch (error: any) {
    res.status(400).json(createErrorResponse(error.message || 'Failed to list wastage & recoveries', 'BAD_REQUEST'))
  }
}

export const createWastageRecovery = async (req: Request, res: Response) => {
  try {
    const { companyId, branchId, userId } = getAuthContext(req, res)
    const dto = CreateWastageRecoverySchema.parse(req.body)
    const data = await manufacturingService.createWastageRecovery(dto, companyId, branchId, userId)
    res.status(201).json(createSuccessResponse(data, 'Wastage / recovery record created successfully'))
  } catch (error: any) {
    res.status(400).json(createErrorResponse(error.message || 'Failed to create wastage recovery', 'BAD_REQUEST'))
  }
}

export const updateWastageRecoveryStatus = async (req: Request, res: Response) => {
  try {
    const { companyId, branchId, userId } = getAuthContext(req, res)
    const id = req.params.id as string
    const { dispositionStatus } = UpdateWastageDispositionSchema.parse(req.body)
    const data = await manufacturingService.updateWastageRecoveryStatus(id, dispositionStatus, companyId, branchId, userId)
    res.status(200).json(createSuccessResponse(data, 'Disposition status updated successfully'))
  } catch (error: any) {
    res.status(400).json(createErrorResponse(error.message || 'Failed to update disposition status', 'BAD_REQUEST'))
  }
}

// ==========================================
// DASHBOARD & COSTING CONTROLLERS
// ==========================================

export const getDashboardMetrics = async (req: Request, res: Response) => {
  try {
    const { companyId, branchId } = getAuthContext(req, res)
    const data = await manufacturingService.getDashboardMetrics({ companyId, branchId })
    res.status(200).json(createSuccessResponse(data))
  } catch (error: any) {
    console.error('[Manufacturing Dashboard] Failed to get dashboard metrics:', error)
    if (error?.name === 'ForbiddenError') {
      res.status(403).json(createErrorResponse(error.message || 'Access denied', 'FORBIDDEN'))
      return
    }
    res.status(500).json(createErrorResponse(
      error?.message && !error.message.includes('prisma.') && !error.message.includes('ConnectorError')
        ? error.message
        : 'Unable to load manufacturing dashboard data. Please try again.',
      'DASHBOARD_METRICS_ERROR'
    ))
  }
}

export const getOrderCosting = async (req: Request, res: Response) => {
  try {
    const { companyId, branchId } = getAuthContext(req, res)
    const id = req.params.id as string
    const data = await manufacturingService.getOrderCostingSummary(id, companyId, branchId)
    res.status(200).json(createSuccessResponse(data))
  } catch (error: any) {
    res.status(400).json(createErrorResponse(error.message || 'Failed to get order costing', 'BAD_REQUEST'))
  }
}
