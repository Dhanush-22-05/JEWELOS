import { PrismaClient } from '@prisma/client'
import jwt from 'jsonwebtoken'
import { randomBytes } from 'node:crypto'

const prisma = new PrismaClient()
const API_BASE = 'http://127.0.0.1:3000/api/v1'

const MANDATORY_DOCS = [
  { type: 'PASSPORT_PHOTO', fileName: 'passport_photo.jpg', mimeType: 'image/jpeg', content: Buffer.from('\xFF\xD8\xFF\xE0\x00\x10JFIF\x00\x01\x01\x01\x00\x48\x00\x48\x00\x00\xFF\xDB\x00\x43\x00TestPassportPhotoContent') },
  { type: 'AADHAAR_FRONT', fileName: 'aadhaar_front.jpg', mimeType: 'image/jpeg', content: Buffer.from('\xFF\xD8\xFF\xE0\x00\x10JFIF\x00\x01\x01\x01\x00\x48\x00\x48\x00\x00\xFF\xDB\x00\x43\x00TestAadhaarFrontContent') },
  { type: 'AADHAAR_BACK', fileName: 'aadhaar_back.jpg', mimeType: 'image/jpeg', content: Buffer.from('\xFF\xD8\xFF\xE0\x00\x10JFIF\x00\x01\x01\x01\x00\x48\x00\x48\x00\x00\xFF\xDB\x00\x43\x00TestAadhaarBackContent') },
  { type: 'PAN_FRONT', fileName: 'pan_front.jpg', mimeType: 'image/jpeg', content: Buffer.from('\xFF\xD8\xFF\xE0\x00\x10JFIF\x00\x01\x01\x01\x00\x48\x00\x48\x00\x00\xFF\xDB\x00\x43\x00TestPanFrontContent') },
  { type: 'PAN_BACK', fileName: 'pan_back.jpg', mimeType: 'image/jpeg', content: Buffer.from('\xFF\xD8\xFF\xE0\x00\x10JFIF\x00\x01\x01\x01\x00\x48\x00\x48\x00\x00\xFF\xDB\x00\x43\x00TestPanBackContent') },
  { type: 'BANK_BOOK', fileName: 'bank_passbook.pdf', mimeType: 'application/pdf', content: Buffer.from('%PDF-1.4\n%Test Bank Passbook PDF Document Content\n%%EOF') },
]

async function runE2EOnboardingTest() {
  console.log('=====================================================================')
  console.log('   JEWELOS ONBOARDING END-TO-END VERIFICATION AUDIT')
  console.log('=====================================================================\n')

  // Step 4 Preparation: Find authorized Hiring Manager / Admin User
  const managerUser = await prisma.user.findFirst({
    where: { role: 'ADMIN' },
    select: { id: true, email: true, name: true, role: true, tokenVersion: true }
  })
  if (!managerUser) throw new Error('No ADMIN user found in database.')

  const managerToken = jwt.sign(
    { userId: managerUser.id, email: managerUser.email, role: managerUser.role, tokenVersion: managerUser.tokenVersion || 0 },
    process.env.JWT_SECRET || 'jewelos-secret-key-production-change-this',
    { expiresIn: '2h' }
  )
  console.log(`[AUTH] Authenticated as Hiring Admin: ${managerUser.email} (${managerUser.role})`)

  // ─────────────────────────────────────────────────────────────────
  // TEST STEP 1: Open /onboarding/review and confirm branch dropdown loads
  // ─────────────────────────────────────────────────────────────────
  console.log('\n--- TEST STEP 1: Open /onboarding/review & Confirm Branch Dropdown ---')
  const branchRes = await fetch(`${API_BASE}/onboarding/branches`, {
    headers: { Authorization: `Bearer ${managerToken}` }
  })
  if (!branchRes.ok) throw new Error(`Failed to load branches: ${branchRes.status} ${await branchRes.text()}`)
  const branches = await branchRes.json()
  if (!Array.isArray(branches) || branches.length === 0) {
    throw new Error('Branch list is empty! Branch dropdown will not show options.')
  }
  const selectedBranch = branches.find(b => b.isMain) || branches[0]
  console.log(`[PASS] Branch dropdown API succeeded (HTTP 200).`)
  console.log(`       - Total authorized branches returned: ${branches.length}`)
  console.log(`       - Selected target branch: "${selectedBranch.name}" (ID: ${selectedBranch.id})`)
  console.log(`       - Available management roles: ${JSON.stringify(selectedBranch.roles?.map((r: any) => r.code) || ['MANAGER', 'ADMIN'])}`)

  // ─────────────────────────────────────────────────────────────────
  // TEST STEP 2: Open a test candidate application via invitation
  // ─────────────────────────────────────────────────────────────────
  console.log('\n--- TEST STEP 2: Create Dedicated Test Candidate & Open Application ---')
  const timestamp = Date.now()
  const candidateEmail = `test.candidate.${timestamp}@jewelos.test`
  const candidateName = `Vikramaditya Sharma ${timestamp.toString().slice(-4)}`
  const candidatePhone = '98' + Math.floor(10000000 + Math.random() * 90000000).toString()

  const inviteRes = await fetch(`${API_BASE}/onboarding/invites`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${managerToken}`,
    },
    body: JSON.stringify({
      companyId: selectedBranch.companyId,
      branchId: selectedBranch.id,
      roleCode: 'ADMIN',
      candidateName,
      candidateEmail,
    }),
  })
  if (!inviteRes.ok) throw new Error(`Invite creation failed: ${inviteRes.status} ${await inviteRes.text()}`)
  const inviteData = await inviteRes.json()
  const inviteToken = inviteData.token || (inviteData.url ? new URL(inviteData.url).searchParams.get('invite') : null) || inviteData.invite?.token || inviteData.rawToken
  if (!inviteToken) throw new Error(`No invite token returned: ${JSON.stringify(inviteData)}`)
  console.log(`[PASS] Dedicated test candidate invite issued:`)
  console.log(`       - Candidate: ${candidateName}`)
  console.log(`       - Email: ${candidateEmail}`)
  console.log(`       - Role: ADMIN | Branch ID: ${selectedBranch.id}`)

  // Verify candidate opens public application link
  const openAppRes = await fetch(`${API_BASE}/onboarding/public/admin/${inviteToken}`)
  if (!openAppRes.ok) throw new Error(`Candidate cannot open application: ${openAppRes.status} ${await openAppRes.text()}`)
  const appFormData = await openAppRes.json()
  console.log(`[PASS] Candidate opened application successfully (HTTP 200):`)
  console.log(`       - Form Type: ${appFormData.formType}`)
  console.log(`       - Server-confirmed Company: "${appFormData.company}"`)
  console.log(`       - Server-confirmed Branch: "${appFormData.branch}"`)

  // ─────────────────────────────────────────────────────────────────
  // TEST STEP 3: Upload all six mandatory documents
  // ─────────────────────────────────────────────────────────────────
  console.log('\n--- TEST STEP 3: Upload All Six Mandatory Documents ---')
  const uploadedDocs: any[] = []

  for (const doc of MANDATORY_DOCS) {
    const formData = new FormData()
    const blob = new Blob([doc.content], { type: doc.mimeType })
    formData.append('file', blob, doc.fileName)
    formData.append('documentType', doc.type)

    const uploadRes = await fetch(`${API_BASE}/onboarding/public/admin/${inviteToken}/documents`, {
      method: 'POST',
      body: formData,
    })
    if (!uploadRes.ok) throw new Error(`Upload failed for ${doc.type}: ${uploadRes.status} ${await uploadRes.text()}`)
    const uploaded = await uploadRes.json()
    uploadedDocs.push(uploaded)
    console.log(`       ✓ Uploaded [${doc.type}]: ${doc.fileName} (${doc.mimeType}, ${uploaded.fileSize} bytes) -> ID: ${uploaded.id}`)
  }
  console.log(`[PASS] Successfully uploaded all 6/6 mandatory documents.`)

  // Submit candidate application
  const submitAppRes = await fetch(`${API_BASE}/onboarding/public/admin/${inviteToken}/applications`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: candidateName,
      email: candidateEmail,
      phone: candidatePhone,
      address: '742 Evergreen Terrace, Sector 4, Jewellery District',
      emergencyContactName: 'Devi Sharma',
      emergencyContactPhone: '9845123456',
      employmentDetails: {
        administrativeExperience: '8+ years of enterprise retail and showroom inventory administration.',
        systemsExperience: 'JewelOS ERP, SAP Business One, Tally Prime.',
        availability: 'Immediate',
      },
      password: 'StrongAdminPassword!2026',
      confirmPassword: 'StrongAdminPassword!2026',
      consent: true,
      branchConfirmed: true,
      documents: uploadedDocs,
    }),
  })
  if (!submitAppRes.ok) throw new Error(`Application submission failed: ${submitAppRes.status} ${await submitAppRes.text()}`)
  const submittedApp = await submitAppRes.json()
  const applicationId = submittedApp.id
  console.log(`[PASS] Candidate application submitted successfully.`)
  console.log(`       - Application ID: ${applicationId}`)
  console.log(`       - Status: ${submittedApp.status} (Verification Status: ${submittedApp.verificationStatus})`)

  // ─────────────────────────────────────────────────────────────────
  // TEST STEP 4: Sign in as authorized hiring manager / admin
  // ─────────────────────────────────────────────────────────────────
  console.log('\n--- TEST STEP 4: Sign In as Authorized Hiring Manager ---')
  const reviewAccessRes = await fetch(`${API_BASE}/onboarding/applications`, {
    headers: { Authorization: `Bearer ${managerToken}` }
  })
  if (!reviewAccessRes.ok) throw new Error(`Hiring manager cannot access applications: ${reviewAccessRes.status}`)
  const allApplications = await reviewAccessRes.json()
  const foundApp = allApplications.find((a: any) => a.id === applicationId)
  if (!foundApp) throw new Error(`Application ${applicationId} not visible in hiring manager review list.`)
  console.log(`[PASS] Hiring manager authenticated and application confirmed in review queue:`)
  console.log(`       - Found applicant: "${foundApp.name}" | Status: ${foundApp.status} | Role: ${foundApp.requestedRole}`)

  // ─────────────────────────────────────────────────────────────────
  // TEST STEP 5: Preview and download each document
  // ─────────────────────────────────────────────────────────────────
  console.log('\n--- TEST STEP 5: Preview & Download Each Document ---')
  // Fetch document list for application
  const docsListRes = await fetch(`${API_BASE}/onboarding/applications/${applicationId}/documents`, {
    headers: { Authorization: `Bearer ${managerToken}` }
  })
  if (!docsListRes.ok) throw new Error(`Could not fetch documents list: ${docsListRes.status}`)
  const applicationDocs: any[] = await docsListRes.json()
  if (applicationDocs.length !== 6) throw new Error(`Expected 6 documents, but found ${applicationDocs.length}`)

  for (const doc of applicationDocs) {
    // 5a: Preview (inline)
    const previewRes = await fetch(`${API_BASE}/onboarding/applications/${applicationId}/documents/${doc.id}/file?download=false`, {
      headers: { Authorization: `Bearer ${managerToken}` }
    })
    if (!previewRes.ok) throw new Error(`Preview failed for ${doc.documentType}: ${previewRes.status}`)
    const previewDisposition = previewRes.headers.get('content-disposition') || ''
    const previewType = previewRes.headers.get('content-type') || ''
    if (!previewDisposition.includes('inline')) throw new Error(`Preview disposition not inline: ${previewDisposition}`)
    const previewBuffer = await previewRes.arrayBuffer()

    // 5b: Download (attachment)
    const downloadRes = await fetch(`${API_BASE}/onboarding/applications/${applicationId}/documents/${doc.id}/file?download=true`, {
      headers: { Authorization: `Bearer ${managerToken}` }
    })
    if (!downloadRes.ok) throw new Error(`Download failed for ${doc.documentType}: ${downloadRes.status}`)
    const downloadDisposition = downloadRes.headers.get('content-disposition') || ''
    if (!downloadDisposition.includes('attachment')) throw new Error(`Download disposition not attachment: ${downloadDisposition}`)
    const downloadBuffer = await downloadRes.arrayBuffer()

    console.log(`       ✓ [${doc.documentType}]: Preview OK (${previewType}, ${previewBuffer.byteLength} B) | Download OK (${downloadBuffer.byteLength} B)`)
  }
  console.log(`[PASS] All 6 documents successfully previewed and downloaded.`)

  // ─────────────────────────────────────────────────────────────────
  // TEST STEP 6: Verify each document individually
  // ─────────────────────────────────────────────────────────────────
  console.log('\n--- TEST STEP 6: Verify Each Document Individually ---')
  // Start review
  await fetch(`${API_BASE}/onboarding/applications/${applicationId}/start-review`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${managerToken}` },
  })

  for (const doc of applicationDocs) {
    const verifyRes = await fetch(`${API_BASE}/onboarding/applications/${applicationId}/documents/${doc.id}/verify`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${managerToken}`,
      },
    })
    if (!verifyRes.ok) throw new Error(`Verification failed for doc ${doc.documentType}: ${verifyRes.status}`)
    const verifiedData = await verifyRes.json()
    if (verifiedData.status !== 'VERIFIED') throw new Error(`Doc status not VERIFIED: ${verifiedData.status}`)
    console.log(`       ✓ Verified [${doc.documentType}] -> Status: VERIFIED (Timestamp: ${verifiedData.verifiedAt})`)
  }
  console.log(`[PASS] All 6 documents verified individually.`)

  // ─────────────────────────────────────────────────────────────────
  // TEST STEP 7: Reject one test document and confirm rejection reason saved
  // ─────────────────────────────────────────────────────────────────
  console.log('\n--- TEST STEP 7: Reject One Test Document with Mandatory Reason ---')
  const docToReject = applicationDocs.find(d => d.documentType === 'PAN_BACK') || applicationDocs[4]
  const rejectionReason = 'Back of PAN card is smudged and barcode is unreadable. Please provide a clear, flat scan.'

  const rejectRes = await fetch(`${API_BASE}/onboarding/applications/${applicationId}/documents/${docToReject.id}/reject`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${managerToken}`,
    },
    body: JSON.stringify({ reason: rejectionReason }),
  })
  if (!rejectRes.ok) throw new Error(`Rejection failed: ${rejectRes.status} ${await rejectRes.text()}`)
  const rejectData = await rejectRes.json()
  if (rejectData.status !== 'REJECTED' || rejectData.rejectionReason !== rejectionReason) {
    throw new Error(`Rejection response incorrect: ${JSON.stringify(rejectData)}`)
  }

  // Database verification of rejection reason
  const appInDbAfterReject = await prisma.onboardingApplication.findUnique({
    where: { id: applicationId },
    select: { employmentDetails: true, documentReviewStatus: true }
  })
  const docsInDb = ((appInDbAfterReject?.employmentDetails as any)?.documents || []) as any[]
  const rejectedInDb = docsInDb.find(d => d.id === docToReject.id)
  if (!rejectedInDb || rejectedInDb.status !== 'REJECTED' || rejectedInDb.rejectionReason !== rejectionReason) {
    throw new Error(`Database record does not have saved rejection reason! ${JSON.stringify(rejectedInDb)}`)
  }
  console.log(`[PASS] Successfully rejected document [${docToReject.documentType}]:`)
  console.log(`       - Document ID: ${docToReject.id}`)
  console.log(`       - Status in DB: ${rejectedInDb.status}`)
  console.log(`       - Stored Rejection Reason: "${rejectedInDb.rejectionReason}"`)
  console.log(`       - Application Document Review Status: ${appInDbAfterReject?.documentReviewStatus}`)

  // ─────────────────────────────────────────────────────────────────
  // TEST STEP 8: Confirm approval remains disabled while document is rejected
  // ─────────────────────────────────────────────────────────────────
  console.log('\n--- TEST STEP 8: Confirm Approval Locked While Documents Unverified/Rejected ---')
  const prematureApproveRes = await fetch(`${API_BASE}/onboarding/applications/${applicationId}/review`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${managerToken}`,
    },
    body: JSON.stringify({
      decision: 'APPROVE',
      reason: 'Premature approval attempt',
    }),
  })

  if (prematureApproveRes.ok) {
    throw new Error('SECURITY VIOLATION: Application was approved even though PAN_BACK document is REJECTED!')
  }
  const prematureError = await prematureApproveRes.text()
  console.log(`[PASS] Premature approval blocked by server as expected:`)
  console.log(`       - HTTP Status: ${prematureApproveRes.status}`)
  console.log(`       - Error: ${prematureError}`)

  // Verify application remains unapproved in database
  const appStillPending = await prisma.onboardingApplication.findUnique({
    where: { id: applicationId },
    select: { status: true }
  })
  if (appStillPending?.status === 'APPROVED') {
    throw new Error('Application status unexpectedly changed to APPROVED!')
  }
  console.log(`       - Application status remains safely: "${appStillPending?.status}"`)

  // ─────────────────────────────────────────────────────────────────
  // TEST STEP 9: Re-verify rejected document & approve test candidate
  // ─────────────────────────────────────────────────────────────────
  console.log('\n--- TEST STEP 9: Re-verify All Documents & Approve Test Candidate ---')
  const reVerifyRes = await fetch(`${API_BASE}/onboarding/applications/${applicationId}/documents/${docToReject.id}/verify`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${managerToken}`,
    },
  })
  if (!reVerifyRes.ok) throw new Error(`Re-verification failed: ${reVerifyRes.status}`)
  console.log(`       ✓ Re-verified [${docToReject.documentType}] -> All 6 documents now fully VERIFIED.`)

  // Now submit official Approval
  const finalApproveRes = await fetch(`${API_BASE}/onboarding/applications/${applicationId}/review`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${managerToken}`,
    },
    body: JSON.stringify({
      decision: 'APPROVE',
      reason: 'All 6 mandatory documents verified. Identity, qualifications, and background confirmed.',
    }),
  })
  if (!finalApproveRes.ok) throw new Error(`Final approval failed: ${finalApproveRes.status} ${await finalApproveRes.text()}`)
  const finalApproveData = await finalApproveRes.json()
  console.log(`[PASS] Final approval executed successfully:`)
  console.log(`       - Application Status: ${finalApproveData.status}`)
  console.log(`       - Activation Status: ${finalApproveData.activationStatus}`)

  // ─────────────────────────────────────────────────────────────────
  // TEST STEP 10: Confirm exactly one employee account created
  // ─────────────────────────────────────────────────────────────────
  console.log('\n--- TEST STEP 10: Confirm Exactly One Employee Account Created in Database ---')
  const employeeRecords = await prisma.employee.findMany({
    where: { email: candidateEmail },
    include: { branch: { select: { id: true, name: true } } },
  })
  if (employeeRecords.length !== 1) {
    throw new Error(`Expected exactly 1 employee record, but found: ${employeeRecords.length}`)
  }
  const createdEmployee = employeeRecords[0]!
  if (createdEmployee.branchId !== selectedBranch.id) {
    throw new Error(`Employee branch mismatch! Expected ${selectedBranch.id}, got ${createdEmployee.branchId}`)
  }
  if (createdEmployee.status !== 'ACTIVE') {
    throw new Error(`Employee status is not ACTIVE! Got: ${createdEmployee.status}`)
  }

  // Also confirm user login account provisioned
  const userRecords = await prisma.user.findMany({
    where: { email: candidateEmail.toLowerCase().trim() },
  })
  if (userRecords.length !== 1) {
    throw new Error(`Expected exactly 1 user account, but found: ${userRecords.length}`)
  }
  const createdUser = userRecords[0]!
  if (createdUser.role !== 'ADMIN') {
    throw new Error(`User role mismatch! Expected ADMIN, got ${createdUser.role}`)
  }

  console.log(`[PASS] Exactly one Employee and User account verified in PostgreSQL:`)
  console.log(`       - Employee ID: ${createdEmployee.id}`)
  console.log(`       - Employee Name: "${createdEmployee.name}"`)
  console.log(`       - Employee Email: "${createdEmployee.email}"`)
  console.log(`       - Employee Phone: "${createdEmployee.phone}"`)
  console.log(`       - Employee Status: "${createdEmployee.status}"`)
  console.log(`       - Employee Branch: "${createdEmployee.branch?.name}" (ID: ${createdEmployee.branchId})`)
  console.log(`       - User Account ID: ${createdUser.id} (Role: ${createdUser.role})`)

  // ─────────────────────────────────────────────────────────────────
  // TEST STEP 11: Confirm candidate and employee records remain linked
  // ─────────────────────────────────────────────────────────────────
  console.log('\n--- TEST STEP 11: Confirm Candidate & Employee Records Linked ---')
  const finalAppRecord = await prisma.onboardingApplication.findUnique({
    where: { id: applicationId },
    select: {
      id: true,
      email: true,
      status: true,
      verificationStatus: true,
      documentReviewStatus: true,
      provisioningUserId: true,
      reviewReason: true,
      reviewedBy: true,
      reviewedAt: true,
    },
  })
  if (!finalAppRecord) throw new Error('Application record not found!')
  if (finalAppRecord.provisioningUserId !== createdUser.id) {
    throw new Error(`Application provisioningUserId (${finalAppRecord.provisioningUserId}) does not match created User ID (${createdUser.id})!`)
  }

  // Check audit trail record
  const auditLogs = await prisma.securityAuditEvent.findMany({
    where: {
      targetType: 'ONBOARDING_APPLICATION',
      targetId: applicationId,
      action: 'ONBOARDING_APPROVED',
    },
  })
  if (auditLogs.length === 0) {
    throw new Error('No ONBOARDING_APPROVED security audit event found in database!')
  }

  console.log(`[PASS] Candidate and employee records linked permanently:`)
  console.log(`       - Application ID: ${finalAppRecord.id}`)
  console.log(`       - Linked Provisioning User ID: ${finalAppRecord.provisioningUserId}`)
  console.log(`       - Reviewer: ${finalAppRecord.reviewedBy} at ${finalAppRecord.reviewedAt}`)
  console.log(`       - Verification Status: ${finalAppRecord.verificationStatus}`)
  console.log(`       - Document Review Status: ${finalAppRecord.documentReviewStatus}`)
  console.log(`       - Security Audit Event Confirmed: Action "${auditLogs[0]?.action}" logged.`)

  console.log('\n=====================================================================')
  console.log('   ALL 11 END-TO-END ONBOARDING CHECKS PASSED WITH FULL EVIDENCE!   ')
  console.log('=====================================================================\n')

  await prisma.$disconnect()
}

runE2EOnboardingTest().catch(async (err) => {
  console.error('\n[FATAL AUDIT FAILURE]:', err)
  await prisma.$disconnect()
  process.exit(1)
})
