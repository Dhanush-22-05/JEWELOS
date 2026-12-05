import { prisma } from '../backend/src/lib/prisma'

async function check() {
  const items = await prisma.inventoryItem.findMany({ 
    where: { itemType: 'GEMSTONE' }, 
    take: 5 
  })
  console.log('Existing gemstone inventory items count:', await prisma.inventoryItem.count({ where: { itemType: 'GEMSTONE' } }))
  console.log('Sample items:', items)

  const receipts = await prisma.gemstoneReceipt.findMany({ take: 5 })
  console.log('Gemstone receipts count:', await prisma.gemstoneReceipt.count())
  console.log('Sample receipts:', receipts)

  const ledgers = await prisma.stoneGemLedgerReference.findMany({ 
    where: { stoneType: 'GEMSTONE' }, 
    take: 5 
  })
  console.log('StoneGemLedgerReference GEMSTONE count:', await prisma.stoneGemLedgerReference.count({ where: { stoneType: 'GEMSTONE' } }))
  console.log('Sample ledgers:', ledgers)
}

check()
  .catch(console.error)
  .finally(() => prisma.$disconnect())
