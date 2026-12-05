import { PrismaClient } from '@prisma/client'
import jwt from 'jsonwebtoken'

const prisma = new PrismaClient()

async function testHttp() {
  const user = await prisma.user.findFirst({
    where: { role: 'ADMIN' },
    select: { id: true, email: true, role: true, tokenVersion: true }
  })
  if (!user) throw new Error('No ADMIN user found')
  console.log(`Testing with user: ${user.email} (Role: ${user.role})`)

  const token = jwt.sign(
    { userId: user.id, email: user.email, role: user.role, tokenVersion: user.tokenVersion || 0 },
    process.env.JWT_SECRET || 'jewelos-secret-key-production-change-this',
    { expiresIn: '1h' }
  )

  // 1. Test /api/v1/onboarding/branches
  const resBranches = await fetch('http://127.0.0.1:3000/api/v1/onboarding/branches', {
    headers: { Authorization: `Bearer ${token}` }
  })
  const textBranches = await resBranches.text()
  console.log('GET /api/v1/onboarding/branches Status:', resBranches.status)
  console.log('Branches raw text (first 300 chars):', textBranches.slice(0, 300))

  // 2. Test /api/v1/onboarding/applications
  const resApps = await fetch('http://127.0.0.1:3000/api/v1/onboarding/applications', {
    headers: { Authorization: `Bearer ${token}` }
  })
  const textApps = await resApps.text()
  console.log('GET /api/v1/onboarding/applications Status:', resApps.status)
  console.log('Applications count/text:', textApps.slice(0, 300))

  // 3. Test /api/v1/customers/vip-analytics
  const resVip = await fetch('http://127.0.0.1:3000/api/v1/customers/vip-analytics', {
    headers: { Authorization: `Bearer ${token}` }
  })
  const textVip = await resVip.text()
  console.log('GET /api/v1/customers/vip-analytics Status:', resVip.status)
  console.log('VIP Analytics customers count/text:', textVip.slice(0, 300))

  await prisma.$disconnect()
}

testHttp().catch(err => {
  console.error('Test error:', err)
  process.exit(1)
})
