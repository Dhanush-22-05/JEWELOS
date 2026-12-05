import type { Request, Response, NextFunction } from 'express'
import { LogisticsService } from './logistics.service'
import {
  createDeliveryNoteSchema,
  updateDeliveryNoteStatusSchema,
  createTransitDispatchSchema,
  updateTransitDispatchStatusSchema,
  createCargoConsignmentSchema,
  updateCargoStatusSchema,
} from './logistics.validator'
import { createSuccessResponse } from '../common/types/api-response'
import {
  extractRequestedBranchId,
  isUserAuthorizedForBranch,
  type AuthenticatedUser,
} from '../middleware/authorization'
import { BadRequestError, ForbiddenError, NotFoundError } from '../common/errors/app-error'
import { StandardPermissions } from '../common/constants/permissions'
import { prisma } from '../lib/prisma'
import { inventoryService, InventoryService } from '../inventory/inventory.service'

function getContext(req: Request, res: Response) {
  const user = res.locals.authenticatedUser as AuthenticatedUser | undefined
  const source = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>
  const query = (req.query && typeof req.query === 'object' ? req.query : {}) as Record<string, unknown>
  const sourceCompanyId = typeof source?.companyId === 'string' ? source.companyId.trim() : (typeof query?.companyId === 'string' ? query.companyId.trim() : '')
  const grantCompanyId = user?.grants?.find(g => Boolean(g.companyId))?.companyId ?? ''
  const companyId = grantCompanyId || sourceCompanyId || 'company-main'

  const requestedBranchId = extractRequestedBranchId(req)
  if (user && requestedBranchId && !isUserAuthorizedForBranch(user, requestedBranchId)) {
    throw new ForbiddenError('You are not authorized for the requested branch context.')
  }
  const hasCompanyWideGrant = Boolean(user?.grants?.some(g => g.companyId === companyId && !g.branchId))
  const grantBranchId = hasCompanyWideGrant
    ? undefined
    : user?.grants?.find(g => Boolean(g.branchId))?.branchId ?? undefined
  const branchId = requestedBranchId || grantBranchId || undefined

  return { user, companyId, branchId, hasCompanyWideGrant }
}

function getTransitDispatchContext(req: Request, res: Response, permission: string) {
  const user = res.locals.authenticatedUser as AuthenticatedUser | undefined
  if (!user) throw new ForbiddenError('Authentication required to access transit dispatches.')

  const requestedBranchId = extractRequestedBranchId(req)
  const grant = user.grants.find(candidate =>
    Boolean(candidate.companyId) &&
    candidate.permissions.includes(permission) &&
    (!requestedBranchId || !candidate.branchId || candidate.branchId === requestedBranchId),
  )
  if (!grant?.companyId) {
    throw new ForbiddenError('You do not have permission to access transit dispatches in this company.')
  }
  if (requestedBranchId && !isUserAuthorizedForBranch(user, requestedBranchId)) {
    throw new ForbiddenError('You are not authorized for the requested branch context.')
  }
  return { user, companyId: grant.companyId, branchId: requestedBranchId || grant.branchId }
}

export class LogisticsController {
  constructor(
    private service: LogisticsService = new LogisticsService(),
    private inventory: InventoryService = inventoryService,
  ) {}

  // 1. Delivery Notes
  getDeliveryNotes = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { companyId, branchId, hasCompanyWideGrant } = getContext(req, res)
      const result = await this.service.getDeliveryNotes({
        companyId,
        ...(branchId ? { branchId } : {}),
        includeUnassignedBranch: hasCompanyWideGrant,
      })
      res.json(createSuccessResponse(result, 'Delivery notes retrieved successfully.'))
    } catch (err) {
      next(err)
    }
  }

  getDeliveryNoteById = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { companyId, branchId } = getContext(req, res)
      const id = String(req.params.id)
      const result = await this.service.getDeliveryNoteById(id, {
        companyId,
        ...(branchId ? { branchId } : {}),
      })
      if (!result) {
        res.status(404).json({ success: false, message: 'Delivery note not found.' })
        return
      }
      res.json(createSuccessResponse(result, 'Delivery note details retrieved successfully.'))
    } catch (err) {
      next(err)
    }
  }

  getEligibleOrders = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { companyId, branchId, hasCompanyWideGrant } = getContext(req, res)
      const result = await this.service.getEligibleOrders({
        companyId,
        ...(branchId ? { branchId } : {}),
        includeUnassignedBranch: hasCompanyWideGrant,
      })
      res.json(createSuccessResponse(result, 'Eligible customer orders retrieved successfully.'))
    } catch (err) {
      next(err)
    }
  }

  createDeliveryNote = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { companyId, branchId } = getContext(req, res)
      const body = createDeliveryNoteSchema.parse(req.body)

      const result = await this.service.createDeliveryNote({
        companyId,
        branchId: branchId ?? null,
        customerId: body.customerId,
        salesInvoiceId: body.salesInvoiceId ?? null,
        salesOrderId: body.salesOrderId ?? null,
        status: body.status,
        deliveryMethod: body.deliveryMethod,
        deliveredBy: body.deliveredBy ?? null,
        receivedByCustomerName: body.receivedByCustomerName ?? null,
        receivedByPhone: body.receivedByPhone ?? null,
        recipientRelationship: body.recipientRelationship ?? null,
        recipientIdProofType: body.recipientIdProofType ?? null,
        recipientIdProofNumber: body.recipientIdProofNumber ?? null,
        recipientVerified: body.recipientVerified,
        identityProofRef: body.identityProofRef ?? null,
        packagingType: body.packagingType ?? null,
        securitySealNo: body.securitySealNo ?? null,
        sealVerified: body.sealVerified,
        vehicleNumber: body.vehicleNumber ?? null,
        certificateDetails: body.certificateDetails ?? null,
        warrantyCardNumber: body.warrantyCardNumber ?? null,
        isInsured: body.isInsured,
        insuredValue: body.insuredValue ?? null,
        insurancePolicyRef: body.insurancePolicyRef ?? null,
        courierName: body.courierName ?? null,
        trackingNumber: body.trackingNumber ?? null,
        expectedDeliveryDate: body.expectedDeliveryDate ?? null,
        notes: body.notes ?? null,
        generateGatePass: body.generateGatePass,
        items: body.items,
      })
      res.status(201).json(createSuccessResponse(result, 'Delivery note recorded successfully.'))
    } catch (err) {
      next(err)
    }
  }

  updateDeliveryNoteStatus = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { companyId, branchId } = getContext(req, res)
      const id = String(req.params.id)
      const body = updateDeliveryNoteStatusSchema.parse(req.body)
      const result = await this.service.updateDeliveryNoteStatus(
        id,
        {
          status: body.status,
          ...(body.notes !== undefined ? { notes: body.notes } : {}),
          ...(body.deliveredBy !== undefined ? { deliveredBy: body.deliveredBy } : {}),
          ...(body.receivedByCustomerName !== undefined ? { receivedByCustomerName: body.receivedByCustomerName } : {}),
          ...(body.receivedByPhone !== undefined ? { receivedByPhone: body.receivedByPhone } : {}),
          ...(body.identityProofRef !== undefined ? { identityProofRef: body.identityProofRef } : {}),
          ...(body.securitySealNo !== undefined ? { securitySealNo: body.securitySealNo } : {}),
          ...(body.vehicleNumber !== undefined ? { vehicleNumber: body.vehicleNumber } : {}),
        },
        {
          companyId,
          ...(branchId ? { branchId } : {}),
        }
      )
      res.json(createSuccessResponse(result, 'Delivery status updated successfully.'))
    } catch (err) {
      next(err)
    }
  }

  // 2. Transit Dispatches
  getTransitDispatches = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { companyId, branchId } = getTransitDispatchContext(req, res, StandardPermissions.INVENTORY_VIEW)
      const records = await this.service.getTransitDispatches({ companyId })
      const result = branchId
        ? records.filter(dispatch => dispatch.sourceBranchId === branchId || dispatch.destBranchId === branchId)
        : records
      res.json(createSuccessResponse(result, 'Transit dispatches retrieved successfully.'))
    } catch (err) {
      next(err)
    }
  }

  getEligibleStockTransfers = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { companyId, branchId } = getTransitDispatchContext(req, res, StandardPermissions.INVENTORY_VIEW)
      const result = await this.inventory.listEligibleTransitTransfers(companyId, branchId)
      res.json(createSuccessResponse(result, 'Eligible stock transfers retrieved successfully.'))
    } catch (err) {
      next(err)
    }
  }

  createTransitDispatch = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { user, companyId, branchId } = getTransitDispatchContext(req, res, StandardPermissions.INVENTORY_TRANSFER)
      const body = createTransitDispatchSchema.parse(req.body)
      const transfer = await this.inventory.getTransfer(body.stockTransferId, { companyId })
      const transferSourceBranchId = transfer.sourceWarehouse?.branchId || transfer.sourceBranchId
      const isAccepted = Boolean(transfer.approvedByUserId) && Boolean(transfer.requestedByUserId)
      const isReadyForDispatch = ['READY_FOR_DISPATCH', 'APPROVED'].includes(transfer.status)

      const existingDispatch = await prisma.transitDispatch.findFirst({
        where: { stockTransferId: transfer.id, status: { not: 'CANCELLED' } },
      })

      if (
        transfer.transferType !== 'INTER_BRANCH' ||
        !isAccepted ||
        !isReadyForDispatch ||
        existingDispatch ||
        (branchId && transferSourceBranchId && transferSourceBranchId !== branchId)
      ) {
        throw new ForbiddenError('Only an accepted (READY_FOR_DISPATCH) inter-branch transfer from your authorized source branch can be dispatched.')
      }

      const dispatched = await this.inventory.dispatchTransfer(
        transfer.id,
        user.id,
        { companyId },
        {
          securitySealNo: body.securitySealNo,
          transportMode: body.transportMode,
          ...(body.transportReference ? { transportReference: body.transportReference } : {}),
          custodianName: body.custodianName,
          dispatchedAt: body.dispatchedAt,
          ...(body.expectedArrival ? { expectedArrival: body.expectedArrival } : {}),
          ...(body.vehicleNumber ? { vehicleNumber: body.vehicleNumber } : {}),
          ...(body.notes ? { notes: body.notes } : {}),
        },
      )
      const record = dispatched.transitDispatches?.[0]
      if (!record) throw new Error('Transit Dispatch was not returned after the stock transfer transaction.')
      const result = {
        id: record.id,
        dispatchNumber: record.dispatchNumber,
        transferNumber: record.transferNumber,
        transferId: record.stockTransferId,
        stockTransferId: record.stockTransferId,
        companyId: record.companyId,
        sourceBranchId: record.sourceBranchId,
        destBranchId: record.destBranchId,
        sourceBranch: dispatched.sourceWarehouse?.branch?.name || record.sourceBranchId,
        sourceWarehouse: dispatched.sourceWarehouse?.name || record.sourceWarehouseId || '',
        destinationBranch: dispatched.destWarehouse?.branch?.name || record.destBranchId,
        destinationWarehouse: dispatched.destWarehouse?.name || record.destWarehouseId || '',
        securitySealNo: record.securitySealNo,
        transportMode: record.transportMode,
        transportReference: record.transportReference,
        custodianName: record.custodianName,
        vehicleNumber: record.vehicleNumber,
        itemCount: record.itemCount,
        grossWeightGrams: Number(record.grossWeightGrams),
        fineWeightGrams: Number(record.fineWeightGrams),
        dispatchedAt: record.dispatchedAt.toISOString(),
        expectedArrival: record.expectedArrival?.toISOString(),
        receivedAt: record.receivedAt?.toISOString(),
        receivingUserId: record.receivingUserId,
        discrepancyReported: record.discrepancyReported,
        discrepancyNotes: record.discrepancyNotes,
        status: record.status,
        gatePassNo: record.gatePassNo,
        notes: record.notes,
        createdAt: record.createdAt.toISOString(),
        updatedAt: record.updatedAt.toISOString(),
        items: record.items.map(item => ({
          id: item.id,
          name: item.name,
          quantity: Number(item.quantity),
          grossWeight: Number(item.grossWeight),
          fineWeight: Number(item.fineWeight),
          receivedQuantity: item.receivedQuantity === null ? null : Number(item.receivedQuantity),
          damagedQuantity: item.damagedQuantity === null ? null : Number(item.damagedQuantity),
          missingQuantity: item.missingQuantity === null ? null : Number(item.missingQuantity),
          conditionStatus: item.conditionStatus,
        })),
      }
      res.status(201).json(createSuccessResponse(result, 'Transit dispatch created successfully.'))
    } catch (err) {
      next(err)
    }
  }

  updateTransitDispatchStatus = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      updateTransitDispatchStatusSchema.parse(req.body)
      throw new BadRequestError('Transit Dispatch status is synchronized from the Inventory Stock Transfer workflow.')
    } catch (err) {
      next(err)
    }
  }

  // 3. Cargo Consignments
  getEligibleCargoSources = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { companyId, branchId, hasCompanyWideGrant } = getContext(req, res)
      const result = await this.service.getEligibleCargoSources({
        companyId,
        ...(branchId ? { branchId } : {}),
        includeUnassignedBranch: hasCompanyWideGrant,
      })
      res.json(createSuccessResponse(result, 'Eligible cargo sources retrieved successfully.'))
    } catch (err) {
      next(err)
    }
  }

  getCargoConsignments = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { companyId, branchId, hasCompanyWideGrant } = getContext(req, res)
      const result = await this.service.getCargoConsignments({
        companyId,
        ...(branchId ? { branchId } : {}),
        includeUnassignedBranch: hasCompanyWideGrant,
      })
      res.json(createSuccessResponse(result, 'Cargo consignments retrieved successfully.'))
    } catch (err) {
      next(err)
    }
  }

  getCargoById = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const id = String(req.params.id)
      const result = await this.service.getCargoById(id)
      if (!result) throw new NotFoundError('Cargo consignment not found.')
      res.json(createSuccessResponse(result, 'Cargo consignment details retrieved successfully.'))
    } catch (err) {
      next(err)
    }
  }

  createCargoConsignment = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { companyId, branchId } = getContext(req, res)
      const user = res.locals.authenticatedUser
      const body = createCargoConsignmentSchema.parse(req.body)

      const result = await this.service.createCargoConsignment({
        companyId,
        branchId: branchId ?? null,
        sourceType: body.sourceType,
        deliveryNoteId: body.deliveryNoteId ?? null,
        transitDispatchId: body.transitDispatchId ?? null,
        carrierName: body.carrierName,
        carrierType: body.carrierType ?? null,
        transportMode: body.transportMode,
        awbTrackingNumber: body.awbTrackingNumber,
        vehicleNumber: body.vehicleNumber ?? null,
        driverName: body.driverName ?? null,
        driverContact: body.driverContact ?? null,
        transporterContact: body.transporterContact ?? null,
        bookingReference: body.bookingReference ?? null,
        origin: body.origin,
        destination: body.destination,
        cargoType: body.cargoType,
        declaredValue: body.declaredValue,
        insuredValue: body.insuredValue,
        insuranceCompany: body.insuranceCompany ?? null,
        insurancePolicyNumber: body.insurancePolicyNumber ?? null,
        insurancePolicyRef: body.insurancePolicyRef,
        insurancePremium: body.insurancePremium ?? null,
        policyStartDate: body.policyStartDate ?? null,
        policyEndDate: body.policyEndDate ?? null,
        coverageDocRef: body.coverageDocRef ?? null,
        insuranceExceptionRecorded: body.insuranceExceptionRecorded,
        insuranceExceptionReason: body.insuranceExceptionReason ?? null,
        packageCount: body.packageCount,
        packageType: body.packageType,
        packageIdentificationNo: body.packageIdentificationNo ?? null,
        securityBagNumber: body.securityBagNumber ?? null,
        securityBagSeal: body.securityBagSeal,
        sealVerifiedAtDispatch: body.sealVerifiedAtDispatch,
        packagePhotosRef: body.packagePhotosRef ?? null,
        jewelleryPackingDocRef: body.jewelleryPackingDocRef ?? null,
        handoverUserId: body.handoverUserId ?? user?.id ?? null,
        handoverUserName: body.handoverUserName ?? (user ? `${user.firstName} ${user.lastName}`.trim() : null),
        transporterAcknowledged: body.transporterAcknowledged,
        expectedPickupDate: body.expectedPickupDate ?? null,
        expectedDeliveryDate: body.expectedDeliveryDate ?? null,
        recipientName: body.recipientName,
        recipientContact: body.recipientContact ?? null,
        status: body.status,
        notes: body.notes ?? null,
      })
      res.status(201).json(createSuccessResponse(result, 'Cargo consignment booked successfully.'))
    } catch (err) {
      next(err)
    }
  }

  updateCargoStatus = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const id = String(req.params.id)
      const user = res.locals.authenticatedUser
      const body = updateCargoStatusSchema.parse(req.body)
      const result = await this.service.updateCargoStatus(id, {
        status: body.status,
        ...(body.locationName ? { locationName: body.locationName } : {}),
        ...(body.notes ? { notes: body.notes } : {}),
        ...(body.sealVerifiedAtReceipt !== undefined ? { sealVerifiedAtReceipt: body.sealVerifiedAtReceipt } : {}),
        ...(body.packageConditionAtReceipt ? { packageConditionAtReceipt: body.packageConditionAtReceipt } : {}),
        ...(body.receivedPackageCount !== undefined ? { receivedPackageCount: body.receivedPackageCount } : {}),
        ...(body.discrepancyDetails ? { discrepancyDetails: body.discrepancyDetails } : {}),
        ...(body.recipientName ? { recipientName: body.recipientName } : {}),
        ...(body.recipientContact ? { recipientContact: body.recipientContact } : {}),
        ...(body.recipientSignatureData ? { recipientSignatureData: body.recipientSignatureData } : {}),
        ...(body.proofOfDeliveryRef ? { proofOfDeliveryRef: body.proofOfDeliveryRef } : {}),
        ...(body.transporterAcknowledged !== undefined ? { transporterAcknowledged: body.transporterAcknowledged } : {}),
        ...(body.handoverUserName ? { handoverUserName: body.handoverUserName } : {}),
        changedByName: body.changedByName || (user ? `${user.firstName} ${user.lastName}`.trim() : 'Logistics Officer'),
      })
      res.json(createSuccessResponse(result, 'Cargo consignment status updated successfully.'))
    } catch (err) {
      next(err)
    }
  }

  // Summary Metrics
  getSummary = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { companyId, branchId, hasCompanyWideGrant } = getContext(req, res)
      const result = await this.service.getSummary({
        companyId,
        ...(branchId ? { branchId } : {}),
        includeUnassignedBranch: hasCompanyWideGrant,
      })
      res.json(createSuccessResponse(result, 'Logistics metrics summary retrieved successfully.'))
    } catch (err) {
      next(err)
    }
  }
}

export const logisticsController = new LogisticsController()
