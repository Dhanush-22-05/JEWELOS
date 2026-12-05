import { Router } from 'express'
import multer from 'multer'
import path from 'path'
import fs from 'fs'
import { salesController } from './sales.controller'
import { salesReportsController } from './sales.reports.controller'
import { requireAuth } from '../middleware/require-auth'
import { requirePermission } from '../middleware/authorization'
import { StandardPermissions } from '../common/constants/permissions'

const OLD_GOLD_UPLOAD_DIR = path.resolve(process.cwd(), 'uploads', 'old-gold')

const oldGoldStorage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    fs.mkdirSync(OLD_GOLD_UPLOAD_DIR, { recursive: true })
    cb(null, OLD_GOLD_UPLOAD_DIR)
  },
  filename: (_req, file, cb) => {
    const timestamp = Date.now()
    const ext = path.extname(file.originalname).toLowerCase() || '.jpg'
    const safeName = `og_${timestamp}_${Math.floor(Math.random() * 10000)}${ext}`
    cb(null, safeName)
  },
})

const oldGoldUpload = multer({
  storage: oldGoldStorage,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB max
  fileFilter: (_req, file, cb) => {
    const allowed = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp']
    if (allowed.includes(file.mimetype)) {
      cb(null, true)
    } else {
      cb(new Error('Only JPEG, PNG, and WebP images are allowed.'))
    }
  },
})

export const salesRoutes = Router()

salesRoutes.use(requireAuth)

// ─── Quotations ────────────────────────────────────────────────────────
salesRoutes.get('/quotations', requirePermission(StandardPermissions.SALES_VIEW), salesController.listQuotations)
salesRoutes.post('/quotations', requirePermission(StandardPermissions.SALES_CREATE), salesController.createQuotation)
salesRoutes.get('/quotations/:id', requirePermission(StandardPermissions.SALES_VIEW), salesController.getQuotationById)

// ─── Sales Orders ──────────────────────────────────────────────────────
salesRoutes.get('/orders', requirePermission(StandardPermissions.SALES_VIEW), salesController.listSalesOrders)
salesRoutes.post('/orders', requirePermission(StandardPermissions.SALES_CREATE), salesController.createSalesOrder)
salesRoutes.get('/orders/:id', requirePermission(StandardPermissions.SALES_VIEW), salesController.getSalesOrderById)
salesRoutes.delete('/orders/:id', requirePermission(StandardPermissions.SALES_CREATE), salesController.deleteSalesOrder)
salesRoutes.get('/orders/:id/manufacturing-summary', requirePermission(StandardPermissions.SALES_VIEW), salesController.getSalesOrderManufacturingSummary)
salesRoutes.post('/orders/:id/create-production-order', requirePermission(StandardPermissions.SALES_CREATE), salesController.createProductionOrderFromSalesOrder)
salesRoutes.post('/orders/:id/generate-bom', requirePermission(StandardPermissions.SALES_CREATE), salesController.generateBomFromSalesOrder)
salesRoutes.post('/orders/:id/items/:itemId/generate-bom', requirePermission(StandardPermissions.SALES_CREATE), salesController.generateBomFromSalesOrder)

// ─── Customer Advances ─────────────────────────────────────────────────
salesRoutes.get('/advances', requirePermission([StandardPermissions.SALES_VIEW, StandardPermissions.CUSTOMERS_VIEW]), salesController.listCustomerAdvances)
salesRoutes.post('/advances', requirePermission(StandardPermissions.SALES_CREATE), salesController.createCustomerAdvance)
salesRoutes.get('/advances/:id', requirePermission([StandardPermissions.SALES_VIEW, StandardPermissions.CUSTOMERS_VIEW]), salesController.getCustomerAdvanceById)
salesRoutes.patch('/advances/:id', requirePermission(StandardPermissions.SALES_CREATE), salesController.updateCustomerAdvance)
salesRoutes.delete('/advances/:id', requirePermission([StandardPermissions.SALES_DELETE, StandardPermissions.SALES_CANCEL, StandardPermissions.SALES_CREATE]), salesController.deleteCustomerAdvance)
salesRoutes.post('/advances/:id/apply', requirePermission(StandardPermissions.SALES_CREATE), salesController.applyCustomerAdvance)

// ─── POS Billing / Sales Invoices ──────────────────────────────────────
salesRoutes.get('/invoices', requirePermission(StandardPermissions.SALES_VIEW), salesController.listInvoices)
salesRoutes.post('/invoices', requirePermission(StandardPermissions.SALES_POST), salesController.createSalesInvoice)
salesRoutes.get('/invoices/:id', requirePermission(StandardPermissions.SALES_VIEW), salesController.getInvoiceById)
salesRoutes.post('/invoices/:id/cancel', requirePermission(StandardPermissions.SALES_POST), salesController.cancelSalesInvoice)

// ─── Sales Payments ────────────────────────────────────────────────────
salesRoutes.post('/payments', requirePermission(StandardPermissions.SALES_PAYMENT), salesController.createSalesPayment)

// ─── Sales Returns ─────────────────────────────────────────────────────
salesRoutes.post('/returns', requirePermission(StandardPermissions.SALES_RETURN), salesController.createSalesReturn)

// ─── Jewellery Exchange & Old Gold ─────────────────────────────────────
salesRoutes.post('/exchange', requirePermission(StandardPermissions.SALES_EXCHANGE), salesController.createJewelleryExchange)

// ─── Standalone Old Gold Receipts / Buybacks ───────────────────────────
salesRoutes.get('/old-gold', requirePermission(StandardPermissions.SALES_VIEW), salesController.listOldGoldReceipts)
salesRoutes.post('/old-gold', requirePermission(StandardPermissions.SALES_CREATE), salesController.createOldGoldReceipt)
salesRoutes.get('/old-gold/:id', requirePermission(StandardPermissions.SALES_VIEW), salesController.getOldGoldReceiptById)
salesRoutes.post('/old-gold/upload', requirePermission(StandardPermissions.SALES_CREATE), oldGoldUpload.single('photo'), salesController.uploadOldGoldPhoto)

// ─── Delivery Notes ────────────────────────────────────────────────────
salesRoutes.get('/deliveries', requirePermission(StandardPermissions.SALES_VIEW), salesController.listDeliveryNotes)
salesRoutes.post('/deliveries', requirePermission(StandardPermissions.SALES_CREATE), salesController.createDeliveryNote)
salesRoutes.get('/deliveries/:id', requirePermission(StandardPermissions.SALES_VIEW), salesController.getDeliveryNoteById)
salesRoutes.patch('/deliveries/:id/status', requirePermission(StandardPermissions.SALES_CREATE), salesController.updateDeliveryStatus)

// ─── Customer Ledger ───────────────────────────────────────────────────
salesRoutes.get('/customer-ledger/:customerId', requirePermission(StandardPermissions.SALES_VIEW), salesController.getCustomerLedger)

// ─── Sales Reports & Summaries ─────────────────────────────────────────
salesRoutes.get('/reports/summary', requirePermission(StandardPermissions.SALES_VIEW), salesReportsController.getSalesSummary)
salesRoutes.get('/reports/metal-weights', requirePermission(StandardPermissions.SALES_VIEW), salesReportsController.getMetalWeights)
salesRoutes.get('/reports/payments-outstanding', requirePermission(StandardPermissions.SALES_VIEW), salesReportsController.getPaymentsOutstanding)
salesRoutes.get('/reports/profit-making-charges', requirePermission(StandardPermissions.SALES_VIEW), salesReportsController.getProfitMakingCharges)
salesRoutes.get('/reports/invoices', requirePermission(StandardPermissions.SALES_VIEW), salesReportsController.getInvoiceDetails)
salesRoutes.get('/reports', requirePermission(StandardPermissions.SALES_VIEW), salesReportsController.getOverview)

// Direct aliases under /sales
salesRoutes.get('/summary', requirePermission(StandardPermissions.SALES_VIEW), salesReportsController.getSalesSummary)
salesRoutes.get('/metal-weights', requirePermission(StandardPermissions.SALES_VIEW), salesReportsController.getMetalWeights)
salesRoutes.get('/payments-outstanding', requirePermission(StandardPermissions.SALES_VIEW), salesReportsController.getPaymentsOutstanding)
salesRoutes.get('/profit-making-charges', requirePermission(StandardPermissions.SALES_VIEW), salesReportsController.getProfitMakingCharges)
