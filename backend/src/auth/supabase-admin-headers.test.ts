import assert from 'node:assert/strict'
import { test } from 'node:test'
import { isSupportedSupabaseAdminKey, supabaseAdminHeaders } from './supabase-admin-headers'

test('new secret API key format is sent only on the apikey header', () => {
  const marker = ['sb', 'secret', 'placeholder'].join('_')
  assert.equal(isSupportedSupabaseAdminKey(marker), true)
  const headers = supabaseAdminHeaders(marker, true)
  assert.equal(headers.apikey, marker)
  assert.equal('Authorization' in headers, false)
  assert.equal(headers['Content-Type'], 'application/json')
})

test('legacy JWT service key format retains its bearer header', () => {
  const marker = ['header', 'payload', 'signature'].join('.')
  assert.equal(isSupportedSupabaseAdminKey(marker), true)
  const headers = supabaseAdminHeaders(marker)
  assert.equal(headers.apikey, marker)
  assert.equal(headers.Authorization, 'Bearer ' + marker)
})

test('unsupported or empty administrative key values are rejected', () => {
  assert.equal(isSupportedSupabaseAdminKey(''), false)
  assert.equal(isSupportedSupabaseAdminKey('not-an-api-key'), false)
})
