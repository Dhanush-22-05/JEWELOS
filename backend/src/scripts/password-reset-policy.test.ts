import assert from 'node:assert/strict'
import { test } from 'node:test'
import { validateResetPassword } from './password-reset-policy'

test('accepts a matching password within the supported length bounds', () => {
  assert.equal(validateResetPassword('LongPassphrase123', 'LongPassphrase123'), null)
})

test('rejects passwords shorter than 12 characters', () => {
  assert.equal(validateResetPassword('short123', 'short123'), 'Use a password with at least 12 characters.')
})

test('rejects passwords made entirely of whitespace', () => {
  assert.equal(validateResetPassword('            ', '            '), 'Password cannot consist only of whitespace.')
})

test('rejects passwords exceeding bcrypt UTF-8 byte limits', () => {
  const password = 'é'.repeat(37)
  assert.equal(validateResetPassword(password, password), 'Password must be no more than 72 UTF-8 bytes.')
})

test('rejects a confirmation mismatch', () => {
  assert.equal(validateResetPassword('LongPassphrase123', 'LongPassphrase124'), 'The passwords do not match.')
})
