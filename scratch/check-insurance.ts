import { prisma } from '../backend/src/lib/prisma'

async function main() {
  const policies = await prisma.$queryRawUnsafe(`SELECT * FROM "InsurancePolicy";`)
  console.log('Insurance policies in DB:', policies)
  const companies = await prisma.$queryRawUnsafe(`SELECT id, name FROM "Company";`)
  console.log('Companies in DB:', companies)
}

main().catch(console.error).finally(() => prisma.$disconnect())
