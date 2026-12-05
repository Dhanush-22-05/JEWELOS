import { Router } from 'express'
import { crmLeadsController } from './crm-leads.controller'
import { requireAuth } from '../middleware/require-auth'
import { requirePermission } from '../middleware/authorization'
import { StandardPermissions } from '../common/constants/permissions'

export const crmLeadsRoutes = Router()

// All CRM Leads endpoints require authentication
crmLeadsRoutes.use(requireAuth)

// KPI Metrics & Aggregations
crmLeadsRoutes.get('/metrics', requirePermission(StandardPermissions.CUSTOMERS_VIEW), crmLeadsController.getMetrics)

// List & Search Leads
crmLeadsRoutes.get('/', requirePermission(StandardPermissions.CUSTOMERS_VIEW), crmLeadsController.listLeads)

// Get single lead by ID
crmLeadsRoutes.get('/:id', requirePermission(StandardPermissions.CUSTOMERS_VIEW), crmLeadsController.getLead)

// Create new sales lead
crmLeadsRoutes.post('/', requirePermission(StandardPermissions.CUSTOMERS_CREATE), crmLeadsController.createLead)

// Update lead fields / stage
crmLeadsRoutes.patch('/:id', requirePermission(StandardPermissions.CUSTOMERS_UPDATE), crmLeadsController.updateLead)

// Convert lead to sale (Requires genuine sales invoice)
crmLeadsRoutes.post('/:id/convert', requirePermission(StandardPermissions.CUSTOMERS_UPDATE), crmLeadsController.convertLead)

// Log interaction / follow-up
crmLeadsRoutes.post('/:id/interactions', requirePermission(StandardPermissions.CUSTOMERS_UPDATE), crmLeadsController.addInteraction)

// Delete / Archive lead
crmLeadsRoutes.delete('/:id', requirePermission(StandardPermissions.CUSTOMERS_DELETE), crmLeadsController.deleteLead)
