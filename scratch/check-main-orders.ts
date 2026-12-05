import '../backend/node_modules/dotenv/config'
import { prisma } from '../backend/src/lib/prisma'

async function main() {
  const orders = await prisma.salesOrder.findMany({
    where: { companyId: 'cmur6n8zq0001yrhme2umaf3i' },
    select: { id: true, orderNumber: true, status: true, branchId: true, customerId: true },
  })
  console.log('Main company SalesOrders:', orders)
  const branches = await prisma.branch.findMany({
    where: { companyId: 'cmur6n8zq0001yrhme2umaf3i' },
    select: { id: true, name: true },
  })
  console.log('Main company Branches:', branches)
}

main().catch(console.error).finally(() => prisma.$disconnect())
