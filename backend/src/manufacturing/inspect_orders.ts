import path from 'path'
import dotenv from 'dotenv'
dotenv.config({ path: path.resolve(__dirname, '../../.env') })
import { prisma } from '../lib/prisma'

async function main() {
  const warehouses = await prisma.warehouse.findMany({
    select: { id: true, name: true, branchId: true }
  })
  console.log('Warehouses:', warehouses)

  const rawItems = await prisma.inventoryItem.findMany({
    where: {
      status: 'IN_STOCK',
    },
    select: {
      id: true,
      itemCode: true,
      name: true,
      warehouseId: true,
      warehouse: { select: { id: true, name: true } },
      quantity: true,
      grossWeight: true,
      netWeight: true,
      fineWeight: true,
      product: { select: { sku: true, name: true, productType: true, metalType: true, purity: true } }
    }
  })
  console.log('Raw / IN_STOCK items:', JSON.stringify(rawItems, null, 2))
}

main()
  .catch(console.error)
  .finally(async () => {
    await prisma.$disconnect()
  })
