import { Router, type Request, type Response, type NextFunction } from 'express'
import multer from 'multer'
import path from 'path'
import fs from 'fs'
import { requireAuth } from '../middleware/require-auth'
import { requirePermission } from '../middleware/authorization'
import { StandardPermissions } from '../common/constants/permissions'
import { createErrorResponse } from '../common/types/api-response'
import * as ctrl from './manufacturing.controller'

const REFERENCE_UPLOAD_DIR = path.resolve(process.cwd(), 'uploads', 'manufacturing', 'references')

const referenceStorage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    fs.mkdirSync(REFERENCE_UPLOAD_DIR, { recursive: true })
    cb(null, REFERENCE_UPLOAD_DIR)
  },
  filename: (_req, file, cb) => {
    const timestamp = Date.now()
    const ext = path.extname(file.originalname).toLowerCase() || '.jpg'
    const safeName = `ref_${timestamp}_${Math.floor(Math.random() * 100000)}${ext}`
    cb(null, safeName)
  },
})

const referenceUpload = multer({
  storage: referenceStorage,
  limits: {
    fileSize: 100 * 1024 * 1024, // 100MB max per file (supports large 4K/HD videos)
    fieldSize: 100 * 1024 * 1024,
    files: 20, // up to 20 files at once
  },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase()
    const allowedExts = ['.jpg', '.jpeg', '.png', '.webp', '.mp4', '.mov', '.webm', '.m4v', '.mkv']
    const isAllowedExt = allowedExts.includes(ext)

    // Normalize and check MIME type (support generic binary streams if extension is valid)
    const mime = (file.mimetype || '').toLowerCase()
    const isAllowedMime =
      mime.startsWith('image/') ||
      mime.startsWith('video/') ||
      mime === 'application/octet-stream' ||
      mime === ''

    if (isAllowedExt && isAllowedMime) {
      cb(null, true)
    } else {
      cb(new Error(`Invalid file type for "${file.originalname}". Only JPG, PNG, WEBP images and MP4, MOV, WEBM, M4V videos are allowed.`))
    }
  },
})

function handleReferenceUpload(req: Request, res: Response, next: NextFunction) {
  referenceUpload.array('files', 20)(req, res, (err) => {
    if (err) {
      if (err instanceof multer.MulterError) {
        if (err.code === 'LIMIT_FILE_SIZE') {
          res.status(400).json(createErrorResponse('File size exceeds the 100MB limit. Please upload a smaller video or image.', 'VALIDATION_FAILED'))
          return
        }
        if (err.code === 'LIMIT_FILE_COUNT') {
          res.status(400).json(createErrorResponse('Too many files. Maximum 20 reference files can be uploaded at once.', 'VALIDATION_FAILED'))
          return
        }
        res.status(400).json(createErrorResponse(err.message, 'VALIDATION_FAILED'))
        return
      }
      res.status(400).json(createErrorResponse(err.message || 'File upload failed.', 'VALIDATION_FAILED'))
      return
    }
    next()
  })
}

const router = Router()
router.use(requireAuth)

// References Upload
router.post(
  '/references/upload',
  requirePermission(StandardPermissions.MANUFACTURING_CREATE),
  handleReferenceUpload,
  ctrl.uploadReferences
)
router.post(
  '/orders/:id/references',
  requirePermission(StandardPermissions.MANUFACTURING_UPDATE),
  ctrl.addOrderReferences
)

// Dashboard
router.get('/metrics', requirePermission(StandardPermissions.MANUFACTURING_VIEW), ctrl.getDashboardMetrics)

// BOM
router.get('/boms', requirePermission(StandardPermissions.BOM_VIEW), ctrl.listBoms)
router.get('/boms/:id', requirePermission(StandardPermissions.BOM_VIEW), ctrl.getBomById)
router.post('/boms', requirePermission(StandardPermissions.BOM_CREATE), ctrl.createBom)
router.put('/boms/:id', requirePermission(StandardPermissions.BOM_UPDATE), ctrl.updateBom)
router.delete('/boms/:id', requirePermission(StandardPermissions.BOM_DELETE), ctrl.deleteBom)

// Manufacturing Orders
router.get('/orders', requirePermission(StandardPermissions.MANUFACTURING_VIEW), ctrl.listOrders)
router.get('/orders/:id', requirePermission(StandardPermissions.MANUFACTURING_VIEW), ctrl.getOrderById)
router.get('/orders/:id/costing', requirePermission(StandardPermissions.MANUFACTURING_VIEW), ctrl.getOrderCosting)
router.post('/orders', requirePermission(StandardPermissions.MANUFACTURING_CREATE), ctrl.createOrder)
router.put('/orders/:id', requirePermission(StandardPermissions.MANUFACTURING_UPDATE), ctrl.updateOrder)
router.post('/orders/:id/submit', requirePermission(StandardPermissions.MANUFACTURING_UPDATE), ctrl.submitOrder)
router.post('/orders/:id/approve', requirePermission(StandardPermissions.MANUFACTURING_APPROVE), ctrl.approveOrder)
router.post('/orders/:id/start', requirePermission(StandardPermissions.MANUFACTURING_UPDATE), ctrl.startOrder)
router.post('/orders/:id/hold', requirePermission(StandardPermissions.MANUFACTURING_UPDATE), ctrl.holdOrder)
router.post('/orders/:id/cancel', requirePermission(StandardPermissions.MANUFACTURING_CANCEL), ctrl.cancelOrder)
router.post('/orders/:id/complete', requirePermission(StandardPermissions.MANUFACTURING_UPDATE), ctrl.completeOrder)

// Material Issue & Return
router.get('/materials', requirePermission(StandardPermissions.PRODUCTION_ISSUE), ctrl.listMaterialTransactions)
router.post('/materials/issue', requirePermission(StandardPermissions.PRODUCTION_ISSUE), ctrl.issueMaterialDirect)
router.post('/materials/return', requirePermission(StandardPermissions.PRODUCTION_RETURN), ctrl.returnMaterialDirect)
router.post('/orders/:id/issue', requirePermission(StandardPermissions.PRODUCTION_ISSUE), ctrl.issueMaterial)
router.post('/orders/:id/return', requirePermission(StandardPermissions.PRODUCTION_RETURN), ctrl.returnMaterial)

// Job Cards
router.get('/job-cards', requirePermission(StandardPermissions.JOB_CARD_VIEW), ctrl.listJobCards)
router.get('/job-cards/:id', requirePermission(StandardPermissions.JOB_CARD_VIEW), ctrl.getJobCardById)
router.post('/job-cards', requirePermission(StandardPermissions.JOB_CARD_CREATE), ctrl.createJobCard)
router.put('/job-cards/:id', requirePermission(StandardPermissions.JOB_CARD_UPDATE), ctrl.updateJobCard)
router.post('/job-cards/:id/assign', requirePermission(StandardPermissions.JOB_CARD_UPDATE), ctrl.assignJobCard)
router.post('/job-cards/:id/start', requirePermission(StandardPermissions.JOB_CARD_UPDATE), ctrl.startJobCard)
router.post('/job-cards/:id/complete', requirePermission(StandardPermissions.JOB_CARD_UPDATE), ctrl.completeJobCard)
router.post('/job-cards/:id/cancel', requirePermission(StandardPermissions.JOB_CARD_UPDATE), ctrl.cancelJobCard)

// Work Orders
router.get('/work-orders', requirePermission(StandardPermissions.WORK_ORDER_VIEW), ctrl.listWorkOrders)
router.get('/work-orders/:id', requirePermission(StandardPermissions.WORK_ORDER_VIEW), ctrl.getWorkOrderById)
router.post('/work-orders', requirePermission(StandardPermissions.WORK_ORDER_CREATE), ctrl.createWorkOrder)
router.put('/work-orders/:id', requirePermission(StandardPermissions.WORK_ORDER_UPDATE), ctrl.updateWorkOrder)

// Production Output
router.get('/outputs', requirePermission(StandardPermissions.MANUFACTURING_VIEW), ctrl.listProductionOutputs)
router.post('/outputs', requirePermission(StandardPermissions.PRODUCTION_OUTPUT), ctrl.createProductionOutput)
router.put('/outputs/:id/qc', requirePermission(StandardPermissions.MANUFACTURING_UPDATE), ctrl.updateProductionOutputQc)

// Wastage & Recovery
router.get('/wastage-recoveries', requirePermission(StandardPermissions.MANUFACTURING_VIEW), ctrl.listWastageRecoveries)
router.post('/wastage-recoveries', requirePermission(StandardPermissions.MANUFACTURING_CREATE), ctrl.createWastageRecovery)
router.put('/wastage-recoveries/:id/disposition', requirePermission(StandardPermissions.MANUFACTURING_UPDATE), ctrl.updateWastageRecoveryStatus)

export default router
