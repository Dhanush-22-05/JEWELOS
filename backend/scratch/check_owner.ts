import { prisma } from '../src/lib/prisma'

async function main() {
  const user = await prisma.user.findUnique({
    where: { email: 'sankardhanush93@gmail.com' }
  })
  console.log(user)
}

main().finally(() => prisma.$disconnect())

