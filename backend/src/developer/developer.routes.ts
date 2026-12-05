import { Router } from 'express'
import { developerController } from './developer.controller'
import { requireAuth } from '../middleware/require-auth'
import { requirePermission } from '../middleware/authorization'
import { StandardPermissions } from '../common/constants/permissions'

export const developerRoutes = Router()

developerRoutes.use(requireAuth)

// API Keys
developerRoutes.get('/keys', requirePermission(StandardPermissions.SETTINGS_VIEW), developerController.listApiKeys)
developerRoutes.post('/keys', requirePermission(StandardPermissions.SETTINGS_UPDATE), developerController.createApiKey)
developerRoutes.delete('/keys/:id', requirePermission(StandardPermissions.SETTINGS_UPDATE), developerController.revokeApiKey)
developerRoutes.post('/keys/:id/regenerate', requirePermission(StandardPermissions.SETTINGS_UPDATE), developerController.regenerateApiKey)
developerRoutes.delete('/keys/:id/permanent', requirePermission(StandardPermissions.SETTINGS_UPDATE), developerController.deleteApiKey)

// Webhooks
developerRoutes.get('/webhooks', requirePermission(StandardPermissions.SETTINGS_VIEW), developerController.listWebhooks)
developerRoutes.post('/webhooks', requirePermission(StandardPermissions.SETTINGS_UPDATE), developerController.createWebhook)
developerRoutes.put('/webhooks/:id', requirePermission(StandardPermissions.SETTINGS_UPDATE), developerController.updateWebhook)
developerRoutes.delete('/webhooks/:id', requirePermission(StandardPermissions.SETTINGS_UPDATE), developerController.deleteWebhook)
developerRoutes.post('/webhooks/:id/test', requirePermission(StandardPermissions.SETTINGS_UPDATE), developerController.testWebhook)
developerRoutes.get('/webhooks/deliveries', requirePermission(StandardPermissions.SETTINGS_VIEW), developerController.listDeliveryLogs)
developerRoutes.delete('/webhooks/deliveries', requirePermission(StandardPermissions.SETTINGS_UPDATE), developerController.clearDeliveryLogs)

// System Health & Diagnostics
developerRoutes.get('/health', requirePermission(StandardPermissions.SETTINGS_VIEW), developerController.getSystemHealth)
developerRoutes.post('/health/ping-db', requirePermission(StandardPermissions.SETTINGS_VIEW), developerController.pingDatabase)

// Environment Config
developerRoutes.get('/env', requirePermission(StandardPermissions.SETTINGS_VIEW), developerController.getEnvironmentConfig)
