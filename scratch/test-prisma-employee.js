const { PrismaClient } = require('../backend/node_modules/@prisma/client')
const prisma = new PrismaClient()

async function main() {
  const count = await prisma.employee.count({ where: { isKarigar: true } })
  console.log('Employees with isKarigar = true:', count)
  const list = await prisma.employee.findMany({
    where: { isKarigar: true },
    select: { id: true, name: true, phone: true, specialization: true, status: true },
    take: 5,
  })
  console.log('Sample Karigar Employees:', list)
}

main().catch(console.error).finally(() => prisma.$disconnect())

