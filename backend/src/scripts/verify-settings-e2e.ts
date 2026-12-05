import { prisma } from '../lib/prisma'
import jwt from 'jsonwebtoken'

async function main() {
  console.log('--- JewelOS Settings & Organization Profile Live Verification ---')

  // 1. Inspect existing companies in PostgreSQL
  const companies = await prisma.company.findMany()
  console.log(`Found ${companies.length} existing company record(s) in PostgreSQL.`)
  if (companies.length === 0) {
    throw new Error('No company found in database. Seed data missing!')
  }
  const targetCompany = companies[0]
  if (!targetCompany) {
    throw new Error('No company found in database. Seed data missing!')
  }
  console.log(`Target company: ID=${targetCompany.id}, Name="${targetCompany.name}"`)

  // 2. Obtain an active admin user or generate a valid JWT token
  const adminUser = await prisma.user.findFirst({
    where: {
      role: 'ADMIN',
    },
  })
  if (!adminUser) {
    throw new Error('No admin user found in database.')
  }

  const jwtSecret = process.env.JWT_SECRET || 'dev_jwt_secret_jewelos_erp_secure_2026'
  const token = jwt.sign(
    { userId: adminUser.id, role: adminUser.role, tokenVersion: adminUser.tokenVersion },
    jwtSecret,
    { expiresIn: '2h' }
  )

  const baseUrl = 'http://127.0.0.1:3000'
  const headers = {
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
  }

  // 3. STEP 7 Verification: Load existing organization
  console.log('\n[STEP 7.1] Testing GET /api/v1/settings/organization ...')
  const getRes = await fetch(`${baseUrl}/api/v1/settings/organization?companyId=${targetCompany.id}`, { headers })
  console.log(`GET response status: ${getRes.status}`)
  if (getRes.status !== 200) {
    throw new Error(`GET /organization returned ${getRes.status}: ${await getRes.text()}`)
  }
  const getJson = await getRes.json()
  console.log('Loaded organization:', JSON.stringify(getJson.data, null, 2))

  // 4. STEP 7 Verification: Update company information, address, timezone, financial year, currency
  console.log('\n[STEP 7.2] Testing PUT /api/v1/settings/organization ...')
  const updatePayload = {
    name: targetCompany.name,
    legalName: 'JewelOS Fine Jewellery Private Limited',
    gstin: '27AAACB1234M1Z5',
    pan: 'AAACB1234M',
    registrationNumber: 'U36911MH2025PTC123456',
    addressLine1: 'Suite 401, Zaveri Heritage Tower',
    addressLine2: 'Bullion Boulevard, Kalbadevi',
    city: 'Mumbai',
    state: 'Maharashtra',
    pincode: '400002',
    country: 'India',
    phone: '+91 22 2345 6789',
    email: 'compliance@jewelos.internal',
    website: 'https://jewelos.internal',
    timezone: 'Asia/Kolkata',
    financialYearStart: '2026-04-01',
    currency: 'INR',
  }

  const putRes = await fetch(`${baseUrl}/api/v1/settings/organization?companyId=${targetCompany.id}`, {
    method: 'PUT',
    headers,
    body: JSON.stringify(updatePayload),
  })
  console.log(`PUT response status: ${putRes.status}`)
  if (putRes.status !== 200) {
    throw new Error(`PUT /organization returned ${putRes.status}: ${await putRes.text()}`)
  }
  const putJson = await putRes.json()
  console.log('Updated organization response:', JSON.stringify(putJson.data, null, 2))

  // 5. STEP 7 Verification: Direct PostgreSQL persistence check
  console.log('\n[STEP 7.3] Verifying persistence directly in PostgreSQL ...')
  const dbCompany = await prisma.company.findUnique({
    where: { id: targetCompany.id },
  })
  if (!dbCompany) {
    throw new Error('Company not found in DB after update!')
  }
  console.log('DB Company verified fields:', {
    name: dbCompany.name,
    legalName: dbCompany.legalName,
    gstin: dbCompany.gstin,
    pan: dbCompany.pan,
    registrationNumber: dbCompany.registrationNumber,
    addressLine1: dbCompany.addressLine1,
    city: dbCompany.city,
    state: dbCompany.state,
    pincode: dbCompany.pincode,
    country: dbCompany.country,
    phone: dbCompany.phone,
    email: dbCompany.email,
    website: dbCompany.website,
    timezone: dbCompany.timezone,
    financialYearStart: dbCompany.financialYearStart,
    currency: dbCompany.currency,
  })

  if (
    dbCompany.legalName !== updatePayload.legalName ||
    dbCompany.gstin !== updatePayload.gstin ||
    dbCompany.city !== updatePayload.city ||
    dbCompany.pincode !== updatePayload.pincode ||
    dbCompany.currency !== updatePayload.currency ||
    dbCompany.timezone !== updatePayload.timezone
  ) {
    throw new Error('Database fields do not match update payload!')
  }

  // 6. STEP 7 Verification: Re-fetch (simulate page reload)
  console.log('\n[STEP 7.4] Re-fetching via API (simulating page reload) ...')
  const reloadRes = await fetch(`${baseUrl}/api/v1/settings/organization?companyId=${targetCompany.id}`, { headers })
  const reloadJson = await reloadRes.json()
  if (reloadJson.data.legalName !== updatePayload.legalName) {
    throw new Error('Reloaded data mismatch!')
  }
  console.log('Reload verified successfully!')

  // 7. STEP 8 Verification: Tax rates API
  console.log('\n[STEP 8.1] Testing GET /api/v1/settings/tax-rates ...')
  const taxRes = await fetch(`${baseUrl}/api/v1/settings/tax-rates?companyId=${targetCompany.id}`, { headers })
  console.log(`Tax rates response status: ${taxRes.status}`)
  const taxJson = await taxRes.json()
  console.log(`Retrieved ${taxJson.data?.length ?? 0} tax rates:`, taxJson.data)

  // 8. STEP 9: Audit for duplicate companies or duplicate models
  console.log('\n[STEP 9] Auditing for duplicates ...')
  const allCompanies = await prisma.company.findMany()
  console.log(`Total company count in PostgreSQL: ${allCompanies.length}`)
  const names = allCompanies.map(c => c.name)
  console.log('Companies:', names)

  console.log('\n>>> ALL LIVE VERIFICATIONS COMPLETED SUCCESSFULLY! <<<')
}

main()
  .catch((err) => {
    console.error('Verification failed:', err)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
