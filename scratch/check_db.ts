import dotenv from 'dotenv'
import path from 'path'
dotenv.config({ path: path.resolve(__dirname, '../backend/.env') })

import { prisma } from '../backend/src/lib/prisma'

async function check() {
  const cards = await prisma.jobCard.findMany({
    take: 10,
    orderBy: { createdAt: 'desc' },
    include: {
      manufacturingOrder: true,
      karigar: true,
      employee: true,
    }
  })
  console.log('JOB CARDS IN DB:', cards.map(c => ({
    id: c.id,
    jobCardNumber: c.jobCardNumber,
    status: c.status,
    companyId: c.companyId,
    branchId: c.branchId,
    karigarId: c.karigarId,
    karigarName: c.karigar?.name,
    orderNumber: c.manufacturingOrder?.orderNumber
  })))

  const orders = await prisma.manufacturingOrder.findMany({
    take: 5,
    orderBy: { createdAt: 'desc' },
  })
  console.log('ORDERS IN DB:', orders.map(o => ({
    id: o.id,
    orderNumber: o.orderNumber,
    status: o.status,
    companyId: o.companyId,
    branchId: o.branchId
  })))
}

check().catch(console.error).finally(() => prisma.$disconnect())
