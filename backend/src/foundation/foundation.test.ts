import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  AppError,
  BadRequestError,
  UnauthorizedError,
  ForbiddenError,
  NotFoundError,
  ConflictError,
  ValidationError,
  DatabaseUnavailableError,
} from '../common/errors/app-error'
import { createSuccessResponse, createErrorResponse } from '../common/types/api-response'
import { StandardPermissions, ActionVerbs } from '../common/constants/permissions'
import { SettingsService } from '../settings/settings.service'
import { SettingsRepository } from '../settings/settings.repository'
import { sanitizeLogData } from '../common/utils/logger'

test('AppError creates typed error properties with correct status codes', () => {
  const badReq = new BadRequestError('Bad input')
  assert.equal(badReq.statusCode, 400)
  assert.equal(badReq.errorCode, 'INVALID_REQUEST')
  assert.equal(badReq.message, 'Bad input')

  const unauth = new UnauthorizedError('Token expired', 'TOKEN_EXPIRED')
  assert.equal(unauth.statusCode, 401)
  assert.equal(unauth.errorCode, 'TOKEN_EXPIRED')

  const forbidden = new ForbiddenError()
  assert.equal(forbidden.statusCode, 403)
  assert.equal(forbidden.errorCode, 'FORBIDDEN')

  const notFound = new NotFoundError('Item missing')
  assert.equal(notFound.statusCode, 404)
  assert.equal(notFound.errorCode, 'NOT_FOUND')

  const conflict = new ConflictError()
  assert.equal(conflict.statusCode, 409)

  const validation = new ValidationError('Schema mismatch')
  assert.equal(validation.statusCode, 422)

  const dbUnavail = new DatabaseUnavailableError()
  assert.equal(dbUnavail.statusCode, 503)
})

test('createSuccessResponse builds standardized envelope', () => {
  const res = createSuccessResponse({ id: '123' }, 'Loaded successfully', { page: 1, total: 10, requestId: 'req-abc' })
  assert.equal(res.success, true)
  assert.deepEqual(res.data, { id: '123' })
  assert.equal(res.message, 'Loaded successfully')
  assert.equal(res.meta?.page, 1)
  assert.equal(res.meta?.requestId, 'req-abc')
})

test('createErrorResponse builds standardized error envelope', () => {
  const errRes = createErrorResponse('Validation failed', 'INVALID_REQUEST', [{ field: 'email', message: 'Invalid email' }], { requestId: 'req-xyz' })
  assert.equal(errRes.success, false)
  assert.equal(errRes.message, 'Validation failed')
  assert.equal(errRes.code, 'INVALID_REQUEST')
  assert.equal(errRes.errors?.[0]?.field, 'email')
  assert.equal(errRes.meta?.requestId, 'req-xyz')
})

test('StandardPermissions defines all 11 action verbs', () => {
  const requiredVerbs = ['VIEW', 'CREATE', 'UPDATE', 'DELETE', 'APPROVE', 'EXPORT', 'PRINT', 'CANCEL', 'POST', 'TRANSFER', 'ADJUST']
  for (const verb of requiredVerbs) {
    assert.ok(verb in ActionVerbs, `Missing action verb ${verb}`)
  }

  assert.ok(StandardPermissions.SETTINGS_VIEW)
  assert.ok(StandardPermissions.SETTINGS_UPDATE)
  assert.ok(StandardPermissions.COMPANIES_VIEW)
  assert.ok(StandardPermissions.BRANCHES_VIEW)
  assert.ok(StandardPermissions.INVENTORY_TRANSFER)
  assert.ok(StandardPermissions.INVENTORY_ADJUST)
})

test('sanitizeLogData strips sensitive credentials from log payloads', () => {
  const payload = {
    user: 'admin@jewelos.internal',
    password: 'SuperSecretPassword123!',
    token: 'jwt.token.here',
    nested: {
      apiKey: 'secret-key',
      companyId: 'comp-1',
    },
  }

  const sanitized = sanitizeLogData(payload) as Record<string, unknown>
  assert.equal(sanitized.password, '[REDACTED]')
  assert.equal(sanitized.token, '[REDACTED]')
  assert.equal((sanitized.nested as Record<string, unknown>).apiKey, '[REDACTED]')
  assert.equal((sanitized.nested as Record<string, unknown>).companyId, 'comp-1')
})

test('SettingsService manages gold rates and tax settings for company scopes', async () => {
  const mockRepo = new SettingsRepository()
  const service = new SettingsService(mockRepo)

  const settings = await service.getSettings('company-test-1')
  assert.equal(settings.companyId, 'company-test-1')
  assert.equal(settings.currency, 'INR')
  assert.ok(settings.goldRates.length > 0)

  const updatedRates = await service.updateGoldRates('company-test-1', [
    { purity: '24K', metal: 'GOLD', ratePerGram: 7300, currency: 'INR', effectiveDate: '2026-10-06' },
  ])
  assert.equal(updatedRates.length, 1)
  assert.equal(updatedRates[0]?.ratePerGram, 7300)

  const reloaded = await service.getSettings('company-test-1')
  assert.equal(reloaded.goldRates[0]?.ratePerGram, 7300)
})

