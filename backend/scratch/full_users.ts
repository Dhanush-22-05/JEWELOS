import { prisma } from '../src/lib/prisma'

async function main() {
  const users = await prisma.user.findMany({
    select: {
      id: true,
      email: true,
      name: true,
      role: true,
      authUserId: true,
      branchMemberships: {
        select: {
          branchId: true,
          branch: { select: { name: true, code: true } }
        }
      }
    }
  })
  console.log(users)
}

main().finally(() => prisma.$disconnect())

