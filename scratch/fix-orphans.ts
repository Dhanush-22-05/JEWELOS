import { prisma } from '../backend/src/lib/prisma'

async function main() {
  const mainCo = await prisma.company.findFirst()
  if (!mainCo) throw new Error('No company found')
  console.log('Main company ID:', mainCo.id)

  const tables = [
    'ValuableCargo',
    'TransitDispatch',
    'TransitDispatchItem',
    'GatePass',
    'DeliveryStatusHistory',
    'RecipientVerification',
    'DeliveryNote',
    'DeliveryNoteItem',
  ]

  for (const table of tables) {
    try {
      const res = await prisma.$executeRawUnsafe(
        `UPDATE "${table}" SET "companyId" = $1 WHERE "companyId" NOT IN (SELECT id FROM "Company");`,
        mainCo.id
      )
      console.log(`Table ${table}: updated ${res} rows.`)
    } catch (e: any) {
      console.log(`Table ${table}: check skipped or error: ${e.message}`)
    }
  }
}

main().catch(console.error).finally(() => prisma.$disconnect())
