import path from 'path'
import dotenv from 'dotenv'
dotenv.config({ path: path.resolve(__dirname, '../.env') })

import jwt from 'jsonwebtoken'
import { prisma } from '../src/lib/prisma'

const JWT_SECRET = process.env.JWT_SECRET || ''

async function inspectBhuvi() {
  const bhuvi = await prisma.user.findUnique({
    where: { email: 'tvm@gmail.com' },
    select: { id: true, tokenVersion: true }
  })
  if (!bhuvi) {
    console.log('Bhuvi not found')
    return
  }

  const token = jwt.sign(
    { userId: bhuvi.id, tokenVersion: bhuvi.tokenVersion },
    JWT_SECRET,
    { expiresIn: '1d' }
  )

  // 1. GET /api/v1/auth/me
  const resMe = await fetch('http://localhost:3000/api/v1/auth/me', {
    headers: { Authorization: `Bearer ${token}` }
  })
  const jsonMe = await resMe.json()
  console.log('--- GET /api/v1/auth/me ---')
  console.log(JSON.stringify(jsonMe, null, 2))

  // 2. GET /api/v1/branches/authorized
  const resBranches = await fetch('http://localhost:3000/api/v1/branches/authorized', {
    headers: { Authorization: `Bearer ${token}` }
  })
  const jsonBranches = await resBranches.json()
  console.log('--- GET /api/v1/branches/authorized ---')
  console.log(JSON.stringify(jsonBranches, null, 2))
}

inspectBhuvi().finally(() => prisma.$disconnect())

