import { prisma } from '../lib/prisma'
import jwt from 'jsonwebtoken'

async function main() {
  const user = await prisma.user.findFirst({
    where: { email: 'sankardhanush93@gmail.com' },
    include: {
      companyMemberships: { include: { role: true } },
      branchMemberships: { include: { role: true } },
    },
  })
  if (!user) {
    console.log('User not found')
    return
  }

  const token = jwt.sign(
    {
      userId: user.id,
      email: user.email,
      roles: ['OWNER'],
      companyId: user.companyMemberships[0]?.companyId,
      tokenVersion: user.tokenVersion,
    },
    process.env.JWT_SECRET || 'secret',
    { expiresIn: '1h' },
  )

  console.log('User company:', user.companyMemberships[0]?.companyId)
  console.log('Testing GET /api/v1/onboarding/branches with token...')
  const resBranches = await fetch('http://127.0.0.1:3000/api/v1/onboarding/branches', {
    headers: { Authorization: 'Bearer ' + token },
  })
  console.log('Branches status:', resBranches.status)
  const branchesBody = await resBranches.text()
  console.log('Branches response:', branchesBody)

  console.log('Testing GET /api/v1/onboarding/invites...')
  const resInv = await fetch('http://127.0.0.1:3000/api/v1/onboarding/invites', {
    headers: { Authorization: 'Bearer ' + token },
  })
  console.log('Invites status:', resInv.status)
  const invBody = await resInv.text()
  console.log('Invites response:', invBody)
}

main().catch(console.error).finally(() => prisma.$disconnect())
