const { PrismaClient } = require('../backend/node_modules/@prisma/client')
const prisma = new PrismaClient()

async function main() {
  const emps = await prisma.employee.findMany({
    where: { isKarigar: true },
    select: {
      id: true,
      name: true,
      phone: true,
      specialization: true,
      status: true,
      department: { select: { name: true } },
      designation: { select: { name: true } },
      jobCards: {
        where: { status: { in: ['PENDING', 'ASSIGNED', 'IN_PROGRESS'] } },
        select: { id: true, issuedWeight: true, returnedWeight: true },
      },
    },
    take: 3,
  })
  console.log('Sample Permanent Karigars:', JSON.stringify(emps, null, 2))
}

main().catch(console.error).finally(() => prisma.$disconnect())

