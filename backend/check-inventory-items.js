require('dotenv').config();
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
  try {
    const items = await prisma.inventoryItem.findMany({
      where: {
        companyId: 'cmur6n8zq0001yrhme2umaf3i'
      },
      select: {
        id: true,
        sku: true,
        itemCode: true,
        name: true,
        itemType: true,
        purity: true,
        unit: true,
        productId: true,
        product: { select: { id: true, name: true, productType: true, unit: true } }
      }
    });

    console.log(`Total inventory items: ${items.length}`);
    items.forEach(item => {
      console.log(item);
    });
  } catch (err) {
    console.error('ERROR:', err);
  } finally {
    await prisma.$disconnect();
  }
}

main();

