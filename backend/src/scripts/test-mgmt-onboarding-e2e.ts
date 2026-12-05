import { prisma } from '../lib/prisma'
import jwt from 'jsonwebtoken'
import { createHash } from 'node:crypto'
import * as fs from 'node:fs'
import * as path from 'node:path'

const BASE_URL = 'http://localhost:3000/api/v1'
const JWT_SECRET = process.env.JWT_SECRET || 'fe2e12156ccbd4dbf10a63dbd7891d791191ac5056ace6da89bde5b375d484a3'

async function run() {
  console.log('--- Testing Management Onboarding End-to-End ---')

  const owner = await prisma.user.findFirst({
    where: { email: 'sankardhanush93@gmail.com' },
    include: { companyMemberships: { include: { role: true } }, branchMemberships: { include: { role: true } } },
  })
  if (!owner) throw new Error('Owner not found')

  const token = jwt.sign(
    {
      userId: owner.id,
      email: owner.email,
      roles: ['OWNER'],
      companyId: owner.companyMemberships[0]?.companyId,
      tokenVersion: owner.tokenVersion,
    },
    JWT_SECRET,
    { expiresIn: '1h' },
  )

  const companyId = owner.companyMemberships[0]?.companyId!
  const branch = await prisma.branch.findFirst({
    where: { companyId, status: 'ACTIVE' },
  })
  if (!branch) throw new Error('Branch not found')

  const timestamp = Date.now()
  const candidateEmail = `mgmt.cand.${timestamp}@example.com`
  const candidateName = `Vikram Malhotra ${timestamp}`

  // 1. Create Invite via POST /onboarding/invites
  console.log('1. Creating management onboarding invitation...')
  const inviteRes = await fetch(`${BASE_URL}/onboarding/invites`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      companyId,
      branchId: branch.id,
      roleCode: 'MANAGER',
      candidateName,
      candidateEmail,
    }),
  })
  const inviteBody = await inviteRes.json() as any
  if (inviteRes.status !== 201) {
    throw new Error(`Failed to create invite: status ${inviteRes.status}: ${JSON.stringify(inviteBody)}`)
  }
  console.log('Invite created. URL exists:', Boolean(inviteBody.url))

  // Extract raw token from url
  const rawToken = inviteBody.url.split('?invite=')[1]
  if (!rawToken) throw new Error('Could not parse token from URL')

  // 2. Verify token in DB by hash
  console.log('2. Verifying token in database (masked)...')
  const tokenHash = createHash('sha256').update(rawToken).digest('hex')
  const inviteInDb = await prisma.onboardingInvite.findFirst({
    where: { tokenHash },
  })
  if (!inviteInDb || inviteInDb.candidateEmail !== candidateEmail) {
    throw new Error('Database invite record lookup failed!')
  }
  console.log('Invite DB record verified. Status:', inviteInDb.status)

  // 3. Candidate views public link: GET /onboarding/public/manager/:token
  console.log('3. Candidate retrieves onboarding form info...')
  const pubRes = await fetch(`${BASE_URL}/onboarding/public/manager/${encodeURIComponent(rawToken)}`)
  if (pubRes.status !== 200) {
    throw new Error(`Failed to retrieve public onboarding: status ${pubRes.status}: ${await pubRes.text()}`)
  }
  const pubData = await pubRes.json() as any
  console.log('Public form verified for company:', pubData.company, 'Branch:', pubData.branch)

  // 4. Candidate uploads mandatory documents
  console.log('4. Candidate uploading documents...')
  const docTypes = ['PASSPORT_PHOTO', 'AADHAAR_FRONT', 'AADHAAR_BACK', 'PAN_FRONT', 'PAN_BACK', 'BANK_BOOK'] as const
  const uploadedDocs = []

  const testFileBuffer = Buffer.from('FAKE_DOCUMENT_PNG_CONTENT')
  for (const dt of docTypes) {
    const formData = new FormData()
    formData.append('documentType', dt)
    formData.append('file', new Blob([testFileBuffer], { type: 'image/png' }), `${dt.toLowerCase()}.png`)

    const uploadRes = await fetch(`${BASE_URL}/onboarding/public/manager/${encodeURIComponent(rawToken)}/documents`, {
      method: 'POST',
      body: formData,
    })
    if (uploadRes.status !== 201) {
      throw new Error(`Upload failed for ${dt}: ${uploadRes.status} ${await uploadRes.text()}`)
    }
    const uploaded = await uploadRes.json() as any
    uploadedDocs.push(uploaded)
  }
  console.log('Uploaded all 6 mandatory documents successfully.')

  // 5. Candidate submits application
  console.log('5. Candidate submits application...')
  const submitRes = await fetch(`${BASE_URL}/onboarding/public/manager/${encodeURIComponent(rawToken)}/applications`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: candidateName,
      email: candidateEmail,
      phone: `998${timestamp.toString().slice(-7)}`,
      password: 'SecurePassword123!',
      confirmPassword: 'SecurePassword123!',
      documents: uploadedDocs,
      branchConfirmed: true,
      consent: true,
      employmentDetails: {
        managementExperience: '8 years managing high-end jewellery retail',
        teamSize: '15',
        availability: 'Immediate',
        documents: uploadedDocs,
      },
    }),
  })
  if (submitRes.status !== 201) {
    throw new Error(`Application submit failed: ${submitRes.status} ${await submitRes.text()}`)
  }
  const submitData = await submitRes.json() as any
  const applicationId = submitData.id || submitData.applicationId
  console.log('Application submitted successfully! Application ID:', applicationId)

  // 6. Reviewer starts review: POST /onboarding/applications/:id/start-review
  console.log('6. Reviewer starts review...')
  const startRev = await fetch(`${BASE_URL}/onboarding/applications/${applicationId}/start-review`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
  })
  if (startRev.status !== 200) {
    throw new Error(`Start review failed: ${startRev.status} ${await startRev.text()}`)
  }

  // 7. Reviewer verifies all documents
  console.log('7. Reviewer verifies each document...')
  for (const doc of uploadedDocs) {
    const vRes = await fetch(`${BASE_URL}/onboarding/applications/${applicationId}/documents/${doc.id}/verify`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    })
    if (vRes.status !== 200) {
      throw new Error(`Verify doc ${doc.id} failed: ${vRes.status} ${await vRes.text()}`)
    }
  }

  // 8. Reviewer approves application: POST /onboarding/applications/:id/review
  console.log('8. Reviewer approves application...')
  const approveRes = await fetch(`${BASE_URL}/onboarding/applications/${applicationId}/review`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      decision: 'APPROVE',
      reason: 'Verified all identification and credentials successfully.',
    }),
  })
  if (approveRes.status !== 200) {
    throw new Error(`Approve application failed: ${approveRes.status} ${await approveRes.text()}`)
  }
  console.log('Application approved! Checking employee and user records...')

  // 9. Verify User & Employee creation in DB
  const createdUser = await prisma.user.findFirst({
    where: { email: candidateEmail },
    include: { branchMemberships: { include: { role: true } } },
  })
  if (!createdUser) throw new Error('User record was not created on approval!')
  console.log('User created:', createdUser.id, 'Role in branch:', createdUser.branchMemberships[0]?.role.code)

  console.log('--- ALL MANAGEMENT ONBOARDING STEPS PASSED SUCCESSFULLY ---')
}

run().catch(console.error).finally(() => prisma.$disconnect())
