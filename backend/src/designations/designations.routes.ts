import { Router } from 'express'
import { designationsController } from './designations.controller'
import { requireAuth } from '../middleware/require-auth'
import { requirePermission } from '../middleware/authorization'
import { StandardPermissions } from '../common/constants/permissions'
import { validateRequest } from '../common/middleware/validate'
import { createDesignationSchema, updateDesignationSchema, deleteDesignationSchema } from './designations.validator'

export const designationsRoutes = Router()

designationsRoutes.use(requireAuth)

designationsRoutes.get('/', requirePermission(StandardPermissions.USERS_VIEW), designationsController.list)
designationsRoutes.post('/', requirePermission(StandardPermissions.USERS_CREATE), validateRequest(createDesignationSchema), designationsController.create)
designationsRoutes.get('/:id', requirePermission(StandardPermissions.USERS_VIEW), designationsController.getById)
designationsRoutes.put('/:id', requirePermission(StandardPermissions.USERS_UPDATE), validateRequest(updateDesignationSchema), designationsController.update)
designationsRoutes.delete('/:id', requirePermission(StandardPermissions.USERS_DELETE), validateRequest(deleteDesignationSchema), designationsController.delete)

