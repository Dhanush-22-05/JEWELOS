import { prisma } from '../lib/prisma'

export const standardScrapProducts = [
  {
    sku: 'SCRAP-GOLD-24K',
    name: '24K Pure Gold Scrap & Bullion Grain (999)',
    productType: 'RAW_MATERIAL',
    metalType: 'GOLD',
    purity: '24K (999)',
    unit: 'GRAM',
    costPrice: 7900,
    sellingPrice: 8200,
  },
  {
    sku: 'SCRAP-GOLD-22K',
    name: '22K Gold Scrap & Dust Recovery (916)',
    productType: 'RAW_MATERIAL',
    metalType: 'GOLD',
    purity: '22K (916)',
    unit: 'GRAM',
    costPrice: 7250,
    sellingPrice: 7500,
  },
  {
    sku: 'SCRAP-GOLD-18K',
    name: '18K Gold Scrap & Filings Recovery (750)',
    productType: 'RAW_MATERIAL',
    metalType: 'GOLD',
    purity: '18K (750)',
    unit: 'GRAM',
    costPrice: 5950,
    sellingPrice: 6200,
  },
  {
    sku: 'SCRAP-GOLD-14K',
    name: '14K Gold Scrap Recovery (585)',
    productType: 'RAW_MATERIAL',
    metalType: 'GOLD',
    purity: '14K (585)',
    unit: 'GRAM',
    costPrice: 4600,
    sellingPrice: 4800,
  },
  {
    sku: 'SCRAP-SILVER-999',
    name: '999 Fine Silver Scrap & Bullion',
    productType: 'RAW_MATERIAL',
    metalType: 'SILVER',
    purity: '999',
    unit: 'GRAM',
    costPrice: 95,
    sellingPrice: 105,
  },
  {
    sku: 'SCRAP-SILVER-925',
    name: '925 Sterling Silver Scrap & Dust',
    productType: 'RAW_MATERIAL',
    metalType: 'SILVER',
    purity: '925',
    unit: 'GRAM',
    costPrice: 88,
    sellingPrice: 98,
  },
  {
    sku: 'SCRAP-PLAT-950',
    name: '950 Platinum Scrap & Recovery',
    productType: 'RAW_MATERIAL',
    metalType: 'PLATINUM',
    purity: '950',
    unit: 'GRAM',
    costPrice: 3800,
    sellingPrice: 4100,
  },
]

export async function ensureStandardScrapProductsForCompany(companyId: string) {
  let createdCount = 0
  for (const item of standardScrapProducts) {
    const existing = await prisma.product.findFirst({
      where: {
        companyId,
        OR: [
          { sku: item.sku },
          { name: item.name },
          {
            metalType: item.metalType,
            purity: item.purity,
            unit: item.unit,
            productType: item.productType,
          },
        ],
      },
    })

    if (!existing) {
      await prisma.product.create({
        data: {
          ...item,
          companyId,
          status: 'ACTIVE',
          grossWeight: 0,
          netWeight: 0,
          fineWeight: 0,
          stoneWeight: 0,
          taxRate: 3,
          hsnCode: '7113',
        },
      })
      createdCount++
      console.log(`Created ${item.sku} for company ${companyId}`)
    } else {
      console.log(`Product ${item.sku} already exists for company ${companyId}: ${existing.id}`)
    }
  }
  return createdCount
}

async function main() {
  const targetCompanyId = 'cmur6n8zq0001yrhme2umaf3i' // JewelOS Jewellery ERP
  console.log(`Ensuring standard scrap products for company ${targetCompanyId}...`)
  const count = await ensureStandardScrapProductsForCompany(targetCompanyId)
  console.log(`Seeded ${count} standard scrap products for ${targetCompanyId}.`)
}

if (require.main === module) {
  main()
    .catch(console.error)
    .finally(() => prisma.$disconnect())
}

