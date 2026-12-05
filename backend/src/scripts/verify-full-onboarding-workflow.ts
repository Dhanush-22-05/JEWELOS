import 'dotenv/config'
import { loadAndValidateEnv } from '../lib/env'
loadAndValidateEnv()

import http from 'http'
import jwt from 'jsonwebtoken'
import assert from 'node:assert/strict'
import bcrypt from 'bcryptjs'
import { app } from '../app'
import { prisma } from '../lib/prisma'
import { MANDATORY_ONBOARDING_DOCUMENTS } from '../routes/onboarding.routes'

async function run() {
  console.log('=================================================================')
  console.log('  JewelOS Staff Onboarding & Verification Complete E2E Suite')
  console.log('=================================================================\n')

  // 1. Boot internal HTTP server on an available dynamic port
  const server = http.createServer(app)
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()))
  const address = server.address() as { port: number }
  const baseUrl = `http://127.0.0.1:${address.port}`
  console.log(`[INFO] Test server listening on ${baseUrl}`)

  let companyId: string = ''
  let branchId: string = ''
  let adminUser: any
  let createdTestCompany = false
  let createdTestBranch = false
  let testAppId: string | null = null
  let testInviteId: string | null = null
  let testCandidateUserId: string | null = null

  try {
    // 2. Find authorized admin user & active branch
    let membership = await prisma.userCompanyMembership.findFirst({
      where: {
        role: { code: { in: ['ADMIN', 'OWNER'] } },
        company: { status: 'ACTIVE' },
      },
      include: { user: true, company: true, role: true },
    })

    if (membership) {
      adminUser = membership.user
      companyId = membership.companyId
    } else {
      const bMembership = await prisma.userBranchMembership.findFirst({
        where: {
          role: { code: { in: ['ADMIN', 'MANAGER'] } },
          company: { status: 'ACTIVE' },
          branch: { status: 'ACTIVE' },
        },
        include: { user: true, company: true, role: true },
      })
      if (bMembership) {
        adminUser = bMembership.user
        companyId = bMembership.companyId
      } else {
        const company = await prisma.company.findFirst({ where: { status: 'ACTIVE' } })
        if (!company) throw new Error('No active company found.')
        companyId = company.id
        let adminRole = await prisma.role.findFirst({ where: { companyId, code: 'ADMIN' } })
        if (!adminRole) {
          adminRole = await prisma.role.create({
            data: { companyId, code: 'ADMIN', name: 'Branch Admin' },
          })
        }
        adminUser = await prisma.user.create({
          data: {
            name: 'Onboarding Test Admin',
            email: `onboarding_admin_${Date.now()}@test.internal`,
            password: 'dummyhashpassword',
            role: 'ADMIN',
            companyMemberships: {
              create: { companyId, roleId: adminRole.id },
            },
          },
        })
      }
    }

    const branch = await prisma.branch.findFirst({
      where: { companyId, status: 'ACTIVE' },
      select: { id: true, name: true, company: { select: { id: true, name: true } } },
    })
    if (!branch) throw new Error('No active branch found for company.')
    branchId = branch.id

    // Ensure MANAGER role exists in this company
    let managerRole = await prisma.role.findFirst({ where: { companyId, code: 'MANAGER' } })
    if (!managerRole) {
      managerRole = await prisma.role.create({
        data: { companyId, code: 'MANAGER', name: 'Branch Manager' },
      })
    }

    console.log(`[SETUP] Company: "${branch.company.name}" (${companyId})`)
    console.log(`[SETUP] Branch: "${branch.name}" (${branchId})`)
    console.log(`[SETUP] Reviewer: "${adminUser.name}" (${adminUser.email})`)

    const jwtSecret = process.env.JWT_SECRET || 'dev_jwt_secret_jewelos_erp_secure_2026'
    const adminToken = jwt.sign(
      {
        userId: adminUser.id,
        role: adminUser.role,
        tokenVersion: adminUser.tokenVersion || 1,
        grants: [{ companyId, roleCode: 'ADMIN' }],
      },
      jwtSecret,
      { expiresIn: '1h' }
    )
    const adminHeaders = {
      Authorization: `Bearer ${adminToken}`,
      'Content-Type': 'application/json',
    }

    // =========================================================================
    // STEP 1: Admin sends candidate invitation
    // =========================================================================
    console.log('\n[STEP 1] Administrator creates candidate invitation...')
    const candidateEmail = `candidate.${Date.now()}@jewelos-test.com`
    const candidateName = 'Anjali Menon'
    const candidatePhone = '+919876543210'

    const inviteRes = await fetch(`${baseUrl}/api/v1/onboarding/invites`, {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({
        companyId,
        branchId,
        roleCode: 'MANAGER',
        candidateName,
        candidateEmail,
      }),
    })

    const inviteData = await inviteRes.json()
    assert.equal(inviteRes.status, 201, `Failed to create invite: ${JSON.stringify(inviteData)}`)
    assert.ok(inviteData.url, 'Must return invitation url')
    assert.ok(inviteData.id, 'Must return invite record id')
    testInviteId = inviteData.id
    const parsedUrl = new URL(inviteData.url)
    const rawToken = parsedUrl.searchParams.get('invite')
    assert.ok(rawToken, 'Must extract raw token from registrationUrl query param')
    console.log(`✔ Invitation created successfully (Invite ID: ${testInviteId}, Token: ${rawToken.slice(0, 10)}...)`)

    // =========================================================================
    // STEP 2: Candidate inspects invitation link (public endpoint)
    // =========================================================================
    console.log('\n[STEP 2] Candidate loads invitation link...')
    const publicRes = await fetch(`${baseUrl}/api/v1/onboarding/public/manager/${rawToken}`)
    const publicData = await publicRes.json()
    assert.equal(publicRes.status, 200, `Public invite read failed: ${JSON.stringify(publicData)}`)
    assert.equal(publicData.role?.code, 'MANAGER')
    assert.equal(publicData.candidateEmail, candidateEmail)
    console.log(`✔ Candidate verified: Role=${publicData.role?.name}, Branch=${publicData.branch}, Company=${publicData.company}`)

    // =========================================================================
    // STEP 3: Candidate uploads all 6 mandatory documents
    // =========================================================================
    console.log('\n[STEP 3] Candidate uploads all 6 mandatory documents...')
    const uploadedDocs: any[] = []

    for (const docType of MANDATORY_ONBOARDING_DOCUMENTS) {
      const boundary = '----WebKitFormBoundaryTest' + Math.random().toString(36).substring(2)
      const fakeFileContent = `DUMMY_BINARY_DATA_FOR_${docType}_${Date.now()}`
      const filename = `${docType.toLowerCase()}.pdf`

      const bodyBuffer = Buffer.concat([
        Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="documentType"\r\n\r\n${docType}\r\n`),
        Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${filename}"\r\nContent-Type: application/pdf\r\n\r\n`),
        Buffer.from(fakeFileContent),
        Buffer.from(`\r\n--${boundary}--\r\n`),
      ])

      const uploadRes: any = await fetch(`${baseUrl}/api/v1/onboarding/public/manager/${rawToken}/documents`, {
        method: 'POST',
        headers: {
          'Content-Type': `multipart/form-data; boundary=${boundary}`,
        },
        body: bodyBuffer,
      })

      const uploadData: any = await uploadRes.json()
      assert.equal(uploadRes.status, 201, `Failed to upload ${docType}: ${JSON.stringify(uploadData)}`)
      assert.equal(uploadData.documentType, docType)
      assert.ok(uploadData.id, 'Upload must return document id')
      assert.ok(uploadData.fileName, 'Upload must return file name')
      uploadedDocs.push(uploadData)
      console.log(`  - Uploaded ${docType}: id=${uploadData.id}, file=${uploadData.fileName}`)
    }
    assert.equal(uploadedDocs.length, 6, 'Must have uploaded 6 documents')
    console.log('✔ All 6 mandatory documents successfully uploaded!')

    // =========================================================================
    // STEP 4: Candidate sets password and submits application
    // =========================================================================
    console.log('\n[STEP 4] Candidate sets password and submits application...')
    const candidatePassword = 'SecurePassword2026!#'

    const submitRes = await fetch(`${baseUrl}/api/v1/onboarding/public/manager/${rawToken}/applications`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: candidateName,
        email: candidateEmail,
        phone: candidatePhone,
        password: candidatePassword,
        confirmPassword: candidatePassword,
        consent: true,
        branchConfirmed: true,
        address: '100 Jewels Road, MG Road, Kochi, Kerala - 682001',
        employmentDetails: {
          managementExperience: '8 years in jewellery retail & inventory management',
          teamSize: '25',
          availability: 'Immediate',
        },
        documents: uploadedDocs,
      }),
    })

    const submitData = await submitRes.json()
    assert.equal(submitRes.status, 201, `Candidate submission failed: ${JSON.stringify(submitData)}`)
    assert.ok(submitData.id, 'Submission must return application id')
    assert.equal(submitData.status, 'PENDING')
    assert.equal(submitData.verificationStatus, 'PENDING_MANUAL_VERIFICATION')
    testAppId = submitData.id
    console.log(`✔ Application submitted successfully (App ID: ${testAppId})`)

    // Verify invite token is now ACCEPTED and cannot be reused
    const doubleSubmitRes = await fetch(`${baseUrl}/api/v1/onboarding/public/manager/${rawToken}`)
    assert.equal(doubleSubmitRes.status, 410, 'Re-using claimed invite must return HTTP 410 Gone')
    console.log('✔ Verified invitation token is marked USED/ACCEPTED and single-use enforced.')

    // =========================================================================
    // STEP 5: Administrator fetches submitted applications list
    // =========================================================================
    console.log('\n[STEP 5] Administrator checks Submitted Applications list...')
    const listRes = await fetch(`${baseUrl}/api/v1/onboarding/applications`, {
      headers: adminHeaders,
    })
    const listData = await listRes.json()
    assert.equal(listRes.status, 200, 'Applications list must return 200')
    const appFound = listData.find((a: any) => a.id === testAppId)
    assert.ok(appFound, 'Submitted application must be present in applications list')
    assert.equal(appFound.name, candidateName)
    assert.equal(appFound.documentCount, 6)
    assert.equal(appFound.verifiedDocumentCount, 0)
    assert.equal(appFound.mandatoryTotal, 6)
    assert.equal(appFound.status, 'PENDING')
    console.log(`✔ Application found in list with 6/6 documents uploaded (0/6 verified).`)

    // =========================================================================
    // STEP 6: Reviewer starts application review
    // =========================================================================
    console.log('\n[STEP 6] Reviewer starts review...')
    const startReviewRes = await fetch(`${baseUrl}/api/v1/onboarding/applications/${testAppId}/start-review`, {
      method: 'POST',
      headers: adminHeaders,
    })
    const startReviewData = await startReviewRes.json()
    assert.equal(startReviewRes.status, 200, `Start review failed: ${JSON.stringify(startReviewData)}`)
    assert.equal(startReviewData.status, 'UNDER_REVIEW')
    console.log('✔ Status transitioned: PENDING -> UNDER_REVIEW')

    // =========================================================================
    // STEP 7: Premature approval lock test (must fail with 400 when docs unverified)
    // =========================================================================
    console.log('\n[STEP 7] Attempting premature approval with unverified documents...')
    const prematureRes = await fetch(`${baseUrl}/api/v1/onboarding/applications/${testAppId}/review`, {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({
        decision: 'APPROVE',
        approvedRole: 'MANAGER',
        reason: 'Attempt early approve',
      }),
    })
    const prematureData = await prematureRes.json()
    assert.equal(prematureRes.status, 400, 'Premature approval must fail with 400')
    assert.equal(prematureData.code, 'MANDATORY_DOCUMENTS_UNVERIFIED')
    console.log(`✔ Premature approval correctly rejected: "${prematureData.message}"`)

    // =========================================================================
    // STEP 8: Reviewer previews and downloads a document file
    // =========================================================================
    console.log('\n[STEP 8] Reviewer previews / streams uploaded document file...')
    const firstDoc = uploadedDocs[0]
    const fileRes = await fetch(`${baseUrl}/api/v1/onboarding/applications/${testAppId}/documents/${firstDoc.id}/file`, {
      headers: adminHeaders,
    })
    assert.equal(fileRes.status, 200, 'Document streaming must return 200')
    const fileBytes = await fileRes.arrayBuffer()
    assert.ok(fileBytes.byteLength > 0, 'Document must stream non-empty binary bytes')
    console.log(`✔ Document ${firstDoc.documentType} streamed successfully (${fileBytes.byteLength} bytes)`)

    // =========================================================================
    // STEP 9: Reviewer tests document rejection workflow
    // =========================================================================
    console.log('\n[STEP 9] Reviewer tests document rejection with reason...')
    const rejectDocRes = await fetch(`${baseUrl}/api/v1/onboarding/applications/${testAppId}/documents/${firstDoc.id}/reject`, {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({
        reason: 'The document image is unclear and blurry. Please re-upload.',
      }),
    })
    const rejectDocData = await rejectDocRes.json()
    assert.equal(rejectDocRes.status, 200, 'Document reject must return 200')
    assert.equal(rejectDocData.status, 'REJECTED')
    assert.equal(rejectDocData.rejectionReason, 'The document image is unclear and blurry. Please re-upload.')
    console.log(`✔ Document marked REJECTED with reason recorded in database.`)

    // =========================================================================
    // STEP 10: Reviewer verifies all 6 mandatory documents
    // =========================================================================
    console.log('\n[STEP 10] Reviewer verifies all 6 documents...')
    for (const doc of uploadedDocs) {
      const verifyDocRes = await fetch(`${baseUrl}/api/v1/onboarding/applications/${testAppId}/documents/${doc.id}/verify`, {
        method: 'POST',
        headers: adminHeaders,
      })
      const verifyDocData = await verifyDocRes.json()
      assert.equal(verifyDocRes.status, 200, `Failed to verify doc ${doc.documentType}: ${JSON.stringify(verifyDocData)}`)
      assert.equal(verifyDocData.status, 'VERIFIED')
      console.log(`  ✔ Verified: ${doc.documentType}`)
    }

    // Check application document status is now fully verified
    const afterVerifyRes = await fetch(`${baseUrl}/api/v1/onboarding/applications`, {
      headers: adminHeaders,
    })
    const afterVerifyList = await afterVerifyRes.json()
    const verifiedApp = afterVerifyList.find((a: any) => a.id === testAppId)
    assert.equal(verifiedApp.verifiedDocumentCount, 6)
    assert.equal(verifiedApp.documentReviewStatus, 'VERIFIED')
    console.log('✔ All 6 documents verified. Document review status is now VERIFIED.')

    // =========================================================================
    // STEP 11: Reviewer approves application -> provisions User & Employee
    // =========================================================================
    console.log('\n[STEP 11] Reviewer executes final application approval...')
    const approveRes = await fetch(`${baseUrl}/api/v1/onboarding/applications/${testAppId}/review`, {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({
        decision: 'APPROVE',
        approvedRole: 'MANAGER',
        reason: 'All background checks, credentials and documents verified successfully.',
      }),
    })
    const approveData = await approveRes.json()
    assert.equal(approveRes.status, 200, `Approval failed: ${JSON.stringify(approveData)}`)
    assert.equal(approveData.status, 'APPROVED')
    console.log('✔ Application approved successfully.')

    // =========================================================================
    // STEP 12: Verify PostgreSQL database records
    // =========================================================================
    console.log('\n[STEP 12] Verifying PostgreSQL database records & credentials...')
    // 12a. User account
    const candidateUser = await prisma.user.findUnique({
      where: { email: candidateEmail.toLowerCase().trim() },
    })
    assert.ok(candidateUser, 'Candidate User account must exist in PostgreSQL')
    testCandidateUserId = candidateUser.id
    assert.equal(candidateUser.name, candidateName)
    assert.equal(candidateUser.role, 'MANAGER')
    assert.equal(candidateUser.mustSetPassword, false)

    // Check password hash
    const passwordValid = await bcrypt.compare(candidatePassword, candidateUser.password || '')
    assert.equal(passwordValid, true, 'User password must match candidate password via bcrypt')
    console.log('✔ User account created with matching bcrypt password hash.')

    // 12b. Employee record
    const employee = await prisma.employee.findFirst({
      where: { email: candidateEmail, companyId, branchId },
    })
    assert.ok(employee, 'Employee record must exist in PostgreSQL')
    assert.equal(employee.name, candidateName)
    assert.equal(employee.phone, candidatePhone)
    assert.equal(employee.status, 'ACTIVE')
    console.log(`✔ Employee record created (ID: ${employee.id}, Status: ${employee.status}).`)

    // 12c. UserBranchMembership
    const branchMembership = await prisma.userBranchMembership.findFirst({
      where: { userId: candidateUser.id, branchId, companyId },
      include: { role: true },
    })
    assert.ok(branchMembership, 'UserBranchMembership must link candidate to branch')
    assert.equal(branchMembership.role.code, 'MANAGER')
    console.log(`✔ UserBranchMembership created (Role: ${branchMembership.role.name}, Branch ID: ${branchId}).`)

    // 12d. OnboardingApplication audit status
    const finalApp = testAppId
      ? await prisma.onboardingApplication.findUnique({
          where: { id: testAppId },
        })
      : null
    assert.equal(finalApp?.status, 'APPROVED')
    assert.equal(finalApp?.reviewedBy, adminUser.id)
    assert.ok(finalApp?.reviewedAt)
    console.log('✔ OnboardingApplication status is APPROVED with reviewer attribution & timestamp.')

    console.log('\n=================================================================')
    console.log('  🎉 COMPLETE WORKFLOW VERIFIED SUCCESSFULLY (12/12 CHECKS PASS)')
    console.log('=================================================================\n')
  } finally {
    // Clean up test records
    console.log('[CLEANUP] Cleaning up test entities...')
    try {
      if (testCandidateUserId) {
        await prisma.userBranchMembership.deleteMany({ where: { userId: testCandidateUserId } })
        await prisma.employee.deleteMany({ where: { email: { contains: 'jewelos-test.com' } } })
        await prisma.user.deleteMany({ where: { id: testCandidateUserId } })
      }
      if (testAppId) {
        await prisma.onboardingApplication.deleteMany({ where: { id: testAppId } })
      }
      if (testInviteId) {
        await prisma.onboardingInvite.deleteMany({ where: { id: testInviteId } })
      }
      if (createdTestBranch) {
        await prisma.branch.deleteMany({ where: { id: branchId } })
      }
      if (createdTestCompany) {
        await prisma.company.deleteMany({ where: { id: companyId } })
      }
      console.log('✔ Cleanup complete.')
    } catch (cleanupErr) {
      console.warn('⚠️ Cleanup warning:', cleanupErr)
    }

    server.close()
  }
}

run().catch((err) => {
  console.error('\n❌ WORKFLOW VERIFICATION FAILED:', err)
  process.exit(1)
})
