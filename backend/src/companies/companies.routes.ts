import { Router } from 'express'
import { companiesController } from './companies.controller'
import { requireAuth } from '../middleware/require-auth'
import { requirePermission } from '../middleware/authorization'
import { StandardPermissions } from '../common/constants/permissions'
import { validateRequest } from '../common/middleware/validate'
import {
  createCompanySchema,
  updateCompanySchema,
  createBranchSchema,
  updateBranchSchema,
} from './companies.validator'

export const companiesRoutes = Router()

companiesRoutes.use(requireAuth)

// Company endpoints
companiesRoutes.get('/', requirePermission(StandardPermissions.COMPANIES_VIEW), companiesController.listCompanies)
companiesRoutes.post('/', requirePermission(StandardPermissions.COMPANIES_UPDATE), validateRequest(createCompanySchema), companiesController.createCompany)
companiesRoutes.get('/:id', requirePermission(StandardPermissions.COMPANIES_VIEW), companiesController.getCompany)
companiesRoutes.put('/:id', requirePermission(StandardPermissions.COMPANIES_UPDATE), validateRequest(updateCompanySchema), companiesController.updateCompany)

// Branch endpoints
companiesRoutes.get('/:companyId/branches', requirePermission(StandardPermissions.BRANCHES_VIEW), companiesController.listBranches)
companiesRoutes.post('/:companyId/branches', requirePermission(StandardPermissions.BRANCHES_CREATE), validateRequest(createBranchSchema), companiesController.createBranch)
companiesRoutes.get('/:companyId/branches/:branchId', requirePermission(StandardPermissions.BRANCHES_VIEW), companiesController.getBranch)
companiesRoutes.put('/:companyId/branches/:branchId', requirePermission(StandardPermissions.BRANCHES_UPDATE), validateRequest(updateBranchSchema), companiesController.updateBranch)

