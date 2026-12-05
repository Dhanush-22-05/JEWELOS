import path from 'node:path'
import dotenv from 'dotenv'
dotenv.config({ path: path.resolve(__dirname, '../backend/.env') })
import { prisma } from '../backend/src/lib/prisma'

async function main() {
  const order = await prisma.manufacturingOrder.findFirst({
    where: { orderNumber: { contains: 'MVZ36BE1' } },
    include: {
      materials: true,
      jobCards: {
        include: {
          karigar: true,
          employee: true,
        }
      },
      materialTransactions: true,
      outputs: true,
      bom: {
        include: {
          items: true
        }
      }
    }
  })
  console.log('Order MVZ36BE1:', JSON.stringify(order, null, 2))

  const recentOrders = await prisma.manufacturingOrder.findMany({
    take: 5,
    orderBy: { createdAt: 'desc' },
    include: {
      materials: true,
      jobCards: {
        select: {
          id: true,
          jobCardNumber: true,
          status: true,
          operationStage: true,
          karigarId: true,
          employeeId: true,
        }
      }
    }
  })
  console.log('Recent 5 orders:', JSON.stringify(recentOrders, null, 2))
}

main()
  .catch(console.error)
  .finally(async () => {
    await prisma.$disconnect()
  })
