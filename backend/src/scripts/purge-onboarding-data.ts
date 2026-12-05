import 'dotenv/config'
import { PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()

async function main() {
  const result = await prisma.onboardingApplication.deleteMany({ where: { deleteAfter: { lte: new Date() } } })
  process.stdout.write(`Purged ${result.count} expired onboarding application(s).\n`)
}

main().catch(() => {
  console.error('Onboarding retention purge failed. Check database connectivity.')
  process.exitCode = 1
}).finally(async () => prisma.$disconnect())
