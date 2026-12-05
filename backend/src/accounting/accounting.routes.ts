import { Router } from 'express'
import { accountingController } from './accounting.controller'
import { requireAuth } from '../middleware/require-auth'
import { requirePermission } from '../middleware/authorization'
import { StandardPermissions } from '../common/constants/permissions'

export const accountingRoutes = Router()

accountingRoutes.use(requireAuth)

// Dashboard
accountingRoutes.get(
  '/dashboard',
  requirePermission(StandardPermissions.ACCOUNTING_VIEW),
  accountingController.getDashboard
)

// Chart of Accounts
accountingRoutes.get(
  '/chart-of-accounts',
  requirePermission(StandardPermissions.ACCOUNTING_VIEW),
  accountingController.getChartOfAccounts
)

accountingRoutes.post(
  '/chart-of-accounts',
  requirePermission(StandardPermissions.ACCOUNTING_CREATE),
  accountingController.createAccount
)

accountingRoutes.delete(
  '/chart-of-accounts/:id',
  requirePermission(StandardPermissions.ACCOUNTING_CREATE),
  accountingController.deleteAccount
)

// Journal Entries
accountingRoutes.get(
  '/journal',
  requirePermission(StandardPermissions.ACCOUNTING_VIEW),
  accountingController.getJournal
)

accountingRoutes.post(
  '/journal',
  requirePermission(StandardPermissions.ACCOUNTING_CREATE),
  accountingController.createJournalEntry
)

accountingRoutes.post(
  '/journal/:id/reverse',
  requirePermission(StandardPermissions.ACCOUNTING_CREATE),
  accountingController.reverseJournalEntry
)

// Financial Statements & Reports
accountingRoutes.get(
  '/reports/trial-balance',
  requirePermission(StandardPermissions.ACCOUNTING_VIEW),
  accountingController.getTrialBalance
)

accountingRoutes.get(
  '/reports/profit-loss',
  requirePermission(StandardPermissions.ACCOUNTING_VIEW),
  accountingController.getProfitLoss
)

accountingRoutes.get(
  '/reports/balance-sheet',
  requirePermission(StandardPermissions.ACCOUNTING_VIEW),
  accountingController.getBalanceSheet
)

accountingRoutes.get(
  '/reports/cash-flow',
  requirePermission(StandardPermissions.ACCOUNTING_VIEW),
  accountingController.getCashFlow
)

// GST Returns & Tax Reporting
accountingRoutes.get(
  '/gst/dashboard',
  requirePermission(StandardPermissions.ACCOUNTING_VIEW),
  accountingController.getGstDashboard
)

accountingRoutes.get(
  '/gst/gstr1',
  requirePermission(StandardPermissions.ACCOUNTING_VIEW),
  accountingController.getGstr1
)

accountingRoutes.get(
  '/gst/gstr3b',
  requirePermission(StandardPermissions.ACCOUNTING_VIEW),
  accountingController.getGstr3b
)

// Ledgers
accountingRoutes.get(
  '/customer-ledger',
  requirePermission(StandardPermissions.ACCOUNTING_VIEW),
  accountingController.getCustomerLedger
)

accountingRoutes.get(
  '/supplier-ledger',
  requirePermission(StandardPermissions.ACCOUNTING_VIEW),
  accountingController.getSupplierLedger
)

accountingRoutes.get(
  '/general-ledger',
  requirePermission(StandardPermissions.ACCOUNTING_VIEW),
  accountingController.getGeneralLedger
)

// Payments & Receipts
accountingRoutes.get(
  '/payments',
  requirePermission(StandardPermissions.ACCOUNTING_VIEW),
  accountingController.getPayments
)

accountingRoutes.post(
  '/payments',
  requirePermission(StandardPermissions.ACCOUNTING_CREATE),
  accountingController.createPayment
)

accountingRoutes.get(
  '/receipts',
  requirePermission(StandardPermissions.ACCOUNTING_VIEW),
  accountingController.getReceipts
)

accountingRoutes.post(
  '/receipts',
  requirePermission(StandardPermissions.ACCOUNTING_CREATE),
  accountingController.createReceipt
)
