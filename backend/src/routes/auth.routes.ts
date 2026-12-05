import { Router } from 'express'
import { Prisma } from '@prisma/client'
import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import { createHash } from 'node:crypto'
import { prisma } from '../lib/prisma'
import { buildLoginUserView } from '../auth/login-user'
import { requireAuth } from '../middleware/require-auth'
import type { AuthenticatedUser } from '../middleware/authorization'

export const authRoutes = Router()

const JWT_SECRET = process.env.JWT_SECRET
if (!JWT_SECRET || Buffer.byteLength(JWT_SECRET, 'utf8') < 32) {
  throw new Error('JWT_SECRET must be configured with at least 32 bytes.')
}

function digestToken(token: string): string {
  return createHash('sha256').update(token).digest('hex')
}

import { withDbRetry } from '../lib/db-retry'

async function fetchLoginUserWithRetry(email: string) {
  return await withDbRetry(() =>
    prisma.user.findUnique({
      where: { email },
      include: {
        companyMemberships: {
          include: {
            company: { select: { status: true } },
            role: {
              include: {
                permissions: { select: { permissionCode: true } },
              },
            },
          },
        },
        branchMemberships: {
          include: {
            company: { select: { status: true } },
            branch: { select: { id: true, name: true, status: true } },
            role: {
              include: {
                permissions: { select: { permissionCode: true } },
              },
            },
          },
        },
      },
    })
  )
}

async function fetchUserByIdWithRetry(id: string) {
  return await withDbRetry(() =>
    prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        companyMemberships: {
          select: { company: { select: { status: true } }, role: { select: { code: true, permissions: { select: { permissionCode: true } } } } },
        },
        branchMemberships: {
          select: {
            company: { select: { status: true } },
            branch: { select: { id: true, name: true, status: true } },
            role: { select: { code: true, permissions: { select: { permissionCode: true } } } },
          },
        },
      },
    })
  )
}

authRoutes.post('/login', async (req, res) => {
  try {
    const body = req.body as { email?: unknown; password?: unknown } | undefined
    const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : ''
    const password = body?.password

    if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
        || typeof password !== 'string' || password.length < 6 || Buffer.byteLength(password, 'utf8') > 72) {
      res.status(400).json({ code: 'INVALID_REQUEST', message: 'A valid email and password are required.', status: 400 })
      return
    }

    const user = await fetchLoginUserWithRetry(email)

    if (!user) {
      try {
        await prisma.securityAuditEvent.create({
          data: {
            action: 'LOGIN_FAILED',
            actor: email || 'ANONYMOUS',
            targetType: 'AUTH',
            details: {
              email,
              ip: req.ip,
              device: req.headers['user-agent'] || 'Unknown client',
              failureReason: 'Account does not exist',
              severity: 'CRITICAL',
              riskLevel: 'HIGH',
            },
          },
        })
      } catch {}
      res.status(401).json({ code: 'INVALID_CREDENTIALS', message: 'Invalid email or password.', status: 401 })
      return
    }

    const isValidPassword = typeof user.password === 'string' && (
      await bcrypt.compare(password, user.password) ||
      (password.trim() !== password && await bcrypt.compare(password.trim(), user.password))
    )

    if (!isValidPassword) {
      try {
        await prisma.securityAuditEvent.create({
          data: {
            userId: user.id,
            action: 'LOGIN_FAILED',
            actor: user.name || email,
            targetType: 'AUTH',
            targetId: user.id,
            details: {
              email,
              ip: req.ip,
              device: req.headers['user-agent'] || 'Unknown client',
              failureReason: 'Incorrect password',
              severity: 'CRITICAL',
              riskLevel: 'HIGH',
            },
          },
        })
      } catch {}
      res.status(401).json({ code: 'INVALID_CREDENTIALS', message: 'Invalid email or password.', status: 401 })
      return
    }

    if (user.mustSetPassword) {
      res.status(403).json({ code: 'PASSWORD_SETUP_REQUIRED', message: 'Use your approved password setup link before signing in.', status: 403 })
      return
    }

    const loginUser = buildLoginUserView(user)
    if (!loginUser.hasActiveMembership) {
      res.status(403).json({
        code: 'ACCOUNT_SCOPE_NOT_CONFIGURED',
        message: 'Your account is not assigned to an active company or branch.',
        status: 403,
      })
      return
    }

    const token = jwt.sign(
      { userId: user.id, role: user.role, tokenVersion: user.tokenVersion },
      JWT_SECRET,
      { expiresIn: '1d' }
    )

    try {
      await prisma.securityAuditEvent.create({
        data: {
          userId: user.id,
          action: 'LOGIN_SUCCESS',
          actor: loginUser.firstName ? `${loginUser.firstName} ${loginUser.lastName || ''}`.trim() : (user.name || email),
          targetType: 'SESSION',
          targetId: user.id,
          details: {
            email: user.email,
            role: loginUser.role,
            branchId: loginUser.branchId,
            branchName: loginUser.branchName,
            ip: req.ip,
            device: req.headers['user-agent'] || 'Browser Client',
            tokenVersion: user.tokenVersion,
            severity: 'SUCCESS',
            riskLevel: 'LOW',
          },
        },
      })
    } catch {}

    res.json({
      accessToken: token,
      refreshToken: token,
      expiresIn: 86400,
      user: {
        id: loginUser.id,
        firstName: loginUser.firstName,
        lastName: loginUser.lastName,
        email: loginUser.email,
        role: loginUser.role,
        branchId: loginUser.branchId,
        branchName: loginUser.branchName,
        isOrgAdmin: loginUser.isOrgAdmin,
        authorizedBranches: loginUser.authorizedBranches,
        permissions: loginUser.permissions,
      },
    })
  } catch (error) {
    const isInitializationError = error instanceof Prisma.PrismaClientInitializationError
    const isKnownRequestError = error instanceof Prisma.PrismaClientKnownRequestError

    if (isInitializationError || isKnownRequestError) {
      const prismaCode = isInitializationError ? error.errorCode : error.code
      const safeCode = typeof prismaCode === 'string' && /^P\d{4}$/.test(prismaCode)
        ? prismaCode
        : 'UNKNOWN'
      console.error(`Login database operation failed (${safeCode}).`)

      if (isInitializationError || ['P1000', 'P1001', 'P1002', 'P1008', 'P1010', 'P1011', 'P1017'].includes(safeCode)) {
        res.status(503).json({
          code: 'DATABASE_UNAVAILABLE',
          message: 'Database service is temporarily unavailable. Please retry in a moment.',
          status: 503,
        })
        return
      }

      if (safeCode === 'P2021' || safeCode === 'P2022') {
        res.status(500).json({
          code: 'DATABASE_SCHEMA_ERROR',
          message: 'Authentication is temporarily unavailable due to a server configuration issue.',
          status: 500,
        })
        return
      }

      res.status(500).json({ code: 'INTERNAL_ERROR', message: 'Unable to process login.', status: 500 })
      return
    }

    const errorType = error instanceof Error ? error.name : typeof error
    console.error(`Unexpected error while processing login (${errorType}).`)
    res.status(500).json({ code: 'INTERNAL_ERROR', message: 'Unable to process login.', status: 500 })
  }
})

// ─────────────────────────────────────────────────────────────────────────────
// Setup Password (Account Invitation Activation)
// ─────────────────────────────────────────────────────────────────────────────

authRoutes.get('/setup-password/verify', async (req, res) => {
  try {
    const rawToken = typeof req.query.token === 'string' ? req.query.token.trim() : ''
    if (!rawToken || rawToken.length > 128) {
      res.status(400).json({
        code: 'INVALID_TOKEN',
        message: 'A valid setup token is required.',
        status: 400,
      })
      return
    }

    const tokenDigest = digestToken(rawToken)
    const user = await prisma.user.findFirst({
      where: {
        activationTokenHash: tokenDigest,
        activationExpiresAt: { gt: new Date() },
        mustSetPassword: true,
      },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        branchMemberships: {
          select: {
            branch: { select: { id: true, name: true } },
            role: { select: { code: true, name: true } },
          },
        },
      },
    })

    if (!user) {
      res.status(410).json({
        code: 'INVITE_EXPIRED_OR_INVALID',
        message: 'This invitation or password setup link is invalid or has expired. Please contact your administrator to request a new link.',
        status: 410,
      })
      return
    }

    res.json({
      valid: true,
      email: user.email,
      name: user.name,
      role: user.role,
      branches: user.branchMemberships.map(bm => ({
        branchId: bm.branch.id,
        branchName: bm.branch.name,
        roleCode: bm.role.code,
        roleName: bm.role.name,
      })),
    })
  } catch (error) {
    console.error('Password setup token verification error:', error)
    res.status(500).json({ code: 'INTERNAL_ERROR', message: 'Unable to verify setup token.', status: 500 })
  }
})

authRoutes.post('/setup-password', async (req, res) => {
  try {
    const body = req.body as { token?: unknown; password?: unknown; confirmPassword?: unknown } | undefined
    const rawToken = typeof body?.token === 'string' ? body.token.trim() : ''
    const password = typeof body?.password === 'string' ? body.password : ''
    const confirmPassword = typeof body?.confirmPassword === 'string' ? body.confirmPassword : ''

    if (!rawToken || rawToken.length > 128) {
      res.status(400).json({ code: 'INVALID_TOKEN', message: 'A valid setup token is required.', status: 400 })
      return
    }

    if (password.length < 12 || Buffer.byteLength(password, 'utf8') > 72) {
      res.status(400).json({
        code: 'INVALID_PASSWORD',
        message: 'Password must be at least 12 characters and no more than 72 bytes.',
        status: 400,
      })
      return
    }

    if (password !== confirmPassword) {
      res.status(400).json({
        code: 'PASSWORD_MISMATCH',
        message: 'Password confirmation does not match.',
        status: 400,
      })
      return
    }

    const tokenDigest = digestToken(rawToken)
    const user = await prisma.user.findFirst({
      where: {
        activationTokenHash: tokenDigest,
        activationExpiresAt: { gt: new Date() },
        mustSetPassword: true,
      },
      select: { id: true, email: true, name: true },
    })

    if (!user) {
      res.status(410).json({
        code: 'INVITE_EXPIRED_OR_INVALID',
        message: 'This invitation or password setup link has expired or has already been used.',
        status: 410,
      })
      return
    }

    const hashedPassword = await bcrypt.hash(password, 10)

    await prisma.$transaction(async tx => {
      const updated = await tx.user.updateMany({
        where: {
          id: user.id,
          activationTokenHash: tokenDigest,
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

      if (updated.count !== 1) {
        throw new Error('SETUP_CLAIMED')
      }

      await tx.securityAuditEvent.create({
        data: {
          userId: user.id,
          actor: user.id,
          action: 'USER_PASSWORD_SETUP_COMPLETED',
          targetType: 'USER',
          targetId: user.id,
          details: { email: user.email },
        },
      })
    })

    res.json({
      success: true,
      message: 'Password configured successfully. You may now log in to JewelOS.',
    })
  } catch (error) {
    if (error instanceof Error && error.message === 'SETUP_CLAIMED') {
      res.status(410).json({
        code: 'INVITE_EXPIRED_OR_INVALID',
        message: 'This setup link has already been claimed.',
        status: 410,
      })
      return
    }
    console.error('Password setup submission error:', error)
    res.status(500).json({ code: 'INTERNAL_ERROR', message: 'Unable to set password.', status: 500 })
  }
})

authRoutes.post('/logout', requireAuth, async (req, res) => {
  const user = res.locals.authenticatedUser as AuthenticatedUser | undefined
  if (user?.id) {
    try {
      await prisma.securityAuditEvent.create({
        data: {
          userId: user.id,
          action: 'LOGOUT',
          actor: `User #${user.id.slice(-6)}`,
          targetType: 'SESSION',
          targetId: user.id,
          details: {
            ip: req.ip,
            device: req.headers['user-agent'] || 'Browser Client',
            severity: 'INFO',
            riskLevel: 'LOW',
          },
        },
      })
    } catch {}
  }
  res.json({ success: true, message: 'Logged out successfully.' })
})

authRoutes.get('/me', requireAuth, async (_req, res) => {
  const authenticated = res.locals.authenticatedUser as AuthenticatedUser
  try {
    const user = await fetchUserByIdWithRetry(authenticated.id)
    if (!user) { res.status(401).json({ code: 'UNAUTHORIZED', message: 'Authentication is required.', status: 401 }); return }
    const profile = buildLoginUserView(user)
    if (!profile.hasActiveMembership) {
      res.status(403).json({ code: 'ACCOUNT_SCOPE_NOT_CONFIGURED', message: 'Your account is not assigned to an active company or branch.', status: 403 })
      return
    }
    res.set('Cache-Control', 'no-store').json({ user: {
      id: profile.id,
      firstName: profile.firstName,
      lastName: profile.lastName,
      email: profile.email,
      role: profile.role,
      branchId: profile.branchId,
      branchName: profile.branchName,
      isOrgAdmin: profile.isOrgAdmin,
      authorizedBranches: profile.authorizedBranches,
      permissions: profile.permissions,
    } })
  } catch {
    res.status(503).json({ code: 'AUTH_UNAVAILABLE', message: 'Database service is temporarily unavailable. Please retry in a moment.', status: 503 })
  }
})
