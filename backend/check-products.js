require('dotenv').config();
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
  try {
    const products = await prisma.product.findMany({
      where: {
        OR: [
          { companyId: 'cmur6n8zq0001yrhme2umaf3i' },
          { companyId: null }
        ]
      },
      select: {
        id: true,
        sku: true,
        name: true,
        productType: true,
        metalType: true,
        purity: true,
        unit: true,
        status: true
      }
    });

    console.log(`Total products in company: ${products.length}`);
    products.forEach(p => {
      console.log(p);
    });
  } catch (err) {
    console.error('ERROR:', err);
  } finally {
    await prisma.$disconnect();
  }
}

main();

