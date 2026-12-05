import { PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()

async function main() {
  const roles = await prisma.role.findMany({
    select: {
      id: true,
      companyId: true,
      code: true,
      name: true,
      _count: {
        select: {
          permissions: true,
          companyMembers: true,
          branchMembers: true,
        },
      },
    },
  })
  console.log('Roles Count:', roles.length)
  console.log('Roles:', JSON.stringify(roles, null, 2))

  const users = await prisma.user.findMany({
    select: {
      id: true,
      email: true,
      companyMemberships: {
        select: {
          companyId: true,
          company: { select: { name: true, status: true } },
          role: { select: { code: true, name: true } },
        },
      },
      branchMemberships: {
        select: {
          companyId: true,
          branchId: true,
          branch: { select: { name: true, status: true } },
          role: { select: { code: true, name: true } },
        },
      },
    },
  })
  console.log('Users Count:', users.length)
  console.log('Users:', JSON.stringify(users, null, 2))

  const companyId = 'cmur6n8zq0001yrhme2umaf3i'
  const customers = await prisma.customer.findMany({ where: { companyId }, select: { id: true, firstName: true, lastName: true, mobile: true } })
  console.log('Customers in primary company:', JSON.stringify(customers, null, 2))
  const products = await prisma.product.findMany({ where: { companyId }, select: { id: true, name: true, metalType: true, purity: true, productType: true, costPrice: true, sellingPrice: true } })
  console.log('Products in primary company:', JSON.stringify(products, null, 2))
  const start = new Date(2026, 9, 1, 0, 0, 0, 0)
  const end = new Date(2026, 9, 16, 23, 59, 59, 999)
  console.log('Query start:', start.toISOString(), 'end:', end.toISOString())
  
  const q3 = await prisma.salesInvoice.findMany({
    where: {
      OR: [{}],
    },
  })
  console.log('Query findMany({ where: { OR: [{}] } }): count =', q3.length)

  const q4 = await prisma.salesInvoice.findMany({
    where: {
      companyId: 'cmur6n8zq0001yrhme2umaf3i',
    },
  })
  console.log('Query findMany({ where: { companyId } }): count =', q4.length)
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect())
