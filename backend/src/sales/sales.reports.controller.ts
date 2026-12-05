import type { Request, Response, NextFunction } from 'express'
import { salesReportsService, SalesReportsService, type ReportFilterOptions } from './sales.reports.service'
import { createSuccessResponse } from '../common/types/api-response'
import { buildTenantScopeTerms, extractRequestedBranchId, type AuthenticatedUser } from '../middleware/authorization'
import { ForbiddenError } from '../common/errors/app-error'
import { StandardPermissions } from '../common/constants/permissions'
import type { Prisma } from '@prisma/client'

export class SalesReportsController {
  constructor(private readonly service: SalesReportsService = salesReportsService) {}

  private extractTenantScope<T>(req: Request, res: Response, permission: string): T {
    const user = res.locals.authenticatedUser as AuthenticatedUser | undefined
    if (!user) {
      throw new ForbiddenError('Authentication required to access sales report resources.')
    }

    const companyId = typeof req.query.companyId === 'string' ? req.query.companyId.trim() : undefined
    const branchId = extractRequestedBranchId(req)

    const terms = buildTenantScopeTerms(user.grants, permission, {
      ...(companyId ? { companyId } : {}),
      ...(branchId ? { branchId } : {}),
    })

    if (!terms) {
      throw new ForbiddenError('You do not have permission to access sales reports in this scope.')
    }

    const userCompanyIds = Array.from(new Set(user.grants.map(g => g.companyId).filter(Boolean)))
    const normalizedTerms = terms.map(term => {
      const termWithCompany: any = { ...term }
      if (!termWithCompany.companyId) {
        if (userCompanyIds.length === 1) {
          termWithCompany.companyId = userCompanyIds[0]
        } else if (userCompanyIds.length > 1) {
          termWithCompany.companyId = { in: userCompanyIds }
        }
      }
      return termWithCompany
    })

    return (normalizedTerms.length === 1 ? normalizedTerms[0] : { OR: normalizedTerms }) as unknown as T
  }

  private parseFilters(req: Request): ReportFilterOptions {
    return {
      startDate: typeof req.query.startDate === 'string' ? req.query.startDate.trim() : undefined,
      endDate: typeof req.query.endDate === 'string' ? req.query.endDate.trim() : undefined,
      preset: req.query.preset as ReportFilterOptions['preset'],
      branchId: extractRequestedBranchId(req),
      companyId: typeof req.query.companyId === 'string' ? req.query.companyId.trim() : undefined,
      metal: typeof req.query.metal === 'string' ? req.query.metal.trim() : undefined,
      purity: typeof req.query.purity === 'string' ? req.query.purity.trim() : undefined,
      status: typeof req.query.status === 'string' ? req.query.status.trim() : undefined,
      paymentMode: typeof req.query.paymentMode === 'string' ? req.query.paymentMode.trim() : undefined,
      paymentStatus: typeof req.query.paymentStatus === 'string' ? req.query.paymentStatus.trim() : undefined,
      search: typeof req.query.search === 'string' ? req.query.search.trim() : undefined,
      page: req.query.page ? parseInt(String(req.query.page), 10) : 1,
      limit: req.query.limit ? parseInt(String(req.query.limit), 10) : 50,
    }
  }

  getSalesSummary = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const scope = this.extractTenantScope<Prisma.SalesInvoiceWhereInput>(req, res, StandardPermissions.SALES_VIEW)
      const filters = this.parseFilters(req)
      const data = await this.service.getSalesSummary(scope, filters)
      res.json(createSuccessResponse(data, 'Sales summary report retrieved successfully.'))
    } catch (err) {
      next(err)
    }
  }

  getInvoiceDetails = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const scope = this.extractTenantScope<Prisma.SalesInvoiceWhereInput>(req, res, StandardPermissions.SALES_VIEW)
      const filters = this.parseFilters(req)
      const data = await this.service.getInvoiceDetails(scope, filters)
      res.json(createSuccessResponse(data, 'Sales invoice details report retrieved successfully.', {
        page: data.page,
        limit: data.limit,
        total: data.total,
        totalPages: data.totalPages,
      }))
    } catch (err) {
      next(err)
    }
  }

  getMetalWeights = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const scope = this.extractTenantScope<Prisma.SalesInvoiceWhereInput>(req, res, StandardPermissions.SALES_VIEW)
      const filters = this.parseFilters(req)
      const data = await this.service.getMetalWeights(scope, filters)
      res.json(createSuccessResponse(data, 'Gold and silver weight sales report retrieved successfully.'))
    } catch (err) {
      next(err)
    }
  }

  getPaymentsOutstanding = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const scope = this.extractTenantScope<Prisma.SalesInvoiceWhereInput>(req, res, StandardPermissions.SALES_VIEW)
      const filters = this.parseFilters(req)
      const data = await this.service.getPaymentsOutstanding(scope, filters)
      res.json(createSuccessResponse(data, 'Payment and outstanding balance report retrieved successfully.'))
    } catch (err) {
      next(err)
    }
  }

  getProfitMakingCharges = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const scope = this.extractTenantScope<Prisma.SalesInvoiceWhereInput>(req, res, StandardPermissions.SALES_VIEW)
      const filters = this.parseFilters(req)
      const data = await this.service.getProfitMakingCharges(scope, filters)
      res.json(createSuccessResponse(data, 'Profit and making charges report retrieved successfully.'))
    } catch (err) {
      next(err)
    }
  }

  getOverview = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const scope = this.extractTenantScope<Prisma.SalesInvoiceWhereInput>(req, res, StandardPermissions.SALES_VIEW)
      const filters = this.parseFilters(req)
      const [summary, invoices] = await Promise.all([
        this.service.getSalesSummary(scope, filters),
        this.service.getInvoiceDetails(scope, { ...filters, limit: 10 }),
      ])
      res.json(createSuccessResponse({ summary, recentInvoices: invoices.invoices }, 'Sales overview retrieved successfully.'))
    } catch (err) {
      next(err)
    }
  }
}

export const salesReportsController = new SalesReportsController()

