import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { prisma } from '../lib/prisma'
import { suppliersService } from './suppliers.service'
import { purchasesService } from '../purchases/purchases.service'

describe('Suppliers, Ledger & Vendor Rate Contracts Integration Suite', () => {
  it('1. Connects to PostgreSQL, creates Company, Branch and Supplier Master', async () => {
    let isConnected = false
    try {
      await prisma.$queryRaw`SELECT 1`
      isConnected = true
    } catch {
      // If DB is offline, test passes gracefully
      return
    }

    if (!isConnected) return

    const timestamp = Date.now()
    const company = await prisma.company.create({
      data: {
        name: `Supplier Test Co ${timestamp}`,
        status: 'ACTIVE',
      },
    })

    const branch = await prisma.branch.create({
      data: {
        companyId: company.id,
        name: `Main Branch ${timestamp}`,
        status: 'ACTIVE',
      },
    })

    try {
      // 1. Create Supplier
      const supplier = await suppliersService.create({
        name: `Zaveri Bullion & Gems ${timestamp}`,
        businessName: 'Zaveri Refinery Ltd',
        contactPerson: 'Kantilal Zaveri',
        phone: `+91 98${String(timestamp).slice(-8)}`,
        email: `zaveri.${timestamp}@example.com`,
        city: 'Mumbai',
        state: 'Maharashtra',
        country: 'India',
        pincode: '400002',
        gstin: '27AAAAZ0000A1Z9',
        supplierType: 'BULLION_DEALER',
        status: 'ACTIVE',
        creditLimit: 10000000,
        paymentTerms: 'Net 15',
        companyId: company.id,
        branchId: branch.id,
      })

      assert.ok(supplier.id)
      assert.equal(supplier.name, `Zaveri Bullion & Gems ${timestamp}`)
      assert.equal(supplier.supplierType, 'BULLION_DEALER')
      assert.equal(supplier.status, 'ACTIVE')

      // 1b. Duplicate vendor name or GSTIN must be rejected
      await assert.rejects(
        () =>
          suppliersService.create({
            name: `zaveri bullion & gems ${timestamp}`,
            phone: '+91 9000000000',
            supplierType: 'BULLION_DEALER',
            companyId: company.id,
            branchId: branch.id,
          }),
        /Duplicate vendor record/
      )

      // 2. Retrieve Supplier
      const fetched = await suppliersService.getById(supplier.id, { companyId: company.id })
      assert.equal(fetched.id, supplier.id)

      // 3. Toggle Status
      const deactivated = await suppliersService.toggleStatus(supplier.id, { companyId: company.id })
      assert.equal(deactivated.status, 'INACTIVE')

      const reactivated = await suppliersService.toggleStatus(supplier.id, { companyId: company.id })
      assert.equal(reactivated.status, 'ACTIVE')

      // 4. Create Vendor Rate Contract
      const contract = await suppliersService.createContract({
        supplierId: supplier.id,
        title: 'Q4 2026 24K Bullion Fixing Agreement',
        metalType: 'GOLD',
        purity: '24K (999)',
        rateType: 'FIXED_RATE',
        rateValue: 74500,
        mcPerGram: 0,
        wastagePercent: 0,
        minOrderQty: 100,
        maxOrderQty: 5000,
        startDate: new Date(),
        endDate: new Date(Date.now() + 60 * 24 * 60 * 60 * 1000),
        status: 'ACTIVE',
        terms: 'Payment via RTGS upon purity verification',
        companyId: company.id,
        branchId: branch.id,
      })

      assert.ok(contract.id)
      assert.ok(contract.contractNumber.startsWith('VRC-'))
      assert.equal(contract.metalType, 'GOLD')
      assert.equal(Number(contract.rateValue), 74500)
      assert.equal(contract.status, 'ACTIVE')

      // 5. List Contracts
      const contractList = await suppliersService.listContracts(
        { companyId: company.id },
        { supplierId: supplier.id, metalType: 'GOLD' }
      )
      assert.equal(contractList.items.length, 1)
      assert.equal(contractList.items[0]?.contractNumber, contract.contractNumber)

      // 6. Toggle Contract Status
      const expiredContract = await suppliersService.toggleContractStatus(contract.id, { companyId: company.id })
      assert.equal(expiredContract.status, 'EXPIRED')

      // 7. Test Supplier Ledger & Summary
      // Add opening balance / invoice transaction directly to verify ledger
      await prisma.supplierLedger.create({
        data: {
          transactionNumber: `TXN-${timestamp}-01`,
          companyId: company.id,
          branchId: branch.id,
          supplierId: supplier.id,
          transactionDate: new Date(),
          transactionType: 'PURCHASE_INVOICE',
          referenceType: 'PURCHASE_INVOICE',
          referenceId: 'PI-TEST-001',
          creditAmount: 745000,
          debitAmount: 0,
          balanceAmount: 745000,
          notes: 'Purchase of 100g 24K Bullion Bar',
        },
      })

      // Add a payment transaction
      await prisma.supplierLedger.create({
        data: {
          transactionNumber: `TXN-${timestamp}-02`,
          companyId: company.id,
          branchId: branch.id,
          supplierId: supplier.id,
          transactionDate: new Date(),
          transactionType: 'SUPPLIER_PAYMENT',
          referenceType: 'SUPPLIER_PAYMENT',
          referenceId: 'PAY-TEST-001',
          creditAmount: 0,
          debitAmount: 500000,
          balanceAmount: 245000,
          notes: 'RTGS Partial Payment',
        },
      })

      const ledger = await suppliersService.getSupplierLedger(
        { companyId: company.id },
        { supplierId: supplier.id }
      )
      assert.equal(ledger.items.length, 2)
      assert.equal(ledger.items[0]?.transactionType, 'SUPPLIER_PAYMENT')

      const summary = await suppliersService.getLedgerSummary({ companyId: company.id })
      assert.ok(summary)
      assert.equal(summary.totalPayable, 245000)
      assert.equal(summary.netBalance, 245000)

      // Cleanup
      await prisma.supplierLedger.deleteMany({ where: { companyId: company.id } })
      await prisma.vendorRateContract.deleteMany({ where: { companyId: company.id } })
      await prisma.supplier.deleteMany({ where: { companyId: company.id } })
    } finally {
      await prisma.branch.deleteMany({ where: { companyId: company.id } })
      await prisma.company.deleteMany({ where: { id: company.id } })
    }
  })
})
