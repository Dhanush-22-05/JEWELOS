import path from 'path'
import dotenv from 'dotenv'
dotenv.config({ path: path.resolve(__dirname, '../.env') })

import { prisma } from '../src/lib/prisma'
import { buildLoginUserView } from '../src/auth/login-user'

async function checkLoginView() {
  const user = await prisma.user.findUnique({
    where: { email: 'tvm@gmail.com' },
    include: {
      companyMemberships: {
        include: {
          company: { select: { status: true } },
          role: {
            include: {
              permissions: { select: { permissionCode: true } }
            }
          }
        }
      },
      branchMemberships: {
        include: {
          company: { select: { status: true } },
          branch: { select: { id: true, name: true, status: true } },
          role: {
            include: {
              permissions: { select: { permissionCode: true } }
            }
          }
        }
      }
    }
  })

  if (!user) {
    console.log('User not found')
    return
  }

  const loginUser = buildLoginUserView(user)
  console.log('buildLoginUserView for tvm@gmail.com:')
  console.log(JSON.stringify(loginUser, null, 2))
}

checkLoginView().finally(() => prisma.$disconnect())

