import { Router, type Request, type Response, type NextFunction } from 'express'
import multer from 'multer'
import path from 'path'
import fs from 'fs'
import { requireAuth } from '../middleware/require-auth'
import { requirePermission } from '../middleware/authorization'
import { StandardPermissions } from '../common/constants/permissions'
import { createErrorResponse } from '../common/types/api-response'
import { cadController } from './cad.controller'

const router = Router()

const CAD_UPLOAD_DIR = path.resolve(process.cwd(), 'uploads', 'cad')

const cadStorage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    fs.mkdirSync(CAD_UPLOAD_DIR, { recursive: true })
    cb(null, CAD_UPLOAD_DIR)
  },
  filename: (_req, file, cb) => {
    const timestamp = Date.now()
    const ext = path.extname(file.originalname).toLowerCase()
    const safeName = `cad_${timestamp}_${Math.floor(Math.random() * 100000)}${ext}`
    cb(null, safeName)
  },
})

const cadUpload = multer({
  storage: cadStorage,
  limits: {
    fileSize: 100 * 1024 * 1024, // 100MB max for CAD files
    files: 1,
  },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase()
    const allowed = ['.3dm', '.stl', '.obj', '.step', '.stp', '.dxf', '.dwg', '.iges', '.igs', '.zip', '.pdf', '.png', '.jpg', '.jpeg']
    if (allowed.includes(ext) || file.mimetype === 'application/octet-stream' || file.mimetype.startsWith('image/')) {
      cb(null, true)
    } else {
      cb(new Error(`File format ${ext} is not supported. Please upload a valid CAD file (3DM, STL, OBJ, STEP, DXF, DWG, IGES, ZIP).`))
    }
  },
})

function handleCadFileUpload(req: Request, res: Response, next: NextFunction) {
  cadUpload.single('file')(req, res, (err) => {
    if (err) {
      if (err instanceof multer.MulterError) {
        if (err.code === 'LIMIT_FILE_SIZE') {
          res.status(400).json(createErrorResponse('CAD file size exceeds the 100MB limit.', 'VALIDATION_FAILED'))
          return
        }
        res.status(400).json(createErrorResponse(`Upload error: ${err.message}`, 'UPLOAD_ERROR'))
        return
      }
      res.status(400).json(createErrorResponse(err.message || 'CAD file upload failed', 'UPLOAD_ERROR'))
      return
    }
    next()
  })
}

// Routes
router.use(requireAuth)

router.get('/', requirePermission(StandardPermissions.CAD_VIEW), cadController.list)
router.get('/:id/download', requirePermission(StandardPermissions.CAD_VIEW), cadController.download)
router.get('/:id', requirePermission(StandardPermissions.CAD_VIEW), cadController.getById)
router.post('/', requirePermission(StandardPermissions.CAD_CREATE), handleCadFileUpload, cadController.create)
router.put('/:id', requirePermission(StandardPermissions.CAD_UPDATE), cadController.update)
router.patch('/:id/status', requirePermission(StandardPermissions.CAD_APPROVE), cadController.updateStatus)
router.delete('/:id', requirePermission(StandardPermissions.CAD_DELETE), cadController.delete)

export const cadRoutes = router

