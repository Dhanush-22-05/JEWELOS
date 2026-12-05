import { Router } from 'express'
import { materialsController } from './materials.controller'
import { requireAuth } from '../middleware/require-auth'
import { requirePermission } from '../middleware/authorization'
import { StandardPermissions } from '../common/constants/permissions'
import { validateRequest } from '../common/middleware/validate'
import {
  createPuritySchema,
  createDiamondSchema,
  createGemstoneSchema,
  createUomSchema,
} from './materials.validator'

export const materialsRoutes = Router()

materialsRoutes.use(requireAuth)

// ─── Metal Purities ────────────────────────────────────────────────────────
materialsRoutes.get('/purities', requirePermission(StandardPermissions.GOLD_VIEW), materialsController.listPurities)
materialsRoutes.post('/purities', requirePermission(StandardPermissions.SETTINGS_UPDATE), validateRequest(createPuritySchema), materialsController.createPurity)

// ─── Diamonds ──────────────────────────────────────────────────────────────
materialsRoutes.get('/diamonds', requirePermission(StandardPermissions.DIAMONDS_VIEW), materialsController.listDiamonds)
materialsRoutes.post('/diamonds', requirePermission(StandardPermissions.DIAMONDS_CREATE), validateRequest(createDiamondSchema), materialsController.createDiamond)
materialsRoutes.get('/diamonds/:id', requirePermission(StandardPermissions.DIAMONDS_VIEW), materialsController.getDiamondById)

// ─── Gemstones ─────────────────────────────────────────────────────────────
materialsRoutes.get('/gemstones', requirePermission(StandardPermissions.INVENTORY_VIEW), materialsController.listGemstones)
materialsRoutes.post('/gemstones', requirePermission(StandardPermissions.SETTINGS_UPDATE), validateRequest(createGemstoneSchema), materialsController.createGemstone)

// ─── UOM ───────────────────────────────────────────────────────────────────
materialsRoutes.get('/uom', requirePermission(StandardPermissions.SETTINGS_VIEW), materialsController.listUoms)
materialsRoutes.post('/uom', requirePermission(StandardPermissions.SETTINGS_UPDATE), validateRequest(createUomSchema), materialsController.createUom)

