import dotenv from 'dotenv'
import path from 'path'
dotenv.config({ path: path.resolve(__dirname, '../../.env') })

import { prisma } from '../lib/prisma'

async function main() {
  const diamonds = await prisma.diamondMaster.findMany()
  console.log('Total diamonds in DB:', diamonds.length)
  if (diamonds.length > 0 && diamonds[0]) {
    console.log('Sample diamond:', diamonds[0])
    console.log('Has barcode column:', 'barcode' in diamonds[0], 'barcode value:', diamonds[0].barcode)
  }
}

main().catch(console.error).finally(() => prisma.$disconnect())
