import 'dotenv/config'
import { prisma } from '../lib/prisma'

async function main() {
  const whs = await prisma.warehouse.findMany({
    where: {
      name: { contains: 'Showroom Vault', mode: 'insensitive' },
    },
    include: {
      _count: {
        select: {
          inventoryItems: true,
          stockBalances: true,
          stockCountSessions: true,
        },
      },
      inventoryItems: {
        select: { id: true, sku: true, name: true, status: true, quantity: true },
      },
      stockCountSessions: {
        select: { id: true, sessionNumber: true, status: true, _count: { select: { items: true } } },
      },
    },
  })
  console.log('=== SHOWROOM VAULT WAREHOUSES ===')
  console.log(JSON.stringify(whs, null, 2))

  const allItems = await prisma.inventoryItem.findMany({
    where: { companyId: 'cmur6n8zq0001yrhme2umaf3i' },
    select: {
      id: true,
      sku: true,
      name: true,
      status: true,
      warehouseId: true,
      warehouse: { select: { id: true, name: true } },
    },
  })
  console.log('=== ALL ITEMS IN COMPANY ===')
  console.log(JSON.stringify(allItems, null, 2))
}

main()
  .catch(console.error)
  .finally(async () => {
    await prisma.$disconnect()
  })

