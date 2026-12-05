import { prisma } from '../lib/prisma'

async function main() {
  const [
    totalTags,
    tagsWithHuid,
    hallmarkLogs,
    hallmarkLoggedByStatus,
    assays,
    scales,
    calibrations,
    inventoryItems,
  ] = await Promise.all([
    prisma.tag.count(),
    prisma.tag.count({ where: { huid: { not: null } } }),
    prisma.qualityHallmarkLog.count(),
    prisma.qualityHallmarkLog.groupBy({ by: ['status'], _count: true }),
    prisma.qualityPurityAssay.count(),
    prisma.qualityWeighingScale.count(),
    prisma.qualityScaleCalibration.count(),
    prisma.inventoryItem.count(),
  ])

  console.log(JSON.stringify({
    totalTags,
    tagsWithHuid,
    hallmarkLogs,
    hallmarkLoggedByStatus,
    assays,
    scales,
    calibrations,
    inventoryItems,
  }, null, 2))
}

main().finally(() => prisma.$disconnect())
