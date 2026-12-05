import { prisma } from '../lib/prisma'
import jwt from 'jsonwebtoken'
import http from 'http'
import dotenv from 'dotenv'
import path from 'path'

dotenv.config({ path: path.join(__dirname, '../../.env') })

async function main() {
  console.log('--- LIVE API & POSTGRESQL WAREHOUSE VERIFICATION ---')

  const JWT_SECRET = process.env.JWT_SECRET || 'fe2e12156ccbd4dbf10a63dbd7891d791191ac5056ace6da89bde5b375d484a3'

  // 1. Get first company & active branch
  const company = await prisma.company.findFirst()
  if (!company) throw new Error('No company in database')

  let branch = await prisma.branch.findFirst({
    where: { companyId: company.id, status: 'ACTIVE' },
  })
  if (!branch) {
    branch = await prisma.branch.create({
      data: { name: 'Main Showroom Branch', companyId: company.id, status: 'ACTIVE' },
    })
  }

  // 2. Find a real user with owner/admin privileges
  let user = await prisma.user.findFirst({
    where: { role: 'OWNER' },
  })

  if (!user) {
    user = await prisma.user.findFirst()
  }

  if (!user) throw new Error('No user found in database')

  console.log(`Using Company: ${company.name} (${company.id})`)
  console.log(`Using Branch: ${branch.name} (${branch.id})`)
  console.log(`Using User: ${user.email} (${user.id}) role: ${user.role}`)

  // Ensure user has branch membership for testing
  const existingMembership = await prisma.userBranchMembership.findFirst({
    where: { userId: user.id, branchId: branch.id },
  })
  if (!existingMembership) {
    const ownerRole = await prisma.role.findFirst({
      where: { code: 'OWNER' },
    })
    if (ownerRole) {
      await prisma.userBranchMembership.create({
        data: {
          userId: user.id,
          branchId: branch.id,
          companyId: branch.companyId,
          roleId: ownerRole.id,
        },
      })
    }
  }

  // 3. Generate a valid staff JWT token matching require-auth
  const token = jwt.sign(
    {
      userId: user.id,
      tokenVersion: user.tokenVersion ?? 0,
      email: user.email,
    },
    JWT_SECRET,
    { expiresIn: '1h' }
  )

  // 4. Make POST request to http://localhost:3000/api/v1/warehouses
  const warehouseName = `Live Verification Vault ${Date.now()}`
  const payload = JSON.stringify({
    name: warehouseName,
    branchId: branch.id,
    address: 'Ground Floor, High Security Bay 1',
    description: 'Automated live API verification test',
    status: 'ACTIVE',
  })

  const reqOptions = {
    hostname: 'localhost',
    port: 3000,
    path: '/api/v1/warehouses',
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Content-Length': Buffer.byteLength(payload),
      'Authorization': `Bearer ${token}`,
      'x-branch-id': branch.id,
    },
  }

  const result = await new Promise<{ statusCode: number; body: any }>((resolve, reject) => {
    const req = http.request(reqOptions, (res) => {
      let data = ''
      res.on('data', chunk => data += chunk)
      res.on('end', () => resolve({ statusCode: res.statusCode || 500, body: JSON.parse(data) }))
    })
    req.on('error', reject)
    req.write(payload)
    req.end()
  })

  console.log('HTTP Status Code:', result.statusCode)
  console.log('API Response:', JSON.stringify(result.body, null, 2))

  if (result.statusCode !== 201) {
    throw new Error(`Expected 201 Created but received ${result.statusCode}: ${result.body?.message || ''}`)
  }

  const createdId = result.body.data.id

  // 5. Verify in PostgreSQL directly via Prisma
  const pgRow = await prisma.warehouse.findUnique({
    where: { id: createdId },
    include: { branch: true },
  })

  if (!pgRow) throw new Error('Warehouse row not found in PostgreSQL!')

  console.log('Verified PostgreSQL Database Record:')
  console.log(`- ID: ${pgRow.id}`)
  console.log(`- Name: ${pgRow.name}`)
  console.log(`- Status: ${pgRow.status}`)
  console.log(`- Branch ID: ${pgRow.branchId}`)
  console.log(`- Branch Name: ${pgRow.branch?.name}`)
  console.log(`- Company ID: ${pgRow.companyId}`)

  // 6. Test duplicate prevention on live API
  console.log('Testing duplicate submission prevention via live API...')
  const dupResult = await new Promise<{ statusCode: number; body: any }>((resolve, reject) => {
    const req = http.request(reqOptions, (res) => {
      let data = ''
      res.on('data', chunk => data += chunk)
      res.on('end', () => resolve({ statusCode: res.statusCode || 500, body: JSON.parse(data) }))
    })
    req.on('error', reject)
    req.write(payload)
    req.end()
  })
  console.log('Duplicate submission status:', dupResult.statusCode)
  console.log('Duplicate returned ID:', dupResult.body.data?.id)
  if (dupResult.body.data?.id !== createdId) {
    throw new Error('Duplicate submission created a duplicate warehouse instead of returning existing!')
  }

  // 7. Clean up the test warehouse
  await prisma.warehouse.delete({ where: { id: createdId } })
  console.log('Cleaned up test warehouse record successfully.')
  console.log('✅ ALL LIVE API AND POSTGRESQL VERIFICATIONS PASSED!')
}

main()
  .catch(err => {
    console.error('FAILED:', err)
    process.exit(1)
  })
  .finally(() => prisma.$disconnect())
