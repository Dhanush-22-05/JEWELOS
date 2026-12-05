const { PrismaClient } = require('@prisma/client')
const prisma = new PrismaClient()

async function main() {
  try {
    const branches = await prisma.branch.count()
    const customers = await prisma.customer.count()
    const employees = await prisma.employee.count()
    const salesInvoices = await prisma.salesInvoice.count()
    const salesReturns = await prisma.salesReturn.count()
    const applications = await prisma.onboardingApplication.count()
    const invites = await prisma.onboardingInvite.count()
    console.log('DB_STATUS:', JSON.stringify({
      branches,
      customers,
      employees,
      salesInvoices,
      salesReturns,
      applications,
      invites
    }))
  } catch (err) {
    console.error('Prisma connection error:', err)
    process.exit(1)
  } finally {
    await prisma.$disconnect()
  }
}

main()
