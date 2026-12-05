import assert from 'node:assert/strict'
import { test } from 'node:test'
import { applicantRoleAllowed, formForRole, isInviteAvailable, mayIssueRoleInvite, mayProvisionRole, reviewerCanAccessBranch, safeOnboardingAudit, sanitizeAuditReason, validatePublicAppUrl, verificationFallback } from './onboarding-policy'

test('invite policy rejects expired, used, and revoked tokens', () => {
  const now = new Date('2026-10-03T00:00:00Z')
  assert.equal(isInviteAvailable({ expiresAt: new Date('2026-10-04T00:00:00Z'), usedAt: null, revokedAt: null }, now), true)
  assert.equal(isInviteAvailable({ expiresAt: new Date('2026-10-02T00:00:00Z'), usedAt: null, revokedAt: null }, now), false)
  assert.equal(isInviteAvailable({ expiresAt: new Date('2026-10-04T00:00:00Z'), usedAt: now, revokedAt: null }, now), false)
  assert.equal(isInviteAvailable({ expiresAt: new Date('2026-10-04T00:00:00Z'), usedAt: null, revokedAt: now }, now), false)
})

test('form mapping allows only configured roles and exposes four entry points', () => {
  assert.equal(formForRole('EMPLOYEE'), 'employee')
  assert.equal(formForRole('WATCHMAN'), 'watchman')
  assert.equal(formForRole('MANAGER'), 'manager')
  assert.equal(formForRole('ADMIN'), 'admin')
  assert.equal(applicantRoleAllowed('OWNER'), false)
  assert.equal(applicantRoleAllowed('SUPERUSER'), false)
})

test('manager and branch admin can access authorized branch for review; org admin stays company-scoped', () => {
  const manager = [{ companyId: 'co', branchId: 'b1', roleCode: 'MANAGER' }]
  const branchAdmin = [{ companyId: 'co', branchId: 'b1', roleCode: 'ADMIN' }]
  const companyAdmin = [{ companyId: 'co', roleCode: 'ADMIN' }]
  const owner = [{ companyId: 'co', roleCode: 'OWNER' }]
  assert.equal(reviewerCanAccessBranch(manager, 'co', 'b1'), true)
  assert.equal(reviewerCanAccessBranch(manager, 'co', 'b2'), false)
  assert.equal(reviewerCanAccessBranch([{ companyId: 'co', roleCode: 'MANAGER' }], 'co', 'b2'), false)
  assert.equal(reviewerCanAccessBranch(branchAdmin, 'co', 'b1'), true)
  assert.equal(reviewerCanAccessBranch(branchAdmin, 'co', 'b2'), false)
  assert.equal(reviewerCanAccessBranch(companyAdmin, 'co', 'b1'), true)
  assert.equal(reviewerCanAccessBranch(companyAdmin, 'co', 'b2'), true)
  assert.equal(reviewerCanAccessBranch(owner, 'co', 'b2'), true)
  assert.equal(reviewerCanAccessBranch(owner, 'another-company', 'b9'), true)
})

test('invitations enforce organization admin, branch admin scoping and manager branch permissions', () => {
  const manager = [{ companyId: 'co', branchId: 'b1', roleCode: 'MANAGER' }]
  const branchAdmin = [{ companyId: 'co', branchId: 'b1', roleCode: 'ADMIN' }]
  const companyAdmin = [{ companyId: 'co', roleCode: 'ADMIN' }]
  const owner = [{ companyId: 'co', roleCode: 'OWNER' }]

  // Manager can invite Branch Manager for their own branch only
  assert.equal(mayIssueRoleInvite('MANAGER', manager, 'co', 'b1'), true)
  assert.equal(mayIssueRoleInvite('MANAGER', manager, 'co', 'b2'), false)
  assert.equal(mayIssueRoleInvite('ADMIN', manager, 'co', 'b1'), false)
  assert.equal(mayIssueRoleInvite('EMPLOYEE', manager, 'co', 'b1'), false)

  // Branch Admin can invite Branch Managers and Branch Admins in their own branch only
  assert.equal(mayIssueRoleInvite('MANAGER', branchAdmin, 'co', 'b1'), true)
  assert.equal(mayIssueRoleInvite('ADMIN', branchAdmin, 'co', 'b1'), true)
  assert.equal(mayIssueRoleInvite('EMPLOYEE', branchAdmin, 'co', 'b1'), false)
  assert.equal(mayIssueRoleInvite('MANAGER', branchAdmin, 'co', 'b2'), false)
  assert.equal(mayIssueRoleInvite('ADMIN', branchAdmin, 'co', 'b2'), false)

  // Organization Admin can invite Branch Admins and Managers across company branches
  assert.equal(mayIssueRoleInvite('ADMIN', companyAdmin, 'co', 'b1'), true)
  assert.equal(mayIssueRoleInvite('MANAGER', companyAdmin, 'co', 'b1'), true)
  assert.equal(mayIssueRoleInvite('EMPLOYEE', companyAdmin, 'co', 'b1'), false)
  assert.equal(mayIssueRoleInvite('ADMIN', companyAdmin, 'other-co', 'b1'), false)

  // Global Owner can invite across all companies
  assert.equal(mayIssueRoleInvite('ADMIN', owner, 'co', 'b1'), true)
  assert.equal(mayIssueRoleInvite('ADMIN', owner, 'another-company', 'b9'), true)
  assert.equal(mayIssueRoleInvite('OWNER', owner, 'co', 'b1'), false)
})

test('approval cannot change the invite role or provision on rejection', () => {
  assert.equal(mayProvisionRole('REJECT', 'EMPLOYEE', 'EMPLOYEE', ['OWNER']), false)
  assert.equal(mayProvisionRole('APPROVE', 'MANAGER', 'EMPLOYEE', ['OWNER']), false)
  assert.equal(mayProvisionRole('APPROVE', 'EMPLOYEE', 'EMPLOYEE', ['MANAGER']), false)
  assert.equal(mayProvisionRole('APPROVE', 'EMPLOYEE', 'EMPLOYEE', ['ADMIN']), true)
  assert.equal(mayProvisionRole('APPROVE', 'ADMIN', 'ADMIN', ['ADMIN']), true)
  assert.equal(mayProvisionRole('APPROVE', 'MANAGER', 'MANAGER', ['ADMIN']), true)
  assert.equal(mayProvisionRole('APPROVE', 'MANAGER', 'MANAGER', ['OWNER']), true)
})

test('identity checks remain pending manual verification without a configured provider', () => {
  assert.equal(verificationFallback(), 'PENDING_MANUAL_VERIFICATION')
})

test('production activation redirects require an HTTPS origin and local HTTP is development-only', () => {
  assert.equal(validatePublicAppUrl('https://app.example.com/', 'production'), 'https://app.example.com')
  assert.equal(validatePublicAppUrl('http://localhost:5173', 'development'), 'http://localhost:5173')
  assert.equal(validatePublicAppUrl('https://localhost:5173', 'production'), null)
  assert.equal(validatePublicAppUrl('http://app.example.com', 'production'), null)
  assert.equal(validatePublicAppUrl('https://app.example.com/onboarding', 'production'), null)
  assert.equal(validatePublicAppUrl('https://user:pass@app.example.com', 'production'), null)
})

test('audit payload contains no personal information or document data', () => {
  const audit = safeOnboardingAudit('ONBOARDING_APPROVED', 'reviewer-1')
  assert.deepEqual(audit, { action: 'ONBOARDING_APPROVED', actor: 'reviewer-1' })
  assert.equal('email' in audit || 'aadhaar' in audit || 'pan' in audit || 'document' in audit, false)
})

test('audit reasons redact applicant identifiers and secrets', () => {
  const reason = sanitizeAuditReason('Review A Candidate at applicant@example.com, 123456789012, ABCDE1234F; password=secret-value', {
    name: 'A Candidate', email: 'applicant@example.com', phone: '9999999999',
  })
  assert.doesNotMatch(reason, /A Candidate|applicant@example\.com|123456789012|ABCDE1234F|secret-value/)
})
