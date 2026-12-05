import { Router } from 'express'
import { employeesController } from './employees.controller'
import { requireAuth } from '../middleware/require-auth'
import { requirePermission } from '../middleware/authorization'
import { StandardPermissions } from '../common/constants/permissions'
import { validateRequest } from '../common/middleware/validate'
import { createEmployeeSchema, updateEmployeeSchema } from './employees.validator'

export const employeesRoutes = Router()

employeesRoutes.use(requireAuth)

employeesRoutes.get('/', requirePermission(StandardPermissions.USERS_VIEW), employeesController.list)
employeesRoutes.post('/', requirePermission(StandardPermissions.USERS_CREATE), validateRequest(createEmployeeSchema), employeesController.create)
employeesRoutes.get('/:id', requirePermission(StandardPermissions.USERS_VIEW), employeesController.getById)
employeesRoutes.put('/:id', requirePermission(StandardPermissions.USERS_UPDATE), validateRequest(updateEmployeeSchema), employeesController.update)
employeesRoutes.patch('/:id/toggle-status', requirePermission(StandardPermissions.USERS_UPDATE), employeesController.toggleStatus)

