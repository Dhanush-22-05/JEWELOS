import { prisma } from '../lib/prisma'

async function main() {
  const hallmarks = await prisma.qualityHallmarkLog.findMany()
  console.log('HALLMARKS:', JSON.stringify(hallmarks, null, 2))

  const scales = await prisma.qualityWeighingScale.findMany({ include: { calibrations: true } })
  console.log('SCALES:', JSON.stringify(scales, null, 2))

  const assays = await prisma.qualityPurityAssay.findMany()
  console.log('ASSAYS:', JSON.stringify(assays, null, 2))
}

main().finally(() => prisma.$disconnect())
