import { Router } from 'express'
import { requireAuth } from '../middleware/require-auth'
import { requirePermission } from '../middleware/authorization'
import { StandardPermissions } from '../common/constants/permissions'
import { marketingController } from './marketing.controller'

export const marketingRoutes = Router()

// All marketing endpoints require user authentication
marketingRoutes.use(requireAuth)

// Loyalty program configuration
marketingRoutes.get(
  '/loyalty/config',
  requirePermission([StandardPermissions.CAMPAIGNS_READ, StandardPermissions.MARKETING_READ]),
  (req, res, next) => marketingController.getLoyaltyConfig(req, res, next)
)

marketingRoutes.put(
  '/loyalty/config',
  requirePermission([StandardPermissions.CAMPAIGNS_CREATE, StandardPermissions.MARKETING_MANAGE]),
  (req, res, next) => marketingController.updateLoyaltyConfig(req, res, next)
)

// Loyalty summary & metrics
marketingRoutes.get(
  '/loyalty/summary',
  requirePermission([StandardPermissions.CAMPAIGNS_READ, StandardPermissions.MARKETING_READ]),
  (req, res, next) => marketingController.getLoyaltySummary(req, res, next)
)

// Loyalty members directory
marketingRoutes.get(
  '/loyalty/members',
  requirePermission([StandardPermissions.CAMPAIGNS_READ, StandardPermissions.MARKETING_READ]),
  (req, res, next) => marketingController.getLoyaltyMembers(req, res, next)
)

// Loyalty transactions ledger
marketingRoutes.get(
  '/loyalty/transactions',
  requirePermission([StandardPermissions.CAMPAIGNS_READ, StandardPermissions.MARKETING_READ]),
  (req, res, next) => marketingController.getLoyaltyTransactions(req, res, next)
)

// Manual points adjustment (credit/debit)
marketingRoutes.post(
  '/loyalty/adjust',
  requirePermission([StandardPermissions.CAMPAIGNS_CREATE, StandardPermissions.MARKETING_MANAGE]),
  (req, res, next) => marketingController.adjustCustomerPoints(req, res, next)
)

// Communication templates (WhatsApp, SMS, Email)
marketingRoutes.get(
  '/templates',
  requirePermission([StandardPermissions.CAMPAIGNS_READ, StandardPermissions.MARKETING_READ]),
  (req, res, next) => marketingController.getTemplates(req, res, next)
)

marketingRoutes.post(
  '/templates',
  requirePermission([StandardPermissions.CAMPAIGNS_CREATE, StandardPermissions.MARKETING_MANAGE]),
  (req, res, next) => marketingController.createTemplate(req, res, next)
)

marketingRoutes.put(
  '/templates/:id',
  requirePermission([StandardPermissions.CAMPAIGNS_CREATE, StandardPermissions.MARKETING_MANAGE]),
  (req, res, next) => marketingController.updateTemplate(req, res, next)
)

marketingRoutes.delete(
  '/templates/:id',
  requirePermission([StandardPermissions.CAMPAIGNS_CREATE, StandardPermissions.MARKETING_MANAGE]),
  (req, res, next) => marketingController.deleteTemplate(req, res, next)
)

// WhatsApp / SMS / Email Provider status
marketingRoutes.get(
  '/providers/status',
  requirePermission([StandardPermissions.CAMPAIGNS_READ, StandardPermissions.MARKETING_READ]),
  (req, res) => marketingController.getProviderStatus(req, res)
)

// Instant / Scheduled Alert & Broadcast
marketingRoutes.post(
  '/alerts/send',
  requirePermission([StandardPermissions.CAMPAIGNS_SEND, StandardPermissions.MARKETING_MANAGE]),
  (req, res, next) => marketingController.broadcastAlert(req, res, next)
)
