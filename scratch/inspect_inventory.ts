import dotenv from 'dotenv'
import path from 'path'
dotenv.config({ path: path.resolve(__dirname, '../backend/.env') })

import { prisma } from '../backend/src/lib/prisma'

async function check() {
  const warehouses = await prisma.warehouse.findMany({
    select: { id: true, name: true, status: true, branchId: true, companyId: true },
  })
  console.log('ACTIVE WAREHOUSES:', warehouses)

  const items = await prisma.inventoryItem.findMany({
    take: 10,
    select: {
      id: true,
      sku: true,
      barcode: true,
      name: true,
      status: true,
      warehouseId: true,
      locationId: true,
      grossWeight: true,
      netWeight: true,
      stoneWeight: true,
      fineWeight: true,
      quantity: true,
      purity: true,
      location: { select: { bin: true } },
    },
  })
  console.log('SAMPLE INVENTORY ITEMS:', items)
}

check().catch(console.error).finally(() => prisma.$disconnect())
