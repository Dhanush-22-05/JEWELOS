import assert from 'node:assert/strict'
import test, { describe } from 'node:test'
import { accountingEngine, CANONICAL_ACCOUNTS, DEFAULT_MAPPINGS } from './accounting-engine.service'

function createMockDb(companyId: string) {
  const accounts = new Map<string, any>()
  const mappings = new Map<string, any>()
  const journalEntries = new Map<string, any>()
  const postedEntries: any[] = []

  return {
    accounts,
    mappings,
    postedEntries,
    account: {
      count: async () => accounts.size,
      upsert: async ({ where, update, create }: any) => {
        const key = `${where.companyId_code.companyId}:${where.companyId_code.code}`
        const existing = accounts.get(key)
        if (existing) {
          const updated = { ...existing, ...update }
          accounts.set(key, updated)
          return updated
        }
        const created = { id: `acc-${create.code}`, ...create }
        accounts.set(key, created)
        return created
      },
      findUnique: async ({ where }: any) => {
        if (where.companyId_code) {
          return accounts.get(`${where.companyId_code.companyId}:${where.companyId_code.code}`) || null
        }
        if (where.id) {
          for (const a of accounts.values()) {
            if (a.id === where.id) return a
          }
        }
        return null
      },
      findMany: async () => Array.from(accounts.values()),
      create: async ({ data }: any) => {
        const key = `${data.companyId}:${data.code}`
        const created = { id: `acc-${data.code}`, ...data }
        accounts.set(key, created)
        return created
      },
      update: async ({ where, data }: any) => {
        for (const [k, v] of accounts.entries()) {
          if (v.id === where.id) {
            const updated = { ...v, ...data }
            accounts.set(k, updated)
            return updated
          }
        }
        return {}
      },
    },
    accountMapping: {
      count: async () => mappings.size,
      findUnique: async ({ where }: any) => {
        if (where.companyId_mappingKey) {
          return mappings.get(`${where.companyId_mappingKey.companyId}:${where.companyId_mappingKey.mappingKey}`) || null
        }
        return null
      },
      findMany: async () => Array.from(mappings.values()),
      create: async ({ data }: any) => {
        const key = `${data.companyId}:${data.mappingKey}`
        const created = { id: `map-${data.mappingKey}`, ...data }
        mappings.set(key, created)
        return created
      },
    },
    journalEntry: {
      count: async () => journalEntries.size,
      findUnique: async ({ where }: any) => {
        if (where.companyId_sourceTransactionType_sourceTransactionId) {
          const comp = where.companyId_sourceTransactionType_sourceTransactionId
          const k = `${comp.companyId}:${comp.sourceTransactionType}:${comp.sourceTransactionId}`
          return journalEntries.get(k) || null
        }
        return null
      },
      create: async ({ data }: any) => {
        const entry = {
          id: `je-${postedEntries.length + 1}`,
          ...data,
          lines: data.lines?.create || [],
        }
        const k = `${data.companyId}:${data.sourceTransactionType}:${data.sourceTransactionId}`
        journalEntries.set(k, entry)
        postedEntries.push(entry)
        return entry
      },
    },
  }
}

describe('JewelOS ERP — Automatic Double-Entry Accounting System', () => {
  const companyId = 'test-company-accounting'
  const branchId = 'test-branch-main'

  describe('1. Canonical Chart of Accounts & Mapping Catalog', () => {
    test('CANONICAL_ACCOUNTS contains core asset, liability, equity, revenue, and expense accounts', () => {
      assert.ok(CANONICAL_ACCOUNTS.length >= 25, 'Should have at least 25 canonical accounts')

      const codes = new Set(CANONICAL_ACCOUNTS.map((a) => a.code))
      assert.ok(codes.has('1010'), 'Cash in Hand (Store Counter)')
      assert.ok(codes.has('1020'), 'Bank Current Account')
      assert.ok(codes.has('1030'), 'Gold Bullion Stock')
      assert.ok(codes.has('1033'), 'Finished Jewellery Inventory')
      assert.ok(codes.has('1035'), 'Work In Progress (WIP)')
      assert.ok(codes.has('1040'), 'Accounts Receivable (Customers)')
      assert.ok(codes.has('2010'), 'Accounts Payable (Bullion Suppliers)')
      assert.ok(codes.has('2020'), 'Customer Advance Deposits')
      assert.ok(codes.has('2030'), 'Output Tax CGST')
      assert.ok(codes.has('2031'), 'Output Tax SGST')
      assert.ok(codes.has('2050'), 'Salaries Payable')
      assert.ok(codes.has('2060'), 'Karigar Making Charges Payable')
      assert.ok(codes.has('4010'), 'Gold Jewellery Sales')
      assert.ok(codes.has('4040'), 'Making Charges Revenue')
      assert.ok(codes.has('5010'), 'Bullion Purchase Cost')
      assert.ok(codes.has('5020'), 'Karigar Artisan Labour')
      assert.ok(codes.has('6020'), 'Staff Salaries')
    })

    test('DEFAULT_MAPPINGS maps functional business keys to correct account codes', () => {
      assert.strictEqual(DEFAULT_MAPPINGS['CASH_COUNTER']?.code, '1010')
      assert.strictEqual(DEFAULT_MAPPINGS['BANK_DEFAULT']?.code, '1020')
      assert.strictEqual(DEFAULT_MAPPINGS['AR_CUSTOMERS']?.code, '1040')
      assert.strictEqual(DEFAULT_MAPPINGS['INVENTORY_GOLD']?.code, '1030')
      assert.strictEqual(DEFAULT_MAPPINGS['INVENTORY_FINISHED']?.code, '1033')
      assert.strictEqual(DEFAULT_MAPPINGS['INVENTORY_WIP']?.code, '1035')
      assert.strictEqual(DEFAULT_MAPPINGS['AP_SUPPLIERS']?.code, '2010')
      assert.strictEqual('ADVANCE_CUSTOMERS' in DEFAULT_MAPPINGS, true)
      assert.strictEqual(DEFAULT_MAPPINGS['ADVANCE_CUSTOMERS']?.code, '2020')
      assert.strictEqual(DEFAULT_MAPPINGS['GST_OUTPUT_CGST']?.code, '2030')
      assert.strictEqual(DEFAULT_MAPPINGS['GST_OUTPUT_SGST']?.code, '2031')
      assert.strictEqual(DEFAULT_MAPPINGS['GST_OUTPUT_IGST']?.code, '2032')
      assert.strictEqual(DEFAULT_MAPPINGS['SALARIES_PAYABLE']?.code, '2050')
      assert.strictEqual(DEFAULT_MAPPINGS['SALES_REVENUE_GOLD']?.code, '4010')
      assert.strictEqual(DEFAULT_MAPPINGS['SALES_REVENUE_MAKING']?.code, '4040')
      assert.strictEqual(DEFAULT_MAPPINGS['COGS_BULLION_PURCHASE']?.code, '5010')
      assert.strictEqual(DEFAULT_MAPPINGS['EXPENSE_KARIGAR_LABOUR']?.code, '5020')
    })
  })

  describe('2. Sales & POS Workflow Postings', () => {
    test('postSalesInvoice generates strictly balanced double entry', async () => {
      const mockTx = createMockDb(companyId)

      // Taxable: 100,000 (Making: 10,000, Gold: 90,000), CGST 1500, SGST 1500, Total = 103,000
      const entry = await accountingEngine.postSalesInvoice(
        {
          id: 'inv-test-001',
          companyId,
          branchId,
          invoiceNumber: 'INV-2026-001',
          customerId: 'cust-1',
          taxableAmount: 100000,
          cgstAmount: 1500,
          sgstAmount: 1500,
          igstAmount: 0,
          grandTotal: 103000,
          totalTaxAmount: 3000,
          items: [
            { itemType: 'GOLD', metalValue: 90000, makingCharge: 10000, makingChargeType: 'TOTAL' },
          ],
        },
        mockTx
      )

      assert.ok(entry, 'Journal entry should be created')
      assert.strictEqual(entry.sourceTransactionType, 'SALES_INVOICE')
      assert.strictEqual(entry.sourceTransactionId, 'inv-test-001')

      const lines = entry.lines
      const totalDebit = lines
        .filter((l: any) => l.type === 'DEBIT')
        .reduce((sum: number, l: any) => sum + Number(l.amount), 0)
      const totalCredit = lines
        .filter((l: any) => l.type === 'CREDIT')
        .reduce((sum: number, l: any) => sum + Number(l.amount), 0)

      assert.strictEqual(Math.abs(totalDebit - totalCredit) < 0.01, true, 'Debits and Credits must balance')
      assert.strictEqual(totalDebit, 103000)
      assert.strictEqual(totalCredit, 103000)
    })

    test('postSalesPayment generates balanced entry (Dr Cash/Bank, Cr AR)', async () => {
      const mockTx = createMockDb(companyId)

      const entry = await accountingEngine.postSalesPayment(
        {
          id: 'spay-001',
          companyId,
          branchId,
          paymentNumber: 'RCPT-001',
          salesInvoiceId: 'inv-test-001',
          customerId: 'cust-1',
          amount: 50000,
          paymentMode: 'UPI',
        },
        mockTx
      )

      assert.ok(entry)
      const lines = entry.lines
      const dr = lines.find((l: any) => l.type === 'DEBIT')
      const cr = lines.find((l: any) => l.type === 'CREDIT')

      assert.strictEqual(dr.accountCode, '1021') // Digital & POS Settlement Bank
      assert.strictEqual(Number(dr.amount), 50000)
      assert.strictEqual(cr.accountCode, '1040') // AR Customers
      assert.strictEqual(Number(cr.amount), 50000)
    })

    test('postCustomerAdvance and postCustomerAdvanceAdjustment balance correctly', async () => {
      const mockTx = createMockDb(companyId)

      // 1. Advance Receipt (50,000 cash)
      const advEntry = await accountingEngine.postCustomerAdvance(
        {
          id: 'adv-001',
          companyId,
          branchId,
          receiptNumber: 'ADV-REC-001',
          customerId: 'cust-1',
          amount: 50000,
          paymentMode: 'CASH',
        },
        mockTx
      )

      const drAdv = advEntry.lines.find((l: any) => l.type === 'DEBIT')
      const crAdv = advEntry.lines.find((l: any) => l.type === 'CREDIT')
      assert.strictEqual(drAdv.accountCode, '1010') // Cash
      assert.strictEqual(crAdv.accountCode, '2020') // Customer Advance Liability

      // 2. Advance Adjustment against final billing (20,000)
      const adjEntry = await accountingEngine.postCustomerAdvanceAdjustment(
        {
          id: 'adv-adj-001',
          companyId,
          branchId,
          salesInvoiceId: 'inv-test-002',
          customerId: 'cust-1',
          adjustedAmount: 20000,
        },
        mockTx
      )

      const drAdj = adjEntry.lines.find((l: any) => l.type === 'DEBIT')
      const crAdj = adjEntry.lines.find((l: any) => l.type === 'CREDIT')
      assert.strictEqual(drAdj.accountCode, '2020') // Customer Advance Liability
      assert.strictEqual(crAdj.accountCode, '1040') // AR Customers
      assert.strictEqual(Number(drAdj.amount), 20000)
      assert.strictEqual(Number(crAdj.amount), 20000)
    })

    test('postOldGoldBuyback generates balanced entry for old gold exchange', async () => {
      const mockTx = createMockDb(companyId)

      // Customer trades in old gold: Net ₹43,500
      const entry = await accountingEngine.postOldGoldBuyback(
        {
          id: 'og-001',
          companyId,
          branchId,
          buybackNumber: 'OG-REC-001',
          customerId: 'cust-1',
          netValue: 43500,
          payoutMode: 'ADJUSTMENT',
        },
        mockTx
      )

      assert.ok(entry)
      const lines = entry.lines
      const totalDr = lines.filter((l: any) => l.type === 'DEBIT').reduce((s: number, l: any) => s + Number(l.amount), 0)
      const totalCr = lines.filter((l: any) => l.type === 'CREDIT').reduce((s: number, l: any) => s + Number(l.amount), 0)

      assert.strictEqual(totalDr, 43500) // Dr Scrap Inventory 43500
      assert.strictEqual(totalCr, 43500) // Cr AR Customers / Exchange 43500
    })
  })

  describe('3. Purchases & Supplier Workflow Postings', () => {
    test('postPurchaseInvoice records inventory asset, input tax credit, and accounts payable', async () => {
      const mockTx = createMockDb(companyId)

      // Purchase 100g Bullion: Taxable ₹700,000, 3% GST ₹21,000 (CGST 10500, SGST 10500), Total ₹721,000
      const entry = await accountingEngine.postPurchaseInvoice(
        {
          id: 'pinv-001',
          companyId,
          branchId,
          invoiceNumber: 'PINV-2026-99',
          supplierId: 'supp-1',
          taxableAmount: 700000,
          cgstAmount: 10500,
          sgstAmount: 10500,
          igstAmount: 0,
          totalAmount: 721000,
          itemType: 'GOLD',
        },
        mockTx
      )

      assert.ok(entry)
      const lines = entry.lines
      const totalDr = lines.filter((l: any) => l.type === 'DEBIT').reduce((s: number, l: any) => s + Number(l.amount), 0)
      const totalCr = lines.filter((l: any) => l.type === 'CREDIT').reduce((s: number, l: any) => s + Number(l.amount), 0)

      assert.strictEqual(totalDr, 721000) // Dr Gold Bullion 700000 + Dr ITC CGST 10500 + Dr ITC SGST 10500
      assert.strictEqual(totalCr, 721000) // Cr Accounts Payable (Suppliers) 721000
    })

    test('postSupplierPayment balances Dr AP, Cr Bank', async () => {
      const mockTx = createMockDb(companyId)

      const entry = await accountingEngine.postSupplierPayment(
        {
          id: 'supp-pay-001',
          companyId,
          branchId,
          paymentNumber: 'SPAY-001',
          supplierId: 'supp-1',
          amount: 721000,
          paymentMode: 'BANK_TRANSFER',
        },
        mockTx
      )

      assert.ok(entry)
      const lines = entry.lines
      const dr = lines.find((l: any) => l.type === 'DEBIT')
      const cr = lines.find((l: any) => l.type === 'CREDIT')

      assert.strictEqual(dr.accountCode, '2010') // AP Suppliers
      assert.strictEqual(Number(dr.amount), 721000)
      assert.strictEqual(cr.accountCode, '1020') // Bank
      assert.strictEqual(Number(cr.amount), 721000)
    })
  })

  describe('4. Inventory, Manufacturing & Karigar Postings', () => {
    test('postStockAdjustment handles audit shrinkage & write-offs correctly', async () => {
      const mockTx = createMockDb(companyId)

      // Stock physical count shows shortage of ₹3,500
      const entry = await accountingEngine.postStockAdjustment(
        {
          id: 'stk-adj-001',
          companyId,
          branchId,
          adjustmentNumber: 'ADJ-2026-001',
          adjustmentType: 'WRITE_OFF',
          itemType: 'GOLD',
          amount: 3500,
          reason: 'Physical count shortage',
        },
        mockTx
      )

      assert.ok(entry)
      const lines = entry.lines
      const dr = lines.find((l: any) => l.type === 'DEBIT')
      const cr = lines.find((l: any) => l.type === 'CREDIT')

      assert.strictEqual(dr.accountCode, '5060') // Loss on Shrinkage / Damage
      assert.strictEqual(Number(dr.amount), 3500)
      assert.strictEqual(cr.accountCode, '1030') // Inventory Gold
      assert.strictEqual(Number(cr.amount), 3500)
    })

    test('Manufacturing WIP Issue and Finished Goods Output transition inventory value', async () => {
      const mockTx = createMockDb(companyId)

      // 1. Issue raw gold to production (₹200,000)
      const issueEntry = await accountingEngine.postManufacturingIssue(
        {
          id: 'mo-issue-001',
          companyId,
          branchId,
          issueNumber: 'ISSUE-001',
          orderNo: 'MO-2026-001',
          amount: 200000,
        },
        mockTx
      )

      assert.ok(issueEntry)
      const drIssue = issueEntry.lines.find((l: any) => l.type === 'DEBIT')
      const crIssue = issueEntry.lines.find((l: any) => l.type === 'CREDIT')
      assert.strictEqual(drIssue.accountCode, '1035') // Work in Progress (WIP)
      assert.strictEqual(crIssue.accountCode, '1030') // Raw Gold Bullion
      assert.strictEqual(Number(drIssue.amount), 200000)

      // 2. Finished goods output: ₹200,000 metal + ₹15,000 artisan labour = ₹215,000 finished goods
      const outEntry = await accountingEngine.postManufacturingOutput(
        {
          id: 'mo-out-001',
          companyId,
          branchId,
          outputNumber: 'OUT-001',
          orderNo: 'MO-2026-001',
          materialCost: 200000,
          labourCost: 15000,
        },
        mockTx
      )

      assert.ok(outEntry)
      const drOut = outEntry.lines.find((l: any) => l.type === 'DEBIT')
      const crOut = outEntry.lines.filter((l: any) => l.type === 'CREDIT')
      assert.strictEqual(drOut.accountCode, '1033') // Finished Jewellery Stock
      assert.strictEqual(Number(drOut.amount), 215000)

      const crWip = crOut.find((l: any) => l.accountCode === '1035')
      assert.strictEqual(Number(crWip.amount), 200000) // Relieve WIP
      const crLabour = crOut.find((l: any) => l.accountCode === '2060')
      assert.strictEqual(Number(crLabour.amount), 15000) // Artisan Payable
    })

    test('postKarigarSettlement handles gross charges, advance recovery, gold wastage, and net payout', async () => {
      const mockTx = createMockDb(companyId)

      // Gross making charges: ₹25,000
      // Less: Prior advance deduction ₹5,000
      // Less: Excess melting wastage recovery ₹2,000
      // Net paid: ₹18,000 via Bank
      const entry = await accountingEngine.postKarigarSettlement(
        {
          id: 'kset-001',
          companyId,
          branchId,
          settlementNumber: 'ASET-001',
          karigarId: 'karigar-1',
          grossMakingCharges: 25000,
          advanceDeduction: 5000,
          wastageDeduction: 2000,
          netPaid: 18000,
          paymentMode: 'BANK',
        },
        mockTx
      )

      assert.ok(entry)
      const lines = entry.lines
      const totalDr = lines.filter((l: any) => l.type === 'DEBIT').reduce((s: number, l: any) => s + Number(l.amount), 0)
      const totalCr = lines.filter((l: any) => l.type === 'CREDIT').reduce((s: number, l: any) => s + Number(l.amount), 0)

      assert.strictEqual(totalDr, 25000) // Dr Artisan Labour 25000
      assert.strictEqual(totalCr, 25000) // Cr Advance 5000 + Cr Wastage Recovery 2000 + Cr Bank 18000
      assert.strictEqual(totalDr, totalCr, 'Karigar settlement must be strictly balanced')
    })
  })

  describe('5. HR Payroll Accrual & Disbursement Postings', () => {
    test('postPayrollAccrual and postPayrollDisbursement', async () => {
      const mockTx = createMockDb(companyId)

      // Gross Salaries ₹250,000 = Net ₹215,000 + Deductions (PF/ESI/PT/TDS) ₹35,000
      const accrualEntry = await accountingEngine.postPayrollAccrual(
        {
          id: 'pay-per-001',
          companyId,
          branchId,
          periodName: 'November 2026',
          totalGross: 250000,
          totalNet: 215000,
          totalDeductions: 35000,
        },
        mockTx
      )

      assert.ok(accrualEntry)
      const dr = accrualEntry.lines.find((l: any) => l.type === 'DEBIT')
      const crSal = accrualEntry.lines.find((l: any) => l.accountCode === '2050')
      const crStat = accrualEntry.lines.find((l: any) => l.accountCode === '2051')

      assert.strictEqual(dr.accountCode, '6020') // Staff Salary Expense
      assert.strictEqual(Number(dr.amount), 250000)
      assert.strictEqual(Number(crSal.amount), 215000) // Salaries Payable
      assert.strictEqual(Number(crStat.amount), 35000) // Statutory Dues Payable

      // Disbursement to employees
      const disbEntry = await accountingEngine.postPayrollDisbursement(
        {
          id: 'disb-001',
          companyId,
          branchId,
          paymentNumber: 'DISB-2026-11',
          amount: 215000,
          paymentMode: 'BANK',
          employeeName: 'Store Staff',
        },
        mockTx
      )

      assert.ok(disbEntry)
      const drDisb = disbEntry.lines.find((l: any) => l.type === 'DEBIT')
      const crDisb = disbEntry.lines.find((l: any) => l.type === 'CREDIT')

      assert.strictEqual(drDisb.accountCode, '2050') // Salaries Payable
      assert.strictEqual(Number(drDisb.amount), 215000)
      assert.strictEqual(crDisb.accountCode, '1020') // Bank
      assert.strictEqual(Number(crDisb.amount), 215000)
    })
  })

  describe('6. Strict Transactional Idempotency', () => {
    test('Repeated calls return existing JournalEntry without duplicating lines or balances', async () => {
      const existingEntry = {
        id: 'je-existing-1',
        entryNumber: 'JV-2026-00001',
        companyId,
        sourceTransactionType: 'SALES_INVOICE',
        sourceTransactionId: 'inv-dup-test',
        totalDebit: '1000',
        totalCredit: '1000',
      }

      let createCallCount = 0
      const mockTx = {
        journalEntry: {
          findUnique: async ({ where }: any) => {
            if (where.companyId_sourceTransactionType_sourceTransactionId) {
              return existingEntry
            }
            return null
          },
          create: async () => {
            createCallCount++
            return existingEntry
          },
        },
        account: {
          update: async () => ({}),
        },
      }

      const res = await accountingEngine.postSalesInvoice(
        {
          id: 'inv-dup-test',
          companyId,
          branchId,
          invoiceNumber: 'INV-DUP-01',
          customerId: 'cust-1',
          taxableAmount: 1000,
          cgstAmount: 0,
          sgstAmount: 0,
          igstAmount: 0,
          grandTotal: 1000,
          totalTaxAmount: 0,
        },
        mockTx
      )

      assert.strictEqual(res.id, 'je-existing-1')
      assert.strictEqual(createCallCount, 0, 'Must NOT invoke create when record already exists')
    })
  })
})
