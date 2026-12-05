import assert from 'node:assert/strict'
import { test } from 'node:test'
import { isTokenVersionCurrent } from './token-version'

test('accepts tokens issued before token versions when the account is unchanged', () => {
  assert.equal(isTokenVersionCurrent(undefined, 0), true)
})

test('accepts a token with the current account version', () => {
  assert.equal(isTokenVersionCurrent(2, 2), true)
})

test('rejects a token after the account token version is incremented', () => {
  assert.equal(isTokenVersionCurrent(0, 1), false)
})

test('rejects malformed token version claims', () => {
  assert.equal(isTokenVersionCurrent('1', 1), false)
  assert.equal(isTokenVersionCurrent(-1, 0), false)
  assert.equal(isTokenVersionCurrent(1.5, 1), false)
})
