import { prisma } from '../backend/src/lib/prisma'

async function run() {
  const users = await prisma.user.findMany({
    select: {
      id: true,
      email: true,
      name: true,
      role: true,
      mustSetPassword: true,
      password: true,
      companyMemberships: { select: { company: { select: { name: true, status: true } } } },
      branchMemberships: { select: { branch: { select: { name: true, status: true } } } },
    },
  })
  console.log('Total users:', users.length)
  for (const u of users) {
    if (u.email.includes('sankar') || u.email.includes('tvm') || u.email.includes('admin') || u.email.includes('owner')) {
      console.log({
        id: u.id,
        email: u.email,
        name: u.name,
        role: u.role,
        mustSetPassword: u.mustSetPassword,
        hasPassword: !!u.password,
        companies: u.companyMemberships.map((c) => `${c.company.name} (${c.company.status})`),
        branches: u.branchMemberships.map((b) => `${b.branch.name} (${b.branch.status})`),
      })
    }
  }
  await prisma.$disconnect()
}

run().catch(console.error)

