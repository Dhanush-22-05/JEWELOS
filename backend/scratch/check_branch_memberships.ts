import { prisma } from '../src/lib/prisma'

async function main() {
  const bms = await prisma.userBranchMembership.findMany({
    include: {
      user: { select: { id: true, email: true, name: true } },
      branch: { select: { id: true, name: true } },
      role: { select: { id: true, code: true, name: true } }
    }
  })
  console.log('UserBranchMemberships count:', bms.length)
  console.log(JSON.stringify(bms, null, 2))
}

main().finally(() => prisma.$disconnect())

