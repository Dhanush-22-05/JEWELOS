import assert from 'node:assert/strict'
import { test, describe } from 'node:test'
import http from 'node:http'
import type { AddressInfo } from 'node:net'
import jwt from 'jsonwebtoken'
import { app } from '../app'
import { prisma } from '../lib/prisma'
import { StandardPermissions } from '../common/constants/permissions'

const JWT_SECRET = process.env.JWT_SECRET || 'development_jwt_secret_key_minimum_32_characters_long_12345'

async function jsonRequest(
  baseUrl: string,
  method: string,
  path: string,
  token: string,
  options: { body?: unknown; headers?: Record<string, string> } = {}
): Promise<{ status: number; body: any }> {
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
    ...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
  })
  const text = await res.text()
  let parsed: any = null
  try {
    parsed = text ? JSON.parse(text) : null
  } catch {
    parsed = { raw: text }
  }
  return { status: res.status, body: parsed }
}

function signUserToken(userId: string, role: string): string {
  return jwt.sign({ userId, role, tokenVersion: 0 }, JWT_SECRET, { expiresIn: '1h' })
}

describe('Customer Advance End-to-End Integration (Branch Isolation, Ledger, Accounting, Partial/Full Apply & Duplicate Prevention)', () => {
  test('verifies POST branch assignment, arbitrary branch rejection, CRUD branch isolation, accounting & ledger entries, partial/full adjustment, and duplicate prevention', async () => {
    const suffix = `${Date.now()}_${Math.floor(Math.random() * 10000)}`
    const server: http.Server = app.listen(0, '127.0.0.1')
    await new Promise<void>((resolve, reject) => {
      server.once('listening', resolve)
      server.once('error', reject)
    })
    const port = (server.address() as AddressInfo).port
    const baseUrl = `http://127.0.0.1:${port}/api/v1`

    let companyAId = ''
    let companyBId = ''
    const createdUserIds: string[] = []
    const createdAdvanceIds: string[] = []
    const createdInvoiceIds: string[] = []

    try {
      // Ensure required permissions exist
      const requiredPerms = [
        StandardPermissions.SALES_VIEW,
        StandardPermissions.SALES_CREATE,
        StandardPermissions.SALES_POST,
        StandardPermissions.SALES_DELETE,
        StandardPermissions.SALES_CANCEL,
        StandardPermissions.CUSTOMERS_VIEW,
      ]
      for (const code of requiredPerms) {
        await prisma.permission.upsert({
          where: { code },
          update: {},
          create: { code, description: `Test permission ${code}` },
        })
      }

      // Create Company A (with Branch A1 = Main, Branch A2 = Sub) and Company B (with Branch B1)
      const companyA = await prisma.company.create({
        data: { name: `Adv Test Co A ${suffix}`, status: 'ACTIVE' },
      })
      companyAId = companyA.id

      const companyB = await prisma.company.create({
        data: { name: `Adv Test Co B ${suffix}`, status: 'ACTIVE' },
      })
      companyBId = companyB.id

      const branchA1 = await prisma.branch.create({
        data: { companyId: companyA.id, name: `Main Branch A1 ${suffix}`, status: 'ACTIVE' },
      })
      const branchA2 = await prisma.branch.create({
        data: { companyId: companyA.id, name: `Sub Branch A2 ${suffix}`, status: 'ACTIVE' },
      })
      const branchB1 = await prisma.branch.create({
        data: { companyId: companyB.id, name: `Foreign Branch B1 ${suffix}`, status: 'ACTIVE' },
      })

      // Roles for Company A
      const ownerRole = await prisma.role.create({
        data: {
          companyId: companyA.id,
          code: 'OWNER',
          name: 'Owner',
          permissions: { create: requiredPerms.map(permissionCode => ({ permissionCode })) },
        },
      })
      const staffRole = await prisma.role.create({
        data: {
          companyId: companyA.id,
          code: 'SALESPERSON',
          name: 'Branch Salesperson',
          permissions: { create: requiredPerms.map(permissionCode => ({ permissionCode })) },
        },
      })

      // Users
      const ownerUser = await prisma.user.create({
        data: {
          name: `Owner ${suffix}`,
          email: `adv.owner.${suffix}@jewelos.test`,
          password: 'hashed_password_placeholder',
          role: 'OWNER',
          companyMemberships: {
            create: { companyId: companyA.id, roleId: ownerRole.id },
          },
          branchMemberships: {
            create: { companyId: companyA.id, branchId: branchA1.id, roleId: ownerRole.id },
          },
        },
      })
      createdUserIds.push(ownerUser.id)

      const branchA1Staff = await prisma.user.create({
        data: {
          name: `Staff A1 ${suffix}`,
          email: `adv.staff.a1.${suffix}@jewelos.test`,
          password: 'hashed_password_placeholder',
          role: 'SALESPERSON',
          branchMemberships: {
            create: { companyId: companyA.id, branchId: branchA1.id, roleId: staffRole.id },
          },
        },
      })
      createdUserIds.push(branchA1Staff.id)

      const branchA2Staff = await prisma.user.create({
        data: {
          name: `Staff A2 ${suffix}`,
          email: `adv.staff.a2.${suffix}@jewelos.test`,
          password: 'hashed_password_placeholder',
          role: 'SALESPERSON',
          branchMemberships: {
            create: { companyId: companyA.id, branchId: branchA2.id, roleId: staffRole.id },
          },
        },
      })
      createdUserIds.push(branchA2Staff.id)

      const ownerToken = signUserToken(ownerUser.id, 'OWNER')
      const staffA1Token = signUserToken(branchA1Staff.id, 'SALESPERSON')
      const staffA2Token = signUserToken(branchA2Staff.id, 'SALESPERSON')

      // Customers
      const customerA = await prisma.customer.create({
        data: {
          companyId: companyA.id,
          branchId: branchA1.id,
          firstName: 'Meera',
          lastName: 'Nair',
          mobile: `9${String(Date.now()).slice(-9)}`,
          status: 'ACTIVE',
        },
      })

      // ─── 1 & 2. POST API: companyId & branchId assignment + rejecting arbitrary branchId ───
      // 1a. Owner omitting branchId -> assigned authenticated companyA and valid active branchA1 (never null)
      const ownerDefaultRes = await jsonRequest(baseUrl, 'POST', '/sales/advances', ownerToken, {
        body: {
          customerId: customerA.id,
          amount: 10000,
          category: 'GOLD',
          paymentMode: 'CASH',
          notes: 'Owner default branch advance',
        },
      })
      assert.equal(ownerDefaultRes.status, 201, `Expected 201, got ${ownerDefaultRes.status}: ${JSON.stringify(ownerDefaultRes.body)}`)
      const advOwnerDefault = ownerDefaultRes.body.data
      createdAdvanceIds.push(advOwnerDefault.id)
      assert.equal(advOwnerDefault.companyId, companyA.id)
      assert.equal(advOwnerDefault.branchId, branchA1.id)

      // 1b. Sub-branch staff omitting branchId -> strictly forced to branchA1
      const staffA1CreateRes = await jsonRequest(baseUrl, 'POST', '/sales/advances', staffA1Token, {
        body: {
          customerId: customerA.id,
          amount: 30000,
          category: 'GOLD',
          paymentMode: 'CASH',
          notes: 'Staff A1 advance for invoice adjustment tests',
        },
      })
      assert.equal(staffA1CreateRes.status, 201, `Expected 201, got ${staffA1CreateRes.status}: ${JSON.stringify(staffA1CreateRes.body)}`)
      const advA1 = staffA1CreateRes.body.data
      createdAdvanceIds.push(advA1.id)
      assert.equal(advA1.companyId, companyA.id)
      assert.equal(advA1.branchId, branchA1.id)

      // 1c. Sub-branch A2 staff creates advance in Branch A2
      const staffA2CreateRes = await jsonRequest(baseUrl, 'POST', '/sales/advances', staffA2Token, {
        body: {
          customerId: customerA.id,
          amount: 15000,
          category: 'SILVER',
          paymentMode: 'UPI',
          notes: 'Staff A2 isolated advance',
        },
      })
      assert.equal(staffA2CreateRes.status, 201)
      const advA2 = staffA2CreateRes.body.data
      createdAdvanceIds.push(advA2.id)
      assert.equal(advA2.companyId, companyA.id)
      assert.equal(advA2.branchId, branchA2.id)

      // 2a. Sub-branch A1 staff attempting arbitrary/unauthorized body.branchId (Branch A2) -> 403
      const spoofBodyRes = await jsonRequest(baseUrl, 'POST', '/sales/advances', staffA1Token, {
        body: {
          customerId: customerA.id,
          branchId: branchA2.id,
          amount: 5000,
          paymentMode: 'CASH',
        },
      })
      assert.equal(spoofBodyRes.status, 403)

      // 2b. Sub-branch A1 staff attempting unauthorized x-branch-id header (Branch A2) -> 403
      const spoofHeaderRes = await jsonRequest(baseUrl, 'POST', '/sales/advances', staffA1Token, {
        headers: { 'x-branch-id': branchA2.id },
        body: {
          customerId: customerA.id,
          amount: 5000,
          paymentMode: 'CASH',
        },
      })
      assert.equal(spoofHeaderRes.status, 403)

      // 2c. Owner attempting arbitrary nonexistent branchId -> 403
      const arbitraryBranchRes = await jsonRequest(baseUrl, 'POST', '/sales/advances', ownerToken, {
        body: {
          customerId: customerA.id,
          branchId: 'arbitrary-nonexistent-branch-id',
          amount: 5000,
          paymentMode: 'CASH',
        },
      })
      assert.equal(arbitraryBranchRes.status, 403)

      // 2d. Owner attempting foreign company's branchId -> 403
      const foreignBranchRes = await jsonRequest(baseUrl, 'POST', '/sales/advances', ownerToken, {
        body: {
          customerId: customerA.id,
          branchId: branchB1.id,
          amount: 5000,
          paymentMode: 'CASH',
        },
      })
      assert.equal(foreignBranchRes.status, 403)

      // 2e. Owner attempting cross-company companyId in body -> 403
      const foreignCompanyRes = await jsonRequest(baseUrl, 'POST', '/sales/advances', ownerToken, {
        body: {
          companyId: companyB.id,
          customerId: customerA.id,
          amount: 5000,
          paymentMode: 'CASH',
        },
      })
      assert.equal(foreignCompanyRes.status, 403)

      // ─── 3. Branch Isolation for GET, PATCH (UPDATE), and DELETE ───
      // 3a. GET list for Staff A1 only returns Branch A1 advances (never advA2)
      const listA1Res = await jsonRequest(baseUrl, 'GET', '/sales/advances', staffA1Token)
      assert.equal(listA1Res.status, 200)
      const a1Ids = listA1Res.body.data.map((a: any) => a.id)
      assert.ok(a1Ids.includes(advA1.id), 'Staff A1 should see Branch A1 advance')
      assert.ok(!a1Ids.includes(advA2.id), 'Staff A1 must NOT see Branch A2 advance')

      // 3b. Staff A1 trying GET with x-branch-id: branchA2 or __all__ -> 403
      const getOtherBranchRes = await jsonRequest(baseUrl, 'GET', '/sales/advances', staffA1Token, {
        headers: { 'x-branch-id': branchA2.id },
      })
      assert.equal(getOtherBranchRes.status, 403)

      const getAllBranchRes = await jsonRequest(baseUrl, 'GET', '/sales/advances', staffA1Token, {
        headers: { 'x-branch-id': '__all__' },
      })
      assert.equal(getAllBranchRes.status, 403)

      // 3c. Staff A1 trying GET/:id, PATCH/:id, DELETE/:id on Branch A2's advance -> 404 (isolated)
      const getByIdCross = await jsonRequest(baseUrl, 'GET', `/sales/advances/${advA2.id}`, staffA1Token)
      assert.equal(getByIdCross.status, 404)

      const patchCross = await jsonRequest(baseUrl, 'PATCH', `/sales/advances/${advA2.id}`, staffA1Token, {
        body: { notes: 'Unauthorized cross-branch edit' },
      })
      assert.equal(patchCross.status, 404)

      const deleteCross = await jsonRequest(baseUrl, 'DELETE', `/sales/advances/${advA2.id}`, staffA1Token)
      assert.equal(deleteCross.status, 404)

      // 3d. Staff A1 updating their own Branch A1 advance -> 200 OK
      const patchOwn = await jsonRequest(baseUrl, 'PATCH', `/sales/advances/${advA1.id}`, staffA1Token, {
        body: { itemDescription: '22K Bridal Haram Custom Booking' },
      })
      assert.equal(patchOwn.status, 200)
      assert.equal(patchOwn.body.data.itemDescription, '22K Bridal Haram Custom Booking')

      // 3e. DELETE (Cancel + Accounting & Ledger Reversal) on unadjusted advOwnerDefault -> 200 OK
      const deleteOwn = await jsonRequest(baseUrl, 'DELETE', `/sales/advances/${advOwnerDefault.id}`, ownerToken, {
        headers: { 'x-branch-id': branchA1.id },
      })
      assert.equal(deleteOwn.status, 200, `Expected 200 on DELETE, got ${deleteOwn.status}: ${JSON.stringify(deleteOwn.body)}`)
      assert.equal(deleteOwn.body.data.status, 'CANCELLED')

      // Verify GL reversal and CustomerLedger reversal for advOwnerDefault
      const reversedOriginalJournal = await prisma.journalEntry.findFirst({
        where: { companyId: companyA.id, sourceTransactionType: 'CUSTOMER_ADVANCE', sourceTransactionId: advOwnerDefault.id },
      })
      assert.equal(reversedOriginalJournal?.status, 'REVERSED')

      const reversalLedger = await prisma.customerLedger.findFirst({
        where: { referenceId: advOwnerDefault.id, transactionType: 'ADVANCE_REVERSAL' },
      })
      assert.ok(reversalLedger, 'Expected ADVANCE_REVERSAL customer ledger entry')
      assert.equal(Number(reversalLedger.debitAmount), 10000)

      // ─── 6. Verify Ledger & Accounting Integration on Advance Creation (advA1 = ₹30,000 CASH) ───
      const advA1Ledger = await prisma.customerLedger.findFirst({
        where: { referenceId: advA1.id, transactionType: 'ADVANCE_RECEIPT' },
      })
      assert.ok(advA1Ledger, 'Expected ADVANCE_RECEIPT customer ledger entry')
      assert.equal(Number(advA1Ledger.creditAmount), 30000)
      assert.equal(Number(advA1Ledger.debitAmount), 0)
      assert.equal(advA1Ledger.branchId, branchA1.id)

      const advA1Journal = await prisma.journalEntry.findFirst({
        where: { companyId: companyA.id, sourceTransactionType: 'CUSTOMER_ADVANCE', sourceTransactionId: advA1.id },
        include: { lines: true },
      })
      assert.ok(advA1Journal, 'Expected posted CUSTOMER_ADVANCE journal entry')
      assert.equal(advA1Journal.status, 'POSTED')
      assert.equal(advA1Journal.branchId, branchA1.id)
      assert.equal(advA1Journal.totalDebit, 30000)
      assert.equal(advA1Journal.totalCredit, 30000)

      const debitCashLine = advA1Journal.lines.find(l => l.type === 'DEBIT' && l.accountCode === '1010')
      const creditAdvLine = advA1Journal.lines.find(l => l.type === 'CREDIT' && l.accountCode === '2020')
      assert.ok(debitCashLine && debitCashLine.amount === 30000, 'Expected DR 1010 Cash 30000')
      assert.ok(creditAdvLine && creditAdvLine.amount === 30000, 'Expected CR 2020 Customer Advance Deposits 30000')
      assert.equal(creditAdvLine.partyId, customerA.id)

      // Account 2020 balance should reflect advA1 (30,000) + advA2 (15,000) = 45,000 (advOwnerDefault 10,000 was reversed!)
      const acc2020BeforeApply = await prisma.account.findUnique({
        where: { companyId_code: { companyId: companyA.id, code: '2020' } },
      })
      assert.equal(acc2020BeforeApply?.balance, 45000)

      // ─── 7 & 8. Partial & Full Invoice Adjustment, Remaining Balance, Duplicate & Cross-Branch Prevention ───
      const inv1 = await prisma.salesInvoice.create({
        data: {
          invoiceNumber: `INV-ADV-T1-${suffix}`,
          companyId: companyA.id,
          branchId: branchA1.id,
          customerId: customerA.id,
          subtotalAmount: 20000,
          grandTotal: 20000,
          paidAmount: 0,
          balanceAmount: 20000,
          status: 'POSTED',
        },
      })
      createdInvoiceIds.push(inv1.id)

      const inv2 = await prisma.salesInvoice.create({
        data: {
          invoiceNumber: `INV-ADV-T2-${suffix}`,
          companyId: companyA.id,
          branchId: branchA1.id,
          customerId: customerA.id,
          subtotalAmount: 25000,
          grandTotal: 25000,
          paidAmount: 0,
          balanceAmount: 25000,
          status: 'POSTED',
        },
      })
      createdInvoiceIds.push(inv2.id)

      const invBranchA2 = await prisma.salesInvoice.create({
        data: {
          invoiceNumber: `INV-ADV-B2-${suffix}`,
          companyId: companyA.id,
          branchId: branchA2.id,
          customerId: customerA.id,
          subtotalAmount: 10000,
          grandTotal: 10000,
          paidAmount: 0,
          balanceAmount: 10000,
          status: 'POSTED',
        },
      })
      createdInvoiceIds.push(invBranchA2.id)

      // 7a. Cross-branch apply (advA1 in Branch A1 -> invBranchA2 in Branch A2) -> 403 Forbidden
      const crossBranchApply = await jsonRequest(baseUrl, 'POST', `/sales/advances/${advA1.id}/apply`, ownerToken, {
        headers: { 'x-branch-id': branchA1.id },
        body: { invoiceId: invBranchA2.id, amount: 5000 },
      })
      assert.equal(crossBranchApply.status, 403)

      // 7b. Partial adjustment: Apply ₹12,000 of ₹30,000 advA1 to ₹20,000 inv1
      const partialApply = await jsonRequest(baseUrl, 'POST', `/sales/advances/${advA1.id}/apply`, staffA1Token, {
        body: { invoiceId: inv1.id, amount: 12000 },
      })
      assert.equal(partialApply.status, 200, `Expected 200, got ${partialApply.status}: ${JSON.stringify(partialApply.body)}`)
      assert.equal(partialApply.body.data.appliedAmount, 12000)
      assert.equal(partialApply.body.data.remainingAdvance, 18000)
      assert.equal(partialApply.body.data.invoiceBalanceRemaining, 8000)
      assert.equal(Number(partialApply.body.data.advance.adjustedAmount), 12000)
      assert.equal(partialApply.body.data.advance.status, 'PARTIALLY_PAID')

      // Verify GL entry for partial adjustment: DR 2020 (12,000) / CR 1040 (12,000) with partyId = customerA.id
      const partialAdjJournal = await prisma.journalEntry.findFirst({
        where: {
          companyId: companyA.id,
          sourceTransactionType: 'CUSTOMER_ADVANCE_ADJUSTMENT',
          sourceTransactionId: `ADJ-${advA1.id}-${inv1.id}`,
        },
        include: { lines: true },
      })
      assert.ok(partialAdjJournal, 'Expected CUSTOMER_ADVANCE_ADJUSTMENT journal entry')
      assert.equal(partialAdjJournal.totalDebit, 12000)
      assert.equal(partialAdjJournal.totalCredit, 12000)
      const adjDr = partialAdjJournal.lines.find(l => l.type === 'DEBIT' && l.accountCode === '2020')
      const adjCr = partialAdjJournal.lines.find(l => l.type === 'CREDIT' && l.accountCode === '1040')
      assert.ok(adjDr && adjDr.amount === 12000 && adjDr.partyId === customerA.id)
      assert.ok(adjCr && adjCr.amount === 12000 && adjCr.partyId === customerA.id)

      // 8a. Duplicate invoice adjustment prevention: applying same advance to inv1 again -> 409 Conflict
      const duplicateApply = await jsonRequest(baseUrl, 'POST', `/sales/advances/${advA1.id}/apply`, staffA1Token, {
        body: { invoiceId: inv1.id, amount: 5000 },
      })
      assert.equal(duplicateApply.status, 409, `Expected 409 on duplicate adjustment, got ${duplicateApply.status}: ${JSON.stringify(duplicateApply.body)}`)

      // Verify cannot DELETE an already-adjusted advance -> 400 Bad Request
      const deleteAdjusted = await jsonRequest(baseUrl, 'DELETE', `/sales/advances/${advA1.id}`, staffA1Token)
      assert.equal(deleteAdjusted.status, 400)

      // 8b. Exceeding remaining advance balance (trying ₹20,000 when only ₹18,000 remains) -> 400 Bad Request
      const exceedApply = await jsonRequest(baseUrl, 'POST', `/sales/advances/${advA1.id}/apply`, staffA1Token, {
        body: { invoiceId: inv2.id, amount: 20000 },
      })
      assert.equal(exceedApply.status, 400)

      // 7c. Full adjustment of remaining ₹18,000 against inv2 (₹25,000)
      const fullApply = await jsonRequest(baseUrl, 'POST', `/sales/advances/${advA1.id}/apply`, staffA1Token, {
        body: { invoiceId: inv2.id }, // Omit amount -> automatically applies min(18000, 25000) = 18000
      })
      assert.equal(fullApply.status, 200, `Expected 200 on full remaining apply, got ${fullApply.status}: ${JSON.stringify(fullApply.body)}`)
      assert.equal(fullApply.body.data.appliedAmount, 18000)
      assert.equal(fullApply.body.data.remainingAdvance, 0)
      assert.equal(fullApply.body.data.invoiceBalanceRemaining, 7000)
      assert.equal(Number(fullApply.body.data.advance.adjustedAmount), 30000)
      assert.equal(fullApply.body.data.advance.status, 'CONVERTED')

      // Verify Account 2020 balance dropped from 45,000 -> 15,000 (advA1 fully cleared, advA2 ₹15,000 still open)
      const acc2020AfterFullApply = await prisma.account.findUnique({
        where: { companyId_code: { companyId: companyA.id, code: '2020' } },
      })
      assert.equal(acc2020AfterFullApply?.balance, 15000)

      // 8c. Exhausted advance cannot be applied again -> 400 Bad Request
      const exhaustedApply = await jsonRequest(baseUrl, 'POST', `/sales/advances/${advA1.id}/apply`, staffA1Token, {
        body: { invoiceId: inv2.id, amount: 1000 },
      })
      assert.equal(exhaustedApply.status, 400)
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()))

      // Safe full cleanup of isolated test tenant data (never touches genuine company data!)
      if (companyAId || companyBId) {
        const testCompanyIds = [companyAId, companyBId].filter(Boolean)
        await prisma.securityAuditEvent.deleteMany({
          where: {
            OR: [
              { targetId: { in: createdAdvanceIds } },
              { userId: { in: createdUserIds } },
            ],
          },
        })
        await prisma.salesPayment.deleteMany({ where: { companyId: { in: testCompanyIds } } })
        await prisma.customerLedger.deleteMany({ where: { companyId: { in: testCompanyIds } } })
        await prisma.customerAdvance.deleteMany({ where: { companyId: { in: testCompanyIds } } })
        await prisma.salesInvoice.deleteMany({ where: { companyId: { in: testCompanyIds } } })
        await prisma.journalLine.deleteMany({ where: { journalEntry: { companyId: { in: testCompanyIds } } } })
        await prisma.journalEntry.deleteMany({ where: { companyId: { in: testCompanyIds } } })
        await prisma.accountMapping.deleteMany({ where: { companyId: { in: testCompanyIds } } })
        await prisma.account.deleteMany({ where: { companyId: { in: testCompanyIds } } })
        await prisma.tagCounter.deleteMany({ where: { companyId: { in: testCompanyIds } } })
        await prisma.customer.deleteMany({ where: { companyId: { in: testCompanyIds } } })
        await prisma.userBranchMembership.deleteMany({ where: { companyId: { in: testCompanyIds } } })
        await prisma.userCompanyMembership.deleteMany({ where: { companyId: { in: testCompanyIds } } })
        await prisma.role.deleteMany({ where: { companyId: { in: testCompanyIds } } })
        await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } })
        await prisma.branch.deleteMany({ where: { companyId: { in: testCompanyIds } } })
        await prisma.company.deleteMany({ where: { id: { in: testCompanyIds } } })
      }
    }
  })
})
