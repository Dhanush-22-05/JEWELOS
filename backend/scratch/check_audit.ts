import { prisma } from '../src/lib/prisma'

async function main() {
  const events = await prisma.securityAuditEvent.findMany({
    orderBy: { createdAt: 'desc' },
    take: 20
  })
  console.log(events)
}

main().finally(() => prisma.$disconnect())

