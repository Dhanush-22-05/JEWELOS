import { Router } from 'express'
import { departmentsController } from './departments.controller'
import { requireAuth } from '../middleware/require-auth'
import { requirePermission } from '../middleware/authorization'
import { StandardPermissions } from '../common/constants/permissions'
import { validateRequest } from '../common/middleware/validate'
import { createDepartmentSchema, updateDepartmentSchema, deleteDepartmentSchema } from './departments.validator'

export const departmentsRoutes = Router()

departmentsRoutes.use(requireAuth)

departmentsRoutes.get('/', requirePermission(StandardPermissions.USERS_VIEW), departmentsController.list)
departmentsRoutes.post('/', requirePermission(StandardPermissions.USERS_CREATE), validateRequest(createDepartmentSchema), departmentsController.create)
departmentsRoutes.get('/:id', requirePermission(StandardPermissions.USERS_VIEW), departmentsController.getById)
departmentsRoutes.put('/:id', requirePermission(StandardPermissions.USERS_UPDATE), validateRequest(updateDepartmentSchema), departmentsController.update)
departmentsRoutes.delete('/:id', requirePermission(StandardPermissions.USERS_DELETE), validateRequest(deleteDepartmentSchema), departmentsController.delete)

