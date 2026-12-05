import { Prisma } from '@prisma/client'
import bcrypt from 'bcryptjs'
import { createInterface } from 'node:readline/promises'
import { stdin, stdout } from 'node:process'
import { userInfo } from 'node:os'
import { prisma } from '../lib/prisma'
import { readHiddenInput } from './read-hidden-input'
import { validateResetPassword } from './password-reset-policy'

const email = process.argv[2]?.trim().toLowerCase()
const newEmail = process.argv[3]?.trim().toLowerCase()
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

class SafeResetError extends Error {}

async function main() {
  if (!email || !emailPattern.test(email)) {
    throw new SafeResetError('Usage: npm run reset-owner-password -- <current-owner-email> [new-owner-email]')
  }
  if (process.argv.length > 3 && (!newEmail || !emailPattern.test(newEmail))) {
    throw new SafeResetError('The optional new email address is invalid.')
  }
  if (newEmail && newEmail === email) {
    throw new SafeResetError('The new email address must differ from the current email.')
  }
  if (!stdin.isTTY) {
    throw new SafeResetError('Run this command from an interactive terminal.')
  }

  const user = await prisma.user.findUnique({
    where: { email },
    select: { id: true },
  })
  if (!user) throw new SafeResetError('No eligible active Owner account was found.')

  if (newEmail) {
    const conflictingUser = await prisma.user.findFirst({
      where: { email: { equals: newEmail, mode: 'insensitive' } },
      select: { id: true },
    })
    if (conflictingUser && conflictingUser.id !== user.id) {
      throw new SafeResetError('The requested email address is already associated with another account.')
    }
  }

  const memberships = await prisma.userCompanyMembership.findMany({
    where: { userId: user.id },
    select: {
      company: { select: { status: true } },
      role: { select: { code: true } },
    },
  })
  if (!memberships.some(membership => membership.company.status === 'ACTIVE' && membership.role.code === 'OWNER')) {
    throw new SafeResetError('No eligible active Owner account was found.')
  }

  const originalMemberships = await prisma.user.findUnique({
    where: { id: user.id },
    select: {
      companyMemberships: { select: { companyId: true, roleId: true } },
      branchMemberships: { select: { companyId: true, branchId: true, roleId: true } },
    },
  })
  if (!originalMemberships) throw new SafeResetError('No eligible active Owner account was found.')

  const readline = createInterface({ input: stdin, output: stdout })
  let confirmationPhrase = ''
  try {
    confirmationPhrase = await readline.question(newEmail
      ? `Type UPDATE OWNER EMAIL AND RESET PASSWORD to confirm changing the Owner email to ${newEmail}: `
      : 'Type RESET to confirm the Owner password reset: ')
  } finally {
    readline.close()
  }
  const expectedConfirmation = newEmail ? 'UPDATE OWNER EMAIL AND RESET PASSWORD' : 'RESET'
  if (confirmationPhrase !== expectedConfirmation) {
    throw new SafeResetError('Credential update cancelled.')
  }

  let password = ''
  let confirmation = ''
  let passwordHash = ''
  try {
    password = await readHiddenInput('New password (input hidden): ')
    confirmation = await readHiddenInput('Confirm new password (input hidden): ')
    const validationError = validateResetPassword(password, confirmation)
    if (validationError) throw new SafeResetError(validationError)

    passwordHash = await bcrypt.hash(password, 12)
    await prisma.$transaction(async tx => {
      const existingUser = await tx.user.findUnique({
        where: { id: user.id },
        select: { email: true },
      })
      if (!existingUser) throw new SafeResetError('Owner account no longer exists; update cancelled.')

      if (newEmail && existingUser.email !== email) {
        throw new SafeResetError('Owner email changed while preparing the update; update cancelled.')
      }
      if (newEmail) {
        const conflictingUser = await tx.user.findFirst({
          where: {
            email: { equals: newEmail, mode: 'insensitive' },
            id: { not: user.id },
          },
          select: { id: true },
        })
        if (conflictingUser) {
          throw new SafeResetError('The requested email address is already associated with another account.')
        }
      }

      const currentMemberships = await tx.userCompanyMembership.findMany({
        where: { userId: user.id },
        select: {
          company: { select: { status: true } },
          role: { select: { code: true } },
        },
      })
      if (!currentMemberships.some(membership => membership.company.status === 'ACTIVE'
          && membership.role.code === 'OWNER')) {
        throw new SafeResetError('Owner membership changed; password reset cancelled.')
      }

      const updatedUser = await tx.user.update({
        where: { id: user.id },
        data: {
          ...(newEmail ? { email: newEmail } : {}),
          password: passwordHash,
          tokenVersion: { increment: 1 },
        },
        select: { email: true },
      })
      if (updatedUser.email !== (newEmail ?? email)) {
        throw new SafeResetError('Credential update verification failed; transaction cancelled.')
      }

      const updatedMemberships = await tx.user.findUnique({
        where: { id: user.id },
        select: {
          companyMemberships: { select: { companyId: true, roleId: true } },
          branchMemberships: { select: { companyId: true, branchId: true, roleId: true } },
        },
      })
      const sorted = (values: string[]) => values.sort()
      const originalCompanyLinks = sorted(originalMemberships.companyMemberships
        .map(({ companyId, roleId }) => `${companyId}:${roleId}`))
      const updatedCompanyLinks = sorted(updatedMemberships?.companyMemberships
        .map(({ companyId, roleId }) => `${companyId}:${roleId}`) ?? [])
      const originalBranchLinks = sorted(originalMemberships.branchMemberships
        .map(({ companyId, branchId, roleId }) => `${companyId}:${branchId}:${roleId}`))
      const updatedBranchLinks = sorted(updatedMemberships?.branchMemberships
        .map(({ companyId, branchId, roleId }) => `${companyId}:${branchId}:${roleId}`) ?? [])
      if (JSON.stringify(originalCompanyLinks) !== JSON.stringify(updatedCompanyLinks)
          || JSON.stringify(originalBranchLinks) !== JSON.stringify(updatedBranchLinks)) {
        throw new SafeResetError('Owner memberships changed during verification; transaction cancelled.')
      }

      await tx.securityAuditEvent.create({
        data: {
          userId: user.id,
          action: newEmail ? 'OWNER_CREDENTIALS_UPDATED' : 'OWNER_PASSWORD_RESET',
          actor: userInfo().username,
        },
      })
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable })

    stdout.write(newEmail
      ? 'Owner email and password updated. Existing sessions have been revoked.\n'
      : 'Owner password reset completed. Existing sessions have been revoked.\n')
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      throw new SafeResetError('The requested email address became associated with another account; no changes were made.')
    }
    throw error
  } finally {
    password = ''
    confirmation = ''
    passwordHash = ''
  }
}

main()
  .catch(error => {
    const message = error instanceof SafeResetError ? error.message : 'An unexpected database or runtime error occurred.'
    console.error(`Owner password reset failed: ${message} No password values were logged.`)
    process.exitCode = 1
  })
  .finally(() => prisma.$disconnect())
