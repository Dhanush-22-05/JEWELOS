import type { Request, Response, NextFunction } from 'express'
import { prisma } from '../lib/prisma'
import { marketingService } from './marketing.service'
import {
  validateLoyaltyConfig,
  validateLoyaltyAdjustment,
  validateCommunicationTemplate,
  validateAlertBroadcast,
} from './marketing.validator'
import type { AuthenticatedUser } from '../middleware/authorization'

async function getContext(req: Request, res: Response) {
  const user = res.locals.authenticatedUser as AuthenticatedUser | undefined
  const source = (req.method === 'GET' || req.method === 'DELETE' ? req.query : req.body) as Record<string, unknown> | undefined
  let sourceCompanyId = typeof source?.companyId === 'string' ? source.companyId.trim() : ''
  const grantCompanyId = user?.grants?.find(g => Boolean(g.companyId))?.companyId ?? ''
  let companyId = sourceCompanyId || grantCompanyId

  const sourceBranchId = typeof source?.branchId === 'string' ? source.branchId.trim() : ''
  const headerBranchId = typeof req.headers['x-branch-id'] === 'string' ? req.headers['x-branch-id'].trim() : ''
  const headerCompanyId = typeof req.headers['x-company-id'] === 'string' ? req.headers['x-company-id'].trim() : ''
  let branchId = sourceBranchId || headerBranchId || undefined

  if (!companyId && headerCompanyId) {
    companyId = headerCompanyId
  }

  if (!companyId && branchId) {
    try {
      const branch = await prisma.branch.findUnique({
        where: { id: branchId },
        select: { companyId: true },
      })
      if (branch?.companyId) {
        companyId = branch.companyId
      }
    } catch {
      // ignore
    }
  }

  if (!companyId) {
    try {
      const fallbackCompany = await prisma.company.findFirst({
        select: { id: true },
      })
      if (fallbackCompany) {
        companyId = fallbackCompany.id
      }
    } catch {
      // ignore
    }
  }

  return { user, companyId, branchId }
}

export class MarketingController {
  async getLoyaltyConfig(req: Request, res: Response, next: NextFunction) {
    try {
      const { companyId } = await getContext(req, res)
      if (!companyId) {
        res.status(400).json({ error: 'Company ID is required.' })
        return
      }
      const config = await marketingService.getLoyaltyConfig(companyId)
      res.json(config)
    } catch (err) {
      next(err)
    }
  }

  async updateLoyaltyConfig(req: Request, res: Response, next: NextFunction) {
    try {
      const { companyId } = await getContext(req, res)
      if (!companyId) {
        res.status(400).json({ error: 'Company ID is required.' })
        return
      }
      const validated = validateLoyaltyConfig(req.body)
      const config = await marketingService.updateLoyaltyConfig(companyId, validated)
      res.json(config)
    } catch (err) {
      next(err)
    }
  }

  async getLoyaltySummary(req: Request, res: Response, next: NextFunction) {
    try {
      const { companyId, branchId } = await getContext(req, res)
      if (!companyId) {
        res.status(400).json({ error: 'Company ID is required.' })
        return
      }
      const summary = await marketingService.getLoyaltySummary(companyId, branchId)
      res.json(summary)
    } catch (err) {
      next(err)
    }
  }

  async getLoyaltyMembers(req: Request, res: Response, next: NextFunction) {
    try {
      const { companyId, branchId } = await getContext(req, res)
      if (!companyId) {
        res.status(400).json({ error: 'Company ID is required.' })
        return
      }
      const search = typeof req.query.search === 'string' && req.query.search.trim() ? req.query.search.trim() : undefined
      const tier = typeof req.query.tier === 'string' && req.query.tier.trim() ? req.query.tier.trim() : undefined
      const page = req.query.page ? parseInt(String(req.query.page), 10) : 1
      const limit = req.query.limit ? parseInt(String(req.query.limit), 10) : 25

      const result = await marketingService.getLoyaltyMembers(companyId, branchId, {
        search,
        tier,
        page,
        limit,
      })
      res.json(result)
    } catch (err) {
      next(err)
    }
  }

  async getLoyaltyTransactions(req: Request, res: Response, next: NextFunction) {
    try {
      const { companyId } = await getContext(req, res)
      if (!companyId) {
        res.status(400).json({ error: 'Company ID is required.' })
        return
      }
      const customerId = typeof req.query.customerId === 'string' && req.query.customerId.trim() ? req.query.customerId.trim() : undefined
      const transactionType = typeof req.query.transactionType === 'string' && req.query.transactionType.trim() ? req.query.transactionType.trim() : undefined
      const startDate = typeof req.query.startDate === 'string' && req.query.startDate.trim() ? req.query.startDate.trim() : undefined
      const endDate = typeof req.query.endDate === 'string' && req.query.endDate.trim() ? req.query.endDate.trim() : undefined
      const search = typeof req.query.search === 'string' && req.query.search.trim() ? req.query.search.trim() : undefined
      const page = req.query.page ? parseInt(String(req.query.page), 10) : 1
      const limit = req.query.limit ? parseInt(String(req.query.limit), 10) : 25

      const result = await marketingService.getLoyaltyTransactions(companyId, {
        customerId,
        transactionType,
        startDate,
        endDate,
        search,
        page,
        limit,
      })
      res.json(result)
    } catch (err) {
      next(err)
    }
  }

  async adjustCustomerPoints(req: Request, res: Response, next: NextFunction) {
    try {
      const { user, companyId, branchId } = await getContext(req, res)
      if (!companyId) {
        res.status(400).json({ error: 'Company ID is required.' })
        return
      }
      const validated = validateLoyaltyAdjustment(req.body)
      const result = await marketingService.adjustCustomerPoints(
        companyId,
        branchId,
        validated,
        user?.id
      )
      res.json(result)
    } catch (err) {
      next(err)
    }
  }

  async getTemplates(req: Request, res: Response, next: NextFunction) {
    try {
      const { companyId } = await getContext(req, res)
      if (!companyId) {
        res.status(400).json({ error: 'Company ID is required.' })
        return
      }
      const channel = typeof req.query.channel === 'string' && req.query.channel.trim() ? req.query.channel.trim() : undefined
      const category = typeof req.query.category === 'string' && req.query.category.trim() ? req.query.category.trim() : undefined
      const search = typeof req.query.search === 'string' && req.query.search.trim() ? req.query.search.trim() : undefined

      const templates = await marketingService.getTemplates(companyId, { channel, category, search })
      res.json(templates)
    } catch (err) {
      next(err)
    }
  }

  async createTemplate(req: Request, res: Response, next: NextFunction) {
    try {
      const { companyId, branchId } = await getContext(req, res)
      if (!companyId) {
        res.status(400).json({ error: 'Company ID is required.' })
        return
      }
      const validated = validateCommunicationTemplate(req.body)
      const template = await marketingService.createTemplate(companyId, branchId, validated)
      res.status(201).json(template)
    } catch (err) {
      next(err)
    }
  }

  async updateTemplate(req: Request, res: Response, next: NextFunction) {
    try {
      const { companyId } = await getContext(req, res)
      if (!companyId) {
        res.status(400).json({ error: 'Company ID is required.' })
        return
      }
      const id = typeof req.params.id === 'string' ? req.params.id : ''
      const template = await marketingService.updateTemplate(companyId, id, req.body)
      res.json(template)
    } catch (err) {
      next(err)
    }
  }

  async deleteTemplate(req: Request, res: Response, next: NextFunction) {
    try {
      const { companyId } = await getContext(req, res)
      if (!companyId) {
        res.status(400).json({ error: 'Company ID is required.' })
        return
      }
      const id = typeof req.params.id === 'string' ? req.params.id : ''
      await marketingService.deleteTemplate(companyId, id)
      res.json({ success: true, message: 'Template deleted.' })
    } catch (err) {
      next(err)
    }
  }

  getProviderStatus(_req: Request, res: Response) {
    const status = marketingService.getProviderStatus()
    res.json(status)
  }

  async broadcastAlert(req: Request, res: Response, next: NextFunction) {
    try {
      const { user, companyId, branchId } = await getContext(req, res)
      if (!companyId) {
        res.status(400).json({ error: 'Company ID is required.' })
        return
      }
      const validated = validateAlertBroadcast(req.body)
      const result = await marketingService.broadcastAlert(companyId, branchId, validated, user?.id)
      res.json(result)
    } catch (err) {
      next(err)
    }
  }
}

export const marketingController = new MarketingController()
