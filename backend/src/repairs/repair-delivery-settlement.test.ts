import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { prisma } from '../lib/prisma'
import { repairsRepository } from './repairs.repository'

describe('Repair Customer Delivery & Balance Settlement Test Suite (PostgreSQL)', () => {
  it('Verifies complete payment collection, validation, ledger and PostgreSQL persistence', async () => {
    let isConnected = false
    try {
      await prisma.$queryRaw`SELECT 1`
      isConnected = true
    } catch {
      console.log('PostgreSQL offline, skipping test.')
      return
    }
    if (!isConnected) return

    const timestamp = Date.now()

    // 1. Setup Tenant (Company & Branch)
    const company = await prisma.company.create({
      data: {
        name: `Settlement Test Jewellers ${timestamp}`,
        status: 'ACTIVE',
      },
    })

    const branch = await prisma.branch.create({
      data: {
        companyId: company.id,
        name: `Settlement Main Branch ${timestamp}`,
        status: 'ACTIVE',
      },
    })

    const otherCompany = await prisma.company.create({
      data: {
        name: `Cross Company ${timestamp}`,
        status: 'ACTIVE',
      },
    })

    const scope = {
      companyId: company.id,
      branchId: branch.id,
    }

    try {
      // 2. Create Canonical Customer
      const customer = await prisma.customer.create({
        data: {
          companyId: company.id,
          branchId: branch.id,
          firstName: 'Kavitha',
          lastName: 'Natarajan',
          mobile: `97${String(timestamp).slice(-8)}`,
          email: `kavitha.${timestamp}@example.com`,
          city: 'Coimbatore',
          state: 'Tamil Nadu',
        },
      })

      // Helper to create a ready-to-deliver repair order
      const createReadyRepair = async (repairNoSuffix: string, totalCost: number, advance: number) => {
        const rep = await repairsRepository.createRepair(
          {
            customerId: customer.id,
            item: `Diamond Pendant ${repairNoSuffix}`,
            category: 'Pendants',
            metal: 'Gold',
            purity: '18K',
            weight: 8.5,
            problem: 'Clasp hook loose and ultrasonic clean needed',
            expectedDelivery: '2026-11-20',
          },
          {
            id: customer.id,
            name: 'Kavitha Natarajan',
            phone: customer.mobile || '+91 97890 12345',
          },
          scope
        )

        // Advance repair to READY status
        await repairsRepository.updateRepair(
          rep.id,
          {
            status: 'READY',
            quoteStatus: 'APPROVED',
            estimate: totalCost,
            actualCost: totalCost,
            advancePaid: advance,
            qcPassed: true,
            deliveredWeight: 8.5,
          },
          scope
        )

        return (await repairsRepository.getRepairById(rep.id))!
      }

      // ─── Test 1: Underpayment Rejected ───
      const repair1 = await createReadyRepair('R1', 3500, 1000) // Balance = 2500
      await assert.rejects(
        async () => {
          await repairsRepository.deliverRepair(
            repair1.id,
            {
              paymentMode: 'CASH',
              amountPaid: 2000, // Underpayment by 500
              deliveredTo: 'Kavitha Natarajan',
            },
            scope
          )
        },
        /Underpayment not allowed/i
      )

      // ─── Test 2: Overpayment Rejected ───
      await assert.rejects(
        async () => {
          await repairsRepository.deliverRepair(
            repair1.id,
            {
              paymentMode: 'CASH',
              amountPaid: 3000, // Overpayment by 500
              deliveredTo: 'Kavitha Natarajan',
            },
            scope
          )
        },
        /Overpayment not allowed/i
      )

      // ─── Test 3: Missing Payment Amount Rejected When Balance Due > 0 ───
      await assert.rejects(
        async () => {
          await repairsRepository.deliverRepair(
            repair1.id,
            {
              paymentMode: 'CASH',
              deliveredTo: 'Kavitha Natarajan',
            },
            scope
          )
        },
        /Payment required/i
      )

      // ─── Test 4: Successful Cash Settlement & PostgreSQL Persistence ───
      const cashDelivered = await repairsRepository.deliverRepair(
        repair1.id,
        {
          paymentMode: 'CASH',
          amountPaid: 2500,
          deliveredTo: 'Kavitha Natarajan',
          deliveryNotes: 'Delivered in signature jewellery box.',
        },
        scope
      )

      assert.equal(cashDelivered.status, 'DELIVERED')
      assert.equal(cashDelivered.advancePaid, 3500)
      assert.equal(cashDelivered.paymentMode, 'CASH')
      assert.ok(cashDelivered.deliveredDate)

      // Verify PostgreSQL SalesPayment record created
      const cashPayments = await prisma.salesPayment.findMany({
        where: {
          customerId: customer.id,
          paymentMode: 'CASH',
        },
      })
      assert.ok(cashPayments.length >= 1, 'SalesPayment record should be persisted in PostgreSQL')
      const cashPay = cashPayments[cashPayments.length - 1]
      assert.ok(cashPay)
      assert.equal(Number(cashPay!.amount), 2500)

      // Verify PostgreSQL CustomerLedger entry created
      const customerLedgers = await prisma.customerLedger.findMany({
        where: {
          customerId: customer.id,
          referenceId: repair1.id,
        },
      })
      assert.ok(customerLedgers.length >= 1, 'CustomerLedger entry should be persisted in PostgreSQL')
      assert.equal(Number(customerLedgers[0]!.creditAmount), 2500)
      assert.equal(customerLedgers[0]!.transactionType, 'CUSTOMER_PAYMENT')

      // ─── Test 5: Prevent Duplicate Settlement On Already Delivered Repair ───
      await assert.rejects(
        async () => {
          await repairsRepository.deliverRepair(
            repair1.id,
            {
              paymentMode: 'CASH',
              amountPaid: 2500,
              deliveredTo: 'Kavitha Natarajan',
            },
            scope
          )
        },
        /already been delivered and settled/i
      )

      // ─── Test 6: UPI Payment Settlement with Transaction Reference ───
      const repair2 = await createReadyRepair('R2', 4500, 1500) // Balance = 3000
      const upiDelivered = await repairsRepository.deliverRepair(
        repair2.id,
        {
          paymentMode: 'UPI',
          amountPaid: 3000,
          referenceNo: 'UPI-UTR-9847291823',
          deliveredTo: 'Kavitha Natarajan',
          deliveryNotes: 'Customer scanned dynamic UPI QR at billing counter.',
        },
        scope
      )

      assert.equal(upiDelivered.status, 'DELIVERED')
      assert.equal(upiDelivered.advancePaid, 4500)
      assert.equal(upiDelivered.paymentMode, 'UPI')
      assert.match(upiDelivered.deliveryNotes || '', /UPI-UTR-9847291823/)

      // Verify PostgreSQL UPI payment record
      const upiPayment = await prisma.salesPayment.findFirst({
        where: {
          customerId: customer.id,
          paymentMode: 'UPI',
          referenceNo: 'UPI-UTR-9847291823',
        },
      })
      assert.ok(upiPayment, 'UPI SalesPayment record should exist in PostgreSQL')
      assert.equal(Number(upiPayment.amount), 3000)

      // ─── Test 7: Card Payment Settlement with Auth Reference ───
      const repair3 = await createReadyRepair('R3', 5000, 2000) // Balance = 3000
      const cardDelivered = await repairsRepository.deliverRepair(
        repair3.id,
        {
          paymentMode: 'CARD',
          amountPaid: 3000,
          referenceNo: 'CARD-AUTH-654321',
          deliveredTo: 'Kavitha Natarajan',
        },
        scope
      )

      assert.equal(cardDelivered.status, 'DELIVERED')
      assert.equal(cardDelivered.paymentMode, 'CARD')

      // ─── Test 8: Bank Transfer Settlement ───
      const repair4 = await createReadyRepair('R4', 6000, 1000) // Balance = 5000
      const bankDelivered = await repairsRepository.deliverRepair(
        repair4.id,
        {
          paymentMode: 'BANK_TRANSFER',
          amountPaid: 5000,
          referenceNo: 'NEFT-HDFC-99182',
          deliveredTo: 'Kavitha Natarajan',
        },
        scope
      )

      assert.equal(bankDelivered.status, 'DELIVERED')
      assert.equal(bankDelivered.paymentMode, 'BANK_TRANSFER')

      // ─── Test 9: Cheque Settlement ───
      const repair5 = await createReadyRepair('R5', 7500, 2500) // Balance = 5000
      const chequeDelivered = await repairsRepository.deliverRepair(
        repair5.id,
        {
          paymentMode: 'CHEQUE',
          amountPaid: 5000,
          referenceNo: 'CHQ-882103-SBI',
          deliveredTo: 'Kavitha Natarajan',
        },
        scope
      )

      assert.equal(chequeDelivered.status, 'DELIVERED')
      assert.equal(chequeDelivered.paymentMode, 'CHEQUE')

      // ─── Test 10: Split Payment Settlement (Cash + UPI) ───
      const repair6 = await createReadyRepair('R6', 10000, 2000) // Balance = 8000
      // Underpayment in split payment rejected
      await assert.rejects(
        async () => {
          await repairsRepository.deliverRepair(
            repair6.id,
            {
              paymentMode: 'SPLIT',
              splitPayments: [
                { paymentMode: 'CASH', amount: 3000 },
                { paymentMode: 'UPI', amount: 4000 }, // Total = 7000 < 8000
              ],
              deliveredTo: 'Kavitha Natarajan',
            },
            scope
          )
        },
        /Underpayment not allowed/i
      )

      // Overpayment in split payment rejected
      await assert.rejects(
        async () => {
          await repairsRepository.deliverRepair(
            repair6.id,
            {
              paymentMode: 'SPLIT',
              splitPayments: [
                { paymentMode: 'CASH', amount: 5000 },
                { paymentMode: 'UPI', amount: 4000 }, // Total = 9000 > 8000
              ],
              deliveredTo: 'Kavitha Natarajan',
            },
            scope
          )
        },
        /Overpayment not allowed/i
      )

      // Exact split payment approved
      const splitDelivered = await repairsRepository.deliverRepair(
        repair6.id,
        {
          paymentMode: 'SPLIT',
          splitPayments: [
            { paymentMode: 'CASH', amount: 3000 },
            { paymentMode: 'UPI', amount: 5000, referenceNo: 'UPI-SPLIT-98102' },
          ],
          deliveredTo: 'Kavitha Natarajan',
          deliveryNotes: 'Split payment verified at cash desk.',
        },
        scope
      )

      assert.equal(splitDelivered.status, 'DELIVERED')
      assert.equal(splitDelivered.advancePaid, 10000)
      assert.equal(splitDelivered.paymentMode, 'SPLIT')

      // Verify PostgreSQL recorded both split payment records
      const splitPaymentsDb = await prisma.salesPayment.findMany({
        where: {
          customerId: customer.id,
          referenceNo: 'UPI-SPLIT-98102',
        },
      })
      assert.equal(splitPaymentsDb.length, 1)
      assert.ok(splitPaymentsDb[0])
      assert.equal(Number(splitPaymentsDb[0]!.amount), 5000)

      // ─── Test 11: Zero-Balance Repair Handover Without Payment ───
      const repair7 = await createReadyRepair('R7', 4000, 4000) // Balance = 0 (Pre-paid)
      const zeroBalanceDelivered = await repairsRepository.deliverRepair(
        repair7.id,
        {
          deliveredTo: 'Kavitha Natarajan',
          deliveryNotes: 'Pre-paid repair. Handover completed without extra payment.',
        },
        scope
      )

      assert.equal(zeroBalanceDelivered.status, 'DELIVERED')
      assert.equal(zeroBalanceDelivered.advancePaid, 4000)

      // ─── Test 12: Tenant Scope & Branch Isolation ───
      const repair8 = await createReadyRepair('R8', 2000, 1000)
      await assert.rejects(
        async () => {
          await repairsRepository.deliverRepair(
            repair8.id,
            {
              paymentMode: 'CASH',
              amountPaid: 1000,
              deliveredTo: 'Kavitha Natarajan',
            },
            {
              companyId: otherCompany.id,
              branchId: branch.id,
            }
          )
        },
        /Company tenant mismatch/i
      )
    } finally {
      // Cleanup test data
      await prisma.customerLedger.deleteMany({ where: { companyId: company.id } }).catch(() => {})
      await prisma.salesPayment.deleteMany({ where: { companyId: company.id } }).catch(() => {})
      await prisma.repairOrder.deleteMany({ where: { companyId: company.id } }).catch(() => {})
      await prisma.customer.deleteMany({ where: { companyId: company.id } }).catch(() => {})
      await prisma.branch.deleteMany({ where: { companyId: company.id } }).catch(() => {})
      await prisma.company.deleteMany({ where: { id: company.id } }).catch(() => {})
      await prisma.company.deleteMany({ where: { id: otherCompany.id } }).catch(() => {})
    }
  })
})
