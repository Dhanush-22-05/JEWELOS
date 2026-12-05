import { Router, type Request, type Response, type NextFunction } from 'express'
import { requireAuth } from '../middleware/require-auth'
import {
  isOrganizationAdmin,
  isUserAuthorizedForBranch,
  type AuthenticatedUser,
} from '../middleware/authorization'
import { createSuccessResponse } from '../common/types/api-response'
import { ForbiddenError } from '../common/errors/app-error'
import { notificationsRepository } from './notifications.repository'

function getUserScope(req: Request, res: Response): {
  user: AuthenticatedUser
  companyId: string
  allowedBranchIds: string[] | null
} {
  const user = res.locals.authenticatedUser as AuthenticatedUser | undefined
  if (!user) throw new ForbiddenError('Authentication required.')

  const userCompanyIds = Array.from(new Set(user.grants.map((g) => g.companyId).filter(Boolean)))
  const requestedCompanyId =
    (typeof req.query.companyId === 'string' && req.query.companyId.trim()) ||
    (typeof req.headers['x-company-id'] === 'string' && req.headers['x-company-id'].trim()) ||
    undefined

  if (requestedCompanyId && !userCompanyIds.includes(requestedCompanyId)) {
    throw new ForbiddenError('You do not have access to notifications in this company.')
  }

  const companyId = requestedCompanyId || userCompanyIds[0] || ''
  if (!companyId) {
    throw new ForbiddenError('No authorized company scope found.')
  }

  if (isOrganizationAdmin(user)) {
    return { user, companyId, allowedBranchIds: null }
  }

  const branchIds = Array.from(
    new Set(
      user.grants
        .filter((g) => g.companyId === companyId && g.branchId)
        .map((g) => g.branchId as string)
    )
  )

  const requestedBranchId =
    typeof req.query.branchId === 'string' && req.query.branchId.trim() ? req.query.branchId.trim() : undefined
  if (requestedBranchId && !isUserAuthorizedForBranch(user, requestedBranchId)) {
    throw new ForbiddenError('You do not have permission to access notifications for this branch.')
  }

  return {
    user,
    companyId,
    allowedBranchIds: requestedBranchId ? [requestedBranchId] : branchIds,
  }
}

export const notificationsRoutes = Router()

notificationsRoutes.use(requireAuth)

notificationsRoutes.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { user, companyId, allowedBranchIds } = getUserScope(req, res)
    const unreadOnly = req.query.unreadOnly === 'true'
    const type = typeof req.query.type === 'string' && req.query.type.trim() ? req.query.type.trim() : undefined
    const limit = typeof req.query.limit === 'string' ? parseInt(req.query.limit, 10) : 50

    const result = await notificationsRepository.listForUser({
      companyId,
      userId: user.id,
      allowedBranchIds,
      unreadOnly,
      ...(type ? { type } : {}),
      ...(Number.isFinite(limit) ? { limit } : {}),
    })

    res.json({
      ...createSuccessResponse(result.items, 'Notifications retrieved successfully.'),
      meta: {
        unreadCount: result.unreadCount,
        total: result.items.length,
      },
    })
  } catch (err) {
    next(err)
  }
})

notificationsRoutes.get('/unread-count', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { user, companyId, allowedBranchIds } = getUserScope(req, res)
    const result = await notificationsRepository.listForUser({
      companyId,
      userId: user.id,
      allowedBranchIds,
      unreadOnly: true,
      limit: 1,
    })
    res.json(createSuccessResponse({ unread: result.unreadCount }))
  } catch (err) {
    next(err)
  }
})

notificationsRoutes.patch('/:id/read', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { user, companyId } = getUserScope(req, res)
    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id
    const updated = await notificationsRepository.markAsRead(id || '', companyId, user.id)
    res.json(createSuccessResponse(updated, 'Notification marked as read.'))
  } catch (err) {
    next(err)
  }
})

notificationsRoutes.post('/mark-all-read', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { user, companyId, allowedBranchIds } = getUserScope(req, res)
    const result = await notificationsRepository.markAllAsRead(companyId, user.id, allowedBranchIds)
    res.json(createSuccessResponse({ updatedCount: result.count }, 'All notifications marked as read.'))
  } catch (err) {
    next(err)
  }
})

notificationsRoutes.delete('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { user, companyId } = getUserScope(req, res)
    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id
    const result = await notificationsRepository.deleteById(id || '', companyId, user.id)
    res.json(createSuccessResponse(result, 'Notification deleted.'))
  } catch (err) {
    next(err)
  }
})
