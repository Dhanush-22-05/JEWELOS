import assert from 'node:assert/strict'
import { test } from 'node:test'
import { buildLoginUserView, type LoginMembershipSnapshot } from './login-user'

function makeUser(overrides: Partial<LoginMembershipSnapshot> = {}): LoginMembershipSnapshot {
  return {
    id: 'user-1',
    name: 'Jewel Owner',
    email: 'owner@example.test',
    role: 'OWNER',
    companyMemberships: [],
    branchMemberships: [],
    ...overrides,
  }
}

test('does not fabricate a branch for an account without active membership', () => {
  const view = buildLoginUserView(makeUser())

  assert.equal(view.hasActiveMembership, false)
  assert.equal(view.branchId, null)
  assert.equal(view.branchName, null)
  assert.deepEqual(view.permissions, [])
})

test('returns active branch and permissions from membership roles only', () => {
  const view = buildLoginUserView(makeUser({
    branchMemberships: [{
      branch: { id: 'branch-a', name: 'Showroom A', status: 'ACTIVE' },
      company: { status: 'ACTIVE' },
      role: { code: 'OWNER', permissions: [{ permissionCode: 'customers:read' }] },
    }],
  }))

  assert.equal(view.hasActiveMembership, true)
  assert.equal(view.branchId, 'branch-a')
  assert.equal(view.branchName, 'Showroom A')
  assert.equal(view.role, 'OWNER')
  assert.deepEqual(view.permissions, ['customers:read'])
})

test('does not expose inactive branch membership permissions', () => {
  const view = buildLoginUserView(makeUser({
    branchMemberships: [{
      branch: { id: 'branch-a', name: 'Inactive showroom', status: 'INACTIVE' },
      company: { status: 'ACTIVE' },
      role: { code: 'OWNER', permissions: [{ permissionCode: 'customers:read' }] },
    }],
  }))

  assert.equal(view.hasActiveMembership, false)
  assert.equal(view.branchId, null)
  assert.deepEqual(view.permissions, [])
})
