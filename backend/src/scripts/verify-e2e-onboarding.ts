import { PrismaClient } from '@prisma/client'
import jwt from 'jsonwebtoken'
import http from 'node:http'
import { app } from '../app'

const prisma = new PrismaClient()

async function runE2ETest() {
  console.log('=== RUNNING REAL E2E ONBOARDING, BANK DETAILS & RETRY TEST ===\n')

  const server = http.createServer(app)
  await new Promise<void>((resolve) => server.listen(0, resolve))
  const port = (server.address() as any).port
  const baseUrl = `http://127.0.0.1:${port}`

  try {
    const company = await prisma.company.findFirst({ where: { status: 'ACTIVE' } })
    if (!company) throw new Error('No active company found.')
    const dept = await prisma.department.findFirst({ where: { companyId: company.id } })
    if (!dept) throw new Error('No department found.')
    const desig = await prisma.designation.findFirst({ where: { departmentId: dept.id } })
    if (!desig) throw new Error('No designation found.')
    const ownerUser = await prisma.user.findFirst({
      where: { companyMemberships: { some: { companyId: company.id } } },
      select: { id: true, email: true, tokenVersion: true },
    })
    if (!ownerUser) throw new Error('No owner user found.')

    const token = jwt.sign(
      { userId: ownerUser.id, tokenVersion: ownerUser.tokenVersion },
      process.env.JWT_SECRET || 'jewelos-test-secret-key-1234567890',
      { expiresIn: '1h' },
    )

    const testEmail = `bank_e2e_${Date.now()}@jewelos.internal`
    const testPhone = `98${Math.floor(10000000 + Math.random() * 90000000)}`

    console.log('1. Creating Onboarding Invite for:', testEmail)
    const inviteRes = await fetch(`${baseUrl}/api/v1/employees/onboarding/invite`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        name: 'E2E Bank Candidate',
        email: testEmail,
        phone: testPhone,
        departmentId: dept.id,
        designationId: desig.id,
      }),
    })
    const inviteJson: any = await inviteRes.json()
    console.log('   Invite API Status:', inviteRes.status)
    console.log('   Delivery Channels:', JSON.stringify(inviteJson.data?.delivery))
    console.log('   Raw Token Generated:', inviteJson.data?.token ? 'Yes (32 bytes)' : 'No')

    const rawToken = inviteJson.data?.token
    const onboardingId = inviteJson.data?.onboarding?.id

    // 2. Fetch candidate view using rawToken
    console.log('\n2. Fetching Candidate View via Token...')
    const candidateRes = await fetch(`${baseUrl}/api/v1/onboarding/${rawToken}`)
    const candidateJson: any = await candidateRes.json()
    console.log('   Candidate Status:', candidateRes.status)
    console.log('   Candidate Name:', candidateJson.data?.name)
    console.log('   Candidate Email:', candidateJson.data?.email)
    console.log('   Initial Bank Details:', candidateJson.data?.bankDetails)
    if (candidateJson.data?.bankDetails !== null && candidateJson.data?.bankDetails !== undefined) {
      throw new Error('FAILED: Initial bankDetails is not null/empty!')
    }
    console.log('   ✓ PASS: Initial Bank Details starts completely EMPTY.')

    // 3. Save Bank Details
    console.log('\n3. Saving Candidate Bank Details...')
    const bankRes = await fetch(`${baseUrl}/api/v1/onboarding/${rawToken}/bank-details`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        accountHolderName: 'E2E Bank Candidate',
        accountNumber: '12345678901234',
        accountNumberConfirm: '12345678901234',
        ifscCode: 'SBIN0001234',
        bankName: 'State Bank of India',
        branchName: 'Indiranagar Branch',
      }),
    })
    const bankJson: any = await bankRes.json()
    console.log('   Save Bank Status:', bankRes.status)
    console.log('   Saved Bank Result:', JSON.stringify(bankJson.data))
    if (bankJson.data?.accountNumber) {
      throw new Error('FAILED: Plaintext account number was exposed in API response!')
    }
    console.log('   ✓ PASS: Bank details saved securely. Masked account number:', bankJson.data?.maskedAccountNumber)

    // 4. Retrieve candidate view again to verify restoration
    console.log('\n4. Verifying Saved Bank Details Restoration...')
    const verifyRes = await fetch(`${baseUrl}/api/v1/onboarding/${rawToken}`)
    const verifyJson: any = await verifyRes.json()
    console.log('   Restored Bank Details:', JSON.stringify(verifyJson.data?.bankDetails))
    if (
      verifyJson.data?.bankDetails?.accountHolderName !== 'E2E Bank Candidate' ||
      verifyJson.data?.bankDetails?.ifscCode !== 'SBIN0001234'
    ) {
      throw new Error('FAILED: Bank details were not restored correctly!')
    }
    console.log('   ✓ PASS: Bank details restored correctly without email/phone derivation.')

    // 5. Test Independent Retry Email endpoint
    console.log('\n5. Testing Independent Retry Email endpoint...')
    const retryEmailRes = await fetch(`${baseUrl}/api/v1/employees/onboarding/${onboardingId}/retry-email`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ token: rawToken }),
    })
    const retryEmailJson: any = await retryEmailRes.json()
    console.log('   Retry Email Status:', retryEmailRes.status)
    console.log('   Retry Email Channel Delivery:', JSON.stringify(retryEmailJson.data?.delivery))
    console.log('   Token Preserved:', retryEmailJson.data?.token === rawToken ? 'Yes' : 'No')
    if (retryEmailJson.data?.token !== rawToken) {
      throw new Error('FAILED: Token was not preserved on retry email!')
    }
    console.log('   ✓ PASS: Retry Email succeeded with token preserved.')

    // 6. Test Independent Retry WhatsApp endpoint
    console.log('\n6. Testing Independent Retry WhatsApp endpoint...')
    const retryWaRes = await fetch(`${baseUrl}/api/v1/employees/onboarding/${onboardingId}/retry-whatsapp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ token: rawToken }),
    })
    const retryWaJson: any = await retryWaRes.json()
    console.log('   Retry WhatsApp Status:', retryWaRes.status)
    console.log('   Retry WhatsApp Channel Delivery:', JSON.stringify(retryWaJson.data?.delivery))
    console.log('   Token Preserved:', retryWaJson.data?.token === rawToken ? 'Yes' : 'No')
    if (retryWaJson.data?.token !== rawToken) {
      throw new Error('FAILED: Token was not preserved on retry whatsapp!')
    }
    console.log('   ✓ PASS: Retry WhatsApp succeeded with token preserved.')

    // 7. Test Resend Invite
    console.log('\n7. Testing Resend Invitation...')
    const resendRes = await fetch(`${baseUrl}/api/v1/employees/onboarding/${onboardingId}/resend-invite`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    })
    const resendJson: any = await resendRes.json()
    console.log('   Resend Status:', resendRes.status)
    console.log('   Resend Delivery Channels:', JSON.stringify(resendJson.data?.delivery))
    console.log('   New Token Generated:', resendJson.data?.token ? 'Yes' : 'No')

    const newToken = resendJson.data?.token

    // 8. Verify Old Token is Invalidated (HTTP 410)
    console.log('\n8. Verifying Old Token Invalidation...')
    const oldTokenRes = await fetch(`${baseUrl}/api/v1/onboarding/${rawToken}`)
    console.log('   Old Token HTTP Status:', oldTokenRes.status)
    if (oldTokenRes.status !== 410) {
      throw new Error('FAILED: Old token was not invalidated!')
    }
    console.log('   ✓ PASS: Old token access rejected with HTTP 410 Gone.')

    // 9. Verify New Token Works (HTTP 200)
    console.log('\n9. Verifying New Token Access...')
    const newTokenRes = await fetch(`${baseUrl}/api/v1/onboarding/${newToken}`)
    console.log('   New Token HTTP Status:', newTokenRes.status)
    if (newTokenRes.status !== 200) {
      throw new Error('FAILED: New token is not active!')
    }
    console.log('   ✓ PASS: New token is active and grants candidate access.')

    console.log('\n=== ALL REAL E2E VERIFICATIONS PASSED 100% SUCCESSFULLY ===')
  } finally {
    server.close()
  }
}

runE2ETest()
  .catch(err => {
    console.error('E2E TEST ERROR:', err)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })


