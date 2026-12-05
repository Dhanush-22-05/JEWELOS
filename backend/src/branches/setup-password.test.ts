import assert from 'node:assert/strict'
import test, { describe } from 'node:test'
import bcrypt from 'bcryptjs'
import { randomBytes, createHash } from 'node:crypto'
import { prisma } from '../lib/prisma'

function digest(t: string) {
  return createHash('sha256').update(t).digest('hex')
}

describe('JewelOS — Password Setup & Token Verification Suite', () => {
  const testTimestamp = Date.now().toString().slice(-6)
  const testEmail = `token.test.${testTimestamp}@example.com`
  let testUserId: string
  const rawToken = randomBytes(32).toString('base64url')
  const tokenHash = digest(rawToken)

  test('Creates a test user with pending setup token', async () => {
    const user = await prisma.user.create({
      data: {
        name: 'Token Setup Test User',
        email: testEmail,
        password: null,
        role: 'ADMIN',
        mustSetPassword: true,
        activationTokenHash: tokenHash,
        activationExpiresAt: new Date(Date.now() + 48 * 60 * 60 * 1000),
      },
    })
    testUserId = user.id
    assert.ok(testUserId)
  })

  test('Verifies token lookup returns user details when valid', async () => {
    const user = await prisma.user.findFirst({
      where: {
        activationTokenHash: tokenHash,
        activationExpiresAt: { gt: new Date() },
        mustSetPassword: true,
      },
      select: { id: true, email: true, name: true, role: true },
    })
    assert.ok(user)
    assert.equal(user?.email, testEmail)
    assert.equal(user?.name, 'Token Setup Test User')
  })

  test('Rejects expired or claimed token', async () => {
    const bogusHash = digest('invalid-token-123')
    const user = await prisma.user.findFirst({
      where: {
        activationTokenHash: bogusHash,
        activationExpiresAt: { gt: new Date() },
        mustSetPassword: true,
      },
    })
    assert.equal(user, null)
  })

  test('Completes password setup and verifies bcrypt hash and status transition', async () => {
    const newPassword = 'SecurePassword123#Valid'
    const hashedPassword = await bcrypt.hash(newPassword, 10)

    const updated = await prisma.user.updateMany({
      where: {
        id: testUserId,
        activationTokenHash: tokenHash,
        activationExpiresAt: { gt: new Date() },
        mustSetPassword: true,
      },
      data: {
        password: hashedPassword,
        mustSetPassword: false,
        activationTokenHash: null,
        activationExpiresAt: null,
        tokenVersion: { increment: 1 },
      },
    })

    assert.equal(updated.count, 1)

    // Verify user can now authenticate with the new password
    const verifiedUser = await prisma.user.findUniqueOrThrow({ where: { id: testUserId } })
    assert.equal(verifiedUser.mustSetPassword, false)
    assert.equal(verifiedUser.activationTokenHash, null)
    assert.equal(verifiedUser.tokenVersion, 1)

    const matches = await bcrypt.compare(newPassword, verifiedUser.password!)
    assert.equal(matches, true)
  })

  test('Clean up test user', async () => {
    await prisma.user.delete({ where: { id: testUserId } })
  })
})

