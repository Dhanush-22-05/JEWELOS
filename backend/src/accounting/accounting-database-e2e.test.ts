import assert from 'node:assert/strict'
import test, { describe, before, after } from 'node:test'
import { prisma } from '../lib/prisma'
import { accountingEngine } from './accounting-engine.service'
import { accountingService } from './accounting.service'

describe('JewelOS ERP — Live PostgreSQL Automatic Accounting E2E Suite', () => {
  let companyId: string
  let branchId: string

  before(async () => {
    // Retrieve or create test company and branch
    let comp = await prisma.company.findFirst({
      where: { name: 'JewelOS Real Accounting Test Corp' },
    })

    if (!comp) {
      comp = await prisma.company.create({
        data: {
          name: 'JewelOS Real Accounting Test Corp',
          status: 'ACTIVE',
        },
      })
    }

    let br = await prisma.branch.findFirst({
      where: { companyId: comp.id },
    })

    if (!br) {
      br = await prisma.branch.create({
        data: {
          companyId: comp.id,
          name: 'Main Flagship Showroom',
          status: 'ACTIVE',
        },
      })
    }

    companyId = comp.id
    branchId = br.id
  })

  after(async () => {
    // Clean up test data
    if (companyId) {
      await prisma.journalLine.deleteMany({ where: { journalEntry: { companyId } } })
      await prisma.journalEntry.deleteMany({ where: { companyId } })
      await prisma.accountMapping.deleteMany({ where: { companyId } })
      await prisma.account.deleteMany({ where: { companyId } })
      await prisma.branch.deleteMany({ where: { companyId } })
      await prisma.company.deleteMany({ where: { id: companyId } })
    }
  })

  test('Step 1: ensureAccountsSeeded populates canonical Chart of Accounts & Mappings in PostgreSQL', async () => {
    await accountingEngine.ensureAccountsSeeded(companyId)

    const accounts = await prisma.account.findMany({ where: { companyId } })
    assert.ok(accounts.length >= 25, `Expected >= 25 accounts, found ${accounts.length}`)

    const mappings = await prisma.accountMapping.findMany({ where: { companyId } })
    assert.ok(mappings.length >= 20, `Expected >= 20 mappings, found ${mappings.length}`)

    const cashAcc = accounts.find((a) => a.code === '1010')
    assert.ok(cashAcc, 'Cash in hand account must exist')
    assert.strictEqual(cashAcc.type, 'ASSET')
    assert.strictEqual(cashAcc.normalBalance, 'DEBIT')
    assert.strictEqual(cashAcc.isSystem, true)
  })

  test('Step 2 (Workflow 1): Purchase Gold Bullion -> Automatic Purchase Invoice Journal Entry', async () => {
    const pInvId = `pinv-e2e-${Date.now()}`
    const pInvNo = `PINV-${Date.now().toString(36).toUpperCase()}`

    // Purchase ₹500,000 bullion, ₹15,000 GST (3%) = ₹515,000 total
    const entry = await accountingEngine.postPurchaseInvoice({
      id: pInvId,
      companyId,
      branchId,
      invoiceNumber: pInvNo,
      supplierId: 'supp-bullion-1',
      taxableAmount: 500000,
      cgstAmount: 7500,
      sgstAmount: 7500,
      igstAmount: 0,
      totalAmount: 515000,
      itemType: 'GOLD',
    })

    assert.ok(entry, 'Journal entry should be created')
    assert.strictEqual(entry.status, 'POSTED')
    assert.strictEqual(entry.sourceTransactionType, 'PURCHASE_INVOICE')
    assert.strictEqual(Number(entry.totalDebit), 515000)
    assert.strictEqual(Number(entry.totalCredit), 515000)

    // Verify Lines in DB
    const lines = await prisma.journalLine.findMany({ where: { journalEntryId: entry.id }, include: { account: true } })
    assert.strictEqual(lines.length, 4)

    const drGold = lines.find((l) => l.account.code === '1030' && l.type === 'DEBIT')
    const drCgstItc = lines.find((l) => l.account.code === '1060' && l.type === 'DEBIT')
    const drSgstItc = lines.find((l) => l.account.code === '1061' && l.type === 'DEBIT')
    const crAp = lines.find((l) => l.account.code === '2010' && l.type === 'CREDIT')

    assert.ok(drGold && Number(drGold.amount) === 500000, 'Dr Gold Bullion Stock 500k')
    assert.ok(drCgstItc && Number(drCgstItc.amount) === 7500, 'Dr CGST ITC 7.5k')
    assert.ok(drSgstItc && Number(drSgstItc.amount) === 7500, 'Dr SGST ITC 7.5k')
    assert.ok(crAp && Number(crAp.amount) === 515000, 'Cr Accounts Payable 515k')

    // Verify Account Balances in DB
    const apAcc = await prisma.account.findUnique({ where: { companyId_code: { companyId, code: '2010' } } })
    assert.strictEqual(Number(apAcc?.balance), 515000, 'AP Supplier balance should increase to 515k')
  })

  test('Step 3 (Workflow 2): Pay Supplier -> Reduces AP & Bank Account', async () => {
    const payId = `spay-e2e-${Date.now()}`
    const payNo = `SPAY-${Date.now().toString(36).toUpperCase()}`

    const entry = await accountingEngine.postSupplierPayment({
      id: payId,
      companyId,
      branchId,
      paymentNumber: payNo,
      supplierId: 'supp-bullion-1',
      amount: 515000,
      paymentMode: 'BANK_TRANSFER',
    })

    assert.ok(entry)
    assert.strictEqual(Number(entry.totalDebit), 515000)
    assert.strictEqual(Number(entry.totalCredit), 515000)

    // Verify AP balance reduced to 0
    const apAcc = await prisma.account.findUnique({ where: { companyId_code: { companyId, code: '2010' } } })
    assert.strictEqual(Number(apAcc?.balance), 0, 'AP Supplier balance should be fully cleared to 0')
  })

  test('Step 4 (Workflow 3): Sell Jewellery -> Records Revenue, Taxes & Customer Receivables', async () => {
    const sInvId = `sinv-e2e-${Date.now()}`
    const sInvNo = `SINV-${Date.now().toString(36).toUpperCase()}`

    // Retail Sale: Taxable ₹200,000 (Making ₹20,000, Gold ₹180,000), 3% GST (₹3,000 CGST, ₹3,000 SGST) = Grand Total ₹206,000
    const entry = await accountingEngine.postSalesInvoice({
      id: sInvId,
      companyId,
      branchId,
      invoiceNumber: sInvNo,
      customerId: 'cust-retail-1',
      taxableAmount: 200000,
      cgstAmount: 3000,
      sgstAmount: 3000,
      igstAmount: 0,
      grandTotal: 206000,
      totalTaxAmount: 6000,
      items: [
        { itemType: 'GOLD', metalValue: 180000, makingCharge: 20000, makingChargeType: 'TOTAL' },
      ],
    })

    assert.ok(entry)
    assert.strictEqual(Number(entry.totalDebit), 206000)
    assert.strictEqual(Number(entry.totalCredit), 206000)

    // Verify AR balance increased to 206,000
    const arAcc = await prisma.account.findUnique({ where: { companyId_code: { companyId, code: '1040' } } })
    assert.strictEqual(Number(arAcc?.balance), 206000, 'Customer receivables balance should be 206k')
  })

  test('Step 5 (Workflow 4): Customer Payment -> Clears Receivable, Increases Bank', async () => {
    const payId = `cpay-e2e-${Date.now()}`
    const payNo = `RCPT-${Date.now().toString(36).toUpperCase()}`

    const entry = await accountingEngine.postSalesPayment({
      id: payId,
      companyId,
      branchId,
      paymentNumber: payNo,
      customerId: 'cust-retail-1',
      amount: 206000,
      paymentMode: 'UPI',
    })

    assert.ok(entry)
    assert.strictEqual(Number(entry.totalDebit), 206000)
    assert.strictEqual(Number(entry.totalCredit), 206000)

    // AR balance reduced to 0
    const arAcc = await prisma.account.findUnique({ where: { companyId_code: { companyId, code: '1040' } } })
    assert.strictEqual(Number(arAcc?.balance), 0, 'Customer receivables balance should be cleared to 0')
  })

  test('Step 6 (Workflow 6): Manufacturing Work-In-Progress & Finished Goods Output', async () => {
    const moId = `mfg-e2e-${Date.now()}`

    // 1. Issue raw bullion to WIP (₹150,000)
    const issueEntry = await accountingEngine.postManufacturingIssue({
      id: `${moId}-issue`,
      companyId,
      branchId,
      issueNumber: `ISS-${Date.now().toString(36).toUpperCase()}`,
      orderNo: 'MO-TEST-001',
      amount: 150000,
    })

    assert.ok(issueEntry)
    assert.strictEqual(Number(issueEntry.totalDebit), 150000)
    assert.strictEqual(Number(issueEntry.totalCredit), 150000)

    // WIP balance should be 150,000
    const wipAcc = await prisma.account.findUnique({ where: { companyId_code: { companyId, code: '1035' } } })
    assert.strictEqual(Number(wipAcc?.balance), 150000)

    // 2. Complete production: ₹150k metal + ₹12k artisan craftsmanship = ₹162k finished jewellery
    const outEntry = await accountingEngine.postManufacturingOutput({
      id: `${moId}-out`,
      companyId,
      branchId,
      outputNumber: `OUT-${Date.now().toString(36).toUpperCase()}`,
      orderNo: 'MO-TEST-001',
      materialCost: 150000,
      labourCost: 12000,
    })

    assert.ok(outEntry)
    assert.strictEqual(Number(outEntry.totalDebit), 162000)
    assert.strictEqual(Number(outEntry.totalCredit), 162000)

    // WIP relieved to 0
    const wipAfter = await prisma.account.findUnique({ where: { companyId_code: { companyId, code: '1035' } } })
    assert.strictEqual(Number(wipAfter?.balance), 0, 'WIP should be relieved to 0')

    // Finished jewellery increased to 162,000
    const fgAcc = await prisma.account.findUnique({ where: { companyId_code: { companyId, code: '1033' } } })
    assert.strictEqual(Number(fgAcc?.balance), 162000)
  })

  test('Step 7 (Workflow 7): Karigar Settlement -> Craftsmanship Expense & Payout', async () => {
    const ksetId = `kset-e2e-${Date.now()}`
    const ksetNo = `ASET-${Date.now().toString(36).toUpperCase()}`

    // Gross labour ₹12,000, Less: wastage recovery ₹1,000 = Net Paid ₹11,000
    const entry = await accountingEngine.postKarigarSettlement({
      id: ksetId,
      companyId,
      branchId,
      settlementNumber: ksetNo,
      karigarId: 'karigar-suresh-1',
      grossMakingCharges: 12000,
      wastageDeduction: 1000,
      netPaid: 11000,
      paymentMode: 'BANK',
    })

    assert.ok(entry)
    assert.strictEqual(Number(entry.totalDebit), 12000)
    assert.strictEqual(Number(entry.totalCredit), 12000)
  })

  test('Step 8 (Workflow 8): HR Payroll Accrual & Salary Disbursement', async () => {
    const payPeriodId = `payroll-nov-2026-${Date.now()}`

    // Accrual: Gross ₹80,000 = Net ₹72,000 + Statutory Deductions ₹8,000
    const accrual = await accountingEngine.postPayrollAccrual({
      id: payPeriodId,
      companyId,
      branchId,
      periodName: 'November 2026',
      totalGross: 80000,
      totalNet: 72000,
      totalDeductions: 8000,
    })

    assert.ok(accrual)
    assert.strictEqual(Number(accrual.totalDebit), 80000)
    assert.strictEqual(Number(accrual.totalCredit), 80000)

    // Salaries Payable balance should be 72,000
    const salPayable = await prisma.account.findUnique({ where: { companyId_code: { companyId, code: '2050' } } })
    assert.strictEqual(Number(salPayable?.balance), 72000)

    // Disbursement: Disburse ₹72,000 via Bank
    const disb = await accountingEngine.postPayrollDisbursement({
      id: `disb-${Date.now()}`,
      companyId,
      branchId,
      paymentNumber: `DISB-${Date.now()}`,
      amount: 72000,
      paymentMode: 'BANK',
      employeeName: 'Store Staff',
    })

    assert.ok(disb)
    assert.strictEqual(Number(disb.totalDebit), 72000)
    assert.strictEqual(Number(disb.totalCredit), 72000)

    // Salaries Payable cleared to 0
    const salAfter = await prisma.account.findUnique({ where: { companyId_code: { companyId, code: '2050' } } })
    assert.strictEqual(Number(salAfter?.balance), 0, 'Salaries payable should be cleared to 0')
  })

  test('Step 9 (Workflow 9): Inventory Physical Count Shortage Adjustment', async () => {
    const adjId = `adj-e2e-${Date.now()}`

    // 0.2g physical count write-off: ₹1,400 shortage
    const entry = await accountingEngine.postStockAdjustment({
      id: adjId,
      companyId,
      branchId,
      adjustmentNumber: `ADJ-${Date.now().toString(36).toUpperCase()}`,
      adjustmentType: 'WRITE_OFF',
      itemType: 'GOLD',
      amount: 1400,
      reason: 'Physical count audit difference',
    })

    assert.ok(entry)
    assert.strictEqual(Number(entry.totalDebit), 1400)
    assert.strictEqual(Number(entry.totalCredit), 1400)
  })

  test('Step 10 (Workflow 10): Financial Statements & Reports Verification', async () => {
    // 1. Trial Balance
    const trialBalance = await accountingService.getTrialBalance(companyId)
    assert.strictEqual(trialBalance.isBalanced, true, 'Trial Balance must be strictly balanced')
    assert.strictEqual(trialBalance.netDifference, 0, 'Net difference in Trial Balance must be 0')
    assert.ok(trialBalance.totalDebit > 0, 'Total debit must be > 0')
    assert.strictEqual(trialBalance.totalDebit, trialBalance.totalCredit, 'Total Debit must equal Total Credit')

    // 2. Profit & Loss Statement
    const pl = await accountingService.getProfitLoss(companyId)
    assert.ok(pl.totalRevenue > 0, 'Revenue must be recorded')
    assert.strictEqual(typeof pl.netProfit, 'number')

    // 3. Balance Sheet
    const bs = await accountingService.getBalanceSheet(companyId)
    assert.strictEqual(bs.isBalanced, true, 'Balance Sheet must be balanced')
    assert.strictEqual(bs.netDifference, 0, 'Balance Sheet difference must be 0')
    assert.strictEqual(bs.totalAssets, bs.totalLiabilitiesAndEquity, 'Total Assets must equal Liabilities + Equity')

    // 4. General Ledger
    const gl = await accountingService.getGeneralLedger({ companyId })
    assert.ok(gl.length > 0, 'General Ledger must have records')
    for (const line of gl) {
      assert.ok(line.id && line.accountId && line.amount > 0)
    }

    // 5. Accounting Dashboard
    const dashboard = await accountingService.getDashboard(companyId)
    assert.strictEqual(typeof dashboard.receivables, 'number')
    assert.strictEqual(typeof dashboard.payables, 'number')
  })
})
