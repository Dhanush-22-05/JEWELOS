import { Router } from 'express'
import { repairsController } from './repairs.controller'
import { requireAuth } from '../middleware/require-auth'

export const repairsRoutes = Router()

repairsRoutes.use(requireAuth)

repairsRoutes.get('/', repairsController.listRepairs)
repairsRoutes.get('/approved', repairsController.listApprovedRepairs)
repairsRoutes.get('/artisans', repairsController.listActiveArtisans)
repairsRoutes.get('/artisan/:karigarId', repairsController.listRepairsByArtisan)
repairsRoutes.get('/customer/:customerId/purchases', repairsController.getCustomerPurchases)
repairsRoutes.get('/:id', repairsController.getRepairById)
repairsRoutes.post('/', repairsController.createRepair)
repairsRoutes.patch('/:id', repairsController.updateRepair)
repairsRoutes.post('/:id/assign', repairsController.assignArtisan)
repairsRoutes.post('/:id/start', repairsController.startRepair)
repairsRoutes.post('/:id/qc', repairsController.submitQc)
repairsRoutes.post('/:id/deliver', repairsController.deliverRepair)

