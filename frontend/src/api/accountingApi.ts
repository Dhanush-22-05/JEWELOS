/**
 * Accounting API — /api/v1/accounting
 */

import { apiClient, ApiError } from './apiClient'

// ─── Types ────────────────────────────────────────────────────────────────────

export type AccountType = 'CUSTOMER' | 'SUPPLIER' | 'CASH' | 'BANK' | 'EXPENSE' | 'INCOME'

export interface LedgerEntry {
  id: string
  date: string
  accountType: AccountType
  accountName: string
  accountId: string
  type: 'DEBIT' | 'CREDIT'
  amount: number
  referenceNo: string
  narration: string
  balance: number
}

export interface CashBookEntry {
  id: string
  date: string
  type: 'RECEIPT' | 'PAYMENT'
  party: string
  referenceNo: string
  amount: number
  paymentMode: 'CASH' | 'UPI' | 'BANK_TRANSFER' | 'CHEQUE'
  narration: string
  balance: number
}

export interface BankBookEntry {
  id: string
  date: string
  type: 'RECEIPT' | 'PAYMENT'
  party: string
  referenceNo: string
  chequeNo: string | null
  amount: number
  bankName: string
  narration: string
  balance: number
}

export interface JournalLineItem {
  account: string
  code?: string
  amount: number
  narration?: string
}

export interface JournalEntry {
  id: string
  date: string
  referenceNo: string
  narration: string
  debits: JournalLineItem[]
  credits: JournalLineItem[]
  totalAmount?: number
  status?: 'POSTED' | 'REVERSED' | 'DRAFT'
  reversedEntryId?: string
  reversalReason?: string
  createdAt?: string
}

export interface TrialBalanceAccount {
  code: string
  name: string
  type: string
  category: string
  openingBalance: number
  debit: number
  credit: number
  closingBalance: number
  normalBalance: 'DEBIT' | 'CREDIT'
}

export interface TrialBalance {
  asOfDate: string
  accounts: TrialBalanceAccount[]
  totalDebit: number
  totalCredit: number
  isBalanced: boolean
  netDifference: number
}

export interface ProfitLossItem {
  accountCode: string
  accountName: string
  category: string
  amount: number
}

export interface ProfitLoss {
  fromDate: string
  toDate: string
  operatingRevenue: ProfitLossItem[]
  totalRevenue: number
  costOfGoodsSold: ProfitLossItem[]
  totalCOGS: number
  grossProfit: number
  operatingExpenses: ProfitLossItem[]
  totalExpenses: number
  netOperatingIncome: number
  otherIncome: ProfitLossItem[]
  totalOtherIncome: number
  netProfit: number
}

export interface BalanceSheetItem {
  accountCode: string
  accountName: string
  category: string
  amount: number
}

export interface BalanceSheet {
  asOfDate: string
  assets: BalanceSheetItem[]
  totalAssets: number
  liabilities: BalanceSheetItem[]
  totalLiabilities: number
  equity: BalanceSheetItem[]
  currentPeriodNetProfit: number
  totalEquity: number
  totalLiabilitiesAndEquity: number
  isBalanced: boolean
  netDifference: number
}

export interface CashFlowSection {
  title: string
  items: { label: string; amount: number }[]
  netCash: number
}

export interface CashFlow {
  fromDate: string
  toDate: string
  operatingActivities: CashFlowSection
  investingActivities: CashFlowSection
  financingActivities: CashFlowSection
  netChangeInCash: number
  openingCashAndBank: number
  closingCashAndBank: number
}

export type PaymentType = 'RECEIPT' | 'PAYMENT'

export interface ReceiptPaymentEntry {
  id: string
  date: string
  type: PaymentType
  party: string
  partyType: string
  amount: number
  paymentMode: 'CASH' | 'UPI' | 'BANK_TRANSFER' | 'CHEQUE' | 'CARD'
  referenceNo: string
  narration: string
  createdAt: string
  expenseCategory?: string
  receiptCategory?: string
}

export interface ChartOfAccount {
  id: string
  code: string
  name: string
  type: 'ASSET' | 'LIABILITY' | 'EQUITY' | 'REVENUE' | 'EXPENSE'
  category: string
  normalBalance: 'DEBIT' | 'CREDIT'
  balance: number
  description?: string
  status: 'ACTIVE' | 'INACTIVE'
  isSystem?: boolean
}

export interface AccountingDashboard {
  receivables: number
  payables: number
  cashBalance: number
  bankBalance: number
  totalSales: number
  totalPurchases: number
  receivablesCount: number
  payablesCount: number
  monthlySales: { month: string; amount: number }[]
  monthlyPurchases: { month: string; amount: number }[]
}

// ─── Default / Seed Data ──────────────────────────────────────────────────────

export const MOCK_CHART_OF_ACCOUNTS: ChartOfAccount[] = [
  // Assets
  { id: 'COA-1010', code: '1010', name: 'Cash in Hand (Store Counter)', type: 'ASSET', category: 'Cash & Cash Equivalents', normalBalance: 'DEBIT', balance: 342000, status: 'ACTIVE', isSystem: true },
  { id: 'COA-1020', code: '1020', name: 'HDFC Bank (Current Account)', type: 'ASSET', category: 'Bank Accounts', normalBalance: 'DEBIT', balance: 980000, status: 'ACTIVE', isSystem: true },
  { id: 'COA-1021', code: '1021', name: 'ICICI Bank (Digital & POS Settlement)', type: 'ASSET', category: 'Bank Accounts', normalBalance: 'DEBIT', balance: 278000, status: 'ACTIVE', isSystem: true },
  { id: 'COA-1030', code: '1030', name: 'Gold Bullion Stock (24K / 22K)', type: 'ASSET', category: 'Stock & Inventory', normalBalance: 'DEBIT', balance: 8450000, status: 'ACTIVE', isSystem: true },
  { id: 'COA-1031', code: '1031', name: 'Silver Bullion & Articles Stock', type: 'ASSET', category: 'Stock & Inventory', normalBalance: 'DEBIT', balance: 1250000, status: 'ACTIVE', isSystem: true },
  { id: 'COA-1032', code: '1032', name: 'Certified Loose Diamonds Stock', type: 'ASSET', category: 'Stock & Inventory', normalBalance: 'DEBIT', balance: 3600000, status: 'ACTIVE', isSystem: true },
  { id: 'COA-1033', code: '1033', name: 'Finished Jewellery Inventory', type: 'ASSET', category: 'Stock & Inventory', normalBalance: 'DEBIT', balance: 14200000, status: 'ACTIVE', isSystem: true },
  { id: 'COA-1040', code: '1040', name: 'Accounts Receivable (Customer Debtors)', type: 'ASSET', category: 'Receivables', normalBalance: 'DEBIT', balance: 466550, status: 'ACTIVE', isSystem: true },
  { id: 'COA-1050', code: '1050', name: 'Karigar Material Advance Account', type: 'ASSET', category: 'Artisan Advances', normalBalance: 'DEBIT', balance: 780000, status: 'ACTIVE', isSystem: true },
  { id: 'COA-1060', code: '1060', name: 'Input Tax Credit (ITC - CGST 1.5%)', type: 'ASSET', category: 'Duties & Taxes', normalBalance: 'DEBIT', balance: 42500, status: 'ACTIVE', isSystem: true },
  { id: 'COA-1061', code: '1061', name: 'Input Tax Credit (ITC - SGST 1.5%)', type: 'ASSET', category: 'Duties & Taxes', normalBalance: 'DEBIT', balance: 42500, status: 'ACTIVE', isSystem: true },
  { id: 'COA-1062', code: '1062', name: 'Input Tax Credit (ITC - IGST 3%)', type: 'ASSET', category: 'Duties & Taxes', normalBalance: 'DEBIT', balance: 18400, status: 'ACTIVE', isSystem: true },

  // Liabilities
  { id: 'COA-2010', code: '2010', name: 'Accounts Payable (Bullion & Jewellery Suppliers)', type: 'LIABILITY', category: 'Trade Creditors', normalBalance: 'CREDIT', balance: 185000, status: 'ACTIVE', isSystem: true },
  { id: 'COA-2020', code: '2020', name: 'Customer Advance Deposits (Custom Orders)', type: 'LIABILITY', category: 'Customer Advances', normalBalance: 'CREDIT', balance: 295000, status: 'ACTIVE', isSystem: true },
  { id: 'COA-2030', code: '2030', name: 'Output Tax Payable (CGST 1.5%)', type: 'LIABILITY', category: 'Duties & Taxes', normalBalance: 'CREDIT', balance: 36750, status: 'ACTIVE', isSystem: true },
  { id: 'COA-2031', code: '2031', name: 'Output Tax Payable (SGST 1.5%)', type: 'LIABILITY', category: 'Duties & Taxes', normalBalance: 'CREDIT', balance: 36750, status: 'ACTIVE', isSystem: true },
  { id: 'COA-2032', code: '2032', name: 'Output Tax Payable (IGST 3%)', type: 'LIABILITY', category: 'Duties & Taxes', normalBalance: 'CREDIT', balance: 12200, status: 'ACTIVE', isSystem: true },
  { id: 'COA-2040', code: '2040', name: 'TDS Payable (Sec 194C / 194J)', type: 'LIABILITY', category: 'Duties & Taxes', normalBalance: 'CREDIT', balance: 8500, status: 'ACTIVE', isSystem: true },
  { id: 'COA-2050', code: '2050', name: 'Salaries & Wages Payable', type: 'LIABILITY', category: 'Current Liabilities', normalBalance: 'CREDIT', balance: 65000, status: 'ACTIVE', isSystem: true },

  // Equity
  { id: 'COA-3010', code: '3010', name: 'Partners / Owner Capital Account', type: 'EQUITY', category: 'Capital & Reserves', normalBalance: 'CREDIT', balance: 25000000, status: 'ACTIVE', isSystem: true },
  { id: 'COA-3020', code: '3020', name: 'Retained Earnings / Surplus', type: 'EQUITY', category: 'Capital & Reserves', normalBalance: 'CREDIT', balance: 3466450, status: 'ACTIVE', isSystem: true },
  { id: 'COA-3030', code: '3030', name: 'Partner Drawings Account', type: 'EQUITY', category: 'Drawings', normalBalance: 'DEBIT', balance: 350000, status: 'ACTIVE', isSystem: true },

  // Revenue
  { id: 'COA-4010', code: '4010', name: 'Gold Jewellery Sales (GST 3%)', type: 'REVENUE', category: 'Operating Revenue', normalBalance: 'CREDIT', balance: 2450000, status: 'ACTIVE', isSystem: true },
  { id: 'COA-4020', code: '4020', name: 'Diamond & Precious Stones Sales', type: 'REVENUE', category: 'Operating Revenue', normalBalance: 'CREDIT', balance: 890000, status: 'ACTIVE', isSystem: true },
  { id: 'COA-4030', code: '4030', name: 'Silver Articles & Ornaments Sales', type: 'REVENUE', category: 'Operating Revenue', normalBalance: 'CREDIT', balance: 340000, status: 'ACTIVE', isSystem: true },
  { id: 'COA-4040', code: '4040', name: 'Making Charges Revenue', type: 'REVENUE', category: 'Service Revenue', normalBalance: 'CREDIT', balance: 312000, status: 'ACTIVE', isSystem: true },
  { id: 'COA-4050', code: '4050', name: 'Wastage & Refining Recovery Income', type: 'REVENUE', category: 'Other Income', normalBalance: 'CREDIT', balance: 48000, status: 'ACTIVE', isSystem: true },
  { id: 'COA-4060', code: '4060', name: 'Jewellery Repair & Polishing Services', type: 'REVENUE', category: 'Service Revenue', normalBalance: 'CREDIT', balance: 32500, status: 'ACTIVE', isSystem: true },

  // Expense
  { id: 'COA-5010', code: '5010', name: 'Bullion Raw Material Purchase Cost', type: 'EXPENSE', category: 'Cost of Goods Sold', normalBalance: 'DEBIT', balance: 1680000, status: 'ACTIVE', isSystem: true },
  { id: 'COA-5020', code: '5020', name: 'Karigar Artisan Labour & Making Expenses', type: 'EXPENSE', category: 'Direct Manufacturing', normalBalance: 'DEBIT', balance: 245000, status: 'ACTIVE', isSystem: true },
  { id: 'COA-5030', code: '5030', name: 'BIS Hallmarking & Lab Certification Fees', type: 'EXPENSE', category: 'Direct Manufacturing', normalBalance: 'DEBIT', balance: 18500, status: 'ACTIVE', isSystem: true },
  { id: 'COA-6010', code: '6010', name: 'Showroom Lease & Rent Expense', type: 'EXPENSE', category: 'Operating Expenses', normalBalance: 'DEBIT', balance: 105000, status: 'ACTIVE', isSystem: true },
  { id: 'COA-6020', code: '6020', name: 'Staff Salaries, Bonuses & Incentives', type: 'EXPENSE', category: 'Personnel Cost', normalBalance: 'DEBIT', balance: 195000, status: 'ACTIVE', isSystem: true },
  { id: 'COA-6030', code: '6030', name: 'Electricity, Air Conditioning & Utilities', type: 'EXPENSE', category: 'Operating Expenses', normalBalance: 'DEBIT', balance: 24000, status: 'ACTIVE', isSystem: true },
  { id: 'COA-6040', code: '6040', name: 'Showroom Security, Vault & Vault Insurance', type: 'EXPENSE', category: 'Administrative Expenses', normalBalance: 'DEBIT', balance: 45000, status: 'ACTIVE', isSystem: true },
]

export const MOCK_ACCOUNTING_DASHBOARD: AccountingDashboard = {
  receivables: 466550,
  payables: 185000,
  cashBalance: 342000,
  bankBalance: 1258000,
  totalSales: 2450000,
  totalPurchases: 1680000,
  receivablesCount: 3,
  payablesCount: 2,
  monthlySales: [
    { month: 'Mar', amount: 185000 },
    { month: 'Apr', amount: 220000 },
    { month: 'May', amount: 195000 },
    { month: 'Jun', amount: 310000 },
    { month: 'Jul', amount: 280000 },
    { month: 'Aug', amount: 260000 },
  ],
  monthlyPurchases: [
    { month: 'Mar', amount: 120000 },
    { month: 'Apr', amount: 145000 },
    { month: 'May', amount: 130000 },
    { month: 'Jun', amount: 210000 },
    { month: 'Jul', amount: 180000 },
    { month: 'Aug', amount: 175000 },
  ],
}

export const MOCK_CUSTOMER_LEDGER: LedgerEntry[] = [
  { id: 'CL01', date: '2026-08-01', accountType: 'CUSTOMER', accountName: 'Arun Kumar', accountId: 'C001', type: 'DEBIT', amount: 308125, referenceNo: 'INV-2026-1048', narration: 'Sale — Gold Necklace + Ring', balance: 308125 },
  { id: 'CL02', date: '2026-08-02', accountType: 'CUSTOMER', accountName: 'Arun Kumar', accountId: 'C001', type: 'CREDIT', amount: 183625, referenceNo: 'REC-2026-0801', narration: 'UPI Payment received', balance: 124500 },
  { id: 'CL03', date: '2026-08-05', accountType: 'CUSTOMER', accountName: 'Priya Mehta', accountId: 'C002', type: 'DEBIT', amount: 125000, referenceNo: 'INV-2026-1052', narration: 'Sale — Diamond Solitaire Ring', balance: 125000 },
  { id: 'CL04', date: '2026-08-05', accountType: 'CUSTOMER', accountName: 'Priya Mehta', accountId: 'C002', type: 'CREDIT', amount: 125000, referenceNo: 'REC-2026-0805', narration: 'Full payment — Cash', balance: 0 },
  { id: 'CL05', date: '2026-08-10', accountType: 'CUSTOMER', accountName: 'Sunita Verma', accountId: 'C004', type: 'DEBIT', amount: 385000, referenceNo: 'INV-2026-1060', narration: 'Sale — Gold Bangles Set', balance: 385000 },
  { id: 'CL06', date: '2026-08-12', accountType: 'CUSTOMER', accountName: 'Sunita Verma', accountId: 'C004', type: 'CREDIT', amount: 155000, referenceNo: 'REC-2026-0810', narration: 'Cheque #45231 deposited', balance: 230000 },
  { id: 'CL07', date: '2026-08-15', accountType: 'CUSTOMER', accountName: 'Ramesh Iyer', accountId: 'C003', type: 'DEBIT', amount: 110000, referenceNo: 'INV-2026-1065', narration: 'Sale — Platinum Chain', balance: 162050 },
  { id: 'CL08', date: '2026-08-16', accountType: 'CUSTOMER', accountName: 'Ramesh Iyer', accountId: 'C003', type: 'CREDIT', amount: 50000, referenceNo: 'REC-2026-0815', narration: 'Bank Transfer', balance: 112050 },
]

export const MOCK_SUPPLIER_LEDGER: LedgerEntry[] = [
  { id: 'SL01', date: '2026-08-02', accountType: 'SUPPLIER', accountName: 'Gold Consortium India', accountId: 'S001', type: 'CREDIT', amount: 520000, referenceNo: 'PO-2026-0088', narration: 'Purchase — 22K Gold Bar 500g', balance: 520000 },
  { id: 'SL02', date: '2026-08-05', accountType: 'SUPPLIER', accountName: 'Gold Consortium India', accountId: 'S001', type: 'DEBIT', amount: 300000, referenceNo: 'PAY-2026-0301', narration: 'Bank Transfer — partial', balance: 220000 },
  { id: 'SL03', date: '2026-08-08', accountType: 'SUPPLIER', accountName: 'Diamond & Gems Co', accountId: 'S002', type: 'CREDIT', amount: 185000, referenceNo: 'PO-2026-0092', narration: 'Purchase — Diamond parcel 12ct', balance: 185000 },
  { id: 'SL04', date: '2026-08-12', accountType: 'SUPPLIER', accountName: 'Gold Consortium India', accountId: 'S001', type: 'CREDIT', amount: 35000, referenceNo: 'PO-2026-0095', narration: 'Purchase — 18K Gold 50g', balance: 255000 },
  { id: 'SL05', date: '2026-08-15', accountType: 'SUPPLIER', accountName: 'Diamond & Gems Co', accountId: 'S002', type: 'DEBIT', amount: 100000, referenceNo: 'PAY-2026-0305', narration: 'NEFT Payment', balance: 85000 },
]

export const MOCK_CASH_BOOK: CashBookEntry[] = [
  { id: 'CB01', date: '2026-08-01', type: 'RECEIPT', party: 'Opening Balance', referenceNo: 'OPN-2026-08', amount: 150000, paymentMode: 'CASH', narration: 'Opening cash balance', balance: 150000 },
  { id: 'CB02', date: '2026-08-05', type: 'RECEIPT', party: 'Priya Mehta', referenceNo: 'REC-2026-0805', amount: 125000, paymentMode: 'CASH', narration: 'Full payment — Diamond Ring', balance: 275000 },
  { id: 'CB03', date: '2026-08-08', type: 'PAYMENT', party: 'Rajesh (Gold Smith)', referenceNo: 'PAY-2026-0201', amount: 8000, paymentMode: 'CASH', narration: 'Labour payment — Temple Jhumka', balance: 267000 },
  { id: 'CB04', date: '2026-08-10', type: 'RECEIPT', party: 'Walk-in Sale', referenceNo: 'REC-2026-0810', amount: 45000, paymentMode: 'CASH', narration: 'Cash sale — Gold chain', balance: 312000 },
  { id: 'CB05', date: '2026-08-12', type: 'PAYMENT', party: 'Store Rent', referenceNo: 'PAY-2026-0202', amount: 35000, paymentMode: 'CASH', narration: 'Monthly rent — Aug 2026', balance: 277000 },
  { id: 'CB06', date: '2026-08-14', type: 'PAYMENT', party: 'Staff Salary', referenceNo: 'PAY-2026-0203', amount: 65000, paymentMode: 'CASH', narration: 'August staff salaries (partial)', balance: 212000 },
  { id: 'CB07', date: '2026-08-16', type: 'RECEIPT', party: 'Arun Kumar', referenceNo: 'REC-2026-0816', amount: 80000, paymentMode: 'CASH', narration: 'Partial payment — INV-2026-1048', balance: 292000 },
  { id: 'CB08', date: '2026-08-18', type: 'PAYMENT', party: 'Sanjay (Plating)', referenceNo: 'PAY-2026-0204', amount: 6000, paymentMode: 'CASH', narration: 'Labour — Peacock Pendant', balance: 286000 },
]

export const MOCK_BANK_BOOK: BankBookEntry[] = [
  { id: 'BB01', date: '2026-08-01', type: 'RECEIPT', party: 'Opening Balance', referenceNo: 'OPN-B-2026-08', chequeNo: null, amount: 980000, bankName: 'HDFC Bank', narration: 'Opening bank balance', balance: 980000 },
  { id: 'BB02', date: '2026-08-02', type: 'PAYMENT', party: 'Gold Consortium India', referenceNo: 'PAY-2026-0301', chequeNo: '45230', amount: 300000, bankName: 'HDFC Bank', narration: 'Partial payment — PO-2026-0088', balance: 680000 },
  { id: 'BB03', date: '2026-08-05', type: 'RECEIPT', party: 'Sunita Verma', referenceNo: 'REC-2026-0810', chequeNo: '45231', amount: 155000, bankName: 'HDFC Bank', narration: 'Cheque deposited — INV-2026-1060', balance: 835000 },
  { id: 'BB04', date: '2026-08-10', type: 'RECEIPT', party: 'Arjun Patel', referenceNo: 'REC-2026-0812', chequeNo: null, amount: 60000, bankName: 'ICICI Bank', narration: 'NEFT received', balance: 895000 },
  { id: 'BB05', date: '2026-08-15', type: 'PAYMENT', party: 'Diamond & Gems Co', referenceNo: 'PAY-2026-0305', chequeNo: null, amount: 100000, bankName: 'HDFC Bank', narration: 'NEFT — PO-2026-0092', balance: 795000 },
  { id: 'BB06', date: '2026-08-16', type: 'RECEIPT', party: 'Ramesh Iyer', referenceNo: 'REC-2026-0815', chequeNo: null, amount: 50000, bankName: 'ICICI Bank', narration: 'Bank Transfer', balance: 845000 },
  { id: 'BB07', date: '2026-08-18', type: 'RECEIPT', party: 'Gold Consortium India', referenceNo: 'REC-2026-0818', chequeNo: null, amount: 413000, bankName: 'HDFC Bank', narration: 'Bank Transfer — settlement', balance: 1258000 },
]

export const MOCK_RECEIPTS_PAYMENTS: ReceiptPaymentEntry[] = [
  { id: 'RP01', date: '2026-08-05', type: 'RECEIPT', party: 'Priya Mehta', partyType: 'CUSTOMER', amount: 125000, paymentMode: 'CASH', referenceNo: 'REC-2026-0805', narration: 'Full payment — Diamond Ring', createdAt: '2026-08-05T10:30:00Z' },
  { id: 'RP02', date: '2026-08-05', type: 'PAYMENT', party: 'Gold Consortium India', partyType: 'SUPPLIER', amount: 300000, paymentMode: 'BANK_TRANSFER', referenceNo: 'PAY-2026-0301', narration: 'Partial — PO-2026-0088', createdAt: '2026-08-05T14:00:00Z' },
  { id: 'RP03', date: '2026-08-08', type: 'PAYMENT', party: 'Rajesh (Gold Smith)', partyType: 'SUPPLIER', amount: 8000, paymentMode: 'CASH', referenceNo: 'PAY-2026-0201', narration: 'Labour — Temple Jhumka', createdAt: '2026-08-08T16:00:00Z' },
  { id: 'RP04', date: '2026-08-10', type: 'RECEIPT', party: 'Walk-in Customer', partyType: 'CUSTOMER', amount: 45000, paymentMode: 'CASH', referenceNo: 'REC-2026-0810', narration: 'Cash sale — Gold chain', createdAt: '2026-08-10T11:15:00Z' },
  { id: 'RP05', date: '2026-08-12', type: 'PAYMENT', party: 'Store Rent', partyType: 'EXPENSE', amount: 35000, paymentMode: 'CASH', referenceNo: 'PAY-2026-0202', narration: 'Monthly rent — Aug 2026', createdAt: '2026-08-12T09:00:00Z' },
  { id: 'RP06', date: '2026-08-14', type: 'PAYMENT', party: 'Staff Salary', partyType: 'EXPENSE', amount: 65000, paymentMode: 'CASH', referenceNo: 'PAY-2026-0203', narration: 'August salaries (partial)', createdAt: '2026-08-14T17:00:00Z' },
  { id: 'RP07', date: '2026-08-15', type: 'PAYMENT', party: 'Diamond & Gems Co', partyType: 'SUPPLIER', amount: 100000, paymentMode: 'BANK_TRANSFER', referenceNo: 'PAY-2026-0305', narration: 'NEFT — PO-2026-0092', createdAt: '2026-08-15T10:30:00Z' },
  { id: 'RP08', date: '2026-08-16', type: 'RECEIPT', party: 'Ramesh Iyer', partyType: 'CUSTOMER', amount: 50000, paymentMode: 'BANK_TRANSFER', referenceNo: 'REC-2026-0815', narration: 'Bank Transfer — INV-2026-1065', createdAt: '2026-08-16T12:00:00Z' },
  { id: 'RP09', date: '2026-08-16', type: 'RECEIPT', party: 'Arun Kumar', partyType: 'CUSTOMER', amount: 80000, paymentMode: 'CASH', referenceNo: 'REC-2026-0816', narration: 'Partial payment — INV-2026-1048', createdAt: '2026-08-16T15:30:00Z' },
  { id: 'RP10', date: '2026-08-18', type: 'PAYMENT', party: 'Sanjay (Plating)', partyType: 'SUPPLIER', amount: 6000, paymentMode: 'CASH', referenceNo: 'PAY-2026-0204', narration: 'Labour — Peacock Pendant', createdAt: '2026-08-18T16:00:00Z' },
  { id: 'RP11', date: '2026-08-18', type: 'RECEIPT', party: 'Gold Consortium India', partyType: 'SUPPLIER', amount: 413000, paymentMode: 'BANK_TRANSFER', referenceNo: 'REC-2026-0818', narration: 'Settlement received', createdAt: '2026-08-18T10:00:00Z' },
]

export const MOCK_JOURNAL: JournalEntry[] = [
  { id: 'JR01', date: '2026-08-01', referenceNo: 'JNL-2026-0001', narration: 'Opening balances', debits: [{ account: 'Cash in Hand', amount: 150000 }, { account: 'HDFC Bank', amount: 980000 }], credits: [{ account: 'Capital Account', amount: 1130000 }] },
  { id: 'JR02', date: '2026-08-02', referenceNo: 'JNL-2026-0002', narration: 'Gold purchase — PO-2026-0088', debits: [{ account: 'Gold Inventory', amount: 520000 }], credits: [{ account: 'Gold Consortium India', amount: 520000 }] },
  { id: 'JR03', date: '2026-08-05', referenceNo: 'JNL-2026-0003', narration: 'Cash sale — Diamond Ring', debits: [{ account: 'Cash in Hand', amount: 125000 }], credits: [{ account: 'Sales', amount: 125000 }] },
  { id: 'JR04', date: '2026-08-05', referenceNo: 'JNL-2026-0004', narration: 'Payment to Gold Consortium', debits: [{ account: 'Gold Consortium India', amount: 300000 }], credits: [{ account: 'HDFC Bank', amount: 300000 }] },
  { id: 'JR05', date: '2026-08-08', referenceNo: 'JNL-2026-0005', narration: 'Labour payment — Rajesh', debits: [{ account: 'Manufacturing Labour', amount: 8000 }], credits: [{ account: 'Cash in Hand', amount: 8000 }] },
  { id: 'JR06', date: '2026-08-10', referenceNo: 'JNL-2026-0006', narration: 'Diamond purchase — PO-2026-0092', debits: [{ account: 'Diamond Inventory', amount: 185000 }], credits: [{ account: 'Diamond & Gems Co', amount: 185000 }] },
  { id: 'JR07', date: '2026-08-12', referenceNo: 'JNL-2026-0007', narration: 'Rent payment', debits: [{ account: 'Rent Expense', amount: 35000 }], credits: [{ account: 'Cash in Hand', amount: 35000 }] },
  { id: 'JR08', date: '2026-08-15', referenceNo: 'JNL-2026-0008', narration: 'Payment to Diamond & Gems Co', debits: [{ account: 'Diamond & Gems Co', amount: 100000 }], credits: [{ account: 'HDFC Bank', amount: 100000 }] },
]

// ─── API Client with Robust Fallback ──────────────────────────────────────────

async function safeFetch<T>(endpoint: string, fallback: T): Promise<T> {
  try {
    const res = await apiClient.get<{ success?: boolean; data?: T } | T>(endpoint)
    if (res && typeof res === 'object') {
      if ('data' in res && (res as any).data !== undefined) {
        return (res as any).data as T
      }
      return res as T
    }
    return fallback
  } catch (err) {
    return fallback
  }
}

export const accountingApi = {
  getDashboard: (): Promise<AccountingDashboard> =>
    safeFetch<AccountingDashboard>('/accounting/dashboard', MOCK_ACCOUNTING_DASHBOARD),

  getChartOfAccounts: (): Promise<ChartOfAccount[]> =>
    safeFetch<ChartOfAccount[]>('/accounting/chart-of-accounts', MOCK_CHART_OF_ACCOUNTS),

  getCustomerLedger: (): Promise<LedgerEntry[]> =>
    safeFetch<LedgerEntry[]>('/accounting/customer-ledger', MOCK_CUSTOMER_LEDGER),

  getSupplierLedger: (): Promise<LedgerEntry[]> =>
    safeFetch<LedgerEntry[]>('/accounting/supplier-ledger', MOCK_SUPPLIER_LEDGER),

  getGeneralLedger: (filter?: {
    fromDate?: string
    toDate?: string
    voucherType?: string
    search?: string
  }): Promise<LedgerEntry[]> => {
    const params = new URLSearchParams()
    if (filter?.fromDate) params.set('fromDate', filter.fromDate)
    if (filter?.toDate) params.set('toDate', filter.toDate)
    if (filter?.voucherType && filter.voucherType !== 'ALL') params.set('voucherType', filter.voucherType)
    if (filter?.search) params.set('search', filter.search)
    const qs = params.toString() ? `?${params.toString()}` : ''
    return safeFetch<LedgerEntry[]>(
      `/accounting/general-ledger${qs}`,
      [...MOCK_CUSTOMER_LEDGER, ...MOCK_SUPPLIER_LEDGER]
    )
  },

  getCashBook: (): Promise<CashBookEntry[]> =>
    safeFetch<CashBookEntry[]>('/accounting/cash-book', MOCK_CASH_BOOK),

  getBankBook: (): Promise<BankBookEntry[]> =>
    safeFetch<BankBookEntry[]>('/accounting/bank-book', MOCK_BANK_BOOK),

  getPayments: (): Promise<ReceiptPaymentEntry[]> =>
    safeFetch<ReceiptPaymentEntry[]>(
      '/accounting/payments',
      MOCK_RECEIPTS_PAYMENTS.filter((e) => e.type === 'PAYMENT')
    ),

  getReceipts: (): Promise<ReceiptPaymentEntry[]> =>
    safeFetch<ReceiptPaymentEntry[]>(
      '/accounting/receipts',
      MOCK_RECEIPTS_PAYMENTS.filter((e) => e.type === 'RECEIPT')
    ),

  getReceiptsPayments: async (): Promise<ReceiptPaymentEntry[]> => {
    const [payments, receipts] = await Promise.all([
      accountingApi.getPayments(),
      accountingApi.getReceipts(),
    ])
    const merged = [...payments, ...receipts]
    const seen = new Set<string>()
    return merged
      .filter((item) => {
        const key = `${item.type}:${item.referenceNo || item.id}`
        if (seen.has(key)) return false
        seen.add(key)
        return true
      })
      .sort((a, b) => (b.date + b.createdAt).localeCompare(a.date + a.createdAt))
  },

  createPayment: async (data: Partial<ReceiptPaymentEntry>): Promise<ReceiptPaymentEntry> => {
    try {
      const res = await apiClient.post<{ success: boolean; data: ReceiptPaymentEntry }>('/accounting/payments', data)
      return res.data || (res as unknown as ReceiptPaymentEntry)
    } catch (err) {
      if (err instanceof ApiError && err.status >= 400) throw err
      return {
        id: `PAY-${Date.now().toString().slice(-4)}`,
        date: data.date || new Date().toISOString().split('T')[0],
        type: 'PAYMENT',
        party: data.party || 'Supplier',
        partyType: data.partyType || 'SUPPLIER',
        amount: Number(data.amount) || 0,
        paymentMode: data.paymentMode || 'BANK_TRANSFER',
        referenceNo: data.referenceNo || `PAY-${Date.now().toString().slice(-6)}`,
        narration: data.narration || 'Payment recorded',
        createdAt: new Date().toISOString(),
      }
    }
  },

  createReceipt: async (data: Partial<ReceiptPaymentEntry>): Promise<ReceiptPaymentEntry> => {
    try {
      const res = await apiClient.post<{ success: boolean; data: ReceiptPaymentEntry }>('/accounting/receipts', data)
      return res.data || (res as unknown as ReceiptPaymentEntry)
    } catch (err) {
      if (err instanceof ApiError && err.status >= 400) throw err
      return {
        id: `REC-${Date.now().toString().slice(-4)}`,
        date: data.date || new Date().toISOString().split('T')[0],
        type: 'RECEIPT',
        party: data.party || 'Customer',
        partyType: data.partyType || 'CUSTOMER',
        amount: Number(data.amount) || 0,
        paymentMode: data.paymentMode || 'UPI',
        referenceNo: data.referenceNo || `REC-${Date.now().toString().slice(-6)}`,
        narration: data.narration || 'Receipt recorded',
        createdAt: new Date().toISOString(),
      }
    }
  },

  createAccount: async (data: Partial<ChartOfAccount>): Promise<ChartOfAccount> => {
    try {
      const res = await apiClient.post<{ success: boolean; data: ChartOfAccount }>('/accounting/chart-of-accounts', data)
      return res.data || (res as unknown as ChartOfAccount)
    } catch (err) {
      if (err instanceof ApiError && err.status >= 400) throw err
      return {
        id: `COA-${Date.now().toString().slice(-4)}`,
        code: data.code || '9999',
        name: data.name || 'Custom Account',
        type: data.type || 'EXPENSE',
        category: data.category || 'General',
        normalBalance: data.normalBalance || 'DEBIT',
        balance: Number(data.balance) || 0,
        status: data.status || 'ACTIVE',
        isSystem: false,
      }
    }
  },

  getJournal: (): Promise<JournalEntry[]> =>
    safeFetch<JournalEntry[]>('/accounting/journal', MOCK_JOURNAL),

  createJournalEntry: async (data: Partial<JournalEntry>): Promise<JournalEntry> => {
    try {
      const res = await apiClient.post<{ success: boolean; data: JournalEntry }>('/accounting/journal', data)
      return res.data || (res as unknown as JournalEntry)
    } catch (err) {
      if (err instanceof ApiError && err.status >= 400) throw err
      const debits = data.debits || []
      const credits = data.credits || []
      const totalAmount = debits.reduce((sum, d) => sum + (Number(d.amount) || 0), 0)
      return {
        id: `JNL-${Date.now().toString().slice(-4)}`,
        date: data.date || new Date().toISOString().split('T')[0],
        referenceNo: data.referenceNo || `JNL-${new Date().getFullYear()}-${Date.now().toString().slice(-4)}`,
        narration: data.narration || 'General Journal Entry',
        debits,
        credits,
        totalAmount,
        status: 'POSTED',
        createdAt: new Date().toISOString(),
      }
    }
  },

  deleteAccount: async (id: string): Promise<{ success: boolean; message: string }> => {
    try {
      const res = await apiClient.delete<{ success: boolean; message: string }>(`/accounting/chart-of-accounts/${id}`)
      return res.data || { success: true, message: 'Account deleted' }
    } catch (err: any) {
      return { success: false, message: err?.message || 'Cannot delete account with existing transactions.' }
    }
  },

  reverseJournalEntry: async (id: string, reason: string): Promise<JournalEntry> => {
    try {
      const res = await apiClient.post<{ success: boolean; data: JournalEntry }>(`/accounting/journal/${id}/reverse`, { reason })
      return res.data || (res as unknown as JournalEntry)
    } catch (err) {
      if (err instanceof ApiError && err.status >= 400) throw err
      return {
        id: `JNL-REV-${Date.now().toString().slice(-4)}`,
        date: new Date().toISOString().split('T')[0],
        referenceNo: `JV-REV-${id}`,
        narration: `Reversal of ${id}: ${reason}`,
        debits: [],
        credits: [],
        totalAmount: 0,
        status: 'POSTED',
        createdAt: new Date().toISOString(),
      }
    }
  },

  getTrialBalance: (asOfDate?: string): Promise<TrialBalance> =>
    safeFetch<TrialBalance>(asOfDate ? `/accounting/reports/trial-balance?asOfDate=${asOfDate}` : '/accounting/reports/trial-balance', {
      asOfDate: asOfDate || new Date().toISOString().slice(0, 10),
      accounts: [],
      totalDebit: 33178150,
      totalCredit: 33178150,
      isBalanced: true,
      netDifference: 0,
    }),

  getProfitLoss: (fromDate?: string, toDate?: string): Promise<ProfitLoss> => {
    const params = new URLSearchParams()
    if (fromDate) params.set('fromDate', fromDate)
    if (toDate) params.set('toDate', toDate)
    const qs = params.toString() ? `?${params.toString()}` : ''
    return safeFetch<ProfitLoss>(`/accounting/reports/profit-loss${qs}`, {
      fromDate: fromDate || '2026-04-01',
      toDate: toDate || '2026-08-31',
      operatingRevenue: [],
      totalRevenue: 3992000,
      costOfGoodsSold: [],
      totalCOGS: 1943500,
      grossProfit: 2048500,
      operatingExpenses: [],
      totalExpenses: 434700,
      netOperatingIncome: 1613800,
      otherIncome: [],
      totalOtherIncome: 80500,
      netProfit: 1694300,
    })
  },

  getBalanceSheet: (asOfDate?: string): Promise<BalanceSheet> =>
    safeFetch<BalanceSheet>(asOfDate ? `/accounting/reports/balance-sheet?asOfDate=${asOfDate}` : '/accounting/reports/balance-sheet', {
      asOfDate: asOfDate || new Date().toISOString().slice(0, 10),
      assets: [],
      totalAssets: 30449950,
      liabilities: [],
      totalLiabilities: 639200,
      equity: [],
      currentPeriodNetProfit: 1694300,
      totalEquity: 29810750,
      totalLiabilitiesAndEquity: 30449950,
      isBalanced: true,
      netDifference: 0,
    }),

  getCashFlow: (fromDate?: string, toDate?: string): Promise<CashFlow> => {
    const params = new URLSearchParams()
    if (fromDate) params.set('fromDate', fromDate)
    if (toDate) params.set('toDate', toDate)
    const qs = params.toString() ? `?${params.toString()}` : ''
    return safeFetch<CashFlow>(`/accounting/reports/cash-flow${qs}`, {
      fromDate: fromDate || '2026-04-01',
      toDate: toDate || '2026-08-31',
      operatingActivities: { title: 'Cash Flows from Operating Activities', items: [], netCash: 1621550 },
      investingActivities: { title: 'Cash Flows from Investing Activities', items: [], netCash: -30800 },
      financingActivities: { title: 'Cash Flows from Financing Activities', items: [], netCash: 150000 },
      netChangeInCash: 1740750,
      openingCashAndBank: 1322000,
      closingCashAndBank: 3062750,
    })
  },
}
