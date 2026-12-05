import { prisma } from '../lib/prisma'
import { BadRequestError } from '../common/errors/app-error'

export interface JournalLineParam {
  accountCode?: string | null | undefined
  accountId?: string | null | undefined
  mappingKey?: string | null | undefined
  accountName?: string | null | undefined
  type: 'DEBIT' | 'CREDIT'
  amount: number
  narration?: string | null | undefined
  branchId?: string | null | undefined
  partyType?: 'CUSTOMER' | 'SUPPLIER' | 'EMPLOYEE' | 'KARIGAR' | 'EXPENSE' | 'OTHER' | null | undefined
  partyId?: string | null | undefined
}

export interface PostJournalEntryParams {
  id?: string | null | undefined
  companyId: string
  branchId?: string | null | undefined
  sourceModule:
    | 'SALES'
    | 'PURCHASES'
    | 'INVENTORY'
    | 'MANUFACTURING'
    | 'KARIGAR'
    | 'REPAIRS'
    | 'PAYROLL'
    | 'LOGISTICS'
    | 'QC'
    | 'MARKETING'
    | 'HR'
    | 'MANUAL'
  sourceTransactionType: string
  sourceTransactionId: string
  referenceNo?: string | null | undefined
  entryDate?: Date | string | null | undefined
  narration: string
  lines: JournalLineParam[]
  createdById?: string | null | undefined
  metadata?: any
}

export interface ReverseJournalEntryParams {
  companyId: string
  sourceTransactionType: string
  sourceTransactionId: string
  reason: string
  userId?: string | undefined
}

export interface CanonicalAccountDef {
  code: string
  name: string
  type: 'ASSET' | 'LIABILITY' | 'EQUITY' | 'REVENUE' | 'EXPENSE'
  category: string
  normalBalance: 'DEBIT' | 'CREDIT'
  description: string
  isSystem: boolean
}

export const CANONICAL_ACCOUNTS: CanonicalAccountDef[] = [
  // 1000s: Assets
  { code: '1010', name: 'Cash in Hand (Store Counter)', type: 'ASSET', category: 'Cash & Cash Equivalents', normalBalance: 'DEBIT', description: 'Store counter cash registers and vaults', isSystem: true },
  { code: '1020', name: 'HDFC Bank (Current Account)', type: 'ASSET', category: 'Bank Accounts', normalBalance: 'DEBIT', description: 'Primary company bank account', isSystem: true },
  { code: '1021', name: 'ICICI Bank (Digital & POS Settlement)', type: 'ASSET', category: 'Bank Accounts', normalBalance: 'DEBIT', description: 'Card swipe and UPI digital settlements', isSystem: true },
  { code: '1030', name: 'Gold Bullion Stock (24K / 22K)', type: 'ASSET', category: 'Stock & Inventory', normalBalance: 'DEBIT', description: 'Raw bullion bars, grains, casting scrap', isSystem: true },
  { code: '1031', name: 'Silver Bullion & Articles Stock', type: 'ASSET', category: 'Stock & Inventory', normalBalance: 'DEBIT', description: 'Silver bars and silverware inventory', isSystem: true },
  { code: '1032', name: 'Certified Loose Diamonds Stock', type: 'ASSET', category: 'Stock & Inventory', normalBalance: 'DEBIT', description: 'Loose diamonds and graded stones', isSystem: true },
  { code: '1033', name: 'Finished Jewellery Inventory', type: 'ASSET', category: 'Stock & Inventory', normalBalance: 'DEBIT', description: 'Showroom ready-to-sell jewellery ornaments', isSystem: true },
  { code: '1034', name: 'Raw Materials & Findings Stock', type: 'ASSET', category: 'Stock & Inventory', normalBalance: 'DEBIT', description: 'Alloys, findings, solder, consumables', isSystem: true },
  { code: '1035', name: 'Work In Progress (WIP) Inventory', type: 'ASSET', category: 'Stock & Inventory', normalBalance: 'DEBIT', description: 'Manufacturing & karigar orders in progress', isSystem: true },
  { code: '1036', name: 'Melting Scrap & Metal Recovery Stock', type: 'ASSET', category: 'Stock & Inventory', normalBalance: 'DEBIT', description: 'Melting, refining, and polishing dust recovery', isSystem: true },
  { code: '1040', name: 'Accounts Receivable (Customer Debtors)', type: 'ASSET', category: 'Receivables', normalBalance: 'DEBIT', description: 'Trade customer outstanding receivables', isSystem: true },
  { code: '1050', name: 'Karigar Material Advance Account', type: 'ASSET', category: 'Artisan Advances', normalBalance: 'DEBIT', description: 'Pure metal & cash advances to karigars', isSystem: true },
  { code: '1051', name: 'Employee Salary Advances Account', type: 'ASSET', category: 'Loans & Advances', normalBalance: 'DEBIT', description: 'Staff loans and mid-month payroll advances', isSystem: true },
  { code: '1060', name: 'Input Tax Credit (ITC - CGST 1.5%)', type: 'ASSET', category: 'Duties & Taxes', normalBalance: 'DEBIT', description: 'Central GST input tax credit on purchases', isSystem: true },
  { code: '1061', name: 'Input Tax Credit (ITC - SGST 1.5%)', type: 'ASSET', category: 'Duties & Taxes', normalBalance: 'DEBIT', description: 'State GST input tax credit on purchases', isSystem: true },
  { code: '1062', name: 'Input Tax Credit (ITC - IGST 3%)', type: 'ASSET', category: 'Duties & Taxes', normalBalance: 'DEBIT', description: 'Interstate GST input tax credit on purchases', isSystem: true },

  // 2000s: Liabilities
  { code: '2010', name: 'Accounts Payable (Bullion & Jewellery Suppliers)', type: 'LIABILITY', category: 'Trade Creditors', normalBalance: 'CREDIT', description: 'Trade vendor liabilities for purchases', isSystem: true },
  { code: '2020', name: 'Customer Advance Deposits (Custom Orders)', type: 'LIABILITY', category: 'Customer Advances', normalBalance: 'CREDIT', description: 'Order bookings and rate-booking customer advances', isSystem: true },
  { code: '2030', name: 'Output Tax Payable (CGST 1.5%)', type: 'LIABILITY', category: 'Duties & Taxes', normalBalance: 'CREDIT', description: 'Central GST collected on taxable retail sales', isSystem: true },
  { code: '2031', name: 'Output Tax Payable (SGST 1.5%)', type: 'LIABILITY', category: 'Duties & Taxes', normalBalance: 'CREDIT', description: 'State GST collected on taxable retail sales', isSystem: true },
  { code: '2032', name: 'Output Tax Payable (IGST 3%)', type: 'LIABILITY', category: 'Duties & Taxes', normalBalance: 'CREDIT', description: 'Interstate GST collected on retail sales', isSystem: true },
  { code: '2040', name: 'TDS Payable (Sec 194C / 194J / 194Q)', type: 'LIABILITY', category: 'Duties & Taxes', normalBalance: 'CREDIT', description: 'Tax deducted at source from vendor/contractor payouts', isSystem: true },
  { code: '2050', name: 'Salaries & Operational Expenses Payable', type: 'LIABILITY', category: 'Current Liabilities', normalBalance: 'CREDIT', description: 'Payroll accruals and vendor expenses payable', isSystem: true },
  { code: '2051', name: 'PF, ESI & Statutory Dues Payable', type: 'LIABILITY', category: 'Current Liabilities', normalBalance: 'CREDIT', description: 'Statutory employee deductions payable to government', isSystem: true },
  { code: '2060', name: 'Karigar Making Charges Payable', type: 'LIABILITY', category: 'Current Liabilities', normalBalance: 'CREDIT', description: 'Artisan labour charges accrued on completed orders', isSystem: true },
  { code: '2070', name: 'Logistics & Freight Charges Payable', type: 'LIABILITY', category: 'Current Liabilities', normalBalance: 'CREDIT', description: 'Valuables cargo and transit courier liabilities', isSystem: true },

  // 3000s: Equity
  { code: '3010', name: 'Partners / Owner Capital Account', type: 'EQUITY', category: 'Capital & Reserves', normalBalance: 'CREDIT', description: 'Promoter initial and injected equity capital', isSystem: true },
  { code: '3020', name: 'Retained Earnings / Surplus', type: 'EQUITY', category: 'Capital & Reserves', normalBalance: 'CREDIT', description: 'Cumulative operational profit and retained earnings', isSystem: true },
  { code: '3030', name: 'Partner Drawings Account', type: 'EQUITY', category: 'Drawings', normalBalance: 'DEBIT', description: 'Drawings taken by partners/owners', isSystem: true },

  // 4000s: Revenue
  { code: '4010', name: 'Gold Jewellery Sales (GST 3%)', type: 'REVENUE', category: 'Operating Revenue', normalBalance: 'CREDIT', description: 'Gross revenue from plain & studded gold jewellery', isSystem: true },
  { code: '4020', name: 'Diamond & Precious Stones Sales', type: 'REVENUE', category: 'Operating Revenue', normalBalance: 'CREDIT', description: 'Certified diamond & gemstone sales revenue', isSystem: true },
  { code: '4030', name: 'Silver Articles & Ornaments Sales', type: 'REVENUE', category: 'Operating Revenue', normalBalance: 'CREDIT', description: 'Silver ornaments and utensils revenue', isSystem: true },
  { code: '4040', name: 'Making Charges Revenue', type: 'REVENUE', category: 'Service Revenue', normalBalance: 'CREDIT', description: 'Billed artisanal making & craftsmanship charges', isSystem: true },
  { code: '4045', name: 'Sales Returns & Allowances', type: 'REVENUE', category: 'Operating Revenue', normalBalance: 'DEBIT', description: 'Customer returned jewellery goods (contra revenue)', isSystem: true },
  { code: '4048', name: 'Jewellery Repair & Service Revenue', type: 'REVENUE', category: 'Service Revenue', normalBalance: 'CREDIT', description: 'Retail repair, sizing, soldering, and plating revenue', isSystem: true },
  { code: '4050', name: 'Wastage & Refining Recovery Income', type: 'REVENUE', category: 'Other Income', normalBalance: 'CREDIT', description: 'Scrap refining recovery and wastage settlement surplus', isSystem: true },
  { code: '4055', name: 'Scrap Sales & Recovery Income', type: 'REVENUE', category: 'Other Income', normalBalance: 'CREDIT', description: 'Income from disposal of melt scrap, old dies, boxes', isSystem: true },
  { code: '4058', name: 'Delivery & Courier Charges Billed', type: 'REVENUE', category: 'Service Revenue', normalBalance: 'CREDIT', description: 'Shipping & insurance charges billed to customers', isSystem: true },
  { code: '4060', name: 'Bank Interest & Other Operational Income', type: 'REVENUE', category: 'Other Income', normalBalance: 'CREDIT', description: 'FD yields, round-offs, miscellaneous operational income', isSystem: true },
  { code: '4065', name: 'Purchase Cash Discounts Received', type: 'REVENUE', category: 'Other Income', normalBalance: 'CREDIT', description: 'Early-payment settlement discounts from bullion suppliers', isSystem: true },

  // 5000s & 6000s: Expenses
  { code: '5010', name: 'Bullion Raw Material Purchase Cost', type: 'EXPENSE', category: 'Cost of Goods Sold', normalBalance: 'DEBIT', description: 'Procurement cost of metal, diamonds, and finished goods', isSystem: true },
  { code: '5015', name: 'Purchase Returns & Deductions', type: 'EXPENSE', category: 'Cost of Goods Sold', normalBalance: 'CREDIT', description: 'Deductions for goods returned to bullion suppliers (contra)', isSystem: true },
  { code: '5020', name: 'Karigar Artisan Labour & Making Expenses', type: 'EXPENSE', category: 'Direct Manufacturing', normalBalance: 'DEBIT', description: 'Direct making charges paid to external artisans', isSystem: true },
  { code: '5030', name: 'BIS Hallmarking & Lab Certification Fees', type: 'EXPENSE', category: 'Direct Manufacturing', normalBalance: 'DEBIT', description: 'Assay center HUID hallmarking and lab grading costs', isSystem: true },
  { code: '5040', name: 'Repair Materials & Spare Consumables', type: 'EXPENSE', category: 'Direct Manufacturing', normalBalance: 'DEBIT', description: 'Solder, stones, findings consumed during repairs', isSystem: true },
  { code: '5050', name: 'Melting, Refining & Production Loss', type: 'EXPENSE', category: 'Direct Manufacturing', normalBalance: 'DEBIT', description: 'Metal burn loss and unrecoverable manufacturing loss', isSystem: true },
  { code: '5060', name: 'Stock Shrinkage & Inventory Write-Offs', type: 'EXPENSE', category: 'Operating Expenses', normalBalance: 'DEBIT', description: 'Damage, handling loss, and physical reconciliation variance', isSystem: true },
  { code: '5070', name: 'Inventory Valuation & Stock Adjustments', type: 'EXPENSE', category: 'Cost of Goods Sold', normalBalance: 'DEBIT', description: 'Net periodic stock revaluation adjustments', isSystem: true },

  { code: '6010', name: 'Showroom Lease & Rent Expense', type: 'EXPENSE', category: 'Operating Expenses', normalBalance: 'DEBIT', description: 'Showroom and corporate office lease rent', isSystem: true },
  { code: '6020', name: 'Staff Salaries, Bonuses & Incentives', type: 'EXPENSE', category: 'Personnel Cost', normalBalance: 'DEBIT', description: 'Showroom sales staff and administration payroll', isSystem: true },
  { code: '6030', name: 'Electricity, Air Conditioning & Utilities', type: 'EXPENSE', category: 'Operating Expenses', normalBalance: 'DEBIT', description: 'Showroom power, AC, water and utilities', isSystem: true },
  { code: '6040', name: 'Showroom Security, Vault & Vault Insurance', type: 'EXPENSE', category: 'Administrative Expenses', normalBalance: 'DEBIT', description: 'Armed guards, CCTV, insurance coverage for vault', isSystem: true },
  { code: '6050', name: 'Office Expenses, Stationery & Courier', type: 'EXPENSE', category: 'Operating Expenses', normalBalance: 'DEBIT', description: 'Packaging pouches, certificate cards, printing', isSystem: true },
  { code: '6055', name: 'Freight, Transit & Logistics Expenses', type: 'EXPENSE', category: 'Operating Expenses', normalBalance: 'DEBIT', description: 'Secured logistics, insured courier, and delivery fees', isSystem: true },
  { code: '6060', name: 'Professional, Legal & Audit Consulting Fees', type: 'EXPENSE', category: 'Administrative Expenses', normalBalance: 'DEBIT', description: 'Chartered accountant, legal and audit retainers', isSystem: true },
  { code: '6065', name: 'Employee Business Expense Reimbursements', type: 'EXPENSE', category: 'Personnel Cost', normalBalance: 'DEBIT', description: 'Approved employee business expense claims reimbursed by Finance', isSystem: true },
  { code: '6070', name: 'Bank Charges & Merchant POS Gateway Fees', type: 'EXPENSE', category: 'Administrative Expenses', normalBalance: 'DEBIT', description: 'Card swipe MDR, bank wire charges, processing fees', isSystem: true },
  { code: '6080', name: 'Marketing, Advertising & Promotional Discounts', type: 'EXPENSE', category: 'Marketing Expenses', normalBalance: 'DEBIT', description: 'Festival campaigns, print ads, influencer promotions', isSystem: true },
  { code: '6090', name: 'Customer Sales Discounts Allowed', type: 'EXPENSE', category: 'Operating Expenses', normalBalance: 'DEBIT', description: 'Discounts granted on jewellery billing invoices', isSystem: true },
  { code: '6095', name: 'Rounding Off & Petty Discrepancy Adjustment', type: 'EXPENSE', category: 'Operating Expenses', normalBalance: 'DEBIT', description: 'System penny round-off differences', isSystem: true },
]

export const DEFAULT_MAPPINGS: Record<string, { code: string; description: string }> = {
  // Cash & Bank
  CASH_COUNTER: { code: '1010', description: 'Default Counter Cash in Hand' },
  BANK_DEFAULT: { code: '1020', description: 'Default Current Account' },
  BANK_POS: { code: '1021', description: 'Digital & POS Settlement Account' },

  // Inventory
  INVENTORY_GOLD: { code: '1030', description: 'Gold Bullion & Raw Metal Stock' },
  INVENTORY_SILVER: { code: '1031', description: 'Silver Bullion & Articles' },
  INVENTORY_DIAMOND: { code: '1032', description: 'Loose Diamonds Stock' },
  INVENTORY_FINISHED: { code: '1033', description: 'Showroom Finished Jewellery' },
  INVENTORY_RAW_MATERIALS: { code: '1034', description: 'Raw Materials & Findings' },
  INVENTORY_WIP: { code: '1035', description: 'Work in Progress (WIP)' },
  INVENTORY_SCRAP: { code: '1036', description: 'Melting Scrap & Metal Recovery' },

  // Receivables & Advances
  AR_CUSTOMERS: { code: '1040', description: 'Accounts Receivable (Customer Debtors)' },
  ADVANCE_KARIGARS: { code: '1050', description: 'Karigar Material & Cash Advance' },
  ADVANCE_EMPLOYEES: { code: '1051', description: 'Employee Salary Advances' },

  // Input Tax (ITC)
  GST_INPUT_CGST: { code: '1060', description: 'Input Tax Credit CGST' },
  GST_INPUT_SGST: { code: '1061', description: 'Input Tax Credit SGST' },
  GST_INPUT_IGST: { code: '1062', description: 'Input Tax Credit IGST' },

  // Payables & Liabilities
  AP_SUPPLIERS: { code: '2010', description: 'Accounts Payable (Trade Suppliers)' },
  ADVANCE_CUSTOMERS: { code: '2020', description: 'Customer Advance Deposits' },
  GST_OUTPUT_CGST: { code: '2030', description: 'Output Tax Payable CGST' },
  GST_OUTPUT_SGST: { code: '2031', description: 'Output Tax Payable SGST' },
  GST_OUTPUT_IGST: { code: '2032', description: 'Output Tax Payable IGST' },
  TDS_PAYABLE: { code: '2040', description: 'TDS Payable' },
  SALARIES_PAYABLE: { code: '2050', description: 'Salaries & Expenses Payable' },
  STATUTORY_DUES_PAYABLE: { code: '2051', description: 'PF & ESI Dues Payable' },
  KARIGAR_MAKING_PAYABLE: { code: '2060', description: 'Karigar Making Charges Payable' },
  FREIGHT_PAYABLE: { code: '2070', description: 'Logistics & Freight Payable' },

  // Equity
  CAPITAL_OWNER: { code: '3010', description: 'Owner Capital' },
  RETAINED_EARNINGS: { code: '3020', description: 'Retained Earnings' },

  // Revenue
  SALES_REVENUE_GOLD: { code: '4010', description: 'Gold Jewellery Sales' },
  SALES_REVENUE_DIAMOND: { code: '4020', description: 'Diamond & Gemstones Sales' },
  SALES_REVENUE_SILVER: { code: '4030', description: 'Silver Articles Sales' },
  SALES_REVENUE_MAKING: { code: '4040', description: 'Making Charges Revenue' },
  SALES_RETURN: { code: '4045', description: 'Sales Returns & Allowances' },
  REVENUE_REPAIR: { code: '4048', description: 'Repair & Service Revenue' },
  REVENUE_WASTAGE_RECOVERY: { code: '4050', description: 'Wastage & Refining Recovery' },
  REVENUE_SCRAP_SALES: { code: '4055', description: 'Scrap Sales Recovery' },
  REVENUE_FREIGHT_BILLED: { code: '4058', description: 'Courier / Freight Billed to Customer' },
  REVENUE_OTHER: { code: '4060', description: 'Other Operational Income' },
  REVENUE_DISCOUNT_RECEIVED: { code: '4065', description: 'Discounts Received' },

  // Expenses & COGS
  COGS_BULLION_PURCHASE: { code: '5010', description: 'Bullion Purchase Cost' },
  COGS_PURCHASE_RETURN: { code: '5015', description: 'Purchase Returns & Deductions' },
  EXPENSE_KARIGAR_LABOUR: { code: '5020', description: 'Karigar Artisan Labour' },
  EXPENSE_HALLMARKING_LAB: { code: '5030', description: 'Hallmarking & Lab Certification' },
  EXPENSE_REPAIR_MATERIALS: { code: '5040', description: 'Repair Consumables' },
  EXPENSE_MANUFACTURING_LOSS: { code: '5050', description: 'Refining & Production Loss' },
  EXPENSE_INVENTORY_SHRINKAGE: { code: '5060', description: 'Inventory Shrinkage & Loss' },
  EXPENSE_INVENTORY_ADJUSTMENT: { code: '5070', description: 'Inventory Valuation Adjustments' },

  EXPENSE_RENT: { code: '6010', description: 'Showroom Lease Rent' },
  EXPENSE_SALARY: { code: '6020', description: 'Staff Salaries' },
  EXPENSE_UTILITIES: { code: '6030', description: 'Utilities Expense' },
  EXPENSE_SECURITY_INSURANCE: { code: '6040', description: 'Security & Vault Insurance' },
  EXPENSE_OFFICE_COURIER: { code: '6050', description: 'Office & Stationery' },
  EXPENSE_FREIGHT_LOGISTICS: { code: '6055', description: 'Freight & Transit Logistics' },
  EXPENSE_LEGAL_AUDIT: { code: '6060', description: 'Legal & Audit Fees' },
  EXPENSE_EMPLOYEE_CLAIMS: { code: '6065', description: 'Employee Business Expense Reimbursements' },
  EXPENSE_BANK_CHARGES: { code: '6070', description: 'Bank & POS MDR Fees' },
  EXPENSE_MARKETING_PROMO: { code: '6080', description: 'Marketing & Promotions' },
  EXPENSE_DISCOUNT_ALLOWED: { code: '6090', description: 'Sales Discounts Allowed' },
  EXPENSE_ROUND_OFF: { code: '6095', description: 'Round Off Discrepancies' },
}

export class AccountingEngineService {
  /**
   * Guarantees that canonical accounts and standard account mappings exist for the given companyId.
   */
  async ensureAccountsSeeded(companyId: string, clientOrTx?: any): Promise<void> {
    const db = clientOrTx || prisma

    // Check count of accounts for company
    const count = await db.account.count({ where: { companyId } })
    if (count < CANONICAL_ACCOUNTS.length) {
      for (const acc of CANONICAL_ACCOUNTS) {
        await db.account.upsert({
          where: { companyId_code: { companyId, code: acc.code } },
          update: {
            name: acc.name,
            type: acc.type,
            category: acc.category,
            normalBalance: acc.normalBalance,
            isSystem: acc.isSystem,
            description: acc.description,
          },
          create: {
            companyId,
            code: acc.code,
            name: acc.name,
            type: acc.type,
            category: acc.category,
            normalBalance: acc.normalBalance,
            balance: 0,
            status: 'ACTIVE',
            isSystem: acc.isSystem,
            description: acc.description,
          },
        })
      }
    }

    // Seed default mappings if missing
    for (const [key, val] of Object.entries(DEFAULT_MAPPINGS)) {
      const existingMapping = await db.accountMapping.findUnique({
        where: { companyId_mappingKey: { companyId, mappingKey: key } },
      })
      if (!existingMapping) {
        const acc = await db.account.findUnique({
          where: { companyId_code: { companyId, code: val.code } },
        })
        if (acc) {
          await db.accountMapping.create({
            data: {
              companyId,
              mappingKey: key,
              accountId: acc.id,
              accountCode: acc.code,
              description: val.description,
            },
          })
        }
      }
    }
  }

  /**
   * Resolves account details from mapping key, code, or accountId.
   */
  async resolveAccount(
    companyId: string,
    spec: { mappingKey?: string | null | undefined; accountCode?: string | null | undefined; accountId?: string | null | undefined; fallbackCode?: string | null | undefined },
    clientOrTx?: any
  ): Promise<{ id: string; code: string; name: string }> {
    const db = clientOrTx || prisma

    if (spec.accountId) {
      const acc = await db.account.findUnique({ where: { id: spec.accountId } })
      if (acc) return { id: acc.id, code: acc.code, name: acc.name }
    }

    if (spec.mappingKey) {
      const mapping = await db.accountMapping.findUnique({
        where: { companyId_mappingKey: { companyId, mappingKey: spec.mappingKey } },
        include: { account: true },
      })
      if (mapping && mapping.account) {
        return { id: mapping.account.id, code: mapping.account.code, name: mapping.account.name }
      }
      const defaultMapping = DEFAULT_MAPPINGS[spec.mappingKey]
      if (defaultMapping) {
        const acc = await db.account.findUnique({
          where: { companyId_code: { companyId, code: defaultMapping.code } },
        })
        if (acc) return { id: acc.id, code: acc.code, name: acc.name }
      }
    }

    const targetCode = spec.accountCode || spec.fallbackCode || '1010'
    let acc = await db.account.findUnique({
      where: { companyId_code: { companyId, code: targetCode } },
    })

    if (!acc) {
      // Find matching definition
      const def = CANONICAL_ACCOUNTS.find((a) => a.code === targetCode) || {
        code: targetCode,
        name: `General Account ${targetCode}`,
        type: 'EXPENSE' as const,
        category: 'General',
        normalBalance: 'DEBIT' as const,
        description: 'Auto-created general ledger account',
        isSystem: false,
      }

      acc = await db.account.create({
        data: {
          companyId,
          code: def.code,
          name: def.name,
          type: def.type,
          category: def.category,
          normalBalance: def.normalBalance,
          balance: 0,
          status: 'ACTIVE',
          isSystem: def.isSystem,
          description: def.description,
        },
      })
    }

    return { id: acc.id, code: acc.code, name: acc.name }
  }

  /**
   * Generates a balanced, idempotent, auditable double-entry journal entry.
   * Atomically creates the journal entry, journal lines, and updates account balances.
   */
  async postJournalEntry(params: PostJournalEntryParams, clientOrTx?: any): Promise<any> {
    const db = clientOrTx || prisma

    // 1. Idempotency Check: if already posted for this source transaction, return existing
    const existing = await db.journalEntry.findUnique({
      where: {
        companyId_sourceTransactionType_sourceTransactionId: {
          companyId: params.companyId,
          sourceTransactionType: params.sourceTransactionType,
          sourceTransactionId: params.sourceTransactionId,
        },
      },
      include: { lines: true },
    })

    if (existing) {
      return existing
    }

    // Ensure accounts seeded
    await this.ensureAccountsSeeded(params.companyId, db)

    // 2. Filter out zero amount lines
    const activeLines = params.lines.filter((l) => Math.abs(Number(l.amount)) > 0.001)
    if (activeLines.length === 0) {
      return null
    }

    // 3. Balance verification (Total Debits == Total Credits)
    const totalDebit = Math.round(activeLines.filter((l) => l.type === 'DEBIT').reduce((s, l) => s + Number(l.amount), 0) * 100) / 100
    const totalCredit = Math.round(activeLines.filter((l) => l.type === 'CREDIT').reduce((s, l) => s + Number(l.amount), 0) * 100) / 100

    const diff = Math.abs(totalDebit - totalCredit)
    if (diff > 0.05) {
      throw new BadRequestError(
        `Journal entry is unbalanced for ${params.sourceTransactionType} (${params.sourceTransactionId}). Total Debits: ₹${totalDebit}, Total Credits: ₹${totalCredit}, Difference: ₹${diff}`
      )
    }

    // If there is a small rounding difference (<= 0.05), adjust onto round-off line
    if (diff > 0.001) {
      const roundOffAcc = await this.resolveAccount(params.companyId, { mappingKey: 'EXPENSE_ROUND_OFF', fallbackCode: '6095' }, db)
      if (totalDebit < totalCredit) {
        activeLines.push({
          accountId: roundOffAcc.id,
          accountCode: roundOffAcc.code,
          accountName: roundOffAcc.name,
          type: 'DEBIT',
          amount: Math.round((totalCredit - totalDebit) * 100) / 100,
          narration: 'System auto-rounding discrepancy',
          branchId: params.branchId ?? undefined,
        })
      } else {
        activeLines.push({
          accountId: roundOffAcc.id,
          accountCode: roundOffAcc.code,
          accountName: roundOffAcc.name,
          type: 'CREDIT',
          amount: Math.round((totalDebit - totalCredit) * 100) / 100,
          narration: 'System auto-rounding discrepancy',
          branchId: params.branchId ?? undefined,
        })
      }
    }

    const finalDebit = Math.round(activeLines.filter((l) => l.type === 'DEBIT').reduce((s, l) => s + Number(l.amount), 0) * 100) / 100
    const finalCredit = Math.round(activeLines.filter((l) => l.type === 'CREDIT').reduce((s, l) => s + Number(l.amount), 0) * 100) / 100

    // 4. Resolve all accounts and build line records
    const resolvedLines = []
    for (const line of activeLines) {
      const resolved = await this.resolveAccount(
        params.companyId,
        {
          accountId: line.accountId,
          accountCode: line.accountCode,
          mappingKey: line.mappingKey,
          fallbackCode: line.type === 'DEBIT' ? '1010' : '2010',
        },
        db
      )

      resolvedLines.push({
        accountId: resolved.id,
        accountCode: resolved.code,
        accountName: line.accountName || resolved.name,
        type: line.type,
        amount: Math.round(Number(line.amount) * 100) / 100,
        narration: line.narration || params.narration,
        branchId: line.branchId || params.branchId || null,
        partyType: line.partyType || null,
        partyId: line.partyId || null,
      })
    }

    // 5. Generate Sequential Entry Number
    const year = new Date().getFullYear()
    const countOfYear = await db.journalEntry.count({
      where: {
        companyId: params.companyId,
        entryDate: {
          gte: new Date(`${year}-01-01T00:00:00.000Z`),
          lte: new Date(`${year}-12-31T23:59:59.999Z`),
        },
      },
    })
    const seq = (countOfYear + 1).toString().padStart(5, '0')
    const entryNumber = `JV-${year}-${seq}`

    // 6. Create JournalEntry and JournalLines atomically
    const entryId = params.id || `JNL-${Date.now().toString(36).toUpperCase()}-${Math.floor(1000 + Math.random() * 9000)}`
    const journalEntry = await db.journalEntry.create({
      data: {
        id: entryId,
        companyId: params.companyId,
        branchId: params.branchId || null,
        entryNumber,
        entryDate: params.entryDate ? new Date(params.entryDate) : new Date(),
        postingDate: new Date(),
        sourceModule: params.sourceModule,
        sourceTransactionType: params.sourceTransactionType,
        sourceTransactionId: params.sourceTransactionId,
        referenceNo: params.referenceNo || null,
        narration: params.narration,
        totalDebit: finalDebit,
        totalCredit: finalCredit,
        status: 'POSTED',
        createdById: params.createdById || null,
        metadata: params.metadata || null,
        lines: {
          create: resolvedLines,
        },
      },
      include: {
        lines: true,
      },
    })

    // 7. Update Account Balances
    for (const line of resolvedLines) {
      const acc = await db.account.findUnique({ where: { id: line.accountId } })
      if (acc) {
        let delta = 0
        if (line.type === 'DEBIT') {
          delta = acc.normalBalance === 'DEBIT' ? line.amount : -line.amount
        } else {
          delta = acc.normalBalance === 'CREDIT' ? line.amount : -line.amount
        }
        await db.account.update({
          where: { id: acc.id },
          data: { balance: { increment: delta } },
        })
      }
    }

    return journalEntry
  }

  /**
   * Reverses an existing posted journal entry.
   */
  async reverseJournalEntry(params: ReverseJournalEntryParams, clientOrTx?: any): Promise<any> {
    const db = clientOrTx || prisma

    const original = await db.journalEntry.findUnique({
      where: {
        companyId_sourceTransactionType_sourceTransactionId: {
          companyId: params.companyId,
          sourceTransactionType: params.sourceTransactionType,
          sourceTransactionId: params.sourceTransactionId,
        },
      },
      include: { lines: true },
    })

    if (!original) {
      return null
    }

    if (original.status === 'REVERSED') {
      return original
    }

    // Build opposite lines
    const reversalLines: JournalLineParam[] = original.lines.map((l: any) => ({
      accountId: l.accountId,
      accountCode: l.accountCode,
      accountName: l.accountName,
      type: l.type === 'DEBIT' ? 'CREDIT' : 'DEBIT',
      amount: l.amount,
      narration: `Reversal of line: ${l.narration || ''}`,
      branchId: l.branchId,
      partyType: l.partyType,
      partyId: l.partyId,
    }))

    const year = new Date().getFullYear()
    const countOfYear = await db.journalEntry.count({
      where: {
        companyId: params.companyId,
        entryDate: {
          gte: new Date(`${year}-01-01T00:00:00.000Z`),
          lte: new Date(`${year}-12-31T23:59:59.999Z`),
        },
      },
    })
    const seq = (countOfYear + 1).toString().padStart(5, '0')
    const revEntryNumber = `JV-REV-${year}-${seq}`
    const revId = `JNL-REV-${Date.now().toString(36).toUpperCase()}-${Math.floor(1000 + Math.random() * 9000)}`

    const revEntry = await db.journalEntry.create({
      data: {
        id: revId,
        companyId: params.companyId,
        branchId: original.branchId,
        entryNumber: revEntryNumber,
        entryDate: new Date(),
        postingDate: new Date(),
        sourceModule: original.sourceModule,
        sourceTransactionType: `${original.sourceTransactionType}_REVERSAL`,
        sourceTransactionId: `${original.sourceTransactionId}_REV`,
        referenceNo: original.referenceNo ? `REV-${original.referenceNo}` : null,
        narration: `REVERSAL of ${original.entryNumber}: ${params.reason} (${original.narration})`,
        totalDebit: original.totalCredit,
        totalCredit: original.totalDebit,
        status: 'POSTED',
        reversedEntryId: original.id,
        reversalReason: params.reason,
        createdById: params.userId || null,
        lines: {
          create: reversalLines.map((l) => ({
            accountId: l.accountId!,
            accountCode: l.accountCode!,
            accountName: l.accountName!,
            type: l.type,
            amount: l.amount,
            narration: l.narration,
            branchId: l.branchId || null,
            partyType: l.partyType || null,
            partyId: l.partyId || null,
          })),
        },
      },
      include: { lines: true },
    })

    // Update original entry status
    await db.journalEntry.update({
      where: { id: original.id },
      data: {
        status: 'REVERSED',
        reversedEntryId: revEntry.id,
        reversalReason: params.reason,
      },
    })

    // Update account balances in opposite direction
    for (const line of reversalLines) {
      const acc = await db.account.findUnique({ where: { id: line.accountId } })
      if (acc) {
        let delta = 0
        if (line.type === 'DEBIT') {
          delta = acc.normalBalance === 'DEBIT' ? line.amount : -line.amount
        } else {
          delta = acc.normalBalance === 'CREDIT' ? line.amount : -line.amount
        }
        await db.account.update({
          where: { id: acc.id },
          data: { balance: { increment: delta } },
        })
      }
    }

    return revEntry
  }

  // =========================================================================
  // HIGH-LEVEL AUTOMATIC POSTING HOOKS
  // =========================================================================

  /**
   * 1. SALES INVOICE POSTING
   * Debit: Accounts Receivable (or Cash/Bank if direct payment)
   * Credit: Sales Revenue (Gold/Diamond/Silver/Other)
   * Credit: Making Charges Revenue
   * Credit: GST Output (CGST, SGST, IGST)
   */
  async postSalesInvoice(
    invoice: {
      id: string
      companyId: string
      branchId?: string | null | undefined
      invoiceNumber: string
      customerId?: string | null | undefined
      taxableAmount: number
      cgstAmount: number
      sgstAmount: number
      igstAmount: number
      grandTotal: number
      totalTaxAmount: number
      discountAmount?: number | null | undefined
      roundOffAmount?: number | null | undefined
      items?: any[] | null | undefined
    },
    clientOrTx?: any
  ) {
    const lines: JournalLineParam[] = []

    // 1. Dr. Accounts Receivable (Customer Debtors) for full invoice value
    lines.push({
      mappingKey: 'AR_CUSTOMERS',
      type: 'DEBIT',
      amount: invoice.grandTotal,
      narration: `Retail Sales Invoice ${invoice.invoiceNumber}`,
      branchId: invoice.branchId ?? undefined,
      partyType: 'CUSTOMER',
      partyId: invoice.customerId ?? undefined,
    })

    // 2. Cr. Sales Revenue & Making Charges
    let makingTotal = 0
    let goldRevenue = 0
    let diamondRevenue = 0
    let silverRevenue = 0

    if (invoice.items && invoice.items.length > 0) {
      for (const itm of invoice.items) {
        const making = Number(itm.makingCharge || 0) * (itm.makingChargeType === 'TOTAL' ? 1 : Number(itm.grossWeight || itm.quantity || 1))
        makingTotal += isNaN(making) ? 0 : making

        const lineMetal = Number(itm.metalValue || (Number(itm.quantity || 1) * Number(itm.unitRate || 0)))
        const itmType = String(itm.itemType || '').toUpperCase()

        if (itmType.includes('DIAMOND')) {
          diamondRevenue += lineMetal
        } else if (itmType.includes('SILVER')) {
          silverRevenue += lineMetal
        } else {
          goldRevenue += lineMetal
        }
      }
    }

    const netTaxable = Math.max(0, invoice.taxableAmount)
    const baseMetalRevenue = Math.max(0, netTaxable - makingTotal)

    if (makingTotal > 0) {
      lines.push({
        mappingKey: 'SALES_REVENUE_MAKING',
        type: 'CREDIT',
        amount: Math.min(makingTotal, netTaxable),
        narration: `Making charges on Invoice ${invoice.invoiceNumber}`,
        branchId: invoice.branchId ?? undefined,
      })
    }

    if (diamondRevenue > 0 && diamondRevenue < baseMetalRevenue) {
      lines.push({
        mappingKey: 'SALES_REVENUE_DIAMOND',
        type: 'CREDIT',
        amount: diamondRevenue,
        narration: `Diamond sales on Invoice ${invoice.invoiceNumber}`,
        branchId: invoice.branchId ?? undefined,
      })
      lines.push({
        mappingKey: 'SALES_REVENUE_GOLD',
        type: 'CREDIT',
        amount: Math.max(0, baseMetalRevenue - diamondRevenue),
        narration: `Gold jewellery sales on Invoice ${invoice.invoiceNumber}`,
        branchId: invoice.branchId ?? undefined,
      })
    } else {
      lines.push({
        mappingKey: 'SALES_REVENUE_GOLD',
        type: 'CREDIT',
        amount: baseMetalRevenue,
        narration: `Jewellery sales on Invoice ${invoice.invoiceNumber}`,
        branchId: invoice.branchId ?? undefined,
      })
    }

    // 3. Cr. Output Taxes
    if (invoice.cgstAmount > 0) {
      lines.push({
        mappingKey: 'GST_OUTPUT_CGST',
        type: 'CREDIT',
        amount: invoice.cgstAmount,
        narration: `CGST 1.5% Output on ${invoice.invoiceNumber}`,
        branchId: invoice.branchId ?? undefined,
      })
    }
    if (invoice.sgstAmount > 0) {
      lines.push({
        mappingKey: 'GST_OUTPUT_SGST',
        type: 'CREDIT',
        amount: invoice.sgstAmount,
        narration: `SGST 1.5% Output on ${invoice.invoiceNumber}`,
        branchId: invoice.branchId ?? undefined,
      })
    }
    if (invoice.igstAmount > 0) {
      lines.push({
        mappingKey: 'GST_OUTPUT_IGST',
        type: 'CREDIT',
        amount: invoice.igstAmount,
        narration: `IGST 3% Output on ${invoice.invoiceNumber}`,
        branchId: invoice.branchId ?? undefined,
      })
    }

    // 4. Round off discrepancy
    if (invoice.roundOffAmount && Math.abs(invoice.roundOffAmount) > 0.001) {
      if (invoice.roundOffAmount > 0) {
        lines.push({
          mappingKey: 'EXPENSE_ROUND_OFF',
          type: 'CREDIT',
          amount: invoice.roundOffAmount,
          narration: `Round-off adjustment on ${invoice.invoiceNumber}`,
          branchId: invoice.branchId ?? undefined,
        })
      } else {
        lines.push({
          mappingKey: 'EXPENSE_ROUND_OFF',
          type: 'DEBIT',
          amount: Math.abs(invoice.roundOffAmount),
          narration: `Round-off adjustment on ${invoice.invoiceNumber}`,
          branchId: invoice.branchId ?? undefined,
        })
      }
    }

    return this.postJournalEntry(
      {
        companyId: invoice.companyId,
        branchId: invoice.branchId,
        sourceModule: 'SALES',
        sourceTransactionType: 'SALES_INVOICE',
        sourceTransactionId: invoice.id,
        referenceNo: invoice.invoiceNumber,
        narration: `Retail Sales Invoice ${invoice.invoiceNumber}`,
        lines,
      },
      clientOrTx
    )
  }

  /**
   * 2. CUSTOMER PAYMENT / POS SETTLEMENT POSTING
   * Debit: Cash in Hand (or Bank Account for card/UPI/bank transfer)
   * Credit: Accounts Receivable (Customer Debtors)
   */
  async postSalesPayment(
    payment: {
      id: string
      companyId: string
      branchId?: string | null | undefined
      paymentNumber: string
      salesInvoiceId?: string | null | undefined
      customerId?: string | null | undefined
      paymentMode: string
      amount: number
      referenceNo?: string | null | undefined
    },
    clientOrTx?: any
  ) {
    const isCash = payment.paymentMode.toUpperCase() === 'CASH'
    const isDigital = ['CARD', 'UPI', 'POS', 'QR'].includes(payment.paymentMode.toUpperCase())

    const debitMapping = isCash ? 'CASH_COUNTER' : isDigital ? 'BANK_POS' : 'BANK_DEFAULT'

    const lines: JournalLineParam[] = [
      {
        mappingKey: debitMapping,
        type: 'DEBIT',
        amount: payment.amount,
        narration: `Customer payment received via ${payment.paymentMode} (${payment.paymentNumber})`,
        branchId: payment.branchId ?? undefined,
        partyType: 'CUSTOMER',
        partyId: payment.customerId ?? undefined,
      },
      {
        mappingKey: 'AR_CUSTOMERS',
        type: 'CREDIT',
        amount: payment.amount,
        narration: `Settlement of customer receivables (${payment.paymentNumber})`,
        branchId: payment.branchId ?? undefined,
        partyType: 'CUSTOMER',
        partyId: payment.customerId ?? undefined,
      },
    ]

    return this.postJournalEntry(
      {
        companyId: payment.companyId,
        branchId: payment.branchId,
        sourceModule: 'SALES',
        sourceTransactionType: 'SALES_PAYMENT',
        sourceTransactionId: payment.id,
        referenceNo: payment.paymentNumber,
        narration: `Customer payment ${payment.paymentNumber} via ${payment.paymentMode}`,
        lines,
      },
      clientOrTx
    )
  }

  /**
   * 3. CUSTOMER ADVANCE DEPOSIT POSTING
   * Debit: Cash Counter / Bank Account
   * Credit: Customer Advance Deposits (Liability)
   */
  async postCustomerAdvance(
    advance: {
      id: string
      companyId: string
      branchId?: string | null | undefined
      advanceNumber?: string | null | undefined
      receiptNumber?: string | null | undefined
      customerId?: string | null | undefined
      paymentMode?: string | null | undefined
      amount: number
    },
    clientOrTx?: any
  ) {
    const payMode = (advance.paymentMode || 'CASH').toUpperCase()
    const isCash = payMode === 'CASH'
    const isDigital = ['CARD', 'UPI', 'POS', 'QR'].includes(payMode)
    const debitMapping = isCash ? 'CASH_COUNTER' : isDigital ? 'BANK_POS' : 'BANK_DEFAULT'
    const ref = advance.advanceNumber || advance.receiptNumber || advance.id

    const lines: JournalLineParam[] = [
      {
        mappingKey: debitMapping,
        type: 'DEBIT',
        amount: advance.amount,
        narration: `Advance received via ${payMode} (${ref})`,
        branchId: advance.branchId ?? undefined,
        partyType: 'CUSTOMER',
        partyId: advance.customerId ?? undefined,
      },
      {
        mappingKey: 'ADVANCE_CUSTOMERS',
        type: 'CREDIT',
        amount: advance.amount,
        narration: `Customer advance booking deposit (${ref})`,
        branchId: advance.branchId ?? undefined,
        partyType: 'CUSTOMER',
        partyId: advance.customerId ?? undefined,
      },
    ]

    return this.postJournalEntry(
      {
        companyId: advance.companyId,
        branchId: advance.branchId,
        sourceModule: 'SALES',
        sourceTransactionType: 'CUSTOMER_ADVANCE',
        sourceTransactionId: advance.id,
        referenceNo: advance.advanceNumber,
        narration: `Customer advance booking deposit ${advance.advanceNumber}`,
        lines,
      },
      clientOrTx
    )
  }

  /**
   * 4. ADVANCE APPLIED TO SALES INVOICE
   * Debit: Customer Advance Deposits (Liability reduces)
   * Credit: Accounts Receivable (Customer balance reduces)
   */
  async postCustomerAdvanceAdjustment(
    adjustment: {
      id: string
      companyId: string
      branchId?: string | null | undefined
      advanceId?: string | null | undefined
      salesInvoiceId?: string | null | undefined
      customerId?: string | null | undefined
      amount?: number | null | undefined
      adjustedAmount?: number | null | undefined
      referenceNo?: string | null | undefined
    },
    clientOrTx?: any
  ) {
    const adjAmount = Number(adjustment.amount ?? adjustment.adjustedAmount ?? 0)
    if (adjAmount <= 0) return null

    const lines: JournalLineParam[] = [
      {
        mappingKey: 'ADVANCE_CUSTOMERS',
        type: 'DEBIT',
        amount: adjAmount,
        narration: `Customer advance adjusted against invoice`,
        branchId: adjustment.branchId ?? undefined,
        partyType: 'CUSTOMER',
        partyId: adjustment.customerId ?? undefined,
      },
      {
        mappingKey: 'AR_CUSTOMERS',
        type: 'CREDIT',
        amount: adjAmount,
        narration: `Settlement via applied customer advance`,
        branchId: adjustment.branchId ?? undefined,
        partyType: 'CUSTOMER',
        partyId: adjustment.customerId ?? undefined,
      },
    ]

    return this.postJournalEntry(
      {
        companyId: adjustment.companyId,
        branchId: adjustment.branchId,
        sourceModule: 'SALES',
        sourceTransactionType: 'CUSTOMER_ADVANCE_ADJUSTMENT',
        sourceTransactionId: adjustment.id,
        referenceNo: adjustment.referenceNo,
        narration: `Adjustment of customer advance against invoice`,
        lines,
      },
      clientOrTx
    )
  }

  /**
   * 5. SALES RETURN / CREDIT NOTE POSTING
   * Debit: Sales Returns & Allowances (or revenue reversal)
   * Debit: GST Output (reversal of tax)
   * Credit: Accounts Receivable (or Cash/Bank if refunded)
   */
  async postSalesReturn(
    salesReturn: {
      id: string
      companyId: string
      branchId?: string | null | undefined
      returnNumber: string
      salesInvoiceId?: string | null | undefined
      customerId?: string | null | undefined
      taxableAmount?: number | null | undefined
      cgstAmount?: number | null | undefined
      sgstAmount?: number | null | undefined
      igstAmount?: number | null | undefined
      totalAmount: number
      refundMode?: string | null | undefined
    },
    clientOrTx?: any
  ) {
    const lines: JournalLineParam[] = []
    const total = Number(salesReturn.totalAmount || 0)
    let taxable = Number(salesReturn.taxableAmount ?? 0)
    let cgst = Number(salesReturn.cgstAmount ?? 0)
    let sgst = Number(salesReturn.sgstAmount ?? 0)
    let igst = Number(salesReturn.igstAmount ?? 0)

    if (taxable === 0 && total > 0) {
      if (cgst === 0 && sgst === 0 && igst === 0) {
        taxable = Math.round((total / 1.03) * 100) / 100
        const tax = Math.round((total - taxable) * 100) / 100
        cgst = Math.round((tax / 2) * 100) / 100
        sgst = Math.round((tax - cgst) * 100) / 100
      } else {
        taxable = total - (cgst + sgst + igst)
      }
    }

    lines.push({
      mappingKey: 'SALES_RETURN',
      type: 'DEBIT',
      amount: taxable,
      narration: `Sales return of goods (${salesReturn.returnNumber})`,
      branchId: salesReturn.branchId ?? undefined,
      partyType: 'CUSTOMER',
      partyId: salesReturn.customerId ?? undefined,
    })

    if (cgst > 0) {
      lines.push({
        mappingKey: 'GST_OUTPUT_CGST',
        type: 'DEBIT',
        amount: cgst,
        narration: `CGST Output reversed on Return ${salesReturn.returnNumber}`,
        branchId: salesReturn.branchId ?? undefined,
      })
    }
    if (sgst > 0) {
      lines.push({
        mappingKey: 'GST_OUTPUT_SGST',
        type: 'DEBIT',
        amount: sgst,
        narration: `SGST Output reversed on Return ${salesReturn.returnNumber}`,
        branchId: salesReturn.branchId ?? undefined,
      })
    }
    if (igst > 0) {
      lines.push({
        mappingKey: 'GST_OUTPUT_IGST',
        type: 'DEBIT',
        amount: igst,
        narration: `IGST Output reversed on Return ${salesReturn.returnNumber}`,
        branchId: salesReturn.branchId ?? undefined,
      })
    }

    const isDirectCashRefund = salesReturn.refundMode && salesReturn.refundMode.toUpperCase() === 'CASH'
    const isDirectBankRefund = salesReturn.refundMode && ['BANK_TRANSFER', 'UPI', 'NEFT', 'IMPS'].includes(salesReturn.refundMode.toUpperCase())

    const creditMapping = isDirectCashRefund ? 'CASH_COUNTER' : isDirectBankRefund ? 'BANK_DEFAULT' : 'AR_CUSTOMERS'

    lines.push({
      mappingKey: creditMapping,
      type: 'CREDIT',
      amount: salesReturn.totalAmount,
      narration: `Credit issued for sales return ${salesReturn.returnNumber}`,
      branchId: salesReturn.branchId ?? undefined,
      partyType: 'CUSTOMER',
      partyId: salesReturn.customerId ?? undefined,
    })

    return this.postJournalEntry(
      {
        companyId: salesReturn.companyId,
        branchId: salesReturn.branchId,
        sourceModule: 'SALES',
        sourceTransactionType: 'SALES_RETURN',
        sourceTransactionId: salesReturn.id,
        referenceNo: salesReturn.returnNumber,
        narration: `Sales return credit note ${salesReturn.returnNumber}`,
        lines,
      },
      clientOrTx
    )
  }

  /**
   * 6. OLD GOLD BUYBACK / EXCHANGE POSTING
   * Debit: Melting Scrap & Metal Recovery Stock (or Gold Bullion Stock)
   * Credit: Accounts Receivable (or Cash Counter / Bank Account if paid out directly)
   */
  async postOldGoldBuyback(
    buyback: {
      id: string
      companyId: string
      branchId?: string | null | undefined
      buybackNumber?: string | null | undefined
      receiptNumber?: string | null | undefined
      customerId?: string | null | undefined
      grossValue?: number | null | undefined
      meltingLoss?: number | null | undefined
      netValue?: number | null | undefined
      netPayable?: number | null | undefined
      settlementMode?: string | null | undefined
      payoutMode?: string | null | undefined
    },
    clientOrTx?: any
  ) {
    const val = Number(buyback.netValue ?? buyback.netPayable ?? buyback.grossValue ?? 0)
    if (val <= 0) return null
    const mode = (buyback.payoutMode || buyback.settlementMode || 'ADJUSTMENT').toUpperCase()
    const isCash = mode === 'CASH'
    const isBank = mode === 'BANK'
    const creditMapping = isCash ? 'CASH_COUNTER' : isBank ? 'BANK_DEFAULT' : 'AR_CUSTOMERS'
    const ref = buyback.buybackNumber || buyback.receiptNumber || buyback.id

    const lines: JournalLineParam[] = [
      {
        mappingKey: 'INVENTORY_SCRAP',
        type: 'DEBIT',
        amount: val,
        narration: `Old gold melt scrap received (${ref})`,
        branchId: buyback.branchId ?? undefined,
      },
      {
        mappingKey: creditMapping,
        type: 'CREDIT',
        amount: val,
        narration: `Old gold value credited to customer / paid out (${ref})`,
        branchId: buyback.branchId ?? undefined,
        partyType: 'CUSTOMER',
        partyId: buyback.customerId ?? undefined,
      },
    ]

    return this.postJournalEntry(
      {
        companyId: buyback.companyId,
        branchId: buyback.branchId,
        sourceModule: 'SALES',
        sourceTransactionType: 'OLD_GOLD_BUYBACK',
        sourceTransactionId: buyback.id,
        referenceNo: ref,
        narration: `Old gold purchase / exchange ${ref}`,
        lines,
      },
      clientOrTx
    )
  }

  /**
   * 7. PURCHASE INVOICE POSTING (Direct or GRN-Linked)
   * Debit: Inventory Stock (Gold / Silver / Diamond / Raw Materials)
   * Debit: Input Tax Credit (CGST, SGST, IGST)
   * Credit: Accounts Payable (Bullion & Jewellery Suppliers)
   */
  async postPurchaseInvoice(
    invoice: {
      id: string
      companyId: string
      branchId?: string | null | undefined
      invoiceNumber: string
      supplierId: string
      taxableAmount: number
      cgstAmount: number
      sgstAmount: number
      igstAmount: number
      totalAmount: number
      itemType?: string | null | undefined
    },
    clientOrTx?: any
  ) {
    const lines: JournalLineParam[] = []

    let inventoryMapping = 'INVENTORY_GOLD'
    const typeUpper = String(invoice.itemType || '').toUpperCase()
    if (typeUpper.includes('DIAMOND') || typeUpper.includes('STONE')) {
      inventoryMapping = 'INVENTORY_DIAMOND'
    } else if (typeUpper.includes('SILVER')) {
      inventoryMapping = 'INVENTORY_SILVER'
    } else if (typeUpper.includes('FINISHED') || typeUpper.includes('JEWELLERY')) {
      inventoryMapping = 'INVENTORY_FINISHED'
    } else if (typeUpper.includes('RAW')) {
      inventoryMapping = 'INVENTORY_RAW_MATERIALS'
    }

    lines.push({
      mappingKey: inventoryMapping,
      type: 'DEBIT',
      amount: invoice.taxableAmount,
      narration: `Inventory asset intake on Purchase Invoice ${invoice.invoiceNumber}`,
      branchId: invoice.branchId ?? undefined,
    })

    if (invoice.cgstAmount > 0) {
      lines.push({
        mappingKey: 'GST_INPUT_CGST',
        type: 'DEBIT',
        amount: invoice.cgstAmount,
        narration: `CGST 1.5% ITC on Purchase ${invoice.invoiceNumber}`,
        branchId: invoice.branchId ?? undefined,
      })
    }
    if (invoice.sgstAmount > 0) {
      lines.push({
        mappingKey: 'GST_INPUT_SGST',
        type: 'DEBIT',
        amount: invoice.sgstAmount,
        narration: `SGST 1.5% ITC on Purchase ${invoice.invoiceNumber}`,
        branchId: invoice.branchId ?? undefined,
      })
    }
    if (invoice.igstAmount > 0) {
      lines.push({
        mappingKey: 'GST_INPUT_IGST',
        type: 'DEBIT',
        amount: invoice.igstAmount,
        narration: `IGST 3% ITC on Purchase ${invoice.invoiceNumber}`,
        branchId: invoice.branchId ?? undefined,
      })
    }

    lines.push({
      mappingKey: 'AP_SUPPLIERS',
      type: 'CREDIT',
      amount: invoice.totalAmount,
      narration: `Trade creditor liability on Purchase Invoice ${invoice.invoiceNumber}`,
      branchId: invoice.branchId ?? undefined,
      partyType: 'SUPPLIER',
      partyId: invoice.supplierId,
    })

    return this.postJournalEntry(
      {
        companyId: invoice.companyId,
        branchId: invoice.branchId,
        sourceModule: 'PURCHASES',
        sourceTransactionType: 'PURCHASE_INVOICE',
        sourceTransactionId: invoice.id,
        referenceNo: invoice.invoiceNumber,
        narration: `Bullion / Jewellery Purchase Invoice ${invoice.invoiceNumber}`,
        lines,
      },
      clientOrTx
    )
  }

  /**
   * 8. SUPPLIER PAYMENT POSTING
   * Debit: Accounts Payable (Bullion Suppliers)
   * Credit: Cash Counter / Bank Account
   */
  async postSupplierPayment(
    payment: {
      id: string
      companyId: string
      branchId?: string | null | undefined
      paymentNumber: string
      supplierId: string
      amount: number
      paymentMode: string
      tdsAmount?: number | null | undefined
    },
    clientOrTx?: any
  ) {
    const isCash = payment.paymentMode.toUpperCase() === 'CASH'
    const creditMapping = isCash ? 'CASH_COUNTER' : 'BANK_DEFAULT'

    const netAmount = payment.amount - (payment.tdsAmount || 0)

    const lines: JournalLineParam[] = [
      {
        mappingKey: 'AP_SUPPLIERS',
        type: 'DEBIT',
        amount: payment.amount,
        narration: `Supplier balance settlement (${payment.paymentNumber})`,
        branchId: payment.branchId ?? undefined,
        partyType: 'SUPPLIER',
        partyId: payment.supplierId,
      },
      {
        mappingKey: creditMapping,
        type: 'CREDIT',
        amount: netAmount,
        narration: `Disbursement to vendor via ${payment.paymentMode}`,
        branchId: payment.branchId ?? undefined,
        partyType: 'SUPPLIER',
        partyId: payment.supplierId,
      },
    ]

    if (payment.tdsAmount && payment.tdsAmount > 0) {
      lines.push({
        mappingKey: 'TDS_PAYABLE',
        type: 'CREDIT',
        amount: payment.tdsAmount,
        narration: `TDS withheld under Sec 194Q / 194C on ${payment.paymentNumber}`,
        branchId: payment.branchId ?? undefined,
      })
    }

    return this.postJournalEntry(
      {
        companyId: payment.companyId,
        branchId: payment.branchId,
        sourceModule: 'PURCHASES',
        sourceTransactionType: 'SUPPLIER_PAYMENT',
        sourceTransactionId: payment.id,
        referenceNo: payment.paymentNumber,
        narration: `Supplier payout ${payment.paymentNumber} via ${payment.paymentMode}`,
        lines,
      },
      clientOrTx
    )
  }

  /**
   * 9. PURCHASE RETURN / DEBIT NOTE POSTING
   * Debit: Accounts Payable (Bullion Suppliers)
   * Credit: Inventory Asset (or Purchase Return deduction)
   * Credit: Input Tax Credit (ITC reversal)
   */
  async postPurchaseReturn(
    purchaseReturn: {
      id: string
      companyId: string
      branchId?: string | null | undefined
      returnNumber: string
      supplierId: string
      taxableAmount: number
      cgstAmount: number
      sgstAmount: number
      igstAmount: number
      totalAmount: number
    },
    clientOrTx?: any
  ) {
    const lines: JournalLineParam[] = []

    lines.push({
      mappingKey: 'AP_SUPPLIERS',
      type: 'DEBIT',
      amount: purchaseReturn.totalAmount,
      narration: `Debit Note issued to supplier on Return ${purchaseReturn.returnNumber}`,
      branchId: purchaseReturn.branchId ?? undefined,
      partyType: 'SUPPLIER',
      partyId: purchaseReturn.supplierId,
    })

    lines.push({
      mappingKey: 'INVENTORY_GOLD',
      type: 'CREDIT',
      amount: purchaseReturn.taxableAmount,
      narration: `Inventory asset reduced on Return ${purchaseReturn.returnNumber}`,
      branchId: purchaseReturn.branchId ?? undefined,
    })

    if (purchaseReturn.cgstAmount > 0) {
      lines.push({
        mappingKey: 'GST_INPUT_CGST',
        type: 'CREDIT',
        amount: purchaseReturn.cgstAmount,
        narration: `CGST ITC reversal on Purchase Return ${purchaseReturn.returnNumber}`,
        branchId: purchaseReturn.branchId ?? undefined,
      })
    }
    if (purchaseReturn.sgstAmount > 0) {
      lines.push({
        mappingKey: 'GST_INPUT_SGST',
        type: 'CREDIT',
        amount: purchaseReturn.sgstAmount,
        narration: `SGST ITC reversal on Purchase Return ${purchaseReturn.returnNumber}`,
        branchId: purchaseReturn.branchId ?? undefined,
      })
    }
    if (purchaseReturn.igstAmount > 0) {
      lines.push({
        mappingKey: 'GST_INPUT_IGST',
        type: 'CREDIT',
        amount: purchaseReturn.igstAmount,
        narration: `IGST ITC reversal on Purchase Return ${purchaseReturn.returnNumber}`,
        branchId: purchaseReturn.branchId ?? undefined,
      })
    }

    return this.postJournalEntry(
      {
        companyId: purchaseReturn.companyId,
        branchId: purchaseReturn.branchId,
        sourceModule: 'PURCHASES',
        sourceTransactionType: 'PURCHASE_RETURN',
        sourceTransactionId: purchaseReturn.id,
        referenceNo: purchaseReturn.returnNumber,
        narration: `Purchase return debit note ${purchaseReturn.returnNumber}`,
        lines,
      },
      clientOrTx
    )
  }

  /**
   * 10. STOCK ADJUSTMENT / SHRINKAGE / RECONCILIATION POSTING
   * If stock reduced (shrinkage / damage / write-off):
   *   Debit: Stock Shrinkage & Inventory Write-Offs
   *   Credit: Inventory Stock
   * If stock added (inventory gain):
   *   Debit: Inventory Stock
   *   Credit: Inventory Valuation Adjustments
   */
  async postStockAdjustment(
    adjustment: {
      id: string
      companyId: string
      branchId?: string | null | undefined
      adjustmentNumber: string
      adjustmentType: 'ADD' | 'SUBTRACT' | 'WRITE_OFF' | 'DAMAGE' | 'RECONCILIATION'
      itemType?: string | null | undefined
      amount: number
      reason?: string | null | undefined
    },
    clientOrTx?: any
  ) {
    if (adjustment.amount <= 0) return null

    let inventoryMapping = 'INVENTORY_GOLD'
    const typeUpper = String(adjustment.itemType || '').toUpperCase()
    if (typeUpper.includes('DIAMOND')) inventoryMapping = 'INVENTORY_DIAMOND'
    else if (typeUpper.includes('SILVER')) inventoryMapping = 'INVENTORY_SILVER'
    else if (typeUpper.includes('FINISHED')) inventoryMapping = 'INVENTORY_FINISHED'

    const isAddition = adjustment.adjustmentType === 'ADD'
    const lines: JournalLineParam[] = []

    if (isAddition) {
      lines.push({
        mappingKey: inventoryMapping,
        type: 'DEBIT',
        amount: adjustment.amount,
        narration: `Stock surplus added (${adjustment.adjustmentNumber})`,
        branchId: adjustment.branchId ?? undefined,
      })
      lines.push({
        mappingKey: 'EXPENSE_INVENTORY_ADJUSTMENT',
        type: 'CREDIT',
        amount: adjustment.amount,
        narration: `Inventory gain from physical count (${adjustment.reason || 'Count surplus'})`,
        branchId: adjustment.branchId ?? undefined,
      })
    } else {
      lines.push({
        mappingKey: 'EXPENSE_INVENTORY_SHRINKAGE',
        type: 'DEBIT',
        amount: adjustment.amount,
        narration: `Stock write-off / shrinkage (${adjustment.reason || 'Reconciliation variance'})`,
        branchId: adjustment.branchId ?? undefined,
      })
      lines.push({
        mappingKey: inventoryMapping,
        type: 'CREDIT',
        amount: adjustment.amount,
        narration: `Inventory asset deduction (${adjustment.adjustmentNumber})`,
        branchId: adjustment.branchId ?? undefined,
      })
    }

    return this.postJournalEntry(
      {
        companyId: adjustment.companyId,
        branchId: adjustment.branchId,
        sourceModule: 'INVENTORY',
        sourceTransactionType: 'STOCK_ADJUSTMENT',
        sourceTransactionId: adjustment.id,
        referenceNo: adjustment.adjustmentNumber,
        narration: `Stock adjustment ${adjustment.adjustmentNumber} (${adjustment.adjustmentType}): ${adjustment.reason || ''}`,
        lines,
      },
      clientOrTx
    )
  }

  /**
   * 11. MANUFACTURING MATERIAL ISSUE TO WIP
   * Debit: Work In Progress (WIP) Inventory
   * Credit: Raw Materials / Gold Bullion Stock
   */
  async postManufacturingIssue(
    issue: {
      id: string
      companyId: string
      branchId?: string | null | undefined
      issueNumber: string
      orderNo?: string | null | undefined
      amount: number
    },
    clientOrTx?: any
  ) {
    if (issue.amount <= 0) return null

    const lines: JournalLineParam[] = [
      {
        mappingKey: 'INVENTORY_WIP',
        type: 'DEBIT',
        amount: issue.amount,
        narration: `Material allocated to manufacturing job ${issue.orderNo || ''}`,
        branchId: issue.branchId ?? undefined,
      },
      {
        mappingKey: 'INVENTORY_GOLD',
        type: 'CREDIT',
        amount: issue.amount,
        narration: `Gold bullion issued to production (${issue.issueNumber})`,
        branchId: issue.branchId ?? undefined,
      },
    ]

    return this.postJournalEntry(
      {
        companyId: issue.companyId,
        branchId: issue.branchId,
        sourceModule: 'MANUFACTURING',
        sourceTransactionType: 'MANUFACTURING_ISSUE',
        sourceTransactionId: issue.id,
        referenceNo: issue.issueNumber,
        narration: `Raw material issue to WIP for job ${issue.orderNo || issue.issueNumber}`,
        lines,
      },
      clientOrTx
    )
  }

  /**
   * 12. MANUFACTURING FINISHED GOODS OUTPUT
   * Debit: Finished Jewellery Inventory
   * Credit: Work In Progress (WIP) Inventory
   * Credit: Karigar Making Charges Payable (if direct labour added)
   */
  async postManufacturingOutput(
    output: {
      id: string
      companyId: string
      branchId?: string | null | undefined
      outputNumber: string
      orderNo?: string | null | undefined
      materialCost: number
      labourCost?: number | null | undefined
    },
    clientOrTx?: any
  ) {
    const labour = Number(output.labourCost || 0)
    const totalFinishedCost = output.materialCost + labour
    if (totalFinishedCost <= 0) return null

    const lines: JournalLineParam[] = [
      {
        mappingKey: 'INVENTORY_FINISHED',
        type: 'DEBIT',
        amount: totalFinishedCost,
        narration: `Finished jewellery capitalized into stock (${output.outputNumber})`,
        branchId: output.branchId ?? undefined,
      },
      {
        mappingKey: 'INVENTORY_WIP',
        type: 'CREDIT',
        amount: output.materialCost,
        narration: `WIP consumed on completion of job ${output.orderNo || ''}`,
        branchId: output.branchId ?? undefined,
      },
    ]

    if (labour > 0) {
      lines.push({
        mappingKey: 'KARIGAR_MAKING_PAYABLE',
        type: 'CREDIT',
        amount: labour,
        narration: `Labour / making charges accrued on completed jewellery`,
        branchId: output.branchId ?? undefined,
      })
    }

    return this.postJournalEntry(
      {
        companyId: output.companyId,
        branchId: output.branchId,
        sourceModule: 'MANUFACTURING',
        sourceTransactionType: 'MANUFACTURING_OUTPUT',
        sourceTransactionId: output.id,
        referenceNo: output.outputNumber,
        narration: `Production completion & finished goods capitalization ${output.outputNumber}`,
        lines,
      },
      clientOrTx
    )
  }

  /**
   * 13. KARIGAR ARTISAN SETTLEMENT & LABOUR PAYOUT
   * Debit: Karigar Artisan Labour & Making Expenses (or Karigar Making Payable)
   * Credit: Cash Counter / Bank Account
   * (and if advance adjusted: Credit Karigar Material Advance)
   * (and if wastage recovered: Credit Wastage & Refining Recovery)
   */
  async postKarigarSettlement(
    settlement: {
      id: string
      companyId: string
      branchId?: string | null | undefined
      settlementNumber: string
      karigarId: string
      grossMakingCharges: number
      advanceDeduction?: number | null | undefined
      wastageDeduction?: number | null | undefined
      netPaid: number
      paymentMode?: string | null | undefined
    },
    clientOrTx?: any
  ) {
    if (settlement.grossMakingCharges <= 0) return null

    const lines: JournalLineParam[] = []

    lines.push({
      mappingKey: 'EXPENSE_KARIGAR_LABOUR',
      type: 'DEBIT',
      amount: settlement.grossMakingCharges,
      narration: `Artisan craftsmanship labour charges (${settlement.settlementNumber})`,
      branchId: settlement.branchId ?? undefined,
      partyType: 'KARIGAR',
      partyId: settlement.karigarId,
    })

    if (settlement.advanceDeduction && settlement.advanceDeduction > 0) {
      lines.push({
        mappingKey: 'ADVANCE_KARIGARS',
        type: 'CREDIT',
        amount: settlement.advanceDeduction,
        narration: `Deduction against prior karigar advance`,
        branchId: settlement.branchId ?? undefined,
        partyType: 'KARIGAR',
        partyId: settlement.karigarId,
      })
    }

    if (settlement.wastageDeduction && settlement.wastageDeduction > 0) {
      lines.push({
        mappingKey: 'REVENUE_WASTAGE_RECOVERY',
        type: 'CREDIT',
        amount: settlement.wastageDeduction,
        narration: `Recovery for excess gold wastage`,
        branchId: settlement.branchId ?? undefined,
      })
    }

    if (settlement.netPaid > 0) {
      const isCash = (settlement.paymentMode || 'BANK').toUpperCase() === 'CASH'
      lines.push({
        mappingKey: isCash ? 'CASH_COUNTER' : 'BANK_DEFAULT',
        type: 'CREDIT',
        amount: settlement.netPaid,
        narration: `Disbursement to artisan via ${settlement.paymentMode || 'BANK'}`,
        branchId: settlement.branchId ?? undefined,
        partyType: 'KARIGAR',
        partyId: settlement.karigarId,
      })
    }

    return this.postJournalEntry(
      {
        companyId: settlement.companyId,
        branchId: settlement.branchId,
        sourceModule: 'KARIGAR',
        sourceTransactionType: 'KARIGAR_SETTLEMENT',
        sourceTransactionId: settlement.id,
        referenceNo: settlement.settlementNumber,
        narration: `Artisan labour settlement ${settlement.settlementNumber}`,
        lines,
      },
      clientOrTx
    )
  }

  /**
   * 14. REPAIR ORDER DELIVERY & SETTLEMENT POSTING
   * Debit: Cash / Bank (and Debit Customer Advance if pre-deposited)
   * Credit: Jewellery Repair & Service Revenue
   * (and if spare gold/parts used: Debit Repair Materials Expense, Credit Inventory Asset)
   */
  async postRepairDelivery(
    repair: {
      id: string
      companyId: string
      branchId?: string | null | undefined
      repairNo: string
      customerId?: string | null | undefined
      totalCost: number
      advancePaid?: number | null | undefined
      balanceCollected: number
      paymentMode?: string | null | undefined
    },
    clientOrTx?: any
  ) {
    if (repair.totalCost <= 0) return null

    const lines: JournalLineParam[] = []

    if (repair.advancePaid && repair.advancePaid > 0) {
      lines.push({
        mappingKey: 'ADVANCE_CUSTOMERS',
        type: 'DEBIT',
        amount: repair.advancePaid,
        narration: `Customer repair advance deposit adjusted`,
        branchId: repair.branchId ?? undefined,
      })
    }

    if (repair.balanceCollected > 0) {
      const isCash = (repair.paymentMode || 'CASH').toUpperCase() === 'CASH'
      lines.push({
        mappingKey: isCash ? 'CASH_COUNTER' : 'BANK_DEFAULT',
        type: 'DEBIT',
        amount: repair.balanceCollected,
        narration: `Repair balance collected from customer via ${repair.paymentMode || 'CASH'}`,
        branchId: repair.branchId ?? undefined,
        partyType: 'CUSTOMER',
        partyId: repair.customerId ?? undefined,
      })
    }

    lines.push({
      mappingKey: 'REVENUE_REPAIR',
      type: 'CREDIT',
      amount: repair.totalCost,
      narration: `Jewellery repair, sizing & restoration income (${repair.repairNo})`,
      branchId: repair.branchId ?? undefined,
      partyType: 'CUSTOMER',
      partyId: repair.customerId ?? undefined,
    })

    return this.postJournalEntry(
      {
        companyId: repair.companyId,
        branchId: repair.branchId,
        sourceModule: 'REPAIRS',
        sourceTransactionType: 'REPAIR_DELIVERY',
        sourceTransactionId: repair.id,
        referenceNo: repair.repairNo,
        narration: `Repair job completion and customer delivery ${repair.repairNo}`,
        lines,
      },
      clientOrTx
    )
  }

  /**
   * 15. PAYROLL ACCRUAL POSTING
   * Debit: Staff Salaries, Bonuses & Incentives Expense
   * Credit: Salaries & Operational Expenses Payable (Net Pay)
   * Credit: Statutory Liabilities Payable (PF/ESI/PT/TDS)
   */
  async postPayrollAccrual(
    payroll: {
      id: string
      companyId: string
      branchId?: string | null | undefined
      periodName: string
      totalGross: number
      totalNet: number
      totalDeductions: number
    },
    clientOrTx?: any
  ) {
    if (payroll.totalGross <= 0) return null

    const lines: JournalLineParam[] = [
      {
        mappingKey: 'EXPENSE_SALARY',
        type: 'DEBIT',
        amount: payroll.totalGross,
        narration: `Salary & personnel cost accrual for ${payroll.periodName}`,
        branchId: payroll.branchId ?? undefined,
      },
      {
        mappingKey: 'SALARIES_PAYABLE',
        type: 'CREDIT',
        amount: payroll.totalNet,
        narration: `Net salaries payable to employees for ${payroll.periodName}`,
        branchId: payroll.branchId ?? undefined,
      },
    ]

    if (payroll.totalDeductions > 0) {
      lines.push({
        mappingKey: 'STATUTORY_DUES_PAYABLE',
        type: 'CREDIT',
        amount: payroll.totalDeductions,
        narration: `PF, ESI, Professional Tax & TDS deductions for ${payroll.periodName}`,
        branchId: payroll.branchId ?? undefined,
      })
    }

    return this.postJournalEntry(
      {
        companyId: payroll.companyId,
        branchId: payroll.branchId,
        sourceModule: 'PAYROLL',
        sourceTransactionType: 'PAYROLL_ACCRUAL',
        sourceTransactionId: payroll.id,
        referenceNo: `PAYROLL-${payroll.periodName}`,
        narration: `Monthly staff payroll accrual for ${payroll.periodName}`,
        lines,
      },
      clientOrTx
    )
  }

  /**
   * 16. PAYROLL SALARY DISBURSEMENT POSTING
   * Debit: Salaries & Operational Expenses Payable
   * Credit: Bank Account (Current Account)
   */
  async postPayrollDisbursement(
    disbursement: {
      id: string
      companyId: string
      branchId?: string | null | undefined
      paymentNumber: string
      amount: number
      paymentMode?: string | null | undefined
      employeeName?: string | null | undefined
      employeeId?: string | null | undefined
    },
    clientOrTx?: any
  ) {
    if (disbursement.amount <= 0) return null

    const isCash = (disbursement.paymentMode || 'BANK_TRANSFER').toUpperCase() === 'CASH'
    const lines: JournalLineParam[] = [
      {
        mappingKey: 'SALARIES_PAYABLE',
        type: 'DEBIT',
        amount: disbursement.amount,
        narration: `Salary payout to ${disbursement.employeeName || 'staff'} (${disbursement.paymentNumber})`,
        branchId: disbursement.branchId ?? undefined,
        partyType: 'EMPLOYEE',
        partyId: disbursement.employeeId ?? undefined,
      },
      {
        mappingKey: isCash ? 'CASH_COUNTER' : 'BANK_DEFAULT',
        type: 'CREDIT',
        amount: disbursement.amount,
        narration: `Salary wire via ${disbursement.paymentMode || 'BANK_TRANSFER'}`,
        branchId: disbursement.branchId ?? undefined,
        partyType: 'EMPLOYEE',
        partyId: disbursement.employeeId ?? undefined,
      },
    ]

    return this.postJournalEntry(
      {
        companyId: disbursement.companyId,
        branchId: disbursement.branchId,
        sourceModule: 'PAYROLL',
        sourceTransactionType: 'PAYROLL_DISBURSEMENT',
        sourceTransactionId: disbursement.id,
        referenceNo: disbursement.paymentNumber,
        narration: `Staff salary disbursement ${disbursement.paymentNumber} to ${disbursement.employeeName || ''}`,
        lines,
      },
      clientOrTx
    )
  }

  /**
   * 17. LOGISTICS & FREIGHT EXPENSE POSTING
   * Debit: Freight, Transit & Logistics Expenses
   * Credit: Cash / Bank / Freight Payable
   */
  async postLogisticsFreight(
    freight: {
      id: string
      companyId: string
      branchId?: string | null | undefined
      consignmentNo: string
      amount: number
      paymentMode?: string | null | undefined
      carrierName?: string | null | undefined
    },
    clientOrTx?: any
  ) {
    if (freight.amount <= 0) return null

    const isCash = (freight.paymentMode || 'BANK').toUpperCase() === 'CASH'
    const lines: JournalLineParam[] = [
      {
        mappingKey: 'EXPENSE_FREIGHT_LOGISTICS',
        type: 'DEBIT',
        amount: freight.amount,
        narration: `Secured transit logistics charge for shipment ${freight.consignmentNo}`,
        branchId: freight.branchId ?? undefined,
      },
      {
        mappingKey: isCash ? 'CASH_COUNTER' : 'BANK_DEFAULT',
        type: 'CREDIT',
        amount: freight.amount,
        narration: `Logistics freight payment to ${freight.carrierName || 'carrier'}`,
        branchId: freight.branchId ?? undefined,
      },
    ]

    return this.postJournalEntry(
      {
        companyId: freight.companyId,
        branchId: freight.branchId,
        sourceModule: 'LOGISTICS',
        sourceTransactionType: 'LOGISTICS_FREIGHT',
        sourceTransactionId: freight.id,
        referenceNo: freight.consignmentNo,
        narration: `Valuables transit & courier expense ${freight.consignmentNo}`,
        lines,
      },
      clientOrTx
    )
  }

  /**
   * 18. QC & BIS HALLMARKING FEE POSTING
   * Debit: BIS Hallmarking & Lab Certification Fees
   * Credit: Cash / Bank / Payable
   */
  async postQCHallmarkingFee(
    fee: {
      id: string
      companyId: string
      branchId?: string | null | undefined
      assayNo: string
      centerName?: string | null | undefined
      amount: number
      paymentMode?: string | null | undefined
    },
    clientOrTx?: any
  ) {
    if (fee.amount <= 0) return null

    const isCash = (fee.paymentMode || 'BANK').toUpperCase() === 'CASH'
    const lines: JournalLineParam[] = [
      {
        mappingKey: 'EXPENSE_HALLMARKING_LAB',
        type: 'DEBIT',
        amount: fee.amount,
        narration: `BIS HUID hallmarking & assay test fee (${fee.assayNo})`,
        branchId: fee.branchId ?? undefined,
      },
      {
        mappingKey: isCash ? 'CASH_COUNTER' : 'BANK_DEFAULT',
        type: 'CREDIT',
        amount: fee.amount,
        narration: `Payment to assay center ${fee.centerName || ''}`,
        branchId: fee.branchId ?? undefined,
      },
    ]

    return this.postJournalEntry(
      {
        companyId: fee.companyId,
        branchId: fee.branchId,
        sourceModule: 'QC',
        sourceTransactionType: 'QC_HALLMARKING',
        sourceTransactionId: fee.id,
        referenceNo: fee.assayNo,
        narration: `Assay center hallmarking fees ${fee.assayNo}`,
        lines,
      },
      clientOrTx
    )
  }
}

export const accountingEngine = new AccountingEngineService()
