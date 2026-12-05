import type { Request, Response, NextFunction } from 'express'
import { settingsService, SettingsService } from './settings.service'
import { createSuccessResponse } from '../common/types/api-response'
import { BadRequestError } from '../common/errors/app-error'

export class SettingsController {
  constructor(private readonly service: SettingsService = settingsService) {}

  private getEffectiveScope(req: Request, res: Response): { companyId: string; branchId?: string | undefined } {
    const user = res.locals.authenticatedUser
    const queryCompanyId = typeof req.query.companyId === 'string' ? req.query.companyId.trim() : undefined
    const queryBranchId = typeof req.query.branchId === 'string' ? req.query.branchId.trim() : undefined

    const companyId = queryCompanyId || (user?.grants?.[0]?.companyId as string | undefined)
    if (!companyId) {
      throw new BadRequestError('A company scope is required to access settings.')
    }
    const branchId = queryBranchId || (user?.grants?.[0]?.branchId as string | undefined)
    return { companyId, branchId }
  }

  getOrganizationProfile = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { companyId } = this.getEffectiveScope(req, res)
      const profile = await this.service.getOrganizationProfile(companyId)
      res.json(createSuccessResponse(profile, 'Organization profile retrieved successfully.'))
    } catch (err) {
      next(err)
    }
  }

  updateOrganizationProfile = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { companyId } = this.getEffectiveScope(req, res)
      const data = req.body
      const updated = await this.service.updateOrganizationProfile(companyId, data)
      res.json(createSuccessResponse(updated, 'Organization details saved successfully.'))
    } catch (err) {
      next(err)
    }
  }

  getSettings = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { companyId, branchId } = this.getEffectiveScope(req, res)
      const settings = await this.service.getSettings(companyId, branchId)
      res.json(createSuccessResponse(settings, 'Settings retrieved successfully.'))
    } catch (err) {
      next(err)
    }
  }

  getTaxRates = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { companyId, branchId } = this.getEffectiveScope(req, res)
      const settings = await this.service.getSettings(companyId, branchId)
      res.json(createSuccessResponse(settings.taxRates, 'Tax rates retrieved successfully.'))
    } catch (err) {
      next(err)
    }
  }

  updateGoldRates = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { companyId, branchId } = this.getEffectiveScope(req, res)
      const rates = req.body.rates
      const updated = await this.service.updateGoldRates(companyId, rates, branchId)
      res.json(createSuccessResponse(updated, 'Gold rates updated successfully.'))
    } catch (err) {
      next(err)
    }
  }

  updateTaxRates = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { companyId, branchId } = this.getEffectiveScope(req, res)
      const taxRates = req.body.taxRates
      const updated = await this.service.updateTaxRates(companyId, taxRates, branchId)
      res.json(createSuccessResponse(updated, 'Tax rates updated successfully.'))
    } catch (err) {
      next(err)
    }
  }

  updateInvoiceSettings = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { companyId, branchId } = this.getEffectiveScope(req, res)
      const invoiceSettings = req.body
      const updated = await this.service.updateInvoiceSettings(companyId, invoiceSettings, branchId)
      res.json(createSuccessResponse(updated, 'Invoice settings updated successfully.'))
    } catch (err) {
      next(err)
    }
  }

  updateBarcodeSettings = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { companyId, branchId } = this.getEffectiveScope(req, res)
      const barcodeSettings = req.body
      const updated = await this.service.updateBarcodeSettings(companyId, barcodeSettings, branchId)
      res.json(createSuccessResponse(updated, 'Barcode settings updated successfully.'))
    } catch (err) {
      next(err)
    }
  }

  updateNotificationSettings = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { companyId, branchId } = this.getEffectiveScope(req, res)
      const notificationSettings = req.body
      const updated = await this.service.updateNotificationSettings(companyId, notificationSettings, branchId)
      res.json(createSuccessResponse(updated, 'Notification settings updated successfully.'))
    } catch (err) {
      next(err)
    }
  }

  getApprovalPolicy = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { companyId } = this.getEffectiveScope(req, res)
      const policy = await this.service.getApprovalPolicy(companyId)
      res.json(createSuccessResponse(policy, 'Approval policy retrieved successfully.'))
    } catch (err) {
      next(err)
    }
  }

  updateApprovalPolicy = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { companyId } = this.getEffectiveScope(req, res)
      const updated = await this.service.updateApprovalPolicy(companyId, Boolean(req.body.allowSelfApproval))
      res.json(createSuccessResponse(updated, 'Company approval policy updated successfully.'))
    } catch (err) {
      next(err)
    }
  }
}

export const settingsController = new SettingsController()
