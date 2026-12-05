import { Prisma } from '@prisma/client'
import type { RequestHandler } from 'express'
import jwt, { JsonWebTokenError, TokenExpiredError } from 'jsonwebtoken'
import type { AuthorizationGrant, AuthenticatedUser } from './authorization'
import { isTokenVersionCurrent } from '../auth/token-version'
import { verifySupabaseAccessToken } from '../auth/supabase-user'
import { prisma } from '../lib/prisma'
import { withDbRetry } from '../lib/db-retry'

const JWT_SECRET = process.env.JWT_SECRET

export const requireAuth: RequestHandler = async (req, res, next) => {
  const authorization = req.get('authorization')
  const bearerToken = authorization?.match(/^Bearer\s+(\S+)$/i)?.[1]
  const jwtSecret = process.env.JWT_SECRET || JWT_SECRET

  if (!bearerToken || !jwtSecret) {
    res.status(401).json({ code: 'UNAUTHORIZED', message: 'Authentication is required.', status: 401 })
    return
  }

  let userId: string
  let tokenVersion: unknown
  let isSupabaseSession = false
  let claims: jwt.JwtPayload | string
  try {
    claims = jwt.verify(bearerToken, jwtSecret)
  } catch (error) {
    if (error instanceof TokenExpiredError) {
      res.status(401).json({ code: 'UNAUTHORIZED', message: 'Authentication token has expired.', status: 401 })
      return
    }
    if (!(error instanceof JsonWebTokenError)) {
      console.error(`Unexpected error while validating authentication token (${error instanceof Error ? error.name : typeof error}).`)
      res.status(500).json({ code: 'INTERNAL_ERROR', message: 'Unable to process the request.', status: 500 })
      return
    }
    claims = ''
  }

  if (typeof claims !== 'string' && typeof claims.userId === 'string' && claims.userId) {
    userId = claims.userId
    tokenVersion = claims.tokenVersion
  } else {
    if (!/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(bearerToken)) {
      res.status(401).json({ code: 'UNAUTHORIZED', message: 'Authentication is required.', status: 401 })
      return
    }
    if (!process.env.SUPABASE_URL || !process.env.SUPABASE_PUBLISHABLE_KEY) {
      res.status(401).json({ code: 'UNAUTHORIZED', message: 'Authentication is required.', status: 401 })
      return
    }
    try {
      const authUser = await verifySupabaseAccessToken(bearerToken)
      const linkedUser = authUser && await prisma.user.findUnique({
        where: { authUserId: authUser.id },
        select: { id: true, mustSetPassword: true },
      })
      if (!authUser || !authUser.emailConfirmed || !linkedUser || linkedUser.mustSetPassword) {
        res.status(401).json({ code: 'UNAUTHORIZED', message: 'Authentication is required.', status: 401 })
        return
      }
      userId = linkedUser.id
      isSupabaseSession = true
    } catch (error) {
      console.error(`Supabase token validation failed (${error instanceof Error ? error.name : typeof error}).`)
      res.status(401).json({ code: 'UNAUTHORIZED', message: 'Invalid authentication token.', status: 401 })
      return
    }
  }

  try {
    const user = await withDbRetry(() => prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        role: true,
        tokenVersion: true,
        companyMemberships: {
          select: {
            companyId: true,
            company: { select: { status: true } },
            role: {
              select: {
                code: true,
                permissions: { select: { permissionCode: true } },
              },
            },
          },
        },
        branchMemberships: {
          select: {
            companyId: true,
            branchId: true,
            company: { select: { status: true } },
            branch: { select: { status: true } },
            role: {
              select: {
                code: true,
                permissions: { select: { permissionCode: true } },
              },
            },
          },
        },
      },
    }))

    if (!user) {
      res.status(401).json({ code: 'UNAUTHORIZED', message: 'Authentication is required.', status: 401 })
      return
    }

    if (!isSupabaseSession && !isTokenVersionCurrent(tokenVersion, user.tokenVersion)) {
      res.status(401).json({ code: 'UNAUTHORIZED', message: 'Authentication is required.', status: 401 })
      return
    }

    const normalizePerm = (p: string) => {
      const lower = p.toLowerCase().replace(/_/g, ':')
      const upper = p.toUpperCase().replace(/:/g, '_')
      return [p, lower, upper]
    }

    const grants: AuthorizationGrant[] = [
      ...user.companyMemberships
        .filter(membership => membership.company.status === 'ACTIVE')
        .map(membership => ({
          companyId: membership.companyId,
          roleCode: membership.role.code,
          permissions: Array.from(new Set(membership.role.permissions.flatMap(({ permissionCode }) => normalizePerm(permissionCode)))),
        })),
      ...user.branchMemberships
        .filter(membership => membership.company.status === 'ACTIVE' && membership.branch.status === 'ACTIVE')
        .map(membership => ({
          companyId: membership.companyId,
          branchId: membership.branchId,
          roleCode: membership.role.code,
          permissions: Array.from(new Set(membership.role.permissions.flatMap(({ permissionCode }) => normalizePerm(permissionCode)))),
        })),
    ]

    // Fallback: If user has OWNER, ADMIN, or MANAGER role on User table but no membership rows,
    // ensure they are not locked out by resolving their default active company.
    if (grants.length === 0 && ['OWNER', 'ADMIN', 'MANAGER'].includes(user.role)) {
      const defaultCompany = await prisma.company.findFirst({
        where: { status: 'ACTIVE' },
        select: { id: true },
      })
      if (defaultCompany) {
        grants.push({
          companyId: defaultCompany.id,
          roleCode: user.role,
          permissions: ['*'],
        })
      }
    }

    const authenticatedUser: AuthenticatedUser = {
      id: user.id,
      name: (user as any).name,
      email: (user as any).email,
      grants,
    }
    res.locals.authenticatedUser = authenticatedUser
    ;(req as any).user = {
      id: user.id,
      grants,
      companyId: grants[0]?.companyId,
      branchId: grants[0]?.branchId,
      role: grants[0]?.roleCode || 'MANAGER',
    }
    next()
  } catch (error) {
    if (error instanceof Prisma.PrismaClientInitializationError
        || error instanceof Prisma.PrismaClientKnownRequestError) {
      const prismaCode = error instanceof Prisma.PrismaClientInitializationError
        ? error.errorCode
        : error.code
      const safeCode = typeof prismaCode === 'string' && /^P\d{4}$/.test(prismaCode)
        ? prismaCode
        : 'UNKNOWN'
      console.error(`Authentication database check failed (${safeCode}).`)

      if (error instanceof Prisma.PrismaClientInitializationError
          || ['P1000', 'P1001', 'P1002', 'P1008', 'P1010', 'P1011', 'P1017'].includes(safeCode)) {
        res.status(503).json({
          code: 'DATABASE_UNAVAILABLE',
          message: 'Database service is temporarily unavailable. Please retry in a moment.',
          status: 503,
        })
        return
      }
    } else {
      console.error(`Unexpected error during authentication check (${error instanceof Error ? error.name : typeof error}).`)
    }

    res.status(500).json({ code: 'INTERNAL_ERROR', message: 'Unable to process the request.', status: 500 })
  }
}
