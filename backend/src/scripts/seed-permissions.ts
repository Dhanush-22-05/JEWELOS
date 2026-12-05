import { PrismaClient } from '@prisma/client'
import { StandardPermissions } from '../common/constants/permissions'
import { prisma as defaultPrisma } from '../lib/prisma'

export async function seedPermissions(prisma: PrismaClient = defaultPrisma) {
  console.log('Seeding standard and module permissions into database...')

  // 1. Seed all StandardPermissions in batch (avoids 170+ sequential round-trips on startup)
  const permissionEntries = Object.entries(StandardPermissions).map(([key, code]) => ({
    code,
    description: `Permission to perform ${key.toLowerCase().replace(/_/g, ' ')}`,
  }))

  const existingPerms = await prisma.permission.findMany({
    select: { code: true, description: true },
  })
  const existingPermMap = new Map(existingPerms.map((p) => [p.code, p.description]))

  const missingPerms = permissionEntries.filter((p) => !existingPermMap.has(p.code))
  if (missingPerms.length > 0) {
    await prisma.permission.createMany({
      data: missingPerms,
      skipDuplicates: true,
    })
  }

  const changedPerms = permissionEntries.filter(
    (p) => existingPermMap.has(p.code) && existingPermMap.get(p.code) !== p.description
  )
  for (const perm of changedPerms) {
    await prisma.permission.update({
      where: { code: perm.code },
      data: { description: perm.description },
    })
  }

  console.log(`Synchronized ${permissionEntries.length} permissions (${missingPerms.length} added, ${changedPerms.length} updated).`)

  const rolePermissionPairs: Array<{ roleId: string; permissionCode: string }> = []

  // 2. Map all permissions to OWNER and ADMIN roles
  const adminRoles = await prisma.role.findMany({
    where: { code: { in: ['OWNER', 'ADMIN'] } },
    select: { id: true },
  })
  console.log(`Found ${adminRoles.length} roles (OWNER / ADMIN) to sync with all permissions.`)
  for (const role of adminRoles) {
    for (const perm of permissionEntries) {
      rolePermissionPairs.push({ roleId: role.id, permissionCode: perm.code })
    }
  }

  // 3. Map standard operational permissions to MANAGER roles
  const managerRoles = await prisma.role.findMany({
    where: { code: { in: ['MANAGER', 'BRANCH_MANAGER', 'HR_MANAGER'] } },
    select: { id: true },
  })

  const managerPermCodes = [
    StandardPermissions.SALES_VIEW,
    StandardPermissions.SALES_CREATE,
    StandardPermissions.SALES_UPDATE,
    StandardPermissions.SALES_APPROVE,
    StandardPermissions.SALES_PRINT,
    StandardPermissions.SALES_POST,
    StandardPermissions.SALES_RETURN,
    StandardPermissions.SALES_EXCHANGE,
    StandardPermissions.SALES_PAYMENT,
    StandardPermissions.SALES_EXPORT,
    StandardPermissions.CUSTOMERS_VIEW,
    StandardPermissions.CUSTOMERS_CREATE,
    StandardPermissions.CUSTOMERS_UPDATE,
    StandardPermissions.CAMPAIGNS_READ,
    StandardPermissions.CAMPAIGNS_CREATE,
    StandardPermissions.CAMPAIGNS_SEND,
    StandardPermissions.CAMPAIGNS_EXPORT,
    StandardPermissions.INVENTORY_VIEW,
    StandardPermissions.BRANCHES_VIEW,
    StandardPermissions.GOLD_VIEW,
    StandardPermissions.METALS_VIEW,
    StandardPermissions.DIAMONDS_VIEW,
    StandardPermissions.DIAMONDS_CREATE,
    StandardPermissions.GEMSTONES_VIEW,
    StandardPermissions.GEMSTONES_CREATE,
    StandardPermissions.GEMSTONES_UPDATE,
    StandardPermissions.DESIGNS_VIEW,
    StandardPermissions.DESIGNS_CREATE,
    StandardPermissions.DESIGNS_UPDATE,
    StandardPermissions.CAD_VIEW,
    StandardPermissions.CAD_CREATE,
    StandardPermissions.CAD_UPDATE,
    StandardPermissions.CAD_APPROVE,
    StandardPermissions.HR_EXPENSE_APPROVE,
    StandardPermissions.COLLECTIONS_VIEW,
    StandardPermissions.COLLECTIONS_CREATE,
    StandardPermissions.COLLECTIONS_UPDATE,
    StandardPermissions.MANUFACTURING_VIEW,
    StandardPermissions.BOM_VIEW,
    StandardPermissions.JOB_CARD_VIEW,
    StandardPermissions.KARIGAR_VIEW,
    'tags:read',
    'customers:read',
  ]

  for (const role of managerRoles) {
    for (const code of managerPermCodes) {
      rolePermissionPairs.push({ roleId: role.id, permissionCode: code })
    }
  }
  console.log(`Queued ${managerRoles.length} MANAGER roles for operational permissions.`)

  // Finance can review claim records and record payments; it cannot approve claims.
  const financeRoles = await prisma.role.findMany({
    where: { code: { in: ['FINANCE', 'FINANCE_MANAGER', 'ACCOUNTANT', 'ACCOUNTS_MANAGER'] } },
    select: { id: true },
  })
  for (const role of financeRoles) {
    for (const code of [StandardPermissions.HR_VIEW, StandardPermissions.HR_EXPENSE_REIMBURSE]) {
      rolePermissionPairs.push({ roleId: role.id, permissionCode: code })
    }
  }

  // 4. Map basic sales & catalog permissions to EMPLOYEE roles
  const employeeRoles = await prisma.role.findMany({
    where: { code: 'EMPLOYEE' },
    select: { id: true },
  })

  const employeePermCodes = [
    StandardPermissions.SALES_VIEW,
    StandardPermissions.SALES_CREATE,
    StandardPermissions.SALES_PRINT,
    StandardPermissions.SALES_POST,
    StandardPermissions.SALES_PAYMENT,
    StandardPermissions.SALES_EXCHANGE,
    StandardPermissions.CUSTOMERS_VIEW,
    StandardPermissions.CUSTOMERS_CREATE,
    StandardPermissions.INVENTORY_VIEW,
    StandardPermissions.DESIGNS_VIEW,
    StandardPermissions.COLLECTIONS_VIEW,
    StandardPermissions.CAD_VIEW,
    'tags:read',
    'customers:read',
  ]

  for (const role of employeeRoles) {
    for (const code of employeePermCodes) {
      rolePermissionPairs.push({ roleId: role.id, permissionCode: code })
    }
  }
  console.log(`Queued ${employeeRoles.length} EMPLOYEE roles for basic sales and design permissions.`)

  // 5. Map designer permissions if DESIGNER role exists
  const designerRoles = await prisma.role.findMany({
    where: { code: { in: ['DESIGNER', 'CAD_DESIGNER'] } },
    select: { id: true },
  })

  const designerPermCodes = [
    StandardPermissions.DESIGNS_VIEW,
    StandardPermissions.DESIGNS_CREATE,
    StandardPermissions.DESIGNS_UPDATE,
    StandardPermissions.CAD_VIEW,
    StandardPermissions.CAD_CREATE,
    StandardPermissions.CAD_UPDATE,
    StandardPermissions.CAD_APPROVE,
    StandardPermissions.COLLECTIONS_VIEW,
    StandardPermissions.COLLECTIONS_CREATE,
    StandardPermissions.COLLECTIONS_UPDATE,
    StandardPermissions.INVENTORY_VIEW,
    StandardPermissions.BOM_VIEW,
  ]

  for (const role of designerRoles) {
    for (const code of designerPermCodes) {
      rolePermissionPairs.push({ roleId: role.id, permissionCode: code })
    }
  }
  if (designerRoles.length > 0) {
    console.log(`Queued ${designerRoles.length} DESIGNER roles for CAD & design permissions.`)
  }

  // 6. Map cashier permissions if CASHIER role exists
  const cashierRoles = await prisma.role.findMany({
    where: { code: 'CASHIER' },
    select: { id: true },
  })

  const cashierPermCodes = [
    StandardPermissions.SALES_VIEW,
    StandardPermissions.SALES_CREATE,
    StandardPermissions.SALES_PRINT,
    StandardPermissions.SALES_POST,
    StandardPermissions.SALES_PAYMENT,
    StandardPermissions.CUSTOMERS_VIEW,
    'tags:read',
    'customers:read',
  ]

  for (const role of cashierRoles) {
    for (const code of cashierPermCodes) {
      rolePermissionPairs.push({ roleId: role.id, permissionCode: code })
    }
  }
  if (cashierRoles.length > 0) {
    console.log(`Queued ${cashierRoles.length} CASHIER roles for billing permissions.`)
  }

  if (rolePermissionPairs.length > 0) {
    await prisma.rolePermission.createMany({
      data: rolePermissionPairs,
      skipDuplicates: true,
    })
  }

  console.log('Successfully seeded all system permissions and mapped to roles.')
}

if (process.argv[1]?.includes('seed-permissions')) {
  seedPermissions()
    .catch((err) => {
      console.error('Error seeding permissions:', err)
      process.exit(1)
    })
    .finally(async () => {
      await defaultPrisma.$disconnect()
    })
}
