const { PrismaClient } = require('./backend/node_modules/@prisma/client')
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
    console.log(JSON.stringify({
      status: 'CONNECTED',
      branches,
      customers,
      employees,
      salesInvoices,
      salesReturns,
      applications,
      invites
    }, null, 2))
  } catch (err) {
    console.error('Error connecting to database:', err)
  } finally {
    await prisma.$disconnect()
  }
}

main()
