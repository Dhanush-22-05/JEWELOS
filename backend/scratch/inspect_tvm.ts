import { prisma } from '../src/lib/prisma'

async function main() {
  const user = await prisma.user.findUnique({
    where: { email: 'tvm@gmail.com' },
    include: {
      companyMemberships: true,
      branchMemberships: {
        include: { branch: true, role: true }
      }
    }
  })
  console.log(JSON.stringify(user, null, 2))
}

main().finally(() => prisma.$disconnect())

