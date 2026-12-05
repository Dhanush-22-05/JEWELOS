import { prisma } from '../backend/src/lib/prisma'

async function main() {
  const products = await prisma.product.findMany({
    select: { id: true, sku: true, barcode: true, name: true },
  })
  console.log('TOTAL PRODUCTS:', products.length)
  console.log('PRODUCTS WITH BARCODE:', products.filter((p) => p.barcode).length)

  const items = await prisma.inventoryItem.findMany({
    select: { id: true, sku: true, itemCode: true, barcode: true },
    take: 10,
  })
  console.log('SAMPLE INVENTORY ITEMS:', items)

  const customers = await prisma.customer.findMany({
    select: { id: true, customerCode: true, name: true, phone: true },
    take: 5,
  })
  console.log('SAMPLE CUSTOMERS:', customers)

  const suppliers = await prisma.supplier.findMany({
    select: { id: true, code: true, name: true },
    take: 5,
  })
  console.log('SAMPLE SUPPLIERS:', suppliers)

  const oldGold = await prisma.oldGoldBuyback.findMany({
    select: { id: true, buybackNumber: true },
    take: 5,
  })
  console.log('SAMPLE OLD GOLD BUYBACKS:', oldGold)

  const invoices = await prisma.salesInvoice.findMany({
    select: { id: true, invoiceNumber: true, status: true },
    take: 5,
  })
  console.log('SAMPLE SALES INVOICES:', invoices)

  await prisma.$disconnect()
}

main().catch(console.error)

