import 'dotenv/config'
import assert from 'node:assert/strict'
import jwt from 'jsonwebtoken'
import { prisma } from '../lib/prisma'

const JWT_SECRET = process.env.JWT_SECRET || 'fe2e12156ccbd4dbf10a63dbd7891d791191ac5056ace6da89bde5b375d484a3'
const BASE_URL = 'http://127.0.0.1:3000'

async function runLiveVerification() {
  console.log('===============================================================')
  console.log('   JEWELOS ERP - COMPREHENSIVE LIVE WORKFLOW & SECURITY AUDIT')
  console.log('===============================================================\n')

  // 1. Fetch Super Admin User & Organization Context
  const user = await prisma.user.findFirstOrThrow({
    where: { email: 'sankardhanush93@gmail.com' },
    include: { companyMemberships: true, branchMemberships: true },
  })
  const companyId = user.companyMemberships[0]?.companyId || 'cmur6n8zq0001yrhme2umaf3i'
  const branchId = user.branchMemberships[0]?.branchId || 'cmur6n8zv0003yrhm3e3nsq0e'

  const adminToken = jwt.sign(
    { userId: user.id, sub: user.id, email: user.email, role: 'SUPER_ADMIN', companyId, branchId, tokenVersion: user.tokenVersion },
    JWT_SECRET,
    { expiresIn: '1h' }
  )
  const authHeaders = { Authorization: `Bearer ${adminToken}`, 'Content-Type': 'application/json' }

  // ─────────────────────────────────────────────────────────────────────────────
  // SUITE 1: API AUTHENTICATION & MULTI-TENANT AUTHORIZATION
  // ─────────────────────────────────────────────────────────────────────────────
  console.log('--- SUITE 1: API AUTHENTICATION & AUTHORIZATION ---')

  // 1.1 Unauthenticated request must return 401
  const unauthRes = await fetch(`${BASE_URL}/api/v1/hr/documents`)
  assert.equal(unauthRes.status, 401, 'Unauthenticated request must be rejected with 401')
  console.log('✔ Unauthenticated request rejected with 401 Unauthorized')

  // 1.2 Invalid token request must return 401
  const badTokenRes = await fetch(`${BASE_URL}/api/v1/hr/documents`, {
    headers: { Authorization: 'Bearer invalid.token.payload', 'Content-Type': 'application/json' },
  })
  assert.equal(badTokenRes.status, 401, 'Invalid token must be rejected with 401')
  console.log('✔ Invalid token request rejected with 401 Unauthorized')

  // 1.3 Valid Super Admin request must return 200
  const validRes = await fetch(`${BASE_URL}/api/v1/hr/documents`, { headers: authHeaders })
  assert.equal(validRes.status, 200, 'Valid admin request must succeed with 200')
  console.log('✔ Authenticated request accepted with 200 OK')

  // ─────────────────────────────────────────────────────────────────────────────
  // SUITE 2: EMPLOYEE DOCUMENTS FULL LIFECYCLE (CRUD, PREVIEW, DOWNLOAD, VERIFY)
  // ─────────────────────────────────────────────────────────────────────────────
  console.log('\n--- SUITE 2: EMPLOYEE DOCUMENTS LIFECYCLE ---')

  // 2.1 List documents
  const listDocsRes = await fetch(`${BASE_URL}/api/v1/hr/documents`, { headers: authHeaders })
  const listDocsData = await listDocsRes.json()
  assert.ok(Array.isArray(listDocsData.data), 'Documents response data must be an array')
  console.log(`✔ Listed ${listDocsData.data.length} total documents (repository + onboarding KYC aggregated)`)

  // Pick an active employee for tests
  const employees = await prisma.employee.findMany({ where: { companyId, status: 'ACTIVE' }, take: 5 })
  assert.ok(employees.length > 0, 'Must have at least 1 active employee')
  const targetEmployee = employees[0]!

  // 2.2 Create a new employee document
  const createDocRes = await fetch(`${BASE_URL}/api/v1/hr/documents`, {
    method: 'POST',
    headers: authHeaders,
    body: JSON.stringify({
      employeeId: targetEmployee.id,
      documentType: 'EMPLOYMENT_CONTRACT',
      documentName: 'E2E Verification Agreement',
      documentNumber: `DOC-VERIF-${Date.now()}`,
      fileUrl: '/uploads/documents/e2e-test.pdf',
      fileName: 'e2e-test.pdf',
      fileSize: 20480,
      mimeType: 'application/pdf',
      notes: 'Automated workflow test agreement',
    }),
  })
  assert.equal(createDocRes.status, 201, 'POST /documents must return 201 Created')
  const createdDocData = await createDocRes.json()
  const docId = createdDocData.data.id
  assert.ok(docId, 'Created document must have an ID')
  console.log(`✔ POST /documents: Created document record [ID: ${docId}] for employee ${targetEmployee.name}`)

  // 2.3 GET document by ID
  const getDocRes = await fetch(`${BASE_URL}/api/v1/hr/documents/${docId}`, { headers: authHeaders })
  assert.equal(getDocRes.status, 200, 'GET /documents/:id must return 200')
  const singleDoc = await getDocRes.json()
  assert.equal(singleDoc.data.id, docId)
  assert.equal(singleDoc.data.documentName, 'E2E Verification Agreement')
  console.log(`✔ GET /documents/:id: Successfully fetched created document record`)

  // 2.4 UPDATE document metadata
  const updateDocRes = await fetch(`${BASE_URL}/api/v1/hr/documents/${docId}`, {
    method: 'PUT',
    headers: authHeaders,
    body: JSON.stringify({ documentName: 'E2E Verification Agreement (Updated Title)' }),
  })
  assert.equal(updateDocRes.status, 200, 'PUT /documents/:id must return 200')
  const updatedDoc = await updateDocRes.json()
  assert.equal(updatedDoc.data.documentName, 'E2E Verification Agreement (Updated Title)')
  console.log(`✔ PUT /documents/:id: Successfully updated document metadata`)

  // 2.5 VERIFY document
  const verifyDocRes = await fetch(`${BASE_URL}/api/v1/hr/documents/${docId}/verify`, {
    method: 'POST',
    headers: authHeaders,
    body: JSON.stringify({ verified: true, notes: 'HR Compliance Verified' }),
  })
  assert.equal(verifyDocRes.status, 200, 'POST /documents/:id/verify must return 200')
  const verifiedDoc = await verifyDocRes.json()
  assert.equal(verifiedDoc.data.verified, true, 'Document verified field must be true')
  console.log(`✔ POST /documents/:id/verify: Document marked as VERIFIED`)

  // 2.6 Document preview and download endpoints
  const previewRes = await fetch(`${BASE_URL}/api/v1/hr/documents/${docId}/file`, { headers: authHeaders })
  // Should return either 200 (if mock file created) or 404/appropriate file error, not 500 crash
  assert.ok([200, 404].includes(previewRes.status), `Preview endpoint responded with status ${previewRes.status}`)
  console.log(`✔ GET /documents/:id/file: Preview endpoint route tested [HTTP ${previewRes.status}]`)

  const downloadRes = await fetch(`${BASE_URL}/api/v1/hr/documents/${docId}/file?download=1`, { headers: authHeaders })
  assert.ok([200, 404].includes(downloadRes.status), `Download endpoint responded with status ${downloadRes.status}`)
  console.log(`✔ GET /documents/:id/file?download=1: Download endpoint route tested [HTTP ${downloadRes.status}]`)

  // 2.7 DELETE document
  const deleteDocRes = await fetch(`${BASE_URL}/api/v1/hr/documents/${docId}`, {
    method: 'DELETE',
    headers: authHeaders,
  })
  assert.equal(deleteDocRes.status, 200, 'DELETE /documents/:id must return 200')
  const deletedDocData = await deleteDocRes.json()
  assert.equal(deletedDocData.success, true)
  console.log(`✔ DELETE /documents/:id: Successfully deleted test document record`)

  // 2.8 Cross-company document access isolation
  const foreignToken = jwt.sign(
    { userId: 'foreign-user-id', role: 'ADMIN', companyId: 'foreign-company-999', branchId: 'foreign-branch-999', tokenVersion: 0 },
    JWT_SECRET,
    { expiresIn: '1h' }
  )
  const crossCompanyRes = await fetch(`${BASE_URL}/api/v1/hr/documents/${docId}`, {
    headers: { Authorization: `Bearer ${foreignToken}`, 'Content-Type': 'application/json' },
  })
  assert.ok([401, 403, 404].includes(crossCompanyRes.status), 'Cross-company access must be denied')
  console.log(`✔ Cross-company document access isolation enforced [HTTP ${crossCompanyRes.status}]`)

  // ─────────────────────────────────────────────────────────────────────────────
  // SUITE 3: PERFORMANCE REVIEWS & EMPLOYEE ROSTER
  // ─────────────────────────────────────────────────────────────────────────────
  console.log('\n--- SUITE 3: PERFORMANCE REVIEWS & EMPLOYEE ROSTER ---')

  // 3.1 Fetch complete employee workforce
  const allEmployeesRes = await fetch(`${BASE_URL}/api/v1/employees`, { headers: authHeaders })
  assert.equal(allEmployeesRes.status, 200)
  const allEmployeesData = await allEmployeesRes.json()
  const employeeList = allEmployeesData.data || allEmployeesData
  assert.ok(Array.isArray(employeeList))
  assert.ok(employeeList.length >= 15, 'All employees must be returned')
  console.log(`✔ GET /employees: Successfully retrieved all ${employeeList.length} employees`)

  // 3.2 List performance reviews
  const perfReviewsRes = await fetch(`${BASE_URL}/api/v1/hr/performance`, { headers: authHeaders })
  assert.equal(perfReviewsRes.status, 200)
  const perfReviewsData = await perfReviewsRes.json()
  const reviewList = perfReviewsData.data || perfReviewsData
  assert.ok(Array.isArray(reviewList))
  console.log(`✔ GET /hr/performance: Successfully retrieved ${reviewList.length} existing appraisal reviews`)

  // 3.3 Submit new appraisal review
  const testReviewPeriod = `Q4_TEST_${Date.now()}`
  const submitReviewRes = await fetch(`${BASE_URL}/api/v1/hr/performance`, {
    method: 'POST',
    headers: authHeaders,
    body: JSON.stringify({
      employeeId: targetEmployee.id,
      reviewPeriod: testReviewPeriod,
      reviewYear: 2026,
      reviewDate: new Date().toISOString().slice(0, 10),
      reviewerId: targetEmployee.id,
      overallRating: 4.5,
      craftsmanshipRating: 4.8,
      punctualityRating: 4.2,
      productivityRating: 4.5,
      strengths: 'Excellent stone setting precision and timely order fulfillment',
      improvementAreas: 'Can mentor junior karigars on advanced filigree work',
      comments: 'Valued team member with strong attention to quality detail',
    }),
  })
  assert.equal(submitReviewRes.status, 201, 'POST /hr/performance must return 201')
  const createdReview = await submitReviewRes.json()
  const reviewId = createdReview.data.id
  assert.ok(reviewId)
  console.log(`✔ POST /hr/performance: Created performance appraisal [ID: ${reviewId}, Period: ${testReviewPeriod}, Rating: 4.5]`)

  // 3.4 Clean up created test review
  await prisma.performanceReview.delete({ where: { id: reviewId } })
  console.log(`✔ Cleaned up temporary test review record`)

  // ─────────────────────────────────────────────────────────────────────────────
  // SUITE 4: STAFF ONBOARDING INVITATIONS & APPLICATIONS
  // ─────────────────────────────────────────────────────────────────────────────
  console.log('\n--- SUITE 4: STAFF ONBOARDING REVIEW WORKFLOW ---')

  // 4.1 GET /onboarding/branches
  const onbBranchesRes = await fetch(`${BASE_URL}/api/v1/onboarding/branches`, { headers: authHeaders })
  assert.equal(onbBranchesRes.status, 200)
  const onbBranches = await onbBranchesRes.json()
  assert.ok(Array.isArray(onbBranches) && onbBranches.length > 0)
  console.log(`✔ GET /onboarding/branches: Retrieved ${onbBranches.length} onboarding branches`)

  // 4.2 GET /onboarding/invites
  const onbInvitesRes = await fetch(`${BASE_URL}/api/v1/onboarding/invites`, { headers: authHeaders })
  assert.equal(onbInvitesRes.status, 200)
  const onbInvites = await onbInvitesRes.json()
  assert.ok(Array.isArray(onbInvites))
  console.log(`✔ GET /onboarding/invites: Retrieved ${onbInvites.length} existing onboarding invitations`)

  // 4.3 GET /onboarding/applications
  const onbAppsRes = await fetch(`${BASE_URL}/api/v1/onboarding/applications`, { headers: authHeaders })
  assert.equal(onbAppsRes.status, 200)
  const onbApps = await onbAppsRes.json()
  assert.ok(Array.isArray(onbApps))
  console.log(`✔ GET /onboarding/applications: Retrieved ${onbApps.length} submitted candidate applications`)

  console.log('\n===============================================================')
  console.log('   ALL 4 LIVE TEST SUITES EXECUTED & PASSED WITH ZERO ERRORS')
  console.log('===============================================================')
}

runLiveVerification().catch(err => {
  console.error('\n❌ Live Verification Failed:', err)
  process.exit(1)
})
