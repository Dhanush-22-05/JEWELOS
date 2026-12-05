const { PrismaClient } = require('../backend/node_modules/@prisma/client');
const prisma = new PrismaClient();

async function main() {
  const items = await prisma.inventoryItem.findMany({
    where: {
      OR: [
        { itemCode: { contains: 'MRCP' } },
        { itemCode: { contains: 'MELT' } },
        { sku: { contains: 'MRCP' } },
        { sku: { contains: 'MELT' } }
      ]
    },
    include: {
      product: true
    }
  });
  console.log(JSON.stringify(items, null, 2));
}

main().catch(console.error).finally(() => prisma.$disconnect());

