import { Request, Response } from 'express'
import { repairsRepository } from './repairs.repository'
import type { CreateRepairInput, UpdateRepairInput, RepairStatus } from './repairs.types'
import { getCallerContext, verifyStageTransition, verifyTenantScope } from './repairs.auth'

export const repairsController = {
  async listRepairs(req: Request, res: Response) {
    try {
      const caller = await getCallerContext(req, res)
      const requestedKarigarId = typeof req.query?.assignedKarigarId === 'string' ? (req.query.assignedKarigarId as string).trim() : undefined
      const search = typeof req.query?.search === 'string' ? (req.query.search as string).trim() : undefined

      const scope = {
        companyId: caller.companyId ?? null,
        branchId: caller.branchId ?? null,
      }
      let repairs = await repairsRepository.listRepairs(scope)

      // Role isolation: Karigars only see repairs assigned to them
      if (caller.isKarigar && !caller.isManager) {
        repairs = repairs.filter(r => r.assignedKarigarId === caller.karigarId)
      } else if (requestedKarigarId) {
        repairs = repairs.filter(r => r.assignedKarigarId === requestedKarigarId)
      }

      if (search) {
        const q = search.toLowerCase()
        repairs = repairs.filter(r =>
          r.repairNo.toLowerCase().includes(q) ||
          r.customer.toLowerCase().includes(q) ||
          r.item.toLowerCase().includes(q) ||
          (r.assignedTo && r.assignedTo.toLowerCase().includes(q))
        )
      }

      res.json(repairs)
    } catch (error) {
      res.status(500).json({ code: 'INTERNAL_ERROR', message: 'Failed to fetch repairs', error: String(error) })
    }
  },

  async getRepairById(req: Request, res: Response) {
    try {
      const id = typeof req.params.id === 'string' ? req.params.id : undefined
      if (!id) {
        return res.status(404).json({ code: 'NOT_FOUND', message: 'Repair ID required' })
      }
      const caller = await getCallerContext(req, res)
      const repair = await repairsRepository.getRepairById(id)
      if (!repair) {
        return res.status(404).json({ code: 'NOT_FOUND', message: `Repair ${id} not found` })
      }

      const tenantCheck = verifyTenantScope(caller, repair)
      if (!tenantCheck.allowed) {
        return res.status(403).json({ code: 'TENANT_MISMATCH', message: tenantCheck.message })
      }

      if (caller.isKarigar && !caller.isManager) {
        if (!repair.assignedKarigarId || repair.assignedKarigarId !== caller.karigarId) {
          return res.status(403).json({
            code: 'FORBIDDEN_ARTISAN',
            message: 'Access denied: You do not have permission to access repairs assigned to another artisan.',
          })
        }
      }

      res.json(repair)
    } catch (error) {
      res.status(500).json({ code: 'INTERNAL_ERROR', message: 'Failed to fetch repair', error: String(error) })
    }
  },

  async getCustomerPurchases(req: Request, res: Response) {
    try {
      const customerId = typeof req.params.customerId === 'string' ? req.params.customerId.trim() : ''
      if (!customerId) {
        return res.status(400).json({ code: 'INVALID_REQUEST', message: 'Customer ID is required' })
      }
      const caller = await getCallerContext(req, res)
      const purchases = await repairsRepository.getCustomerPurchases(customerId, {
        companyId: caller.companyId ?? null,
      })
      res.json(purchases)
    } catch (error) {
      res.status(500).json({ code: 'INTERNAL_ERROR', message: 'Failed to fetch customer purchase history', error: String(error) })
    }
  },

  async listActiveArtisans(req: Request, res: Response) {
    try {
      const caller = await getCallerContext(req, res)
      const branchId = typeof req.query?.branchId === 'string' ? req.query.branchId : caller.branchId
      if (!caller.isOrgAdmin && branchId && caller.branchId && branchId !== caller.branchId) {
        return res.status(403).json({ code: 'FORBIDDEN_BRANCH_ACCESS', message: 'You do not have access to this branch.' })
      }
      const search = typeof req.query?.search === 'string' ? req.query.search : undefined
      const scope = {
        companyId: caller.companyId,
        branchId,
        search,
      }
      const artisans = await repairsRepository.listArtisans(scope)
      res.json(artisans)
    } catch (error) {
      res.status(500).json({ code: 'INTERNAL_ERROR', message: 'Failed to fetch active artisans', error: String(error) })
    }
  },

  async createRepair(req: Request, res: Response) {
    try {
      const caller = await getCallerContext(req, res)
      if (caller.isKarigar && !caller.isManager) {
        return res.status(403).json({
          code: 'FORBIDDEN_ACTION',
          message: 'Artisans cannot create repair orders. Store manager or intake staff required.',
        })
      }

      const body = req.body || {}

      const customerId = typeof body.customerId === 'string' ? body.customerId.trim() : ''
      if (!customerId) {
        return res.status(400).json({
          code: 'CUSTOMER_REQUIRED',
          message: 'Customer is required. Please select a customer from the Customer Directory.',
          status: 400,
        })
      }

      const customer = await repairsRepository.validateCustomer(customerId, caller.companyId, caller.branchId)
      if (!customer) {
        return res.status(400).json({
          code: 'CUSTOMER_NOT_FOUND',
          message: 'Customer not found in Customer Directory. Please select or register a valid customer.',
          status: 400,
        })
      }

      const item = typeof body.item === 'string' ? body.item.trim() : ''
      if (!item) {
        return res.status(400).json({
          code: 'INVALID_REQUEST',
          message: 'Jewellery item description is required.',
          status: 400,
        })
      }

      const problem = typeof body.problem === 'string' ? body.problem.trim() : ''
      if (!problem) {
        return res.status(400).json({
          code: 'INVALID_REQUEST',
          message: 'Problem / defect description is required.',
          status: 400,
        })
      }

      const expectedDelivery = typeof body.expectedDelivery === 'string' ? body.expectedDelivery.trim() : ''
      if (!expectedDelivery) {
        return res.status(400).json({
          code: 'INVALID_REQUEST',
          message: 'Expected delivery date is required.',
          status: 400,
        })
      }

      const assignedKarigarId = typeof body.assignedKarigarId === 'string' ? body.assignedKarigarId.trim() : null
      if (assignedKarigarId) {
        const artisan = await repairsRepository.validateArtisan(assignedKarigarId, caller.companyId, caller.branchId)
        if (!artisan) {
          return res.status(400).json({
            code: 'INVALID_ARTISAN',
            message: 'The selected artisan is either inactive, suspended, or not eligible for this branch. Please select an active artisan.',
            status: 400,
          })
        }
      }

      const input: CreateRepairInput = {
        customerId: customer.id,
        item,
        category: typeof body.category === 'string' ? body.category.trim() : 'Other',
        metal: typeof body.metal === 'string' ? body.metal.trim() : 'Gold',
        purity: typeof body.purity === 'string' ? body.purity.trim() : '22K',
        weight: typeof body.weight === 'number' ? body.weight : parseFloat(body.weight) || 0,
        problem,
        photos: Array.isArray(body.photos) ? body.photos : [],
        expectedDelivery,
        assignedTo: typeof body.assignedTo === 'string' ? body.assignedTo.trim() : '',
        assignedKarigarId: assignedKarigarId || null,
        notes: typeof body.notes === 'string' ? body.notes.trim() : '',
        originalInvoiceRef: typeof body.originalInvoiceRef === 'string' ? body.originalInvoiceRef.trim() : null,
        originalPurchaseDate: typeof body.originalPurchaseDate === 'string' ? body.originalPurchaseDate.trim() : null,
        originalWeight: typeof body.originalWeight === 'number' ? body.originalWeight : (body.originalWeight ? parseFloat(body.originalWeight) : null),
        designRef: typeof body.designRef === 'string' ? body.designRef.trim() : null,
        salesInvoiceItemId: typeof body.salesInvoiceItemId === 'string' ? body.salesInvoiceItemId.trim() : null,
      }

      const created = await repairsRepository.createRepair(input, customer, {
        companyId: caller.companyId ?? null,
        branchId: caller.branchId ?? null,
      })

      res.status(201).json(created)
    } catch (error) {
      res.status(500).json({ code: 'INTERNAL_ERROR', message: 'Failed to create repair order', error: String(error) })
    }
  },

  async updateRepair(req: Request, res: Response) {
    try {
      const id = typeof req.params.id === 'string' ? req.params.id : undefined
      if (!id) {
        return res.status(404).json({ code: 'NOT_FOUND', message: 'Repair ID required' })
      }

      const caller = await getCallerContext(req, res)
      const existing = await repairsRepository.getRepairById(id)
      if (!existing) {
        return res.status(404).json({ code: 'NOT_FOUND', message: `Repair ${id} not found` })
      }

      const tenantCheck = verifyTenantScope(caller, existing)
      if (!tenantCheck.allowed) {
        return res.status(403).json({ code: 'TENANT_MISMATCH', message: tenantCheck.message })
      }

      const body = req.body || {}

      // Permission check on artisan assignment
      if (body.assignedKarigarId !== undefined || body.assignedTo !== undefined) {
        if (caller.isKarigar && !caller.isManager) {
          return res.status(403).json({
            code: 'FORBIDDEN_ASSIGNMENT',
            message: 'Access denied: Artisans cannot assign or reassign repair orders. Manager role required.',
          })
        }
      }

      if (body.assignedKarigarId !== undefined && body.assignedKarigarId !== null && body.assignedKarigarId !== '') {
        const artisan = await repairsRepository.validateArtisan(
          body.assignedKarigarId,
          existing.companyId || caller.companyId,
          existing.branchId || caller.branchId
        )
        if (!artisan) {
          return res.status(400).json({
            code: 'INVALID_ARTISAN',
            message: 'The selected artisan is either inactive, suspended, or not eligible for this branch.',
            status: 400,
          })
        }
      }

      // Permission check on quote status
      if (body.quoteStatus !== undefined && body.quoteStatus !== existing.quoteStatus) {
        if (caller.isKarigar && !caller.isManager) {
          return res.status(403).json({
            code: 'FORBIDDEN_QUOTATION',
            message: 'Access denied: Artisans cannot update repair quotation status. Manager role required.',
          })
        }
      }

      // Permission check on stage transition
      if (body.status && body.status !== existing.status) {
        const transition = verifyStageTransition(
          caller,
          existing.status,
          body.status as RepairStatus,
          existing,
          {
            quoteStatus: body.quoteStatus,
            qcPassed: body.qcPassed,
            deliveredWeight: body.deliveredWeight,
          }
        )
        if (!transition.allowed) {
          return res.status(transition.httpStatus).json({
            code: transition.code,
            message: transition.message,
            status: transition.httpStatus,
          })
        }
      }

      const input: UpdateRepairInput = {
        ...(body.status ? { status: body.status as RepairStatus } : {}),
        ...(body.quoteStatus ? { quoteStatus: body.quoteStatus } : {}),
        ...(typeof body.estimate === 'number' ? { estimate: body.estimate } : {}),
        ...(typeof body.actualCost === 'number' ? { actualCost: body.actualCost } : {}),
        ...(typeof body.metalCost === 'number' ? { metalCost: body.metalCost } : {}),
        ...(typeof body.labourCost === 'number' ? { labourCost: body.labourCost } : {}),
        ...(typeof body.stoneCost === 'number' ? { stoneCost: body.stoneCost } : {}),
        ...(typeof body.otherCost === 'number' ? { otherCost: body.otherCost } : {}),
        ...(typeof body.advancePaid === 'number' ? { advancePaid: body.advancePaid } : {}),
        ...(typeof body.deliveredWeight === 'number' ? { deliveredWeight: body.deliveredWeight } : {}),
        ...(typeof body.qcPassed === 'boolean' ? { qcPassed: body.qcPassed } : {}),
        ...(typeof body.assignedTo === 'string' ? { assignedTo: body.assignedTo } : {}),
        ...(body.assignedKarigarId !== undefined ? { assignedKarigarId: body.assignedKarigarId } : {}),
        ...(typeof body.notes === 'string' ? { notes: body.notes } : {}),
        ...(typeof body.deliveryNotes === 'string' ? { deliveryNotes: body.deliveryNotes } : {}),
        ...(typeof body.paymentMode === 'string' ? { paymentMode: body.paymentMode } : {}),
        ...(typeof body.deliveredTo === 'string' ? { deliveredTo: body.deliveredTo } : {}),
        ...(typeof body.deliveredDate === 'string' ? { deliveredDate: body.deliveredDate } : {}),
      }

      const updated = await repairsRepository.updateRepair(id, input)
      if (!updated) {
        return res.status(404).json({ code: 'NOT_FOUND', message: `Repair ${id} not found` })
      }

      res.json(updated)
    } catch (error) {
      res.status(500).json({ code: 'INTERNAL_ERROR', message: 'Failed to update repair order', error: String(error) })
    }
  },

  async listApprovedRepairs(req: Request, res: Response) {
    try {
      const caller = await getCallerContext(req, res)
      const scope = {
        companyId: caller.companyId ?? null,
        branchId: caller.branchId ?? null,
      }
      let repairs = await repairsRepository.listApprovedRepairs(scope)
      if (caller.isKarigar && !caller.isManager) {
        repairs = repairs.filter(r => r.assignedKarigarId === caller.karigarId)
      }
      res.json(repairs)
    } catch (error) {
      res.status(500).json({ code: 'INTERNAL_ERROR', message: 'Failed to fetch approved repairs', error: String(error) })
    }
  },

  async listRepairsByArtisan(req: Request, res: Response) {
    try {
      const karigarId = typeof req.params.karigarId === 'string' ? req.params.karigarId.trim() : ''
      if (!karigarId) {
        return res.status(400).json({ code: 'INVALID_REQUEST', message: 'Artisan ID is required' })
      }
      const caller = await getCallerContext(req, res)

      // Role check: an artisan cannot inspect another artisan's queue
      if (caller.isKarigar && !caller.isManager) {
        if (caller.karigarId && caller.karigarId !== karigarId) {
          return res.status(403).json({
            code: 'FORBIDDEN_ARTISAN',
            message: "Access denied: Artisans cannot view other artisans' repair queues.",
          })
        }
      }

      const scope = {
        companyId: caller.companyId ?? null,
        branchId: caller.branchId ?? null,
      }
      const repairs = await repairsRepository.listRepairsByArtisan(karigarId, scope)
      res.json(repairs)
    } catch (error) {
      res.status(500).json({ code: 'INTERNAL_ERROR', message: 'Failed to fetch repairs for artisan', error: String(error) })
    }
  },

  async assignArtisan(req: Request, res: Response) {
    try {
      const id = typeof req.params.id === 'string' ? req.params.id : undefined
      if (!id) {
        return res.status(404).json({ code: 'NOT_FOUND', message: 'Repair ID required' })
      }

      const caller = await getCallerContext(req, res)
      if (caller.isKarigar && !caller.isManager) {
        return res.status(403).json({
          code: 'FORBIDDEN_ASSIGNMENT',
          message: 'Access denied: Only managers can assign or reassign artisans.',
        })
      }

      const existing = await repairsRepository.getRepairById(id)
      if (!existing) {
        return res.status(404).json({ code: 'NOT_FOUND', message: `Repair ${id} not found` })
      }

      const tenantCheck = verifyTenantScope(caller, existing)
      if (!tenantCheck.allowed) {
        return res.status(403).json({ code: 'TENANT_MISMATCH', message: tenantCheck.message })
      }

      const body = req.body || {}
      const karigarId = typeof body.karigarId === 'string' ? body.karigarId.trim() : ''
      if (!karigarId) {
        return res.status(400).json({ code: 'INVALID_REQUEST', message: 'karigarId is required' })
      }

      const notes = typeof body.notes === 'string' ? body.notes.trim() : undefined
      const scope = {
        companyId: caller.companyId ?? null,
        branchId: caller.branchId ?? null,
      }

      const assigned = await repairsRepository.assignArtisan(id, karigarId, scope, notes)
      res.json(assigned)
    } catch (error: any) {
      const message = error?.message || 'Failed to assign artisan'
      if (
        message.includes('not found') ||
        message.includes('Access denied') ||
        message.includes('must be approved') ||
        message.includes('Rejected quotations') ||
        message.includes('Delivered repairs') ||
        message.includes('inactive') ||
        message.includes('not eligible')
      ) {
        return res.status(400).json({ code: 'ASSIGNMENT_ERROR', message })
      }
      res.status(500).json({ code: 'INTERNAL_ERROR', message, error: String(error) })
    }
  },

  async startRepair(req: Request, res: Response) {
    try {
      const id = typeof req.params.id === 'string' ? req.params.id : undefined
      if (!id) {
        return res.status(404).json({ code: 'NOT_FOUND', message: 'Repair ID required' })
      }

      const caller = await getCallerContext(req, res)
      const existing = await repairsRepository.getRepairById(id)
      if (!existing) {
        return res.status(404).json({ code: 'NOT_FOUND', message: `Repair ${id} not found` })
      }

      const tenantCheck = verifyTenantScope(caller, existing)
      if (!tenantCheck.allowed) {
        return res.status(403).json({ code: 'TENANT_MISMATCH', message: tenantCheck.message })
      }

      const transition = verifyStageTransition(caller, existing.status, 'IN_REPAIR', existing)
      if (!transition.allowed) {
        return res.status(transition.httpStatus).json({
          code: transition.code,
          message: transition.message,
        })
      }

      const scope = {
        companyId: caller.companyId ?? null,
        branchId: caller.branchId ?? null,
      }
      const updated = await repairsRepository.startRepair(id, scope)
      res.json(updated)
    } catch (error: any) {
      const message = error?.message || 'Failed to start repair'
      res.status(400).json({ code: 'START_REPAIR_ERROR', message })
    }
  },

  async submitQc(req: Request, res: Response) {
    try {
      const id = typeof req.params.id === 'string' ? req.params.id : undefined
      if (!id) {
        return res.status(404).json({ code: 'NOT_FOUND', message: 'Repair ID required' })
      }

      const caller = await getCallerContext(req, res)
      const existing = await repairsRepository.getRepairById(id)
      if (!existing) {
        return res.status(404).json({ code: 'NOT_FOUND', message: `Repair ${id} not found` })
      }

      const tenantCheck = verifyTenantScope(caller, existing)
      if (!tenantCheck.allowed) {
        return res.status(403).json({ code: 'TENANT_MISMATCH', message: tenantCheck.message })
      }

      const body = req.body || {}
      if (typeof body.passed !== 'boolean') {
        return res.status(400).json({ code: 'INVALID_REQUEST', message: 'passed (boolean) is required' })
      }

      const targetStatus: RepairStatus = body.passed ? 'READY' : 'IN_REPAIR'
      const transition = verifyStageTransition(caller, existing.status, targetStatus, existing, {
        qcPassed: body.passed,
        deliveredWeight: body.deliveredWeight,
      })
      if (!transition.allowed) {
        return res.status(transition.httpStatus).json({
          code: transition.code,
          message: transition.message,
        })
      }

      const scope = {
        companyId: caller.companyId ?? null,
        branchId: caller.branchId ?? null,
      }
      const updated = await repairsRepository.submitQc(
        id,
        {
          passed: body.passed,
          deliveredWeight: typeof body.deliveredWeight === 'number' ? body.deliveredWeight : (body.deliveredWeight ? parseFloat(body.deliveredWeight) : undefined),
          notes: typeof body.notes === 'string' ? body.notes.trim() : undefined,
          materialsAdded: Array.isArray(body.materialsAdded) ? body.materialsAdded : undefined,
          materialsRemoved: Array.isArray(body.materialsRemoved) ? body.materialsRemoved : undefined,
        },
        scope
      )
      res.json(updated)
    } catch (error: any) {
      const message = error?.message || 'Failed to submit QC'
      res.status(400).json({ code: 'QC_SUBMISSION_ERROR', message })
    }
  },

  async deliverRepair(req: Request, res: Response) {
    try {
      const id = typeof req.params.id === 'string' ? req.params.id : undefined
      if (!id) {
        return res.status(404).json({ code: 'NOT_FOUND', message: 'Repair ID required' })
      }

      const caller = await getCallerContext(req, res)
      if (caller.isKarigar && !caller.isManager) {
        return res.status(403).json({
          code: 'FORBIDDEN_TRANSITION',
          message: 'Artisans cannot deliver repairs to customers. Store manager or delivery staff required.',
        })
      }

      const existing = await repairsRepository.getRepairById(id)
      if (!existing) {
        return res.status(404).json({ code: 'NOT_FOUND', message: `Repair ${id} not found` })
      }

      const tenantCheck = verifyTenantScope(caller, existing)
      if (!tenantCheck.allowed) {
        return res.status(403).json({ code: 'TENANT_MISMATCH', message: tenantCheck.message })
      }

      const transition = verifyStageTransition(caller, existing.status, 'DELIVERED', existing)
      if (!transition.allowed) {
        return res.status(transition.httpStatus).json({
          code: transition.code,
          message: transition.message,
        })
      }

      const body = req.body || {}
      const splitPayments = Array.isArray(body.splitPayments)
        ? body.splitPayments.map((p: any) => ({
            paymentMode: String(p.paymentMode || 'CASH').toUpperCase() as any,
            amount: typeof p.amount === 'number' ? p.amount : (p.amount ? parseFloat(p.amount) : 0),
            referenceNo: typeof p.referenceNo === 'string' ? p.referenceNo.trim() : undefined,
            notes: typeof p.notes === 'string' ? p.notes.trim() : undefined,
          }))
        : undefined

      const scope = {
        companyId: caller.companyId ?? null,
        branchId: caller.branchId ?? null,
      }
      const updated = await repairsRepository.deliverRepair(
        id,
        {
          paymentMode: typeof body.paymentMode === 'string' ? body.paymentMode.trim() : undefined,
          deliveredTo: typeof body.deliveredTo === 'string' ? body.deliveredTo.trim() : undefined,
          deliveryNotes: typeof body.deliveryNotes === 'string' ? body.deliveryNotes.trim() : undefined,
          amountPaid: typeof body.amountPaid === 'number' ? body.amountPaid : (body.amountPaid ? parseFloat(body.amountPaid) : undefined),
          referenceNo: typeof body.referenceNo === 'string' ? body.referenceNo.trim() : undefined,
          splitPayments,
          deliveredWeight: typeof body.deliveredWeight === 'number' ? body.deliveredWeight : (body.deliveredWeight ? parseFloat(body.deliveredWeight) : undefined),
        },
        scope
      )
      res.json(updated)
    } catch (error: any) {
      const message = error?.message || 'Failed to deliver repair'
      res.status(400).json({ code: 'DELIVERY_ERROR', message })
    }
  },
}
