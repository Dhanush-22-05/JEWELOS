import type { Request, Response, NextFunction } from 'express'
import { accountingService, AccountingService } from './accounting.service'
import { createSuccessResponse } from '../common/types/api-response'
import {
  enforceBranchAuthorization,
  extractRequestedBranchId,
  type AuthenticatedUser,
} from '../middleware/authorization'
import { StandardPermissions } from '../common/constants/permissions'
import { ForbiddenError } from '../common/errors/app-error'

export class AccountingController {
  constructor(private readonly service: AccountingService = accountingService) {}

  private resolveScope(req: Request, res: Response, perm: string, overrideBranchId?: string) {
    const user = res.locals.authenticatedUser as AuthenticatedUser | undefined
    if (!user) {
      throw new ForbiddenError('Authentication required to access accounting.')
    }
    const requestedBranch =
      overrideBranchId ||
      extractRequestedBranchId(req) ||
      (typeof req.query.branchId === 'string' ? req.query.branchId.trim() : undefined)
    return enforceBranchAuthorization(user, requestedBranch, perm)
  }

  getDashboard = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const scope = this.resolveScope(req, res, StandardPermissions.ACCOUNTING_VIEW)
      const data = await this.service.getDashboard(scope.companyId, scope.branchId)
      res.json(createSuccessResponse(data, 'Accounting dashboard retrieved successfully.'))
    } catch (err) {
      next(err)
    }
  }

  getCustomerLedger = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const scope = this.resolveScope(req, res, StandardPermissions.ACCOUNTING_VIEW)
      const data = await this.service.getCustomerLedger(scope.companyId, scope.branchId)
      res.json(createSuccessResponse(data, 'Customer ledger entries retrieved.'))
    } catch (err) {
      next(err)
    }
  }

  getSupplierLedger = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const scope = this.resolveScope(req, res, StandardPermissions.ACCOUNTING_VIEW)
      const data = await this.service.getSupplierLedger(scope.companyId, scope.branchId)
      res.json(createSuccessResponse(data, 'Supplier ledger entries retrieved.'))
    } catch (err) {
      next(err)
    }
  }

  getGeneralLedger = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const scope = this.resolveScope(req, res, StandardPermissions.ACCOUNTING_VIEW)
      const data = await this.service.getGeneralLedger({
        companyId: scope.companyId,
        branchId: scope.branchId,
        accountId: typeof req.query.accountId === 'string' ? req.query.accountId.trim() : undefined,
        voucherType: typeof req.query.voucherType === 'string' ? req.query.voucherType.trim() : undefined,
        fromDate: typeof req.query.fromDate === 'string' ? req.query.fromDate.trim() : undefined,
        toDate: typeof req.query.toDate === 'string' ? req.query.toDate.trim() : undefined,
        search: typeof req.query.search === 'string' ? req.query.search.trim() : undefined,
      })
      res.json(createSuccessResponse(data, 'General ledger entries retrieved.'))
    } catch (err) {
      next(err)
    }
  }

  getPayments = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const scope = this.resolveScope(req, res, StandardPermissions.ACCOUNTING_VIEW)
      const data = await this.service.getPayments(scope.companyId, scope.branchId)
      res.json(createSuccessResponse(data, 'Payment entries retrieved.'))
    } catch (err) {
      next(err)
    }
  }

  getReceipts = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const scope = this.resolveScope(req, res, StandardPermissions.ACCOUNTING_VIEW)
      const data = await this.service.getReceipts(scope.companyId, scope.branchId)
      res.json(createSuccessResponse(data, 'Receipt entries retrieved.'))
    } catch (err) {
      next(err)
    }
  }

  getChartOfAccounts = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const scope = this.resolveScope(req, res, StandardPermissions.ACCOUNTING_VIEW)
      const data = await this.service.getChartOfAccounts(scope.companyId)
      res.json(createSuccessResponse(data, 'Chart of accounts retrieved.'))
    } catch (err) {
      next(err)
    }
  }

  createAccount = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const scope = this.resolveScope(req, res, StandardPermissions.ACCOUNTING_CREATE)
      const data = await this.service.createAccount(req.body, scope.companyId)
      res.status(201).json(createSuccessResponse(data, 'Account added to Chart of Accounts.'))
    } catch (err) {
      next(err)
    }
  }

  deleteAccount = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const scope = this.resolveScope(req, res, StandardPermissions.ACCOUNTING_CREATE)
      const accountId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id
      const data = await this.service.deleteAccount(accountId || '', scope.companyId)
      res.json(createSuccessResponse(data, data.message))
    } catch (err) {
      next(err)
    }
  }

  getJournal = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const scope = this.resolveScope(req, res, StandardPermissions.ACCOUNTING_VIEW)
      const data = await this.service.getJournalEntries(scope.companyId, scope.branchId)
      res.json(createSuccessResponse(data, 'Journal entries retrieved.'))
    } catch (err) {
      next(err)
    }
  }

  createJournalEntry = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const user = res.locals.authenticatedUser as AuthenticatedUser | undefined
      if (!user) {
        throw new ForbiddenError('Authentication required to create journal entry.')
      }
      const scope = this.resolveScope(req, res, StandardPermissions.ACCOUNTING_CREATE)
      const data = await this.service.createJournalEntry(
        { ...req.body, companyId: scope.companyId, branchId: scope.branchId },
        user.id
      )
      res.status(201).json(createSuccessResponse(data, 'Balanced journal entry posted successfully.'))
    } catch (err) {
      next(err)
    }
  }

  reverseJournalEntry = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const user = res.locals.authenticatedUser as AuthenticatedUser | undefined
      if (!user) {
        throw new ForbiddenError('Authentication required to reverse journal entry.')
      }
      const scope = this.resolveScope(req, res, StandardPermissions.ACCOUNTING_CREATE)
      const journalId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id
      const reason = typeof req.body.reason === 'string' ? req.body.reason : 'Manual journal reversal requested'
      const data = await this.service.reverseJournalEntry(journalId || '', reason, user.id, scope.companyId)
      res.json(createSuccessResponse(data, 'Journal entry reversed successfully.'))
    } catch (err) {
      next(err)
    }
  }

  getTrialBalance = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const scope = this.resolveScope(req, res, StandardPermissions.ACCOUNTING_VIEW)
      const asOfDate = typeof req.query.asOfDate === 'string' ? req.query.asOfDate.trim() : undefined
      const data = await this.service.getTrialBalance(scope.companyId, asOfDate)
      res.json(createSuccessResponse(data, 'Trial balance statement retrieved.'))
    } catch (err) {
      next(err)
    }
  }

  getProfitLoss = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const scope = this.resolveScope(req, res, StandardPermissions.ACCOUNTING_VIEW)
      const fromDate = typeof req.query.fromDate === 'string' ? req.query.fromDate.trim() : undefined
      const toDate = typeof req.query.toDate === 'string' ? req.query.toDate.trim() : undefined
      const data = await this.service.getProfitLoss(scope.companyId, fromDate, toDate)
      res.json(createSuccessResponse(data, 'Profit & Loss statement retrieved.'))
    } catch (err) {
      next(err)
    }
  }

  getBalanceSheet = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const scope = this.resolveScope(req, res, StandardPermissions.ACCOUNTING_VIEW)
      const asOfDate = typeof req.query.asOfDate === 'string' ? req.query.asOfDate.trim() : undefined
      const data = await this.service.getBalanceSheet(scope.companyId, asOfDate)
      res.json(createSuccessResponse(data, 'Balance Sheet statement retrieved.'))
    } catch (err) {
      next(err)
    }
  }

  getCashFlow = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const scope = this.resolveScope(req, res, StandardPermissions.ACCOUNTING_VIEW)
      const fromDate = typeof req.query.fromDate === 'string' ? req.query.fromDate.trim() : undefined
      const toDate = typeof req.query.toDate === 'string' ? req.query.toDate.trim() : undefined
      const data = await this.service.getCashFlow(scope.companyId, fromDate, toDate)
      res.json(createSuccessResponse(data, 'Cash Flow statement retrieved.'))
    } catch (err) {
      next(err)
    }
  }

  getGstDashboard = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const scope = this.resolveScope(req, res, StandardPermissions.ACCOUNTING_VIEW)
      const period = typeof req.query.period === 'string' ? req.query.period.trim() : undefined
      const data = await this.service.getGstDashboard(scope.companyId, scope.branchId, period)
      res.json(createSuccessResponse(data, 'GST dashboard retrieved.'))
    } catch (err) {
      next(err)
    }
  }

  getGstr1 = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const scope = this.resolveScope(req, res, StandardPermissions.ACCOUNTING_VIEW)
      const period = typeof req.query.period === 'string' ? req.query.period.trim() : undefined
      const data = await this.service.getGstr1(scope.companyId, scope.branchId, period)
      res.json(createSuccessResponse(data, 'GSTR-1 report retrieved.'))
    } catch (err) {
      next(err)
    }
  }

  getGstr3b = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const scope = this.resolveScope(req, res, StandardPermissions.ACCOUNTING_VIEW)
      const period = typeof req.query.period === 'string' ? req.query.period.trim() : undefined
      const data = await this.service.getGstr3b(scope.companyId, scope.branchId, period)
      res.json(createSuccessResponse(data, 'GSTR-3B report retrieved.'))
    } catch (err) {
      next(err)
    }
  }

  createPayment = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const user = res.locals.authenticatedUser as AuthenticatedUser | undefined
      if (!user) {
        throw new ForbiddenError('Authentication required to create payment.')
      }
      const overrideBranch = typeof req.body.branchId === 'string' ? req.body.branchId.trim() : undefined
      const scope = this.resolveScope(req, res, StandardPermissions.ACCOUNTING_CREATE, overrideBranch)
      const userId = user.id

      const data = await this.service.createPayment(
        { ...req.body, companyId: scope.companyId, branchId: scope.branchId },
        userId
      )
      res.status(201).json(createSuccessResponse(data, 'Payment entry created successfully.'))
    } catch (err) {
      next(err)
    }
  }

  createReceipt = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const user = res.locals.authenticatedUser as AuthenticatedUser | undefined
      if (!user) {
        throw new ForbiddenError('Authentication required to create receipt.')
      }
      const overrideBranch = typeof req.body.branchId === 'string' ? req.body.branchId.trim() : undefined
      const scope = this.resolveScope(req, res, StandardPermissions.ACCOUNTING_CREATE, overrideBranch)
      const userId = user.id

      const data = await this.service.createReceipt(
        { ...req.body, companyId: scope.companyId, branchId: scope.branchId },
        userId
      )
      res.status(201).json(createSuccessResponse(data, 'Receipt voucher created successfully.'))
    } catch (err) {
      next(err)
    }
  }
}

export const accountingController = new AccountingController()
