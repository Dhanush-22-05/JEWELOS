import { Router } from 'express'
import { suppliersController } from './suppliers.controller'
import { requireAuth } from '../middleware/require-auth'
import { requirePermission } from '../middleware/authorization'
import { StandardPermissions } from '../common/constants/permissions'
import { validateRequest } from '../common/middleware/validate'
import { createSupplierSchema, updateSupplierSchema, createVendorRateContractSchema, updateVendorRateContractSchema } from './suppliers.validator'

export const suppliersRoutes = Router()

suppliersRoutes.use(requireAuth)

// ─── Supplier Ledger ────────────────────────────────────────────────────────
suppliersRoutes.get('/ledger/summary', requirePermission(StandardPermissions.PURCHASES_VIEW), suppliersController.getLedgerSummary)
suppliersRoutes.get('/ledger', requirePermission(StandardPermissions.PURCHASES_VIEW), suppliersController.getLedger)

// ─── Vendor Rate Contracts ──────────────────────────────────────────────────
suppliersRoutes.get('/contracts', requirePermission(StandardPermissions.PURCHASES_VIEW), suppliersController.listContracts)
suppliersRoutes.post('/contracts', requirePermission(StandardPermissions.PURCHASES_CREATE), validateRequest(createVendorRateContractSchema), suppliersController.createContract)
suppliersRoutes.get('/contracts/:id', requirePermission(StandardPermissions.PURCHASES_VIEW), suppliersController.getContractById)
suppliersRoutes.put('/contracts/:id', requirePermission(StandardPermissions.PURCHASES_UPDATE), validateRequest(updateVendorRateContractSchema), suppliersController.updateContract)
suppliersRoutes.patch('/contracts/:id/toggle-status', requirePermission(StandardPermissions.PURCHASES_UPDATE), suppliersController.toggleContractStatus)

// ─── Suppliers Master ───────────────────────────────────────────────────────
suppliersRoutes.get('/', requirePermission(StandardPermissions.PURCHASES_VIEW), suppliersController.list)
suppliersRoutes.post('/', requirePermission(StandardPermissions.PURCHASES_CREATE), validateRequest(createSupplierSchema), suppliersController.create)
suppliersRoutes.get('/:id', requirePermission(StandardPermissions.PURCHASES_VIEW), suppliersController.getById)
suppliersRoutes.get('/:id/ledger', requirePermission(StandardPermissions.PURCHASES_VIEW), suppliersController.getLedger)
suppliersRoutes.put('/:id', requirePermission(StandardPermissions.PURCHASES_UPDATE), validateRequest(updateSupplierSchema), suppliersController.update)
suppliersRoutes.patch('/:id/toggle-status', requirePermission(StandardPermissions.PURCHASES_UPDATE), suppliersController.toggleStatus)

