import { Prisma } from '@prisma/client'
import { Router } from 'express'
import type { Request, Response } from 'express'
import { prisma } from '../lib/prisma'
import {
  buildTenantScopeTerms,
  permissionCodes,
  requirePermission,
  type AuthenticatedUser,
} from '../middleware/authorization'
import { requireAuth } from '../middleware/require-auth'
import { customerTierService } from '../sales/customer-tier.service'

export const apiRoutes = Router()
const customerListSelect = {
  id: true,
  firstName: true,
  lastName: true,
  mobile: true,
  email: true,
  city: true,
  state: true,
  pincode: true,
  status: true,
  outstanding: true,
  loyaltyPoints: true,
  lastPurchase: true,
  companyId: true,
  branchId: true,
  createdAt: true,
  updatedAt: true,
} as const

// Health check for API v1
apiRoutes.get('/', (req, res) => {
  res.json({ version: '1.0.0', status: 'active' })
})

apiRoutes.use(requireAuth)

function readFilter(value: unknown): { valid: true; value?: string } | { valid: false } {
  if (value === undefined || value === null) return { valid: true }
  if (typeof value !== 'string') return { valid: false }
  const trimmed = value.trim()
  if (trimmed.length === 0) return { valid: true }
  return { valid: true, value: trimmed }
}

function getTenantScope(
  req: Request,
  res: Response,
  permissionCode: string,
) {
  const companyFilter = readFilter(req.query.companyId)
  const rawBranch = typeof req.query.branchId === 'string'
    ? req.query.branchId
    : (typeof req.headers['x-branch-id'] === 'string' ? req.headers['x-branch-id'] : undefined)
  const branchFilter = readFilter(rawBranch)
  if (!companyFilter.valid || !branchFilter.valid) {
    res.status(400).json({ code: 'INVALID_REQUEST', message: 'Company and branch filters must be non-empty strings.', status: 400 })
    return null
  }

  const user = res.locals.authenticatedUser as AuthenticatedUser | undefined
  const terms = user
    ? buildTenantScopeTerms(user.grants, permissionCode, {
      ...(companyFilter.value ? { companyId: companyFilter.value } : {}),
      ...(branchFilter.value ? { branchId: branchFilter.value } : {}),
    })
    : null

  if (!terms) {
    res.status(403).json({ code: 'FORBIDDEN', message: 'You do not have access to this company or branch.', status: 403 })
    return null
  }

  const userCompanyIds = user ? Array.from(new Set(user.grants.map((g) => g.companyId).filter(Boolean))) : []
  const normalizedTerms = terms.map((term) => {
    const termWithCompany = { ...term }
    if (!termWithCompany.companyId && userCompanyIds.length > 0 && userCompanyIds[0]) {
      termWithCompany.companyId = userCompanyIds[0]
    }
    return termWithCompany
  })

  return normalizedTerms
}

function sendDatabaseError(res: Response, error: unknown) {
  if (error instanceof Prisma.PrismaClientInitializationError) {
    console.error(`Business data query could not connect to the database (${error.errorCode ?? 'UNKNOWN'}).`)
    res.status(503).json({ code: 'DATABASE_UNAVAILABLE', message: 'Business data is temporarily unavailable.', status: 503 })
    return
  }

  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    console.error(`Business data query failed (${error.code}).`)
    res.status(500).json({ code: 'INTERNAL_ERROR', message: 'Unable to retrieve business data.', status: 500 })
    return
  }

  console.error(`Unexpected business data query error (${error instanceof Error ? error.name : typeof error}).`)
  res.status(500).json({ code: 'INTERNAL_ERROR', message: 'Unable to retrieve business data.', status: 500 })
}

function sendCustomerError(res: Response, error: unknown) {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
    res.status(409).json({ code: 'CUSTOMER_CONFLICT', message: 'A customer with this number or mobile already exists.', status: 409 })
    return
  }

  sendDatabaseError(res, error)
}

function isDateOnly(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = new Date(`${value}T00:00:00.000Z`)
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
}

export interface CustomerInput {
  firstName: string
  lastName?: string
  mobile: string
  email: string
  city: string
  state: string
  pincode: string
  panNo: string
  dob?: string
  anniversary?: string
}

export function parseCustomerInput(value: unknown): CustomerInput | null {
  const body = value && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {}
  const firstName = typeof body.firstName === 'string' ? body.firstName.trim() : ''
  const lastName = typeof body.lastName === 'string' ? body.lastName.trim() : ''
  const mobile = typeof body.mobile === 'string' ? body.mobile.trim() : ''
  const email = typeof body.email === 'string' ? body.email.trim() : ''
  const city = typeof body.city === 'string' ? body.city.trim() : ''
  const state = typeof body.state === 'string' ? body.state.trim() : ''
  const pincode = typeof body.pincode === 'string' ? body.pincode.trim() : ''
  const panNo = typeof body.panNo === 'string' ? body.panNo.trim().toUpperCase() : ''
  const dob = body.dob === '' || body.dob === undefined ? undefined : body.dob
  const anniversary = body.anniversary === '' || body.anniversary === undefined ? undefined : body.anniversary

  if (!firstName || !/^[0-9]{10}$/.test(mobile)
      || (email !== '' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
      || (pincode !== '' && !/^[0-9]{6}$/.test(pincode))
      || (panNo !== '' && !/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(panNo))
      || (dob !== undefined && !isDateOnly(dob))
      || (anniversary !== undefined && !isDateOnly(anniversary))) {
    return null
  }

  return {
    firstName,
    lastName,
    mobile,
    email,
    city,
    state,
    pincode,
    panNo,
    ...(typeof dob === 'string' ? { dob } : {}),
    ...(typeof anniversary === 'string' ? { anniversary } : {}),
  }
}

function toPrismaTenantWhere(scope: Array<{ companyId?: string; branchId?: string }>): Record<string, unknown> {
  if (scope.some(term => !term.companyId && !term.branchId)) {
    return {}
  }
  return { OR: scope }
}

// NOTE: /tags and /tags/:id are canonically handled by tagsRoutes mounted at /api/v1/tags.
// Duplicate legacy inline tag handlers removed during ERP audit.

apiRoutes.get('/customers', requirePermission(permissionCodes.customersRead), async (req, res) => {
  const scope = getTenantScope(req, res, permissionCodes.customersRead)
  if (!scope) return

  const search = typeof req.query.search === 'string' ? req.query.search.trim()
    : typeof req.query.q === 'string' ? req.query.q.trim()
    : undefined

  const tenantWhere = toPrismaTenantWhere(scope)
  const searchWhere = search ? {
    OR: [
      { id: { contains: search, mode: 'insensitive' as const } },
      { mobile: { contains: search } },
      { firstName: { contains: search, mode: 'insensitive' as const } },
      { lastName: { contains: search, mode: 'insensitive' as const } },
      { email: { contains: search, mode: 'insensitive' as const } },
    ],
  } : undefined

  const whereClause: Prisma.CustomerWhereInput = searchWhere
    ? { AND: [tenantWhere, searchWhere] }
    : tenantWhere

  try {
    const customers = await prisma.customer.findMany({
      where: whereClause,
      select: {
        ...customerListSelect,
        salesInvoices: {
          select: { invoiceDate: true, createdAt: true },
          orderBy: { invoiceDate: 'desc' },
          take: 1,
        },
      },
      orderBy: { createdAt: 'desc' },
    })

    const enriched = customers.map((c) => {
      const { salesInvoices, ...cust } = c as any
      const latestDate = cust.lastPurchase || salesInvoices?.[0]?.invoiceDate || salesInvoices?.[0]?.createdAt || null
      return {
        ...cust,
        lastPurchase: latestDate,
      }
    })
    res.json(enriched)
  } catch (error) {
    sendDatabaseError(res, error)
  }
})

apiRoutes.get('/customers/vip-analytics', requirePermission(permissionCodes.customersRead), async (req, res) => {
  const scope = getTenantScope(req, res, permissionCodes.customersRead)
  if (!scope) return
  const tenantWhere = toPrismaTenantWhere(scope)
  try {
    const analytics = await customerTierService.getCustomersVipAnalytics(tenantWhere)
    res.json(analytics)
  } catch (error) {
    sendDatabaseError(res, error)
  }
})

apiRoutes.post('/customers/recalculate-tiers', requirePermission(permissionCodes.customersRead), async (req, res) => {
  const scope = getTenantScope(req, res, permissionCodes.customersRead)
  if (!scope) return
  const tenantWhere = toPrismaTenantWhere(scope)
  try {
    const analytics = await customerTierService.getCustomersVipAnalytics(tenantWhere)
    res.json({
      success: true,
      message: `Successfully recalculated tiers for ${analytics.length} customer(s).`,
      customersProcessed: analytics.length,
      data: analytics,
    })
  } catch (error) {
    sendDatabaseError(res, error)
  }
})

apiRoutes.get('/customers/:id', requirePermission(permissionCodes.customersRead), async (req, res) => {
  const scope = getTenantScope(req, res, permissionCodes.customersRead)
  if (!scope) return
  const customerId = typeof req.params.id === 'string' ? req.params.id : undefined
  if (!customerId) {
    res.status(404).json({ code: 'NOT_FOUND', message: 'Customer not found.', status: 404 })
    return
  }

  const tenantWhere = toPrismaTenantWhere(scope)
  try {
    const customer = await prisma.customer.findFirst({
      where: { id: customerId, ...tenantWhere },
      select: {
        ...customerListSelect,
        dateOfBirth: true,
        anniversary: true,
        salesInvoices: {
          select: { invoiceDate: true, createdAt: true },
          orderBy: { invoiceDate: 'desc' },
          take: 1,
        },
      },
    })
    if (!customer) {
      res.status(404).json({ code: 'NOT_FOUND', message: 'Customer not found.', status: 404 })
      return
    }
    const { salesInvoices, ...cust } = customer as any
    const latestDate = cust.lastPurchase || salesInvoices?.[0]?.invoiceDate || salesInvoices?.[0]?.createdAt || null
    res.setHeader('Cache-Control', 'no-store')
    res.json({ ...cust, lastPurchase: latestDate })
  } catch (error) {
    sendDatabaseError(res, error)
  }
})

apiRoutes.post('/customers', requirePermission(permissionCodes.customersRead), requirePermission('WRITE'), async (req, res) => {
  const readScope = getTenantScope(req, res, permissionCodes.customersRead)
  if (!readScope) return
  const writeScope = getTenantScope(req, res, 'WRITE')
  if (!writeScope) return
  const scope = intersectTenantScopes(readScope, writeScope)

  const input = parseCustomerInput(req.body)
  if (!input) {
    res.status(400).json({ code: 'INVALID_REQUEST', message: 'Customer details are invalid.', status: 400 })
    return
  }

  if (scope.length !== 1 || !scope[0]) {
    res.status(400).json({ code: 'INVALID_REQUEST', message: 'Select a single company or branch before adding a customer.', status: 400 })
    return
  }

  const tenant = scope[0]
  try {
    let companyId = tenant.companyId ?? null
    let branchId = tenant.branchId ?? null

    if (branchId && !companyId) {
      const branch = await prisma.branch.findUnique({
        where: { id: branchId },
        select: { companyId: true },
      })
      if (branch) {
        companyId = branch.companyId
      }
    }

    if (!companyId) {
      const user = res.locals.authenticatedUser as AuthenticatedUser | undefined
      const primaryCompany = user?.grants.find(g => g.companyId)?.companyId
      if (primaryCompany) {
        companyId = primaryCompany
      }
    }

    const customer = await prisma.customer.create({
      data: {
        firstName: input.firstName,
        lastName: input.lastName ?? '',
        mobile: input.mobile,
        email: input.email || null,
        city: input.city || null,
        state: input.state || null,
        pincode: input.pincode || null,
        panNo: input.panNo || null,
        dateOfBirth: input.dob ? new Date(`${input.dob}T00:00:00.000Z`) : null,
        anniversary: input.anniversary ? new Date(`${input.anniversary}T00:00:00.000Z`) : null,
        companyId,
        branchId,
      },
      select: customerListSelect,
    })
    res.status(201).json(customer)
  } catch (error) {
    sendCustomerError(res, error)
  }
})

apiRoutes.put('/customers/:id', requirePermission(permissionCodes.customersRead), requirePermission('WRITE'), async (req, res) => {
  const readScope = getTenantScope(req, res, permissionCodes.customersRead)
  if (!readScope) return
  const writeScope = getTenantScope(req, res, 'WRITE')
  if (!writeScope) return
  const scope = intersectTenantScopes(readScope, writeScope)
  const customerId = typeof req.params.id === 'string' ? req.params.id : undefined
  const input = parseCustomerInput(req.body)
  if (!customerId) {
    res.status(404).json({ code: 'NOT_FOUND', message: 'Customer not found.', status: 404 })
    return
  }
  if (!input) {
    res.status(400).json({ code: 'INVALID_REQUEST', message: 'Customer details are invalid.', status: 400 })
    return
  }

  const tenantWhere = toPrismaTenantWhere(scope)
  try {
    const result = await prisma.customer.updateMany({
      where: { id: customerId, ...tenantWhere },
      data: {
        firstName: input.firstName,
        lastName: input.lastName ?? '',
        mobile: input.mobile,
        email: input.email || null,
        city: input.city || null,
        state: input.state || null,
        pincode: input.pincode || null,
        ...(input.panNo ? { panNo: input.panNo } : {}),
        ...(input.dob ? { dateOfBirth: new Date(`${input.dob}T00:00:00.000Z`) } : {}),
        ...(input.anniversary ? { anniversary: new Date(`${input.anniversary}T00:00:00.000Z`) } : {}),
      },
    })
    if (result.count === 0) {
      res.status(404).json({ code: 'NOT_FOUND', message: 'Customer not found.', status: 404 })
      return
    }
    const customer = await prisma.customer.findFirst({
      where: { id: customerId, ...tenantWhere },
      select: customerListSelect,
    })
    if (!customer) {
      res.status(404).json({ code: 'NOT_FOUND', message: 'Customer not found.', status: 404 })
      return
    }
    res.json(customer)
  } catch (error) {
    sendCustomerError(res, error)
  }
})

apiRoutes.delete('/customers/:id', requirePermission(permissionCodes.customersRead), requirePermission('DELETE'), async (req, res) => {
  const readScope = getTenantScope(req, res, permissionCodes.customersRead)
  if (!readScope) return
  const deleteScope = getTenantScope(req, res, 'DELETE')
  if (!deleteScope) return
  const scope = intersectTenantScopes(readScope, deleteScope)
  const customerId = typeof req.params.id === 'string' ? req.params.id : undefined
  if (!customerId) {
    res.status(404).json({ code: 'NOT_FOUND', message: 'Customer not found.', status: 404 })
    return
  }

  const tenantWhere = toPrismaTenantWhere(scope)
  try {
    const existing = await prisma.customer.findFirst({
      where: { id: customerId, ...tenantWhere },
      include: {
        _count: {
          select: {
            salesInvoices: true,
            salesOrders: true,
            oldGoldBuybacks: true,
            customerLedgers: true,
          },
        },
      },
    })

    if (!existing) {
      res.status(404).json({ code: 'NOT_FOUND', message: 'Customer not found.', status: 404 })
      return
    }

    const hasTransactions =
      existing._count.salesInvoices > 0 ||
      existing._count.salesOrders > 0 ||
      existing._count.oldGoldBuybacks > 0 ||
      existing._count.customerLedgers > 0

    if (hasTransactions) {
      await prisma.customer.updateMany({
        where: { id: customerId, ...tenantWhere },
        data: { status: 'INACTIVE' },
      })
      res.json({ success: true, id: customerId, status: 'INACTIVE', message: 'Customer has transactions and was marked inactive.' })
      return
    }

    await prisma.quotation.deleteMany({ where: { customerId } }).catch(() => {})
    await prisma.customerAdvance.deleteMany({ where: { customerId } }).catch(() => {})

    await prisma.customer.deleteMany({
      where: { id: customerId, ...tenantWhere },
    })

    res.json({ success: true, id: customerId, deleted: true, message: 'Customer successfully deleted.' })
  } catch (error) {
    sendCustomerError(res, error)
  }
})

function intersectTenantScopes(left: Array<{ companyId?: string; branchId?: string }>, right: Array<{ companyId?: string; branchId?: string }>) {
  const terms = new Map<string, { companyId?: string; branchId?: string }>()
  for (const first of left) {
    for (const second of right) {
      if (first.companyId && second.companyId && first.companyId !== second.companyId) continue
      if (first.branchId && second.branchId && first.branchId !== second.branchId) continue
      const term = {
        ...(first.companyId || second.companyId ? { companyId: first.companyId ?? second.companyId } : {}),
        ...(first.branchId || second.branchId ? { branchId: first.branchId ?? second.branchId } : {}),
      }
      terms.set(`${term.companyId ?? '*'}:${term.branchId ?? '*'}`, term)
    }
  }
  return [...terms.values()]
}
