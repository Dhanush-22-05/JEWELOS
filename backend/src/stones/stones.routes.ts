import { Router } from 'express'
import { requireAuth } from '../middleware/require-auth'
import { requirePermission } from '../middleware/authorization'
import { StandardPermissions } from '../common/constants/permissions'
import * as ctrl from './stones.controller'

const router = Router()
router.use(['/diamonds', '/gemstones', '/stones'], requireAuth)

// Ready-Made Diamond Jewellery (Finished Goods Stock Entry & Inventory)
router.post('/diamonds/ready-made', requirePermission([StandardPermissions.DIAMONDS_CREATE, StandardPermissions.INVENTORY_CREATE]), ctrl.createReadyMadeJewellery)
router.get('/diamonds/ready-made', requirePermission([StandardPermissions.DIAMONDS_VIEW, StandardPermissions.INVENTORY_VIEW]), ctrl.listReadyMadeJewellery)
router.post('/stones/ready-made-jewellery', requirePermission([StandardPermissions.DIAMONDS_CREATE, StandardPermissions.INVENTORY_CREATE]), ctrl.createReadyMadeJewellery)
router.get('/stones/ready-made-jewellery', requirePermission([StandardPermissions.DIAMONDS_VIEW, StandardPermissions.INVENTORY_VIEW]), ctrl.listReadyMadeJewellery)

// Diamonds
router.get('/diamonds', requirePermission(StandardPermissions.DIAMONDS_VIEW), ctrl.listDiamonds)
router.post('/diamonds', requirePermission(StandardPermissions.DIAMONDS_CREATE), ctrl.createDiamond)
router.patch('/diamonds/:id', requirePermission(StandardPermissions.DIAMONDS_MANAGE), ctrl.updateDiamond)
router.get('/diamonds/stock', requirePermission(StandardPermissions.DIAMONDS_VIEW), ctrl.getDiamondStock)
router.get('/diamonds/overview', requirePermission(StandardPermissions.DIAMONDS_VIEW), ctrl.getDiamondOverview)
router.get('/diamonds/reports', requirePermission(StandardPermissions.DIAMONDS_VIEW), ctrl.getDiamondReports)
router.get('/diamonds/valuation', requirePermission(StandardPermissions.DIAMONDS_VIEW), ctrl.getDiamondValuation)
router.get('/diamonds/:id', requirePermission(StandardPermissions.DIAMONDS_VIEW), ctrl.getDiamondById)

router.post('/diamonds/certifications', requirePermission(StandardPermissions.DIAMONDS_MANAGE), ctrl.createCertification)
router.get('/diamonds/certifications', requirePermission(StandardPermissions.DIAMONDS_VIEW), ctrl.listCertifications)

router.post('/diamonds/gradings', requirePermission(StandardPermissions.DIAMONDS_MANAGE), ctrl.createGrading)
router.get('/diamonds/gradings', requirePermission(StandardPermissions.DIAMONDS_VIEW), ctrl.listGradings)

router.post('/diamonds/receipts', requirePermission(StandardPermissions.DIAMONDS_RECEIPT), ctrl.createDiamondReceipt)
router.get('/diamonds/receipts', requirePermission(StandardPermissions.DIAMONDS_VIEW), ctrl.listDiamondReceipts)

router.post('/diamonds/issues', requirePermission(StandardPermissions.DIAMONDS_ISSUE), ctrl.createDiamondIssue)
router.get('/diamonds/issues', requirePermission(StandardPermissions.DIAMONDS_VIEW), ctrl.listDiamondIssues)
router.post('/diamonds/issues/:id/return', requirePermission(StandardPermissions.DIAMONDS_RETURN), ctrl.returnDiamond)

router.post('/diamonds/pricing', requirePermission(StandardPermissions.DIAMONDS_VIEW), ctrl.calculateDiamondPrice)

// Gemstones
router.get('/gemstones', requirePermission([StandardPermissions.GEMSTONES_VIEW, StandardPermissions.DIAMONDS_VIEW, StandardPermissions.INVENTORY_VIEW]), ctrl.listGemstones)
router.post('/gemstones', requirePermission([StandardPermissions.GEMSTONES_CREATE, StandardPermissions.DIAMONDS_CREATE, StandardPermissions.INVENTORY_CREATE]), ctrl.createGemstone)
router.get('/gemstones/stock', requirePermission([StandardPermissions.GEMSTONES_VIEW, StandardPermissions.DIAMONDS_VIEW, StandardPermissions.INVENTORY_VIEW]), ctrl.getGemstoneStock)
router.get('/gemstones/valuation', requirePermission([StandardPermissions.GEMSTONES_VIEW, StandardPermissions.DIAMONDS_VIEW, StandardPermissions.INVENTORY_VIEW]), ctrl.getGemstoneValuation)
router.get('/gemstones/:id', requirePermission([StandardPermissions.GEMSTONES_VIEW, StandardPermissions.DIAMONDS_VIEW, StandardPermissions.INVENTORY_VIEW]), ctrl.getGemstoneById)

router.post('/gemstones/receipts', requirePermission(StandardPermissions.GEMSTONES_RECEIPT), ctrl.createGemstoneReceipt)
router.get('/gemstones/receipts', requirePermission(StandardPermissions.GEMSTONES_VIEW), ctrl.listGemstoneReceipts)

router.post('/gemstones/issues', requirePermission(StandardPermissions.GEMSTONES_ISSUE), ctrl.createGemstoneIssue)
router.get('/gemstones/issues', requirePermission(StandardPermissions.GEMSTONES_VIEW), ctrl.listGemstoneIssues)
router.post('/gemstones/issues/:id/return', requirePermission(StandardPermissions.GEMSTONES_RETURN), ctrl.returnGemstone)

router.post('/gemstones/pricing', requirePermission(StandardPermissions.GEMSTONES_VIEW), ctrl.calculateGemstonePrice)

// Ledger (both)
router.get('/stones/ledger', requirePermission(StandardPermissions.DIAMONDS_VIEW), ctrl.getStoneLedger)

export default router
