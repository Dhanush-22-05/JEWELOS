const path = require('path')
require(path.join(__dirname, '../backend/node_modules/dotenv')).config({ path: path.join(__dirname, '../backend/.env') })
const { PrismaClient } = require(path.join(__dirname, '../backend/node_modules/@prisma/client'))
const prisma = new PrismaClient()

async function main() {
  const warehouses = await prisma.warehouse.findMany({
    select: { id: true, name: true, city: true, status: true, branchId: true },
    orderBy: { name: 'asc' },
  })
  console.log('--- CONFIGURED WAREHOUSES ---')
  console.log(JSON.stringify(warehouses, null, 2))

  const count = await prisma.inventoryItem.count()
  console.log('Total inventory items in DB:', count)

  const itemsByWh = await prisma.inventoryItem.groupBy({
    by: ['warehouseId'],
    _count: { id: true },
    where: { status: 'IN_STOCK' },
  })
  console.log('In-stock items grouped by warehouse:', JSON.stringify(itemsByWh, null, 2))

  const sampleItems = await prisma.inventoryItem.findMany({
    where: { status: 'IN_STOCK' },
    take: 5,
    select: {
      id: true,
      sku: true,
      barcode: true,
      name: true,
      grossWeight: true,
      netWeight: true,
      stoneWeight: true,
      fineWeight: true,
      purity: true,
      quantity: true,
      warehouseId: true,
      warehouse: { select: { id: true, name: true } },
      location: { select: { bin: true, rack: true, zone: true } },
    },
  })
  console.log('Sample in-stock products:', JSON.stringify(sampleItems, null, 2))
}

main().catch(console.error).finally(() => prisma.$disconnect())
