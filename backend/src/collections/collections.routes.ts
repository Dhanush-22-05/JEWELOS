import { Router, type Request, type Response, type NextFunction } from 'express'
import multer from 'multer'
import path from 'path'
import fs from 'fs'
import { requireAuth } from '../middleware/require-auth'
import { requirePermission } from '../middleware/authorization'
import { StandardPermissions } from '../common/constants/permissions'
import { createErrorResponse } from '../common/types/api-response'
import { collectionsController } from './collections.controller'

const router = Router()

const COLLECTIONS_UPLOAD_DIR = path.resolve(process.cwd(), 'uploads', 'collections')

const collectionStorage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    fs.mkdirSync(COLLECTIONS_UPLOAD_DIR, { recursive: true })
    cb(null, COLLECTIONS_UPLOAD_DIR)
  },
  filename: (_req, file, cb) => {
    const timestamp = Date.now()
    const ext = path.extname(file.originalname).toLowerCase() || '.jpg'
    const safeName = `col_${timestamp}_${Math.floor(Math.random() * 100000)}${ext}`
    cb(null, safeName)
  },
})

const collectionUpload = multer({
  storage: collectionStorage,
  limits: {
    fileSize: 15 * 1024 * 1024,
    files: 1,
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

function handleCollectionImageUpload(req: Request, res: Response, next: NextFunction) {
  collectionUpload.single('image')(req, res, (err) => {
    if (err) {
      if (err instanceof multer.MulterError) {
        if (err.code === 'LIMIT_FILE_SIZE') {
          res.status(400).json(createErrorResponse('Image size exceeds 15MB limit.', 'VALIDATION_FAILED'))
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

router.get('/', requirePermission(StandardPermissions.COLLECTIONS_VIEW), collectionsController.list)
router.get('/:id', requirePermission(StandardPermissions.COLLECTIONS_VIEW), collectionsController.getById)
router.post('/', requirePermission(StandardPermissions.COLLECTIONS_CREATE), collectionsController.create)
router.put('/:id', requirePermission(StandardPermissions.COLLECTIONS_UPDATE), collectionsController.update)
router.delete('/:id', requirePermission(StandardPermissions.COLLECTIONS_DELETE), collectionsController.delete)
router.post('/:id/designs', requirePermission(StandardPermissions.COLLECTIONS_UPDATE), collectionsController.addDesigns)
router.delete('/:id/designs/:designId', requirePermission(StandardPermissions.COLLECTIONS_UPDATE), collectionsController.removeDesign)
router.post(
  '/upload-image',
  requirePermission([StandardPermissions.COLLECTIONS_CREATE, StandardPermissions.COLLECTIONS_UPDATE]),
  handleCollectionImageUpload,
  collectionsController.uploadImage
)

export const collectionsRoutes = router

