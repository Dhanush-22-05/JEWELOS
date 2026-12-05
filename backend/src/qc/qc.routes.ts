import { Router } from 'express'
import { qcController } from './qc.controller'
import { requireAuth } from '../middleware/require-auth'
import { requirePermission } from '../middleware/authorization'
import { StandardPermissions } from '../common/constants/permissions'

export const qcRoutes = Router()

// Enforce standard enterprise JWT authentication on all QC endpoints
qcRoutes.use(requireAuth)

// Summary metrics
qcRoutes.get('/summary', requirePermission(StandardPermissions.QC_VIEW), qcController.getSummary)

// Hallmarking / HUID
qcRoutes.get('/hallmarking', requirePermission(StandardPermissions.QC_VIEW), qcController.listHallmarks)
qcRoutes.get('/hallmarking/:id', requirePermission(StandardPermissions.QC_VIEW), qcController.getHallmarkById)
qcRoutes.post('/hallmarking', requirePermission(StandardPermissions.QC_CREATE), qcController.createHallmark)
qcRoutes.put('/hallmarking/:id', requirePermission(StandardPermissions.QC_UPDATE), qcController.updateHallmark)
qcRoutes.delete('/hallmarking/:id', requirePermission(StandardPermissions.QC_DELETE), qcController.deleteHallmark)

// Purity Assay Testing
qcRoutes.get('/assay', requirePermission(StandardPermissions.QC_VIEW), qcController.listAssays)
qcRoutes.get('/assay/:id', requirePermission(StandardPermissions.QC_VIEW), qcController.getAssayById)
qcRoutes.post('/assay', requirePermission(StandardPermissions.QC_CREATE), qcController.createAssay)
qcRoutes.put('/assay/:id', requirePermission(StandardPermissions.QC_UPDATE), qcController.updateAssay)
qcRoutes.delete('/assay/:id', requirePermission(StandardPermissions.QC_DELETE), qcController.deleteAssay)

// Weighing Scales & Calibrations
qcRoutes.get('/scales', requirePermission(StandardPermissions.QC_VIEW), qcController.listScales)
qcRoutes.get('/scales/:id', requirePermission(StandardPermissions.QC_VIEW), qcController.getScaleById)
qcRoutes.post('/scales', requirePermission(StandardPermissions.QC_CREATE), qcController.createScale)
qcRoutes.put('/scales/:id', requirePermission([StandardPermissions.QC_UPDATE, StandardPermissions.QC_CALIBRATE]), qcController.updateScale)
qcRoutes.delete('/scales/:id', requirePermission(StandardPermissions.QC_DELETE), qcController.deleteScale)

qcRoutes.get('/calibrations', requirePermission(StandardPermissions.QC_VIEW), qcController.listCalibrations)
qcRoutes.post('/calibrations', requirePermission(StandardPermissions.QC_CALIBRATE), qcController.recordCalibration)
qcRoutes.delete('/calibrations/:id', requirePermission(StandardPermissions.QC_DELETE), qcController.deleteCalibration)
