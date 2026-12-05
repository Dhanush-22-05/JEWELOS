import { prisma } from '../backend/src/lib/prisma'

async function main() {
  const receipts = await prisma.metalReceipt.findMany({ select: { id: true, receiptNumber: true, companyId: true } })
  console.log('MetalReceipts:', receipts)
  const issues = await prisma.metalIssue.findMany({ select: { id: true, issueNumber: true, companyId: true } })
  console.log('MetalIssues:', issues)
  const melts = await prisma.metalMelting.findMany({ select: { id: true, meltingNumber: true, companyId: true } })
  console.log('MetalMeltings:', melts)
  const refines = await prisma.metalRefining.findMany({ select: { id: true, refiningNumber: true, companyId: true } })
  console.log('MetalRefinings:', refines)
  const ledgers = await prisma.metalLedgerReference.findMany({ select: { id: true, transactionNumber: true, companyId: true } })
  console.log('MetalLedgerReferences:', ledgers)
  const counters = await prisma.tagCounter.findMany()
  console.log('TagCounters:', counters)
  await prisma.$disconnect()
}

main().catch(console.error)
