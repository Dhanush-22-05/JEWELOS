export interface AccountingDashboardData {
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

export interface LedgerEntryDto {
  id: string
  date: string
  accountType: 'CUSTOMER' | 'SUPPLIER' | 'CASH' | 'BANK' | 'EXPENSE' | 'INCOME'
  accountName: string
  accountId: string
  type: 'DEBIT' | 'CREDIT'
  amount: number
  referenceNo: string
  narration: string
  balance: number
}

export interface ReceiptPaymentEntryDto {
  id: string
  date: string
  type: 'RECEIPT' | 'PAYMENT'
  party: string
  partyType: 'CUSTOMER' | 'SUPPLIER' | 'EXPENSE' | 'OTHER'
  amount: number
  paymentMode: string
  referenceNo: string
  narration: string
  createdAt: string
}

export interface ChartOfAccountDto {
  id: string
  code: string
  name: string
  type: 'ASSET' | 'LIABILITY' | 'EQUITY' | 'REVENUE' | 'EXPENSE'
  category: string
  normalBalance: 'DEBIT' | 'CREDIT'
  balance: number
  description?: string | undefined
  status: 'ACTIVE' | 'INACTIVE'
  isSystem?: boolean | undefined
}

export interface CreatePaymentDto {
  party: string
  partyType?: 'SUPPLIER' | 'EXPENSE' | 'OTHER' | undefined
  amount: number
  paymentMode: string
  referenceNo?: string | undefined
  narration?: string | undefined
  date?: string | undefined
  companyId?: string | undefined
  branchId?: string | undefined
  supplierId?: string | undefined
}

export interface CreateReceiptDto {
  party: string
  partyType?: 'CUSTOMER' | 'OTHER' | undefined
  amount: number
  paymentMode: string
  referenceNo?: string | undefined
  narration?: string | undefined
  date?: string | undefined
  companyId?: string | undefined
  branchId?: string | undefined
  customerId?: string | undefined
}

export interface CreateChartOfAccountDto {
  code: string
  name: string
  type: 'ASSET' | 'LIABILITY' | 'EQUITY' | 'REVENUE' | 'EXPENSE'
  category: string
  normalBalance: 'DEBIT' | 'CREDIT'
  balance?: number | undefined
  description?: string | undefined
}

export interface JournalLineItemDto {
  account: string
  code?: string | undefined
  amount: number
  narration?: string | undefined
}

export interface JournalEntryDto {
  id: string
  date: string
  referenceNo: string
  narration: string
  debits: JournalLineItemDto[]
  credits: JournalLineItemDto[]
  totalAmount: number
  status: 'POSTED' | 'REVERSED' | 'DRAFT'
  reversedEntryId?: string | undefined
  reversalReason?: string | undefined
  createdAt: string
}

export interface ReverseJournalEntryDto {
  reason: string
}

export interface CreateJournalEntryDto {
  date?: string | undefined
  referenceNo?: string | undefined
  narration: string
  debits: JournalLineItemDto[]
  credits: JournalLineItemDto[]
  companyId?: string | undefined
  branchId?: string | undefined
}

export interface TrialBalanceAccountDto {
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

export interface TrialBalanceDto {
  asOfDate: string
  accounts: TrialBalanceAccountDto[]
  totalDebit: number
  totalCredit: number
  isBalanced: boolean
  netDifference: number
}

export interface ProfitLossItemDto {
  accountCode: string
  accountName: string
  category: string
  amount: number
}

export interface ProfitLossDto {
  fromDate: string
  toDate: string
  operatingRevenue: ProfitLossItemDto[]
  totalRevenue: number
  costOfGoodsSold: ProfitLossItemDto[]
  totalCOGS: number
  grossProfit: number
  operatingExpenses: ProfitLossItemDto[]
  totalExpenses: number
  netOperatingIncome: number
  otherIncome: ProfitLossItemDto[]
  totalOtherIncome: number
  netProfit: number
}

export interface BalanceSheetItemDto {
  accountCode: string
  accountName: string
  category: string
  amount: number
}

export interface BalanceSheetDto {
  asOfDate: string
  assets: BalanceSheetItemDto[]
  totalAssets: number
  liabilities: BalanceSheetItemDto[]
  totalLiabilities: number
  equity: BalanceSheetItemDto[]
  currentPeriodNetProfit: number
  totalEquity: number
  totalLiabilitiesAndEquity: number
  isBalanced: boolean
  netDifference: number
}

export interface CashFlowSectionDto {
  title: string
  items: { label: string; amount: number }[]
  netCash: number
}

export interface CashFlowDto {
  fromDate: string
  toDate: string
  operatingActivities: CashFlowSectionDto
  investingActivities: CashFlowSectionDto
  financingActivities: CashFlowSectionDto
  netChangeInCash: number
  openingCashAndBank: number
  closingCashAndBank: number
}

export interface GeneralLedgerFilterDto {
  companyId?: string | undefined
  branchId?: string | undefined
  accountId?: string | undefined
  accountCode?: string | undefined
  voucherType?: string | undefined
  fromDate?: string | undefined
  toDate?: string | undefined
  search?: string | undefined
}

export interface GstDashboardDto {
  taxableSales: number
  cgst: number
  sgst: number
  igst: number
  totalTax: number
  totalSales: number
  exemptSales: number
  purchaseITC: number
  netLiability: number
  monthlySales: { month: string; taxable: number; cgst: number; sgst: number; igst: number }[]
  summary: {
    b2b: { invoices: number; taxableValue: number; cgst: number; sgst: number; igst: number }
    b2c: { invoices: number; taxableValue: number; cgst: number; sgst: number; igst: number }
    export: { invoices: number; taxableValue: number; cgst: number; sgst: number; igst: number }
  }
}

export interface Gstr1ItemDto {
  gstin: string
  invoiceNo: string
  invoiceDate: string
  invoiceValue: number
  placeOfSupply: string
  supplyType: 'Taxable' | 'Zero Rated' | 'Exempt'
  reverseCharge: boolean
  taxableValue: number
  cgstRate: number
  cgstAmount: number
  sgstRate: number
  sgstAmount: number
  igstRate: number
  igstAmount: number
  cessAmount: number
}

export interface Gstr3bSectionDto {
  section: string
  description: string
  taxableValue: number
  cgst: number
  sgst: number
  igst: number
}

export interface Gstr3bDataDto {
  period: string
  sections: Gstr3bSectionDto[]
  totalTax: number
  itcClaimed: number
  netPayable: number
}
