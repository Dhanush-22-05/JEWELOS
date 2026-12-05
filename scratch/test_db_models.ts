import { prisma } from '../backend/src/lib/prisma'

async function main() {
  const accountCount = await prisma.account.count()
  const mappingCount = await prisma.accountMapping.count()
  const journalEntryCount = await prisma.journalEntry.count()
  const journalLineCount = await prisma.journalLine.count()

  console.log('Database and Prisma Models Verified:')
  console.log(`- Accounts in DB: ${accountCount}`)
  console.log(`- Account Mappings in DB: ${mappingCount}`)
  console.log(`- Journal Entries in DB: ${journalEntryCount}`)
  console.log(`- Journal Lines in DB: ${journalLineCount}`)
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('Prisma DB error:', err)
    process.exit(1)
  })
