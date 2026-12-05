import '../backend/node_modules/dotenv/config'
import { prisma } from '../backend/src/lib/prisma'

async function main() {
  const users = await prisma.user.findMany({
    take: 10,
    where: { companyMemberships: { some: {} } },
    include: {
      companyMemberships: {
        include: {
          company: { select: { id: true, name: true, status: true } },
          role: { select: { code: true, permissions: { select: { permissionCode: true } } } },
        },
      },
    },
  })
  for (const u of users) {
    const m = u.companyMemberships[0]
    console.log(u.email, '| role:', u.role, '| memberRole:', m?.role.code, '| coStatus:', m?.company.status, '| permsCount:', m?.role.permissions.length, '| hasSalesView:', m?.role.permissions.some(p => p.permissionCode.toLowerCase().includes('sales')))
  }
}

main().catch(console.error).finally(() => prisma.$disconnect())
