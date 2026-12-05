import { Router } from 'express'
import { settingsController } from './settings.controller'
import { requireAuth } from '../middleware/require-auth'
import { requirePermission } from '../middleware/authorization'
import { StandardPermissions } from '../common/constants/permissions'
import { validateRequest } from '../common/middleware/validate'
import {
  updateOrganizationProfileSchema,
  updateGoldRatesSchema,
  updateGstTaxSettingsSchema,
  updateInvoiceSettingsSchema,
  updateBarcodeSettingsSchema,
  updateNotificationSettingsSchema,
  updateApprovalPolicySchema,
} from './settings.validator'

export const settingsRoutes = Router()

settingsRoutes.use(requireAuth)

// Organization Profile
settingsRoutes.get('/organization', requirePermission(StandardPermissions.SETTINGS_VIEW), settingsController.getOrganizationProfile)
settingsRoutes.put('/organization', requirePermission(StandardPermissions.SETTINGS_UPDATE), validateRequest(updateOrganizationProfileSchema), settingsController.updateOrganizationProfile)

// System & Feature Settings
settingsRoutes.get('/', requirePermission(StandardPermissions.SETTINGS_VIEW), settingsController.getSettings)
settingsRoutes.get('/tax-rates', requirePermission([StandardPermissions.SETTINGS_VIEW, StandardPermissions.PURCHASES_VIEW, StandardPermissions.PURCHASES_CREATE]), settingsController.getTaxRates)
settingsRoutes.put('/gold-rates', requirePermission(StandardPermissions.SETTINGS_UPDATE), validateRequest(updateGoldRatesSchema), settingsController.updateGoldRates)
settingsRoutes.put('/tax-rates', requirePermission(StandardPermissions.SETTINGS_UPDATE), validateRequest(updateGstTaxSettingsSchema), settingsController.updateTaxRates)
settingsRoutes.put('/invoice', requirePermission(StandardPermissions.SETTINGS_UPDATE), validateRequest(updateInvoiceSettingsSchema), settingsController.updateInvoiceSettings)
settingsRoutes.put('/barcode', requirePermission(StandardPermissions.SETTINGS_UPDATE), validateRequest(updateBarcodeSettingsSchema), settingsController.updateBarcodeSettings)
settingsRoutes.put('/notifications', requirePermission(StandardPermissions.SETTINGS_UPDATE), validateRequest(updateNotificationSettingsSchema), settingsController.updateNotificationSettings)
settingsRoutes.get('/approval-policy', requirePermission([StandardPermissions.SETTINGS_VIEW, StandardPermissions.APPROVALS_VIEW, StandardPermissions.APPROVALS_APPROVE, StandardPermissions.METALS_VIEW, StandardPermissions.METALS_APPROVE]), settingsController.getApprovalPolicy)
settingsRoutes.put('/approval-policy', requirePermission(StandardPermissions.SETTINGS_UPDATE), validateRequest(updateApprovalPolicySchema), settingsController.updateApprovalPolicy)
