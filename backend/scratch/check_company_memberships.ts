import { prisma } from '../src/lib/prisma'

async function main() {
  const cms = await prisma.userCompanyMembership.findMany({
    include: {
      user: { select: { id: true, email: true, name: true } },
      company: { select: { id: true, name: true } },
      role: { select: { id: true, code: true, name: true } }
    }
  })
  console.log('UserCompanyMemberships count:', cms.length)
  console.log(JSON.stringify(cms, null, 2))
}

main().finally(() => prisma.$disconnect())

