const { PrismaClient } = require('../backend/node_modules/@prisma/client')
const prisma = new PrismaClient()

async function main() {
  const empCount = await prisma.employee.count()
  console.log('Total employees:', empCount)
  const jcEmps = await prisma.jobCard.findMany({
    where: { employeeId: { not: null } },
    select: { employeeId: true },
    distinct: ['employeeId'],
  })
  console.log('Employees with Job Cards:', jcEmps.length)

  const sampleEmps = await prisma.employee.findMany({
    where: { id: { in: jcEmps.map(j => j.employeeId).filter(Boolean) } },
    select: { id: true, name: true, phone: true, status: true, designation: { select: { name: true } }, department: { select: { name: true } } },
    take: 10,
  })
  console.log('Sample Karigar Employees:', JSON.stringify(sampleEmps, null, 2))
}

main().catch(console.error).finally(() => prisma.$disconnect())
