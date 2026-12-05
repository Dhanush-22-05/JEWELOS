import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Server } from 'node:http'
import express from 'express'
import {
  buildTenantScopeTerms,
  hasPermission,
  requirePermission,
  type AuthorizationGrant,
  type AuthenticatedUser,
} from './authorization'

const grants: AuthorizationGrant[] = [
  { companyId: 'company-a', permissions: ['customers:read'] },
  { companyId: 'company-a', branchId: 'branch-a', permissions: ['tags:read'] },
  { companyId: 'company-b', branchId: 'branch-b', permissions: ['customers:read', 'tags:read'] },
]

test('company and branch grants create only their authorized tenant scopes', () => {
  assert.deepEqual(buildTenantScopeTerms(grants, 'customers:read'), [
    { companyId: 'company-a' },
    { companyId: 'company-b', branchId: 'branch-b' },
  ])
})

test('a branch grant cannot read another branch in the same company', () => {
  assert.equal(buildTenantScopeTerms(grants, 'tags:read', {
    companyId: 'company-a',
    branchId: 'branch-unassigned',
  }), null)

  assert.deepEqual(buildTenantScopeTerms(grants, 'tags:read', {
    companyId: 'company-a',
    branchId: 'branch-a',
  }), [{ companyId: 'company-a', branchId: 'branch-a' }])
})

test('a company grant is limited to its company even with a requested branch', () => {
  assert.deepEqual(buildTenantScopeTerms(grants, 'customers:read', {
    companyId: 'company-a',
    branchId: 'branch-a',
  }), [{ companyId: 'company-a', branchId: 'branch-a' }])

  assert.equal(buildTenantScopeTerms(grants, 'customers:read', {
    companyId: 'company-c',
  }), null)
})

test('an OWNER grant with permission is global and can use explicit tenant filters', () => {
  const owner = [{ companyId: 'home-company', roleCode: 'OWNER', permissions: ['tags:read'] }]
  assert.deepEqual(buildTenantScopeTerms(owner, 'tags:read'), [{}])
  assert.deepEqual(buildTenantScopeTerms(owner, 'tags:read', { companyId: 'other-company', branchId: 'branch-2' }), [
    { companyId: 'other-company', branchId: 'branch-2' },
  ])
})

test('permissions are derived only from grants and never default to allow', () => {
  const user: AuthenticatedUser = { id: 'user-1', grants }

  assert.equal(hasPermission(user, 'customers:read'), true)
  assert.equal(hasPermission(user, 'billing:write'), false)
  assert.equal(buildTenantScopeTerms(grants, 'billing:write'), null)
})

async function requestPermission(user: AuthenticatedUser) {
  const app = express()
  app.get('/protected', (req, res, next) => {
    res.locals.authenticatedUser = user
    next()
  }, requirePermission('customers:read'), (_req, res) => res.json({ status: 'ok' }))
  const server = app.listen(0, '127.0.0.1')

  try {
    await new Promise<void>((resolve, reject) => {
      server.once('listening', resolve)
      server.once('error', reject)
    })

    const address = (server as Server).address()
    assert.ok(address && typeof address !== 'string')
    return await fetch(`http://127.0.0.1:${address.port}/protected`)
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close(error => error ? reject(error) : resolve())
    })
  }
}

test('permission middleware denies access when no role grants the requested permission', async () => {
  const response = await requestPermission({ id: 'user-1', grants: [] })

  assert.equal(response.status, 403)
  assert.deepEqual(await response.json(), {
    code: 'FORBIDDEN',
    message: 'You do not have permission to access this resource.',
    status: 403,
  })
})

test('permission middleware allows a granted permission', async () => {
  const response = await requestPermission({ id: 'user-1', grants })

  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), { status: 'ok' })
})
