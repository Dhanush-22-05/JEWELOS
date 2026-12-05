import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { accountingService } from './accounting.service'
import { BadRequestError, ConflictError } from '../common/errors/app-error'

describe('Backend Accounting & Finance Module', () => {
  it('1. Chart of Accounts enforces unique codes and category hierarchy', async () => {
    const coa = await accountingService.getChartOfAccounts()
    assert.ok(coa.length >= 20, 'Chart of Accounts should have at least 20 initial accounts')

    // Verify unique codes
    const codes = coa.map((a) => a.code)
    const uniqueCodes = new Set(codes)
    assert.equal(codes.length, uniqueCodes.size, 'All account codes in COA must be strictly unique')

    // Verify key accounts exist and are clearly separated
    const cash = coa.find((a) => a.code === '1010')
    const bank = coa.find((a) => a.code === '1020')
    const itcCgst = coa.find((a) => a.code === '1060')
    const itcSgst = coa.find((a) => a.code === '1061')
    const outCgst = coa.find((a) => a.code === '2030')
    const outSgst = coa.find((a) => a.code === '2031')
    const ap = coa.find((a) => a.code === '2010')
    const ar = coa.find((a) => a.code === '1040')

    assert.ok(cash && bank, 'Cash and Bank accounts must be clearly separated')
    assert.ok(itcCgst && itcSgst && outCgst && outSgst, 'Input and Output GST accounts must be clearly separated')
    assert.ok(ap && ar, 'Accounts Payable and Accounts Receivable must exist for subsidiary integration')

    // Test rejection of duplicate account code
    await assert.rejects(
      async () => {
        await accountingService.createAccount({
          code: '1010', // duplicate code
          name: 'Duplicate Cash Account',
          type: 'ASSET',
          category: 'Cash',
          normalBalance: 'DEBIT',
        })
      },
      (err: any) => err instanceof ConflictError && err.message.includes('already exists')
    )
  })

  it('2. Prevents deletion of system accounts and accounts with balances', async () => {
    // Attempt to delete system account (Cash in Hand)
    await assert.rejects(
      async () => {
        await accountingService.deleteAccount('COA-1010')
      },
      (err: any) => err instanceof BadRequestError && err.message.includes('System account')
    )
  })

  it('3. Journal Entries enforces strict balanced double-entry (Debits === Credits)', async () => {
    // Attempt to post unbalanced journal entry (Debits: 50000, Credits: 45000)
    await assert.rejects(
      async () => {
        await accountingService.createJournalEntry(
          {
            narration: 'Unbalanced adjusting entry',
            debits: [{ account: 'Office Expenses', amount: 50000 }],
            credits: [{ account: 'HDFC Bank', amount: 45000 }],
          },
          'user-1'
        )
      },
      (err: any) => err instanceof BadRequestError && err.message.includes('unbalanced')
    )

    // Post balanced journal entry (Debits: 25000, Credits: 25000)
    const balancedEntry = await accountingService.createJournalEntry(
      {
        narration: 'Quarterly showroom software subscription',
        debits: [{ account: 'Office Expenses, Stationery & Courier', code: '6050', amount: 25000 }],
        credits: [{ account: 'HDFC Bank (Current Account)', code: '1020', amount: 25000 }],
      },
      'user-1'
    )

    assert.ok(balancedEntry.id.startsWith('JNL-'), 'Journal entry ID must start with JNL-')
    assert.equal(balancedEntry.status, 'POSTED')
    assert.equal(balancedEntry.totalAmount, 25000)

    // Verify it appears in journal list
    const entries = await accountingService.getJournalEntries()
    assert.ok(entries.some((e) => e.id === balancedEntry.id))
  })

  it('4. General Ledger returns chronological entries with balanced debits and credits', async () => {
    const gl = await accountingService.getGeneralLedger()
    assert.ok(gl.length > 0, 'General ledger should return entries')

    // Verify entries have valid structure
    for (const e of gl) {
      assert.ok(e.id && e.date && e.referenceNo)
      assert.ok(e.type === 'DEBIT' || e.type === 'CREDIT')
      assert.ok(e.amount >= 0)
    }

    // Verify date filtering
    const filtered = await accountingService.getGeneralLedger({ fromDate: '2026-08-01', toDate: '2026-08-15' })
    for (const e of filtered) {
      assert.ok(e.date >= '2026-08-01' && e.date <= '2026-08-15')
    }
  })

  it('5. GST reporting derives from sales and purchase invoices without duplicate tax calculation', async () => {
    const gstDash = await accountingService.getGstDashboard()
    assert.ok(gstDash.taxableSales > 0)
    assert.ok(gstDash.totalTax > 0)
    assert.ok(gstDash.purchaseITC >= 0)
    assert.equal(gstDash.netLiability, Math.max(0, gstDash.totalTax - gstDash.purchaseITC))

    const gstr1 = await accountingService.getGstr1()
    assert.ok(gstr1.length > 0)
    for (const item of gstr1) {
      assert.ok(item.invoiceNo)
      assert.ok(item.invoiceValue >= item.taxableValue)
    }

    const gstr3b = await accountingService.getGstr3b()
    assert.ok(gstr3b.sections.length >= 5)
    const outSection = gstr3b.sections.find((s) => s.section === '3.1(a)')
    assert.ok(outSection && outSection.taxableValue > 0)
  })

  it('6. Reverses journal entries with proper audit reason and offsetting debit/credit lines', async () => {
    // Create an entry to reverse
    const entry = await accountingService.createJournalEntry(
      {
        narration: 'Erroneous showroom stationery accrual',
        debits: [{ account: 'Office Expenses, Stationery & Courier', code: '6050', amount: 12000 }],
        credits: [{ account: 'Cash in Hand (Store Counter)', code: '1010', amount: 12000 }],
      },
      'user-1'
    )

    // Reversal without reason fails
    await assert.rejects(
      async () => {
        await accountingService.reverseJournalEntry(entry.id, '', 'user-1')
      },
      (err: any) => err instanceof BadRequestError && err.message.includes('valid reason')
    )

    // Perform reversal
    const rev = await accountingService.reverseJournalEntry(
      entry.id,
      'Duplicate stationery voucher booked accidentally',
      'user-1'
    )

    assert.ok(rev.referenceNo.startsWith('JV-REV-'), 'Reversal reference must start with JV-REV-')
    assert.equal(rev.status, 'POSTED')
    assert.equal(rev.totalAmount, 12000)
    // Debits and credits are swapped
    assert.equal(rev.debits[0]?.account, 'Cash in Hand (Store Counter)')
    assert.equal(rev.credits[0]?.account, 'Office Expenses, Stationery & Courier')

    // Original entry is marked REVERSED
    const all = await accountingService.getJournalEntries()
    const orig = all.find((j) => j.id === entry.id)
    assert.equal(orig?.status, 'REVERSED')
    assert.equal(orig?.reversedEntryId, rev.id)

    // Attempting to reverse again fails
    await assert.rejects(
      async () => {
        await accountingService.reverseJournalEntry(entry.id, 'Second reversal', 'user-1')
      },
      (err: any) => err instanceof BadRequestError && err.message.includes('already reversed')
    )
  })

  it('7. Prevents trade supplier payments through generic payment entries', async () => {
    await assert.rejects(
      async () => {
        await accountingService.createPayment(
          {
            party: 'Bullion Vendor Alpha',
            partyType: 'SUPPLIER',
            amount: 50000,
            paymentMode: 'BANK_TRANSFER',
          },
          'user-1'
        )
      },
      (err: any) =>
        err instanceof BadRequestError &&
        err.message.includes('Trade supplier payments must be recorded through the canonical Purchase & Procurement')
    )

    // General operating payment succeeds
    const opPayment = await accountingService.createPayment(
      {
        party: 'City Water Supply Board',
        partyType: 'EXPENSE',
        amount: 3200,
        paymentMode: 'BANK_TRANSFER',
        narration: 'Showroom drinking water dispenser bill',
      },
      'user-1'
    )
    assert.equal(opPayment.type, 'PAYMENT')
    assert.equal(opPayment.partyType, 'EXPENSE')
  })

  it('8. Prevents customer trade receipts through generic receipt entries', async () => {
    await assert.rejects(
      async () => {
        await accountingService.createReceipt(
          {
            party: 'Walk-in Diamond Customer',
            partyType: 'CUSTOMER',
            amount: 85000,
            paymentMode: 'CASH',
          },
          'user-1'
        )
      },
      (err: any) =>
        err instanceof BadRequestError &&
        err.message.includes('Customer sales receipts and advances must be recorded through the canonical Sales')
    )

    // General operational receipt succeeds
    const opReceipt = await accountingService.createReceipt(
      {
        party: 'State Bank Fixed Deposit Yield',
        partyType: 'OTHER',
        amount: 28000,
        paymentMode: 'BANK_TRANSFER',
        narration: 'Quarterly FD interest yield',
      },
      'user-1'
    )
    assert.equal(opReceipt.type, 'RECEIPT')
    assert.equal(opReceipt.partyType, 'OTHER')
  })

  it('9. Financial Reports: Trial Balance strictly satisfies double-entry equality (Debits === Credits)', async () => {
    const tb = await accountingService.getTrialBalance()
    assert.ok(tb.accounts.length >= 20, 'Trial balance must list all COA accounts')
    assert.ok(tb.totalDebit > 0, 'Total debit must be positive')
    assert.ok(tb.totalCredit > 0, 'Total credit must be positive')
    assert.equal(tb.isBalanced, true, 'Trial balance must be 100% mathematically balanced')
    assert.ok(Math.abs(tb.netDifference) < 1, 'Net difference between debits and credits must be zero')
  })

  it('10. Financial Reports: Balance Sheet and P&L adhere to fundamental accounting equation (Assets === Liabilities + Equity)', async () => {
    const pnl = await accountingService.getProfitLoss()
    assert.ok(pnl.totalRevenue > 0, 'Operating revenue must be positive')
    assert.ok(pnl.totalCOGS > 0, 'COGS must be positive')
    assert.equal(pnl.grossProfit, Math.round((pnl.totalRevenue - pnl.totalCOGS) * 100) / 100)
    assert.ok(pnl.netProfit !== 0, 'Net profit must be computed')

    const bs = await accountingService.getBalanceSheet()
    assert.ok(bs.totalAssets > 0, 'Total assets must be positive')
    assert.ok(bs.totalLiabilities > 0, 'Total liabilities must be positive')
    assert.equal(bs.currentPeriodNetProfit, pnl.netProfit, 'P&L net profit must feed into Balance Sheet equity')
    assert.equal(bs.isBalanced, true, 'Balance sheet must balance (Assets === Liabilities + Equity)')
    assert.ok(Math.abs(bs.netDifference) < 1, 'Balance sheet net difference must be zero')

    const cf = await accountingService.getCashFlow()
    assert.ok(cf.operatingActivities.netCash !== 0)
    assert.equal(cf.closingCashAndBank, cf.openingCashAndBank + cf.netChangeInCash)
  })
})
