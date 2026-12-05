import { prisma } from '../src/lib/prisma'
import { isOrganizationAdmin, isUserAuthorizedForBranch } from '../src/middleware/authorization'

async function inspectUser(email: string) {
  const user = await prisma.user.findUnique({
    where: { email },
    include: {
      companyMemberships: {
        include: {
          company: true,
          role: {
            include: { permissions: true }
          }
        }
      },
      branchMemberships: {
        include: {
          company: true,
          branch: true,
          role: {
            include: { permissions: true }
          }
        }
      }
    }
  })

  if (!user) {
    console.log(`User ${email} not found!`)
    return
  }

  const grants = [
    ...user.companyMemberships
      .filter(m => m.company.status === 'ACTIVE')
      .map(m => ({
        companyId: m.companyId,
        roleCode: m.role.code,
        permissions: m.role.permissions.map(p => p.permissionCode)
      })),
    ...user.branchMemberships
      .filter(m => m.company.status === 'ACTIVE' && m.branch.status === 'ACTIVE')
      .map(m => ({
        companyId: m.companyId,
        branchId: m.branchId,
        roleCode: m.role.code,
        permissions: m.role.permissions.map(p => p.permissionCode)
      }))
  ]

  const authUser = { id: user.id, grants }
  const isOrgAdmin = isOrganizationAdmin(authUser)

  console.log(`=== ${user.name} (${user.email}) ===`)
  console.log('User.role in DB:', user.role)
  console.log('isOrganizationAdmin(authUser):', isOrgAdmin)
  console.log('companyMemberships count:', user.companyMemberships.length)
  console.log('branchMemberships count:', user.branchMemberships.length)
  for (const bm of user.branchMemberships) {
    console.log(` - Branch: ${bm.branch.name} (${bm.branchId}), Role: ${bm.role.code}`)
  }

  // Check what getAuthorizedBranches would do:
  const companyIds = Array.from(new Set(grants.map(g => g.companyId).filter(Boolean)))
  const primaryCompanyId = companyIds[0] || null

  let branches: Array<{ id: string; name: string; code?: string; status: string }> = []
  if (isOrgAdmin && primaryCompanyId) {
    branches = await prisma.branch.findMany({
      where: { companyId: primaryCompanyId, status: 'ACTIVE' },
      select: { id: true, name: true, status: true }
    })
  } else {
    const assignedBranchIds = Array.from(new Set(grants.map(g => g.branchId).filter(Boolean)))
    if (assignedBranchIds.length > 0) {
      branches = await prisma.branch.findMany({
        where: { id: { in: assignedBranchIds as string[] }, status: 'ACTIVE' },
        select: { id: true, name: true, status: true }
      })
    }
  }

  console.log('Authorized branches list returned by controller:', branches.map(b => `${b.name} (${b.id})`))

  // Test isUserAuthorizedForBranch for Main Branch
  const mainBranch = await prisma.branch.findFirst({ where: { name: 'Main Branch' } })
  if (mainBranch) {
    const authForMain = isUserAuthorizedForBranch(authUser, mainBranch.id)
    console.log(`isUserAuthorizedForBranch('${mainBranch.name}'):`, authForMain)
  }
}

async function main() {
  await inspectUser('tvm@gmail.com')
  console.log('\n----------------------------------------\n')
  await inspectUser('sankardhanush93@gmail.com')
}

main().finally(() => prisma.$disconnect())

