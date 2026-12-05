import 'dotenv/config'
import { loadAndValidateEnv } from './lib/env'
import express from 'express'
import cors from 'cors'
import path from 'path'
import fs from 'fs'

// Ensure environment is properly resolved regardless of CWD
loadAndValidateEnv()
import { authRoutes } from './routes/auth.routes'
import { apiRoutes } from './routes/api.routes'
import { onboardingRoutes } from './routes/onboarding.routes'

import { suppliersRoutes } from './suppliers/suppliers.routes'
import { departmentsRoutes } from './departments/departments.routes'
import { designationsRoutes } from './designations/designations.routes'
import { employeesRoutes } from './employees/employees.routes'
import { productsRoutes } from './products/products.routes'
import { materialsRoutes } from './materials/materials.routes'
import { warehousesRoutes } from './warehouses/warehouses.routes'
import { inventoryRoutes } from './inventory/inventory.routes'
import { tagsRoutes } from './tags/tags.routes'
import { purchasesRoutes } from './purchases/purchases.routes'
import { salesRoutes } from './sales/sales.routes'
import { metalsRoutes } from './metals/metals.routes'
import stonesRoutes from './stones/stones.routes'
import manufacturingRoutes from './manufacturing/manufacturing.routes'
import { karigarsRoutes } from './karigars/karigars.routes'
import { hrRoutes } from './hr/hr.routes'
import { attendanceRoutes } from './attendance/attendance.routes'
import { employeeOnboardingAdminRoutes, publicEmployeeOnboardingRoutes } from './onboarding/onboarding.routes'
import { reportsRoutes } from './routes/reports.routes'
import { feedbackRoutes } from './feedback/feedback.routes'
import { crmLeadsRoutes } from './crm/crm-leads.routes'
import { campaignsRoutes } from './campaigns/campaigns.routes'
import { marketingRoutes } from './marketing/marketing.routes'
import { companiesRoutes } from './companies/companies.routes'
import { branchesRoutes } from './branches/branches.routes'
import { designsRoutes } from './designs/designs.routes'
import { cadRoutes } from './cad/cad.routes'
import { collectionsRoutes } from './collections/collections.routes'
import { repairsRoutes } from './repairs/repairs.routes'
import { accountingRoutes } from './accounting/accounting.routes'
import { gstRoutes } from './routes/gst.routes'
import { qcRoutes } from './qc/qc.routes'
import { logisticsRoutes } from './logistics/logistics.routes'
import { approvalsRoutes } from './approvals/approvals.routes'
import { notificationsRoutes } from './notifications/notifications.routes'
import { settingsRoutes } from './settings/settings.routes'
import { developerRoutes } from './developer/developer.routes'
import { prisma } from './lib/prisma'
import { errorHandler } from './common/middleware/error-handler'

export const app = express()
const trustProxyHopsValue = process.env.TRUST_PROXY_HOPS
if (trustProxyHopsValue !== undefined) {
  if (!/^\d+$/.test(trustProxyHopsValue)) throw new Error('TRUST_PROXY_HOPS must be a non-negative integer.')
  const trustProxyHops = Number(trustProxyHopsValue)
  if (!Number.isSafeInteger(trustProxyHops) || trustProxyHops > 10) {
    throw new Error('TRUST_PROXY_HOPS must be between 0 and 10.')
  }
  app.set('trust proxy', trustProxyHops)
}
const envOrigins = [
  process.env.FRONTEND_ORIGINS,
  process.env.FRONTEND_URL,
  process.env.PUBLIC_URL,
  process.env.VITE_PUBLIC_URL,
]
  .filter(Boolean)
  .flatMap(str => str!.split(','))
  .map(origin => origin.trim().replace(/\/+$/, ''))
  .filter(Boolean)

const defaultLocalOrigins = [
  'http://localhost:5173', 'http://127.0.0.1:5173',
  'http://localhost:5174', 'http://127.0.0.1:5174',
  'http://localhost:5175', 'http://127.0.0.1:5175',
]

const configuredOrigins = Array.from(new Set([...defaultLocalOrigins, ...envOrigins]))

app.use(cors({
  origin: (origin, callback) => {
    if (!origin) return callback(null, true)
    if (configuredOrigins.includes(origin)) return callback(null, true)
    if (/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) {
      return callback(null, true)
    }
    // Allow local LAN IPs (192.168.x.x, 10.x.x.x, 172.16-31.x.x) for showroom phone testing
    if (/^https?:\/\/(192\.168\.\d{1,3}\.\d{1,3}|10\.\d{1,3}\.\d{1,3}\.\d{1,3}|172\.(1[6-9]|2\d|3[0-1])\.\d{1,3}\.\d{1,3})(:\d+)?$/.test(origin)) {
      return callback(null, true)
    }
    callback(null, false)
  },
  credentials: true,
}))
app.use(express.json({
  limit: '100mb',
  verify: (req, _res, buffer) => {
    if ((req as express.Request).originalUrl.startsWith('/api/v1/campaigns/webhooks/whatsapp')) {
      (req as express.Request & { rawBody?: Buffer }).rawBody = Buffer.from(buffer)
    }
  },
}))
app.use(express.urlencoded({ extended: true, limit: '100mb' }))
// Protect confidential CAD storage from direct unauthenticated public access
app.use('/uploads/cad', (_req, res) => {
  res.status(403).json({ error: 'Direct access to CAD files is forbidden. Use authenticated download endpoint.' })
})
// Protect confidential candidate resumes from direct unauthenticated public access
app.use('/uploads/resumes', (_req, res) => {
  res.status(403).json({ error: 'Direct access to resume files is forbidden. Use authenticated download endpoint.' })
})
// Expense receipts must only be served through the permission-checked HR endpoint.
app.use('/uploads/expense-receipts', (_req, res) => {
  res.status(403).json({ error: 'Direct access to expense receipts is forbidden. Use the authenticated receipt endpoint.' })
})
// Refining documents must only be served through the permission-checked metals endpoint.
app.use('/uploads/refining', (_req, res) => {
  res.status(403).json({ error: 'Direct access to refining documents is forbidden. Use the authenticated document download endpoint.' })
})
// Melting & recovery attachments must only be served through the permission-checked metals endpoint.
app.use('/uploads/melting', (_req, res) => {
  res.status(403).json({ error: 'Direct access to melting attachments is forbidden. Use the authenticated attachment download endpoint.' })
})
app.use('/uploads', express.static(path.resolve(process.cwd(), 'uploads')))

// ─── Health check endpoints (Unauthenticated) ───────────────────────────────
app.get(['/health', '/api/v1/health', '/api/health'], (req, res) => {
  res.status(200).json({
    status: 'ok',
    service: 'jewelos-backend',
    version: '1.0.0',
    uptime: Math.round(process.uptime()),
    timestamp: new Date().toISOString(),
    port: Number(process.env.PORT || 3000),
  })
})

app.get(['/health/db', '/api/v1/health/db', '/api/health/db'], async (req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1;`
    res.status(200).json({
      status: 'ok',
      database: 'connected',
      service: 'jewelos-backend',
      uptime: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
    })
  } catch (error) {
    res.status(503).json({
      status: 'error',
      database: 'disconnected',
      message: 'Database connection failed. Please verify PostgreSQL is running on port 5432.',
      error: error instanceof Error ? error.message : String(error),
    })
  }
})

app.use('/api/v1/auth', authRoutes)
app.use('/api/v1/onboarding', onboardingRoutes)
app.use('/api/v1/onboarding', publicEmployeeOnboardingRoutes)
app.use('/api/v1/suppliers', suppliersRoutes)
app.use('/api/v1/departments', departmentsRoutes)
app.use('/api/v1/designations', designationsRoutes)
app.use('/api/v1/employees/onboarding', employeeOnboardingAdminRoutes)
app.use('/api/v1/employees', employeesRoutes)
app.use('/api/v1/products', productsRoutes)
app.use('/api/v1/materials', materialsRoutes)
app.use('/api/v1/warehouses', warehousesRoutes)
app.use('/api/v1/inventory', inventoryRoutes)
app.use('/api/v1/tags', tagsRoutes)
app.use('/api/v1/purchases', purchasesRoutes)
app.use('/api/v1/sales', salesRoutes)
app.use('/api/v1/metals', metalsRoutes)
app.use('/api/v1/feedback', feedbackRoutes)
app.use('/api/v1/crm/leads', crmLeadsRoutes)
app.use('/api/v1/leads', crmLeadsRoutes)
app.use('/api/v1/campaigns', campaignsRoutes)
app.use('/api/v1/marketing', marketingRoutes)
app.use('/api/v1/companies', companiesRoutes)
app.use('/api/v1/branches', branchesRoutes)
app.use('/api/v1', stonesRoutes)
app.use('/api/v1/manufacturing', manufacturingRoutes)
app.use('/api/v1/karigars', karigarsRoutes)
app.use('/api/v1/designs', designsRoutes)
app.use('/api/v1/cad-models', cadRoutes)
app.use('/api/v1/collections', collectionsRoutes)
app.use('/api/v1/hr', hrRoutes)
app.use('/api/v1/attendance', attendanceRoutes)
app.use('/api/v1/hr-onboarding', employeeOnboardingAdminRoutes)
app.use('/api/v1/reports', reportsRoutes)
app.use('/api/v1/repairs', repairsRoutes)
app.use('/api/v1/accounting', accountingRoutes)
app.use('/api/v1/gst', gstRoutes)
app.use('/api/v1/qc', qcRoutes)
app.use('/api/v1/quality-control', qcRoutes)
app.use('/api/v1/logistics', logisticsRoutes)
app.use('/api/v1/approvals', approvalsRoutes)
app.use('/api/v1/notifications', notificationsRoutes)
app.use('/api/v1/settings', settingsRoutes)
app.use('/api/v1/developer', developerRoutes)
app.use('/api/v1', apiRoutes)

const frontendDist = path.resolve(process.cwd(), '../frontend/dist')
if (process.env.NODE_ENV === 'production' && fs.existsSync(frontendDist)) {
  app.use(express.static(frontendDist))
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/health') || req.path.startsWith('/uploads')) {
      return next()
    }
    res.sendFile(path.join(frontendDist, 'index.html'))
  })
}

app.use(errorHandler)
