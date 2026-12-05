import { Router, type Request, type Response, type NextFunction } from 'express'
import multer from 'multer'
import path from 'path'
import fs from 'fs'
import { metalsController } from './metals.controller'
import { requireAuth } from '../middleware/require-auth'
import { requirePermission } from '../middleware/authorization'
import { StandardPermissions } from '../common/constants/permissions'
import { createErrorResponse } from '../common/types/api-response'

const REFINING_UPLOAD_DIR = path.resolve(process.cwd(), 'uploads', 'refining')
const MELTING_UPLOAD_DIR = path.resolve(process.cwd(), 'uploads', 'melting')

const refiningStorage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    fs.mkdirSync(REFINING_UPLOAD_DIR, { recursive: true })
    cb(null, REFINING_UPLOAD_DIR)
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase()
    cb(null, `ref_${Date.now()}_${Math.floor(Math.random() * 100000)}${ext}`)
  },
})

const meltingStorage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    fs.mkdirSync(MELTING_UPLOAD_DIR, { recursive: true })
    cb(null, MELTING_UPLOAD_DIR)
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase()
    cb(null, `melt_${Date.now()}_${Math.floor(Math.random() * 100000)}${ext}`)
  },
})

function uploadFileFilter(_req: Request, file: Express.Multer.File, cb: multer.FileFilterCallback) {
  const ext = path.extname(file.originalname).toLowerCase()
  const allowed = ['.pdf', '.png', '.jpg', '.jpeg', '.webp']
  if (allowed.includes(ext) || file.mimetype === 'application/pdf' || file.mimetype.startsWith('image/')) {
    cb(null, true)
  } else {
    cb(new Error(`Unsupported file format (${ext}). Allowed formats: PDF, PNG, JPG, JPEG, WEBP.`))
  }
}

const refiningUpload = multer({
  storage: refiningStorage,
  limits: {
    fileSize: 15 * 1024 * 1024,
    files: 1,
  },
  fileFilter: uploadFileFilter,
})

const meltingUpload = multer({
  storage: meltingStorage,
  limits: {
    fileSize: 15 * 1024 * 1024,
    files: 5,
  },
  fileFilter: uploadFileFilter,
})

function handleRefiningUpload(req: Request, res: Response, next: NextFunction) {
  refiningUpload.single('file')(req, res, (err) => {
    if (err) {
      if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
        res.status(400).json(createErrorResponse('File size exceeds 15MB limit.', 'VALIDATION_FAILED'))
        return
      }
      res.status(400).json(createErrorResponse(err.message || 'Document upload failed.', 'UPLOAD_ERROR'))
      return
    }
    next()
  })
}

function handleMeltingUpload(req: Request, res: Response, next: NextFunction) {
  meltingUpload.array('files', 5)(req, res, (err) => {
    if (err) {
      if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
        res.status(400).json(createErrorResponse('File size exceeds 15MB limit.', 'VALIDATION_FAILED'))
        return
      }
      res.status(400).json(createErrorResponse(err.message || 'Melting attachment upload failed.', 'UPLOAD_ERROR'))
      return
    }
    next()
  })
}

export const metalsRoutes = Router()

metalsRoutes.use(requireAuth)

// ─── Metal Rates ─────────────────────────────────────────────────────────────
metalsRoutes.get(
  '/rates',
  requirePermission([StandardPermissions.METAL_RATES_VIEW, StandardPermissions.METALS_VIEW, StandardPermissions.GOLD_VIEW]),
  metalsController.listRates
)
metalsRoutes.get(
  '/rates/latest',
  requirePermission([StandardPermissions.METAL_RATES_VIEW, StandardPermissions.METALS_VIEW, StandardPermissions.GOLD_VIEW]),
  metalsController.getLatestRate
)
metalsRoutes.post(
  '/rates',
  requirePermission([StandardPermissions.METAL_RATES_CREATE, StandardPermissions.METALS_CREATE, StandardPermissions.GOLD_CREATE]),
  metalsController.createRate
)
metalsRoutes.post(
  '/rates/batch',
  requirePermission([StandardPermissions.METAL_RATES_CREATE, StandardPermissions.METALS_CREATE, StandardPermissions.GOLD_CREATE]),
  metalsController.createBatchRates
)
metalsRoutes.post(
  '/rates/:rateId/approve',
  requirePermission([StandardPermissions.METAL_RATES_APPROVE, StandardPermissions.METALS_APPROVE, StandardPermissions.METALS_CREATE]),
  metalsController.approveRate
)
metalsRoutes.patch(
  '/rates/:rateId/approve',
  requirePermission([StandardPermissions.METAL_RATES_APPROVE, StandardPermissions.METALS_APPROVE, StandardPermissions.METALS_CREATE]),
  metalsController.approveRate
)
metalsRoutes.patch(
  '/rates/:rateId',
  requirePermission([StandardPermissions.METAL_RATES_CREATE, StandardPermissions.METALS_CREATE, StandardPermissions.GOLD_CREATE]),
  metalsController.updateRate
)
metalsRoutes.put(
  '/rates/:rateId',
  requirePermission([StandardPermissions.METAL_RATES_CREATE, StandardPermissions.METALS_CREATE, StandardPermissions.GOLD_CREATE]),
  metalsController.updateRate
)

// ─── Metal Receipts ──────────────────────────────────────────────────────────
metalsRoutes.get(
  '/receipts',
  requirePermission([StandardPermissions.METALS_VIEW, StandardPermissions.GOLD_VIEW]),
  metalsController.listReceipts
)
metalsRoutes.post(
  '/receipts',
  requirePermission([StandardPermissions.METALS_RECEIPT, StandardPermissions.METALS_CREATE, StandardPermissions.GOLD_CREATE]),
  metalsController.createReceipt
)

// ─── Metal Issues ────────────────────────────────────────────────────────────
metalsRoutes.get(
  '/issues',
  requirePermission([StandardPermissions.METALS_VIEW, StandardPermissions.GOLD_VIEW]),
  metalsController.listIssues
)
metalsRoutes.post(
  '/issues',
  requirePermission([StandardPermissions.METALS_ISSUE, StandardPermissions.METALS_CREATE, StandardPermissions.GOLD_CREATE]),
  metalsController.createIssue
)

// ─── Melting & Recovery ──────────────────────────────────────────────────────
metalsRoutes.get(
  '/melting/next-number',
  requirePermission([StandardPermissions.METALS_VIEW, StandardPermissions.GOLD_VIEW]),
  metalsController.previewNextMeltingNumber
)
metalsRoutes.get(
  '/melting/lookups',
  requirePermission([StandardPermissions.METALS_VIEW, StandardPermissions.GOLD_VIEW]),
  metalsController.getMeltingLookups
)
metalsRoutes.post(
  '/melting/attachments/upload',
  requirePermission([StandardPermissions.METALS_MELT, StandardPermissions.METALS_CREATE, StandardPermissions.METALS_UPDATE, StandardPermissions.GOLD_CREATE]),
  handleMeltingUpload,
  metalsController.uploadMeltingAttachments
)
metalsRoutes.get(
  '/melting/attachments/file/:attachmentId',
  requirePermission([StandardPermissions.METALS_VIEW, StandardPermissions.GOLD_VIEW]),
  metalsController.downloadMeltingAttachment
)
metalsRoutes.get(
  '/melting',
  requirePermission([StandardPermissions.METALS_VIEW, StandardPermissions.GOLD_VIEW]),
  metalsController.listMeltings
)
metalsRoutes.get(
  '/melting/:id',
  requirePermission([StandardPermissions.METALS_VIEW, StandardPermissions.GOLD_VIEW]),
  metalsController.getMeltingById
)
metalsRoutes.post(
  '/melting',
  requirePermission([StandardPermissions.METALS_MELT, StandardPermissions.METALS_CREATE, StandardPermissions.GOLD_CREATE]),
  metalsController.createMelting
)
metalsRoutes.put(
  '/melting/:id',
  requirePermission([StandardPermissions.METALS_MELT, StandardPermissions.METALS_UPDATE, StandardPermissions.GOLD_UPDATE]),
  metalsController.updateMelting
)
metalsRoutes.patch(
  '/melting/:id',
  requirePermission([StandardPermissions.METALS_MELT, StandardPermissions.METALS_UPDATE, StandardPermissions.GOLD_UPDATE]),
  metalsController.updateMelting
)
metalsRoutes.post(
  '/melting/:id/submit',
  requirePermission([StandardPermissions.METALS_MELT, StandardPermissions.METALS_CREATE, StandardPermissions.METALS_UPDATE, StandardPermissions.GOLD_CREATE]),
  metalsController.submitMelting
)
metalsRoutes.post(
  '/melting/:id/approve',
  requirePermission([StandardPermissions.METALS_APPROVE, StandardPermissions.APPROVALS_APPROVE, StandardPermissions.METAL_RATES_APPROVE]),
  metalsController.approveMelting
)
metalsRoutes.post(
  '/melting/:id/reject',
  requirePermission([StandardPermissions.METALS_APPROVE, StandardPermissions.APPROVALS_APPROVE, StandardPermissions.METAL_RATES_APPROVE]),
  metalsController.rejectMelting
)
metalsRoutes.post(
  '/melting/:id/start',
  requirePermission([StandardPermissions.METALS_MELT, StandardPermissions.METALS_UPDATE, StandardPermissions.GOLD_UPDATE]),
  metalsController.startMelting
)
metalsRoutes.post(
  '/melting/:id/complete',
  requirePermission([StandardPermissions.METALS_MELT, StandardPermissions.METALS_UPDATE, StandardPermissions.GOLD_UPDATE]),
  metalsController.completeMelting
)
metalsRoutes.post(
  '/melting/:id/post',
  requirePermission([StandardPermissions.METALS_APPROVE, StandardPermissions.APPROVALS_APPROVE, StandardPermissions.METAL_RATES_APPROVE]),
  metalsController.postMelting
)
metalsRoutes.post(
  '/melting/:id/cancel',
  requirePermission([StandardPermissions.METALS_MELT, StandardPermissions.METALS_UPDATE, StandardPermissions.METALS_APPROVE, StandardPermissions.APPROVALS_APPROVE]),
  metalsController.cancelMelting
)
metalsRoutes.post(
  '/melting/:id/attachments',
  requirePermission([StandardPermissions.METALS_MELT, StandardPermissions.METALS_UPDATE, StandardPermissions.GOLD_UPDATE]),
  handleMeltingUpload,
  metalsController.attachMeltingDocuments
)

// ─── Refining Operations ─────────────────────────────────────────────────────
metalsRoutes.get(
  '/refining',
  requirePermission([StandardPermissions.METALS_VIEW, StandardPermissions.GOLD_VIEW]),
  metalsController.listRefinings
)
metalsRoutes.post(
  '/refining',
  requirePermission([StandardPermissions.METALS_REFINE, StandardPermissions.METALS_CREATE, StandardPermissions.GOLD_CREATE]),
  metalsController.createRefining
)
metalsRoutes.get(
  '/refining/reports',
  requirePermission([StandardPermissions.METALS_VIEW, StandardPermissions.GOLD_VIEW]),
  metalsController.getRefiningReports
)
metalsRoutes.get(
  '/refining/documents/file/:filename',
  requirePermission([StandardPermissions.METALS_VIEW, StandardPermissions.GOLD_VIEW]),
  metalsController.downloadRefiningDocument
)
metalsRoutes.get(
  '/refining/batches/:id',
  requirePermission([StandardPermissions.METALS_VIEW, StandardPermissions.GOLD_VIEW]),
  metalsController.getRefiningBatchDetails
)
metalsRoutes.post(
  '/refining/batches',
  requirePermission([StandardPermissions.METALS_REFINE, StandardPermissions.METALS_CREATE, StandardPermissions.GOLD_CREATE]),
  metalsController.createRefiningBatch
)
metalsRoutes.post(
  '/refining/batches/:id/dispatch',
  requirePermission([StandardPermissions.METALS_REFINE, StandardPermissions.METALS_UPDATE, StandardPermissions.GOLD_UPDATE]),
  metalsController.dispatchRefiningBatch
)
metalsRoutes.post(
  '/refining/batches/:id/receive',
  requirePermission([StandardPermissions.METALS_REFINE, StandardPermissions.METALS_UPDATE, StandardPermissions.GOLD_CREATE]),
  metalsController.receiveRefinedMetal
)
metalsRoutes.post(
  '/refining/batches/:id/status',
  requirePermission([StandardPermissions.METALS_REFINE, StandardPermissions.METALS_UPDATE, StandardPermissions.METALS_APPROVE]),
  metalsController.transitionRefiningStatus
)
metalsRoutes.post(
  '/refining/batches/:id/close',
  requirePermission([StandardPermissions.METALS_REFINE, StandardPermissions.METALS_APPROVE, StandardPermissions.GOLD_UPDATE]),
  metalsController.closeRefiningBatch
)
metalsRoutes.post(
  '/refining/batches/:id/cancel',
  requirePermission([StandardPermissions.METALS_REFINE, StandardPermissions.METALS_UPDATE, StandardPermissions.METALS_DELETE]),
  metalsController.cancelRefiningBatch
)
metalsRoutes.post(
  '/refining/batches/:id/post-expense',
  requirePermission([StandardPermissions.METALS_REFINE, StandardPermissions.METALS_UPDATE, StandardPermissions.GOLD_UPDATE]),
  metalsController.postRefiningAccounting
)
metalsRoutes.post(
  '/refining/batches/:id/documents',
  requirePermission([StandardPermissions.METALS_REFINE, StandardPermissions.METALS_UPDATE, StandardPermissions.GOLD_UPDATE]),
  handleRefiningUpload,
  metalsController.uploadRefiningDocument
)

// ─── Old Gold End-to-End Workflow & Traceability ──────────────────────────
metalsRoutes.get(
  '/eligible-melting-scrap',
  requirePermission([StandardPermissions.METALS_VIEW, StandardPermissions.GOLD_VIEW]),
  metalsController.getEligibleMeltingScrap
)
metalsRoutes.get(
  '/eligible-refining-bars',
  requirePermission([StandardPermissions.METALS_VIEW, StandardPermissions.GOLD_VIEW]),
  metalsController.getEligibleRefiningBars
)
metalsRoutes.get(
  '/traceability/:identifier',
  requirePermission([StandardPermissions.METALS_VIEW, StandardPermissions.GOLD_VIEW]),
  metalsController.getTraceability
)
