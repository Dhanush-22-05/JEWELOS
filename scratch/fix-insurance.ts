import { prisma } from '../backend/src/lib/prisma'

async function main() {
  const mainCo = await prisma.company.findFirst()
  if (!mainCo) throw new Error('No company found')
  console.log('Main company ID:', mainCo.id)
  const result = await prisma.$executeRawUnsafe(
    `UPDATE "InsurancePolicy" SET "companyId" = $1 WHERE "companyId" NOT IN (SELECT id FROM "Company");`,
    mainCo.id
  )
  console.log(`Updated ${result} orphaned InsurancePolicy records to valid companyId ${mainCo.id}`)
}

main().catch(console.error).finally(() => prisma.$disconnect())
