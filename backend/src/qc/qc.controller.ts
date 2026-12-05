import type { Request, Response } from 'express'
import { qcService, QcService } from './qc.service'
import {
  createHallmarkLogSchema,
  updateHallmarkLogSchema,
  createPurityAssaySchema,
  updatePurityAssaySchema,
  createWeighingScaleSchema,
  updateWeighingScaleSchema,
  createScaleCalibrationSchema,
} from './qc.schema'
import type { AuthenticatedUser } from '../middleware/authorization'

export class QcController {
  constructor(private readonly service: QcService = qcService) {}

  private getTenantContext(req: Request, res: Response) {
    const user = res.locals.authenticatedUser as AuthenticatedUser | undefined
    const queryCompanyId = typeof req.query.companyId === 'string' ? req.query.companyId.trim() : undefined
    const queryBranchId = typeof req.query.branchId === 'string' ? req.query.branchId.trim() : undefined

    const companyId = queryCompanyId || user?.grants?.[0]?.companyId || 'comp-default'
    const branchId = queryBranchId || user?.grants?.[0]?.branchId || null
    const userId = user?.id || 'usr-default'

    return { companyId, branchId, userId }
  }

  // ─── Summary ─────────────────────────────────────────────────────────────────

  getSummary = async (req: Request, res: Response) => {
    try {
      const { companyId, branchId } = this.getTenantContext(req, res)
      const summary = await this.service.getSummary(companyId, branchId)
      res.json(summary)
    } catch (err) {
      res.status(500).json({ error: (err as Error).message })
    }
  }

  // ─── Hallmarking ─────────────────────────────────────────────────────────────

  listHallmarks = async (req: Request, res: Response) => {
    try {
      const { companyId, branchId } = this.getTenantContext(req, res)
      const status = typeof req.query.status === 'string' ? req.query.status : undefined
      const search = typeof req.query.search === 'string' ? req.query.search : undefined
      const startDate = typeof req.query.startDate === 'string' ? req.query.startDate : undefined
      const endDate = typeof req.query.endDate === 'string' ? req.query.endDate : undefined
      const limit = req.query.limit ? parseInt(String(req.query.limit), 10) : 100
      const offset = req.query.offset ? parseInt(String(req.query.offset), 10) : 0

      const result = await this.service.listHallmarks({
        companyId,
        branchId,
        status,
        search,
        startDate,
        endDate,
        limit,
        offset,
      })
      res.json(result)
    } catch (err) {
      res.status(500).json({ error: (err as Error).message })
    }
  }

  getHallmarkById = async (req: Request, res: Response) => {
    try {
      const id = typeof req.params.id === 'string' ? req.params.id : ''
      const item = await this.service.getHallmarkById(id)
      if (!item) {
        return res.status(404).json({ error: 'Hallmark record not found' })
      }
      res.json(item)
    } catch (err) {
      res.status(500).json({ error: (err as Error).message })
    }
  }

  createHallmark = async (req: Request, res: Response) => {
    try {
      const { companyId, branchId, userId } = this.getTenantContext(req, res)
      const parsed = createHallmarkLogSchema.parse({
        ...req.body,
        branchId: req.body.branchId || branchId,
      })
      const record = await this.service.createHallmark(companyId, parsed, userId)
      res.status(201).json(record)
    } catch (err: any) {
      if (err.errors) {
        return res.status(400).json({ error: err.errors[0]?.message || 'Validation failed', details: err.errors })
      }
      res.status(400).json({ error: err.message })
    }
  }

  updateHallmark = async (req: Request, res: Response) => {
    try {
      const { companyId, userId } = this.getTenantContext(req, res)
      const id = typeof req.params.id === 'string' ? req.params.id : ''
      const parsed = updateHallmarkLogSchema.parse(req.body)
      const updated = await this.service.updateHallmark(id, companyId, parsed, userId)
      res.json(updated)
    } catch (err: any) {
      if (err.errors) {
        return res.status(400).json({ error: err.errors[0]?.message || 'Validation failed', details: err.errors })
      }
      res.status(400).json({ error: err.message })
    }
  }

  deleteHallmark = async (req: Request, res: Response) => {
    try {
      const { companyId, userId } = this.getTenantContext(req, res)
      const id = typeof req.params.id === 'string' ? req.params.id : ''
      await this.service.deleteHallmark(id, companyId, userId)
      res.json({ success: true, message: 'Hallmark record deleted' })
    } catch (err) {
      res.status(400).json({ error: (err as Error).message })
    }
  }

  // ─── Purity Assay ────────────────────────────────────────────────────────────

  listAssays = async (req: Request, res: Response) => {
    try {
      const { companyId, branchId } = this.getTenantContext(req, res)
      const result = typeof req.query.result === 'string' ? req.query.result : undefined
      const itemType = typeof req.query.itemType === 'string' ? req.query.itemType : undefined
      const search = typeof req.query.search === 'string' ? req.query.search : undefined
      const startDate = typeof req.query.startDate === 'string' ? req.query.startDate : undefined
      const endDate = typeof req.query.endDate === 'string' ? req.query.endDate : undefined
      const limit = req.query.limit ? parseInt(String(req.query.limit), 10) : 100
      const offset = req.query.offset ? parseInt(String(req.query.offset), 10) : 0

      const data = await this.service.listAssays({
        companyId,
        branchId,
        result,
        itemType,
        search,
        startDate,
        endDate,
        limit,
        offset,
      })
      res.json(data)
    } catch (err) {
      res.status(500).json({ error: (err as Error).message })
    }
  }

  getAssayById = async (req: Request, res: Response) => {
    try {
      const id = typeof req.params.id === 'string' ? req.params.id : ''
      const item = await this.service.getAssayById(id)
      if (!item) {
        return res.status(404).json({ error: 'Assay record not found' })
      }
      res.json(item)
    } catch (err) {
      res.status(500).json({ error: (err as Error).message })
    }
  }

  createAssay = async (req: Request, res: Response) => {
    try {
      const { companyId, branchId, userId } = this.getTenantContext(req, res)
      const parsed = createPurityAssaySchema.parse({
        ...req.body,
        branchId: req.body.branchId || branchId,
      })
      const record = await this.service.createAssay(companyId, parsed, userId)
      res.status(201).json(record)
    } catch (err: any) {
      if (err.errors) {
        return res.status(400).json({ error: err.errors[0]?.message || 'Validation failed', details: err.errors })
      }
      res.status(400).json({ error: err.message })
    }
  }

  updateAssay = async (req: Request, res: Response) => {
    try {
      const { companyId, userId } = this.getTenantContext(req, res)
      const id = typeof req.params.id === 'string' ? req.params.id : ''
      const parsed = updatePurityAssaySchema.parse(req.body)
      const updated = await this.service.updateAssay(id, companyId, parsed, userId)
      res.json(updated)
    } catch (err: any) {
      if (err.errors) {
        return res.status(400).json({ error: err.errors[0]?.message || 'Validation failed', details: err.errors })
      }
      res.status(400).json({ error: err.message })
    }
  }

  deleteAssay = async (req: Request, res: Response) => {
    try {
      const { companyId, userId } = this.getTenantContext(req, res)
      const id = typeof req.params.id === 'string' ? req.params.id : ''
      await this.service.deleteAssay(id, companyId, userId)
      res.json({ success: true, message: 'Assay record deleted' })
    } catch (err) {
      res.status(400).json({ error: (err as Error).message })
    }
  }

  // ─── Scales & Calibrations ───────────────────────────────────────────────────

  listScales = async (req: Request, res: Response) => {
    try {
      const { companyId, branchId } = this.getTenantContext(req, res)
      const status = typeof req.query.status === 'string' ? req.query.status : undefined
      const search = typeof req.query.search === 'string' ? req.query.search : undefined

      const scales = await this.service.listScales({
        companyId,
        branchId,
        status,
        search,
      })
      res.json(scales)
    } catch (err) {
      res.status(500).json({ error: (err as Error).message })
    }
  }

  getScaleById = async (req: Request, res: Response) => {
    try {
      const id = typeof req.params.id === 'string' ? req.params.id : ''
      const scale = await this.service.getScaleById(id)
      if (!scale) {
        return res.status(404).json({ error: 'Weighing scale not found' })
      }
      res.json(scale)
    } catch (err) {
      res.status(500).json({ error: (err as Error).message })
    }
  }

  createScale = async (req: Request, res: Response) => {
    try {
      const { companyId, branchId, userId } = this.getTenantContext(req, res)
      const parsed = createWeighingScaleSchema.parse({
        ...req.body,
        branchId: req.body.branchId || branchId,
      })
      const scale = await this.service.createScale(companyId, parsed, userId)
      res.status(201).json(scale)
    } catch (err: any) {
      if (err.errors) {
        return res.status(400).json({ error: err.errors[0]?.message || 'Validation failed', details: err.errors })
      }
      res.status(400).json({ error: err.message })
    }
  }

  updateScale = async (req: Request, res: Response) => {
    try {
      const { companyId, userId } = this.getTenantContext(req, res)
      const id = typeof req.params.id === 'string' ? req.params.id : ''
      const parsed = updateWeighingScaleSchema.parse(req.body)
      const updated = await this.service.updateScale(id, companyId, parsed, userId)
      res.json(updated)
    } catch (err: any) {
      if (err.errors) {
        return res.status(400).json({ error: err.errors[0]?.message || 'Validation failed', details: err.errors })
      }
      res.status(400).json({ error: err.message })
    }
  }

  deleteScale = async (req: Request, res: Response) => {
    try {
      const { companyId, userId } = this.getTenantContext(req, res)
      const id = typeof req.params.id === 'string' ? req.params.id : ''
      await this.service.deleteScale(id, companyId, userId)
      res.json({ success: true, message: 'Weighing scale deleted' })
    } catch (err) {
      res.status(400).json({ error: (err as Error).message })
    }
  }

  listCalibrations = async (req: Request, res: Response) => {
    try {
      const { companyId, branchId } = this.getTenantContext(req, res)
      const scaleId = typeof req.query.scaleId === 'string' ? req.query.scaleId : undefined
      const result = typeof req.query.result === 'string' ? req.query.result : undefined

      const calibrations = await this.service.listCalibrations({
        companyId,
        branchId,
        scaleId,
        result,
      })
      res.json(calibrations)
    } catch (err) {
      res.status(500).json({ error: (err as Error).message })
    }
  }

  recordCalibration = async (req: Request, res: Response) => {
    try {
      const { companyId, branchId, userId } = this.getTenantContext(req, res)
      const parsed = createScaleCalibrationSchema.parse({
        ...req.body,
        branchId: req.body.branchId || branchId,
      })
      const record = await this.service.recordCalibration(companyId, parsed, userId)
      res.status(201).json(record)
    } catch (err: any) {
      if (err.errors) {
        return res.status(400).json({ error: err.errors[0]?.message || 'Validation failed', details: err.errors })
      }
      res.status(400).json({ error: err.message })
    }
  }

  deleteCalibration = async (req: Request, res: Response) => {
    try {
      const { companyId, userId } = this.getTenantContext(req, res)
      const id = typeof req.params.id === 'string' ? req.params.id : ''
      await this.service.deleteCalibration(id, companyId, userId)
      res.json({ success: true, message: 'Scale calibration deleted' })
    } catch (err) {
      res.status(400).json({ error: (err as Error).message })
    }
  }
}

export const qcController = new QcController()
