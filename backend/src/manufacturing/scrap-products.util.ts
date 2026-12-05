import type { Prisma } from '@prisma/client'
import { prisma } from '../lib/prisma'

export const STANDARD_SCRAP_PRODUCTS = [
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

export async function ensureStandardScrapProductsForCompany(
  companyId: string,
  client: Prisma.TransactionClient | typeof prisma = prisma
) {
  if (!companyId) return 0
  const existingCount = await client.product.count({
    where: {
      companyId,
      unit: { in: ['GRAM', 'GRAMS', 'G', 'gram', 'grams', 'g'] },
      productType: { in: ['RAW_MATERIAL', 'GOLD_BULLION', 'SILVER_BULLION', 'PLATINUM_BULLION', 'SCRAP'] },
    },
  })
  if (existingCount >= 7) return 0

  let createdCount = 0
  const companySuffix = companyId.slice(-6).toUpperCase()

  for (const item of STANDARD_SCRAP_PRODUCTS) {
    const existing = await client.product.findFirst({
      where: {
        companyId,
        OR: [
          { sku: item.sku },
          { sku: `${item.sku}-${companySuffix}` },
          { name: item.name },
          {
            metalType: item.metalType,
            purity: item.purity,
            unit: item.unit,
            productType: item.productType,
          },
        ],
      },
      select: { id: true },
    })

    if (!existing) {
      const skuCollision = await client.product.findUnique({
        where: { sku: item.sku },
        select: { id: true },
      })
      const finalSku = skuCollision ? `${item.sku}-${companySuffix}` : item.sku

      await client.product.create({
        data: {
          ...item,
          sku: finalSku,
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
    }
  }
  return createdCount
}
