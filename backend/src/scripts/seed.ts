import 'dotenv/config'
import { randomBytes } from 'node:crypto'
import { PrismaClient } from '@prisma/client'
import bcrypt from 'bcryptjs'

const prisma = new PrismaClient()

async function main() {
  const email = (process.env.OWNER_EMAIL || 'admin@jewelos.local').trim().toLowerCase()
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error('OWNER_EMAIL must be a valid email address.')
  }

  const existingUser = await prisma.user.findUnique({ where: { email } })
  if (existingUser) {
    console.log('That account already exists. No password or role was changed.')
    return
  }

  const suppliedPassword = process.env.OWNER_PASSWORD
  if (suppliedPassword && (suppliedPassword.length < 12 || Buffer.byteLength(suppliedPassword, 'utf8') > 72)) {
    throw new Error('OWNER_PASSWORD must be between 12 and 72 UTF-8 bytes.')
  }

  const generatedPassword = suppliedPassword ? undefined : randomBytes(32).toString('base64url')
  const password = suppliedPassword || generatedPassword!
  const passwordHash = await bcrypt.hash(password, 12)

  await prisma.user.create({
    data: {
      email,
      password: passwordHash,
      name: 'JewelOS Owner',
      role: 'OWNER',
      permissions: ['READ', 'WRITE', 'CHANGE_PRICE', 'DELETE', 'APPROVE']
    }
  })

  console.log(`Created OWNER account for ${email}.`)
  if (generatedPassword) {
    process.stdout.write(`One-time generated password (store securely now): ${generatedPassword}\n`)
  }
}

main()
  .catch(() => {
    console.error('Owner account creation failed. Check database connectivity and that the approved User table exists.')
    process.exitCode = 1
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
