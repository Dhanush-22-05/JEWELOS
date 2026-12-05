import { prisma } from '../src/lib/prisma'
import { isOrganizationAdmin, isUserAuthorizedForBranch } from '../src/middleware/authorization'

async function check() {
  const users = await prisma.user.findMany({
    where: {
      OR: [
        { email: { contains: 'tvm' } },
        { email: { contains: 'dhanush' } },
        { email: { contains: 'sankar' } },
        { branchMemberships: { some: { branchId: 'cmvj76cut0001qb1v68ylrdrm' } } }
      ]
    },
    select: {
      id: true,
      email: true,
      name: true,
      role: true,
      companyMemberships: {
        select: {
          companyId: true,
          company: { select: { name: true, status: true } },
          role: {
            select: {
              code: true,
              permissions: { select: { permissionCode: true } }
            }
          }
        }
      },
      branchMemberships: {
        select: {
          companyId: true,
          branchId: true,
          branch: { select: { id: true, name: true, status: true } },
          company: { select: { name: true, status: true } },
          role: {
            select: {
              code: true,
              permissions: { select: { permissionCode: true } }
            }
          }
        }
      }
    }
  })

  console.log('Target Users:', JSON.stringify(users, null, 2))
}

check().then(() => prisma.$disconnect()).catch(e => {
  console.error(e)
  return prisma.$disconnect()
})

