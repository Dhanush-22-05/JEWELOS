import test from 'node:test'
import assert from 'node:assert/strict'
import type { Server } from 'node:http'
import { app } from '../app'
import { prisma } from '../lib/prisma'
import { HrService } from './hr.service'
import { assertCanDecideExpense, assertCanReimburseExpense } from './hr.controller'
import { accountingEngine } from '../accounting/accounting-engine.service'

test('expense receipt upload and download require authentication and public static access is forbidden', async () => {
  const server = app.listen(0, '127.0.0.1')
  try {
    await new Promise<void>((resolve, reject) => {
      server.once('listening', resolve)
      server.once('error', reject)
    })
    const address = (server as Server).address()
    assert.ok(address && typeof address !== 'string')
    const baseUrl = `http://127.0.0.1:${address.port}`
    const uploadResponse = await fetch(`${baseUrl}/api/v1/hr/expenses`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'Unauthorized receipt upload' }),
    })
    assert.equal(uploadResponse.status, 401)

    const downloadResponse = await fetch(`${baseUrl}/api/v1/hr/expenses/unknown/receipt`)
    assert.equal(downloadResponse.status, 401)

    const directResponse = await fetch(`${baseUrl}/uploads/expense-receipts/receipt.pdf`)
    assert.equal(directResponse.status, 403)
  } finally {
    await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()))
  }
})

test('expense permissions enforce branch manager scope and Finance reimbursement role', () => {
  const branchManager = {
    id: 'manager-user',
    grants: [{ companyId: 'company-1', branchId: 'branch-1', roleCode: 'MANAGER', permissions: ['hr:expense_approve'] }],
  }
  assert.doesNotThrow(() => assertCanDecideExpense(branchManager, 'company-1', 'branch-1'))
  assert.throws(() => assertCanDecideExpense(branchManager, 'company-1', 'branch-2'), /authorized branch manager or company admin/i)
  assert.throws(() => assertCanDecideExpense(branchManager, 'company-2', 'branch-1'), /authorized branch manager or company admin/i)

  const finance = {
    id: 'finance-user',
    grants: [{ companyId: 'company-1', branchId: 'branch-1', roleCode: 'FINANCE', permissions: ['hr:expense_reimburse'] }],
  }
  assert.doesNotThrow(() => assertCanReimburseExpense(finance, 'company-1', 'branch-1'))
  assert.throws(() => assertCanReimburseExpense(finance, 'company-1', 'branch-2'), /Only authorized Finance users/i)
  assert.throws(() => assertCanReimburseExpense(finance, 'company-2', 'branch-1'), /Only authorized Finance users/i)
  assert.throws(() => assertCanDecideExpense(finance, 'company-1', 'branch-1'), /authorized branch manager/i)

  const companyAdmin = {
    id: 'admin-user',
    grants: [{ companyId: 'company-1', roleCode: 'ADMIN', permissions: ['hr:expense_approve', 'hr:expense_reimburse'] }],
  }
  assert.doesNotThrow(() => assertCanDecideExpense(companyAdmin, 'company-1', 'branch-2'))
  assert.doesNotThrow(() => assertCanReimburseExpense(companyAdmin, 'company-1', 'branch-2'))
})

test('expense claim submit, approve, reject, reimburse, and history workflow', async (t) => {
  const service = new HrService()
  const employee = await prisma.employee.findFirst({ where: { status: 'ACTIVE' }, select: { id: true, companyId: true, branchId: true, name: true } })
  assert.ok(employee, 'An active employee is required for the expense workflow integration test.')
  const managerEmployee = await prisma.employee.findFirst({
    where: { companyId: employee.companyId, id: { not: employee.id } },
    select: { id: true },
  })
  const attendanceRecord = await prisma.attendanceRecord.findFirst({
    where: { companyId: employee.companyId, employeeId: employee.id, branchId: employee.branchId },
    select: { id: true },
  })
  const actor = await prisma.user.findFirst({ select: { id: true } })
  assert.ok(actor, 'An authenticated user is required for expense audit history.')

  const createdIds: string[] = []
  const reimbursementReferences = new Map<string, string>()
  t.after(async () => {
    for (const [claimId, reference] of reimbursementReferences) {
      const journal = await prisma.journalEntry.findFirst({
        where: { companyId: employee.companyId, sourceTransactionType: 'EXPENSE_CLAIM_REIMBURSEMENT', sourceTransactionId: claimId },
        select: { id: true },
      })
      if (journal) {
        await accountingEngine.reverseJournalEntry({
          companyId: employee.companyId,
          sourceTransactionType: 'EXPENSE_CLAIM_REIMBURSEMENT',
          sourceTransactionId: claimId,
          reason: `Integration test cleanup for ${reference}`,
          userId: actor.id,
        })
      }
    }
    if (createdIds.length) await prisma.expenseClaim.deleteMany({ where: { id: { in: createdIds } } })
  })

  const paymentReference = `TEST-UTR-${Date.now()}`
  const submit = (title: string) => service.createExpenseClaim(employee.companyId, employee.branchId || undefined, {
    employeeId: employee.id,
    ...(attendanceRecord ? { attendanceRecordId: attendanceRecord.id } : {}),
    title,
    category: 'TRAVEL',
    amount: '1250.50',
    receiptUrl: 'https://receipts.example.test/receipt.pdf',
    remarks: 'Client visit travel',
  }, actor.id)

  const approved = await submit(`TEST_APPROVAL_${Date.now()}`)
  createdIds.push(approved.id)
  assert.equal(approved.status, 'SUBMITTED')
  assert.equal(approved.attendanceRecord?.id, attendanceRecord?.id)
  assert.equal(approved.statusHistory.length, 1)
  assert.equal(approved.statusHistory[0]?.toStatus, 'SUBMITTED')
  assert.equal(approved.statusHistory[0]?.actorUserId, actor.id)
  await assert.rejects(() => service.getExpenseClaim('non-authorized-company', approved.id), /Expense claim not found/i)

  // Employee self-approval must be rejected
  await assert.rejects(
    () => service.approveExpenseClaim(employee.companyId, approved.id, employee.id, actor.id),
    /Employees are strictly prohibited from approving their own expense claims/i
  )

  const approval = await service.approveExpenseClaim(employee.companyId, approved.id, managerEmployee?.id || 'diff-approver-id', actor.id)
  assert.equal(approval.status, 'APPROVED')
  assert.equal(approval.statusHistory.length, 2)
  assert.equal(approval.statusHistory[1]?.actorUserId, actor.id)

  const reimbursed = await service.reimburseExpenseClaim(employee.companyId, approved.id, actor.id, '2026-11-22', 'BANK_TRANSFER', paymentReference)
  reimbursementReferences.set(approved.id, paymentReference)
  assert.equal(reimbursed.status, 'REIMBURSED')
  assert.equal(reimbursed.paymentReference, paymentReference)
  assert.equal(reimbursed.paymentMethod, 'BANK_TRANSFER')
  assert.equal(reimbursed.paymentDate?.toISOString().slice(0, 10), '2026-11-22')
  assert.equal(reimbursed.statusHistory.length, 3)
  assert.equal(reimbursed.statusHistory[2]?.toStatus, 'REIMBURSED')
  assert.equal(reimbursed.statusHistory[2]?.actorUserId, actor.id)
  assert.equal(reimbursed.statusHistory[2]?.paymentDate?.toISOString().slice(0, 10), '2026-11-22')
  assert.equal(reimbursed.statusHistory[2]?.paymentReference, paymentReference)
  assert.equal(reimbursed.statusHistory[2]?.paymentMethod, 'BANK_TRANSFER')
  const postedJournal = await prisma.journalEntry.findMany({
    where: { companyId: employee.companyId, sourceTransactionType: 'EXPENSE_CLAIM_REIMBURSEMENT', sourceTransactionId: approved.id },
    include: { lines: true },
  })
  assert.equal(postedJournal.length, 1)
  assert.equal(postedJournal[0]?.totalDebit, 1250.5)
  assert.equal(postedJournal[0]?.totalCredit, 1250.5)
  assert.equal(postedJournal[0]?.lines.length, 2)
  await assert.rejects(() => service.reimburseExpenseClaim(employee.companyId, approved.id, actor.id, '2026-11-22', 'BANK_TRANSFER', paymentReference))

  const duplicateReferenceClaim = await submit(`TEST_DUPLICATE_REFERENCE_${Date.now()}`)
  createdIds.push(duplicateReferenceClaim.id)
  await service.approveExpenseClaim(employee.companyId, duplicateReferenceClaim.id, managerEmployee?.id || 'diff-approver-id', actor.id)
  await assert.rejects(
    () => service.reimburseExpenseClaim(employee.companyId, duplicateReferenceClaim.id, actor.id, '2026-11-22', 'BANK_TRANSFER', paymentReference.toLowerCase()),
    /payment reference has already been used/i,
  )
  const unchangedDuplicateClaim = await service.getExpenseClaim(employee.companyId, duplicateReferenceClaim.id)
  assert.equal(unchangedDuplicateClaim.status, 'APPROVED')

  const rejected = await submit(`TEST_REJECTION_${Date.now()}`)
  createdIds.push(rejected.id)
  await assert.rejects(() => service.rejectExpenseClaim(employee.companyId, rejected.id, '  '))
  const rejection = await service.rejectExpenseClaim(employee.companyId, rejected.id, 'Receipt is not compliant.', actor.id)
  assert.equal(rejection.status, 'REJECTED')
  assert.equal(rejection.rejectionReason, 'Receipt is not compliant.')
  assert.equal(rejection.statusHistory.length, 2)
  assert.equal(rejection.statusHistory[1]?.reason, 'Receipt is not compliant.')
  assert.equal(rejection.statusHistory[1]?.actorUserId, actor.id)
})
