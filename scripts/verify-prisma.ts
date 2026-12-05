import { prisma } from '../backend/src/lib/prisma'

async function main() {
  const result = await prisma.$queryRaw<Array<{ connected: number; current_database: string }>>`
    SELECT 1 as connected, current_database();
  `
  console.log('✅ Prisma Query Verification:', JSON.stringify(result))
  await prisma.$disconnect()
}

main().catch((err) => {
  console.error('❌ Prisma Query Failed:', err)
  process.exit(1)
})

