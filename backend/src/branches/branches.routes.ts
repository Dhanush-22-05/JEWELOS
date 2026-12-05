import { Router } from 'express'
import { branchesController } from './branches.controller'
import { requireAuth } from '../middleware/require-auth'
import { requirePermission } from '../middleware/authorization'
import { validateRequest } from '../common/middleware/validate'
import { StandardPermissions } from '../common/constants/permissions'
import {
  createBranchSchema,
  updateBranchSchema,
  branchParamsSchema,
  branchQuerySchema,
  updateBranchStatusSchema,
} from './branches.validator'
import {
  addBranchUserSchema,
  updateBranchUserRoleSchema,
  branchUserParamsSchema,
  branchUsersQuerySchema,
  hireBranchLeaderSchema,
  branchLeaderParamsSchema,
  verifyBranchLeaderDocumentSchema,
  reviewBranchLeaderSchema,
} from './branch-users.validator'

export const branchesRoutes = Router()

branchesRoutes.use(requireAuth)

// Authorized Branches for current user (accessible to all authenticated users)
branchesRoutes.get(
  '/authorized',
  branchesController.getAuthorizedBranches,
)

// Transfer destination branches eligible for current user (accessible to authenticated users with transfer permissions)
branchesRoutes.get(
  '/transfer-destinations',
  branchesController.getTransferDestinations,
)

// Switch active branch context (validates user authorization and audits the switch)
branchesRoutes.post(
  '/switch',
  branchesController.switchBranch,
)

// Branch KPI stats
branchesRoutes.get(
  '/stats',
  requirePermission(StandardPermissions.BRANCHES_VIEW),
  branchesController.stats,
)

// List & Search Branches
branchesRoutes.get(
  '/',
  requirePermission(StandardPermissions.BRANCHES_VIEW),
  validateRequest(branchQuerySchema),
  branchesController.list,
)

// Single Branch detail
branchesRoutes.get(
  '/:id',
  requirePermission(StandardPermissions.BRANCHES_VIEW),
  validateRequest(branchParamsSchema),
  branchesController.getById,
)

// Create Branch
branchesRoutes.post(
  '/',
  requirePermission(StandardPermissions.BRANCHES_CREATE),
  validateRequest(createBranchSchema),
  branchesController.create,
)

// Update Branch
branchesRoutes.put(
  '/:id',
  requirePermission(StandardPermissions.BRANCHES_UPDATE),
  validateRequest(updateBranchSchema),
  branchesController.update,
)

// Toggle Branch Status (Active / Inactive)
branchesRoutes.patch(
  '/:id/status',
  requirePermission(StandardPermissions.BRANCHES_UPDATE),
  validateRequest(updateBranchStatusSchema),
  branchesController.toggleStatus,
)

// ─────────────────────────────────────────────────────────────────────────────
// Branch Users Sub-Resources
// ─────────────────────────────────────────────────────────────────────────────

// List Branch Users
branchesRoutes.get(
  '/:id/users',
  requirePermission(StandardPermissions.BRANCHES_VIEW),
  validateRequest(branchUsersQuerySchema),
  branchesController.listUsers,
)

// Add / Invite User to Branch
branchesRoutes.post(
  '/:id/users',
  requirePermission(StandardPermissions.USERS_CREATE),
  validateRequest(addBranchUserSchema),
  branchesController.addUser,
)

// Update Branch User Role
branchesRoutes.put(
  '/:id/users/:userId/role',
  requirePermission(StandardPermissions.USERS_UPDATE),
  validateRequest(updateBranchUserRoleSchema),
  branchesController.updateUserRole,
)

// Revoke Branch User Access
branchesRoutes.delete(
  '/:id/users/:userId',
  requirePermission(StandardPermissions.USERS_DELETE),
  validateRequest(branchUserParamsSchema),
  branchesController.revokeUser,
)

// Resend Password Setup / Invite Token
branchesRoutes.post(
  '/:id/users/:userId/resend-invite',
  requirePermission(StandardPermissions.USERS_CREATE),
  validateRequest(branchUserParamsSchema),
  branchesController.resendInvite,
)

// ─────────────────────────────────────────────────────────────────────────────
// Branch Leader (Administrator & Manager) Hiring Pipeline Sub-Routes
// ─────────────────────────────────────────────────────────────────────────────

// List Branch Leader Onboarding Applications
branchesRoutes.get(
  '/:id/hiring',
  requirePermission(StandardPermissions.BRANCHES_VIEW),
  branchesController.listBranchHiring,
)

// Hire / Invite Branch Leader (Administrator or Manager)
branchesRoutes.post(
  '/:id/hiring/invite',
  requirePermission(StandardPermissions.USERS_CREATE),
  validateRequest(hireBranchLeaderSchema),
  branchesController.hireBranchLeader,
)

// Resend Branch Leader Invitation
branchesRoutes.post(
  '/:id/hiring/:onboardingId/resend',
  requirePermission(StandardPermissions.USERS_CREATE),
  validateRequest(branchLeaderParamsSchema),
  branchesController.resendBranchLeaderInvite,
)

// Get Branch Leader Onboarding Details & Documents (Reviewer View)
branchesRoutes.get(
  '/:id/hiring/:onboardingId',
  requirePermission(StandardPermissions.BRANCHES_VIEW),
  validateRequest(branchLeaderParamsSchema),
  branchesController.getBranchLeaderOnboarding,
)

// Verify or Reject Individual Document
branchesRoutes.post(
  '/:id/hiring/:onboardingId/documents/:docId/verify',
  requirePermission(StandardPermissions.USERS_UPDATE),
  validateRequest(verifyBranchLeaderDocumentSchema),
  branchesController.verifyBranchLeaderDocument,
)

// Review Decision (Approve / Reject / Correction Requested)
branchesRoutes.post(
  '/:id/hiring/:onboardingId/review',
  requirePermission(StandardPermissions.USERS_UPDATE),
  validateRequest(reviewBranchLeaderSchema),
  branchesController.reviewBranchLeader,
)

// Finalize Hire & Activate User Account with Scoped Role
branchesRoutes.post(
  '/:id/hiring/:onboardingId/hire',
  requirePermission(StandardPermissions.USERS_UPDATE),
  validateRequest(branchLeaderParamsSchema),
  branchesController.hireAndActivateBranchLeader,
)
