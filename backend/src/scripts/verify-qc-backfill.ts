import { prisma } from '../lib/prisma'

async function main() {
  const count = await prisma.tag.count()
  console.log('Total tags:', count)
  const sample = await prisma.tag.findFirst({ select: { id: true, tagNumber: true, hallmarkStatus: true, huid: true } })
  console.log('Sample tag:', sample)
}

main().finally(() => prisma.$disconnect())
