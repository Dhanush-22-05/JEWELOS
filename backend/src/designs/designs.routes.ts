import { Router, type Request, type Response, type NextFunction } from 'express'
import multer from 'multer'
import path from 'path'
import fs from 'fs'
import { requireAuth } from '../middleware/require-auth'
import { requirePermission } from '../middleware/authorization'
import { StandardPermissions } from '../common/constants/permissions'
import { createErrorResponse } from '../common/types/api-response'
import { designsController } from './designs.controller'

const router = Router()

const DESIGNS_UPLOAD_DIR = path.resolve(process.cwd(), 'uploads', 'designs')

const designStorage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    fs.mkdirSync(DESIGNS_UPLOAD_DIR, { recursive: true })
    cb(null, DESIGNS_UPLOAD_DIR)
  },
  filename: (_req, file, cb) => {
    const timestamp = Date.now()
    const ext = path.extname(file.originalname).toLowerCase() || '.jpg'
    const safeName = `des_${timestamp}_${Math.floor(Math.random() * 100000)}${ext}`
    cb(null, safeName)
  },
})

const designUpload = multer({
  storage: designStorage,
  limits: {
    fileSize: 15 * 1024 * 1024, // 15MB max per image
    files: 10,
  },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase()
    const allowed = ['.jpg', '.jpeg', '.png', '.webp', '.svg']
    if (allowed.includes(ext) || file.mimetype.startsWith('image/')) {
      cb(null, true)
    } else {
      cb(new Error(`Invalid image format for "${file.originalname}". Only JPG, PNG, WEBP, and SVG are accepted.`))
    }
  },
})

function handleDesignImagesUpload(req: Request, res: Response, next: NextFunction) {
  designUpload.array('images', 10)(req, res, (err) => {
    if (err) {
      if (err instanceof multer.MulterError) {
        if (err.code === 'LIMIT_FILE_SIZE') {
          res.status(400).json(createErrorResponse('Image file size exceeds the 15MB limit.', 'VALIDATION_FAILED'))
          return
        }
        res.status(400).json(createErrorResponse(`Upload error: ${err.message}`, 'UPLOAD_ERROR'))
        return
      }
      res.status(400).json(createErrorResponse(err.message || 'Image upload failed', 'UPLOAD_ERROR'))
      return
    }
    next()
  })
}

// Routes
router.use(requireAuth)

router.get('/', requirePermission(StandardPermissions.DESIGNS_VIEW), designsController.list)
router.get('/:id', requirePermission(StandardPermissions.DESIGNS_VIEW), designsController.getById)
router.post('/', requirePermission(StandardPermissions.DESIGNS_CREATE), designsController.create)
router.put('/:id', requirePermission(StandardPermissions.DESIGNS_UPDATE), designsController.update)
router.delete('/:id', requirePermission(StandardPermissions.DESIGNS_DELETE), designsController.delete)
router.post('/upload-images', requirePermission([StandardPermissions.DESIGNS_CREATE, StandardPermissions.DESIGNS_UPDATE]), handleDesignImagesUpload, designsController.uploadImages)

export const designsRoutes = router

