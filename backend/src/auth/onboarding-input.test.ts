import assert from 'node:assert/strict'
import { test } from 'node:test'
import { applicantFields } from './onboarding-input'

test('application input ignores candidate-supplied role, company, and branch fields', () => {
  const result = applicantFields({
    name: 'A Candidate', email: 'Applicant@Example.com', phone: '+91 99999 11111',
    role: 'OWNER', requestedRole: 'ADMIN', companyId: 'other-company', branchId: 'other-branch',
    employmentDetails: { experience: 'None', skills: 'Sales', availability: 'Next month', role: 'ADMIN' },
  }, 'employee')
  assert.ok(result)
  assert.equal(result.email, 'applicant@example.com')
  assert.deepEqual(result.employmentDetails, { experience: 'None', skills: 'Sales', availability: 'Next month' })
  assert.equal('role' in result, false)
  assert.equal('requestedRole' in result, false)
  assert.equal('companyId' in result, false)
  assert.equal('branchId' in result, false)
})

test('each form requires only its own bounded employment fields', () => {
  const base = { name: 'A Candidate', email: 'applicant@example.com', phone: '99999999', employmentDetails: {} }
  assert.equal(applicantFields({ ...base, employmentDetails: { experience: 'None', skills: 'Sales', availability: 'Soon' } }, 'employee')?.employmentDetails.skills, 'Sales')
  assert.equal(applicantFields({ ...base, employmentDetails: { securityExperience: 'None', shiftPreference: 'Night', availability: 'Soon' } }, 'watchman')?.employmentDetails.shiftPreference, 'Night')
  assert.equal(applicantFields({ ...base, employmentDetails: { managementExperience: 'None', teamSize: '5', availability: 'Soon' } }, 'manager')?.employmentDetails.teamSize, '5')
  assert.equal(applicantFields({ ...base, employmentDetails: { administrativeExperience: 'None', systemsExperience: 'ERP', availability: 'Soon' } }, 'admin')?.employmentDetails.systemsExperience, 'ERP')
  assert.equal(applicantFields({ ...base, employmentDetails: { experience: 'x'.repeat(501), skills: 'Sales', availability: 'Soon' } }, 'employee'), null)
})

test('malformed emails and phone values are rejected', () => {
  const valid = { name: 'A Candidate', email: 'applicant@example.com', phone: '99999999', employmentDetails: { experience: 'None', skills: 'Sales', availability: 'Soon' } }
  assert.equal(applicantFields({ ...valid, email: 'not-an-email' }, 'employee'), null)
  assert.equal(applicantFields({ ...valid, phone: '<script>' }, 'employee'), null)
})
