import jwt from 'jsonwebtoken'
import { PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()
const BASE_URL = 'http://127.0.0.1:3000/api/v1'

async function runVerification() {
  console.log('=== STARTING COMPLETE SALES REPORTS & INVOICE HTTP VERIFICATION ===\n')

  const user = await prisma.user.findFirst({
    where: { email: 'sankardhanush93@gmail.com' },
  })

  if (!user) {
    throw new Error('Authorized test user not found in DB.')
  }

  const jwtSecret = process.env.JWT_SECRET
  if (!jwtSecret) throw new Error('JWT_SECRET not set in environment.')

  // Generate valid token for authorized OWNER
  const authorizedToken = jwt.sign(
    { userId: user.id, role: user.role, tokenVersion: user.tokenVersion },
    jwtSecret,
    { expiresIn: '1h' }
  )

  // 1. Test Without Auth -> 401
  const unauthRes = await fetch(`${BASE_URL}/reports/sales/summary`)
  console.log(`[1] Unauthenticated request: status = ${unauthRes.status} (Expected: 401)`)
  if (unauthRes.status !== 401) throw new Error(`Expected 401 but got ${unauthRes.status}`)

  // 2. Test Invalid Token -> 401
  const invalidRes = await fetch(`${BASE_URL}/reports/sales/summary`, {
    headers: { Authorization: 'Bearer invalid.token.payload' },
  })
  console.log(`[2] Invalid token request: status = ${invalidRes.status} (Expected: 401)`)
  if (invalidRes.status !== 401) throw new Error(`Expected 401 but got ${invalidRes.status}`)

  // 2b. Test Expired Token -> 401
  const expiredToken = jwt.sign(
    { userId: user.id, role: user.role, tokenVersion: user.tokenVersion },
    jwtSecret,
    { expiresIn: '-10s' }
  )
  const expiredRes = await fetch(`${BASE_URL}/reports/sales/summary`, {
    headers: { Authorization: `Bearer ${expiredToken}` },
  })
  const expiredBody = await expiredRes.json()
  console.log(`[2b] Expired token request: status = ${expiredRes.status} (Expected: 401), msg = "${expiredBody.message}"`)
  if (expiredRes.status !== 401) throw new Error(`Expected 401 but got ${expiredRes.status}`)

  // 3. Test Endpoint: /reports/sales/summary
  const summaryRes = await fetch(`${BASE_URL}/reports/sales/summary?preset=this_month`, {
    headers: { Authorization: `Bearer ${authorizedToken}` },
  })
  const summaryBody = await summaryRes.json()
  console.log(`[3] GET /reports/sales/summary: status = ${summaryRes.status}, success = ${summaryBody.success}`)
  if (summaryRes.status !== 200 || !summaryBody.success) throw new Error('Summary report failed')
  const summary = summaryBody.data.metrics
  console.log(`    Total Invoices: ${summary.totalInvoices}, Gross Sales: ₹${summary.grossSales}, Net Sales: ₹${summary.netSales}, Paid: ₹${summary.totalPaid}`)
  console.log(`    Payment Breakdown:`, summaryBody.data.breakdowns.byPaymentMethod)
  console.log(`    Metal Breakdown:`, summaryBody.data.breakdowns.byMetal)

  // 4. Test Endpoint: /reports/sales/invoices
  const invoicesRes = await fetch(`${BASE_URL}/reports/sales/invoices?preset=this_month`, {
    headers: { Authorization: `Bearer ${authorizedToken}` },
  })
  const invoicesBody = await invoicesRes.json()
  console.log(`[4] GET /reports/sales/invoices: status = ${invoicesRes.status}, total invoices = ${invoicesBody.data.total}`)
  if (invoicesRes.status !== 200 || !invoicesBody.success) throw new Error('Invoices report failed')
  const sampleInv = invoicesBody.data.invoices?.[0]
  if (sampleInv) {
    console.log(`    Sample Invoice: ${sampleInv.invoiceNumber}, Customer: ${sampleInv.customer?.name}, Items: ${sampleInv.items?.length || 0}, Grand Total: ₹${sampleInv.grandTotal}`)
  } else {
    console.log(`    (No invoices logged in this_month yet, empty list returned correctly)`)
  }

  // 5. Test Endpoint: /reports/sales/metal-weights
  const weightsRes = await fetch(`${BASE_URL}/reports/sales/metal-weights?preset=this_month`, {
    headers: { Authorization: `Bearer ${authorizedToken}` },
  })
  const weightsBody = await weightsRes.json()
  console.log(`[5] GET /reports/sales/metal-weights: status = ${weightsRes.status}, categories = ${weightsBody.data.metalSummary.length}`)
  if (weightsRes.status !== 200 || !weightsBody.success) throw new Error('Metal weights report failed')
  weightsBody.data.metalSummary.forEach((cat: any) => {
    console.log(`    Metal: ${cat.metal} | Items: ${cat.itemsSold} | Gross: ${cat.grossWeight.toFixed(3)}g | Net: ${cat.netWeight.toFixed(3)}g | Total Sales: ₹${cat.totalSales}`)
  })

  // 6. Test Endpoint: /reports/sales/payments-outstanding
  const paymentsRes = await fetch(`${BASE_URL}/reports/sales/payments-outstanding?preset=this_month`, {
    headers: { Authorization: `Bearer ${authorizedToken}` },
  })
  const paymentsBody = await paymentsRes.json()
  console.log(`[6] GET /reports/sales/payments-outstanding: status = ${paymentsRes.status}`)
  if (paymentsRes.status !== 200 || !paymentsBody.success) throw new Error('Payments report failed')
  const pSum = paymentsBody.data.summary
  console.log(`    Total Invoiced: ₹${pSum.totalInvoiced}, Total Paid: ₹${pSum.totalPaid}, Outstanding: ₹${pSum.totalOutstanding}`)
  console.log(`    Customer Outstanding Rows: ${paymentsBody.data.customerOutstanding.length}`)
  console.log(`    Advances Found: ${paymentsBody.data.advances.length}`)

  // 7. Test Endpoint: /reports/sales/profit-making-charges
  const profitRes = await fetch(`${BASE_URL}/reports/sales/profit-making-charges?preset=this_month`, {
    headers: { Authorization: `Bearer ${authorizedToken}` },
  })
  const profitBody = await profitRes.json()
  console.log(`[7] GET /reports/sales/profit-making-charges: status = ${profitRes.status}`)
  if (profitRes.status !== 200 || !profitBody.success) throw new Error('Profit report failed')
  const profSum = profitBody.data.summary
  console.log(`    Revenue Ex Tax: ₹${profSum.totalRevenueExTax}, Gross Making: ₹${profSum.totalGrossMakingCharges}, Net Making: ₹${profSum.totalNetMakingCharges}`)
  console.log(`    Costed Items: ${profSum.costedItemsCount}, Uncosted Items: ${profSum.uncostedItemsCount}`)
  console.log(`    Integrity Notice: "${profSum.costIntegrityNotice}"`)

  // 8. Test Endpoint: /sales/invoices
  const salesInvoicesRes = await fetch(`${BASE_URL}/sales/invoices`, {
    headers: { Authorization: `Bearer ${authorizedToken}` },
  })
  const salesInvoicesBody = await salesInvoicesRes.json()
  console.log(`[8] GET /sales/invoices: status = ${salesInvoicesRes.status}, count = ${salesInvoicesBody.data?.length}`)
  if (salesInvoicesRes.status !== 200 || !salesInvoicesBody.success) throw new Error('Sales Invoices endpoint failed')

  // 9. Create a dummy unprivileged user without sales:view to verify 403 Forbidden
  console.log('\n[9] Testing Unauthorized User (Forbidden 403)...')
  let unprivUser = await prisma.user.findFirst({ where: { email: 'unpriv_test@example.com' } })
  if (!unprivUser) {
    unprivUser = await prisma.user.create({
      data: {
        email: 'unpriv_test@example.com',
        password: 'hashed_dummy_password',
        name: 'Unprivileged Test',
        tokenVersion: 1,
      },
    })
  }

  const unprivToken = jwt.sign(
    { userId: unprivUser.id, role: 'WATCHMAN', tokenVersion: unprivUser.tokenVersion },
    jwtSecret,
    { expiresIn: '1h' }
  )

  const forbiddenRes = await fetch(`${BASE_URL}/reports/sales/summary`, {
    headers: { Authorization: `Bearer ${unprivToken}` },
  })
  const forbiddenBody = await forbiddenRes.json()
  console.log(`    Status: ${forbiddenRes.status} (Expected: 403), code: ${forbiddenBody.code}, message: "${forbiddenBody.message}"`)
  if (forbiddenRes.status !== 403) throw new Error(`Expected 403 but got ${forbiddenRes.status}`)

  console.log('\n=== ALL 9 VERIFICATION CHECKS PASSED PERFECTLY ===')
}

runVerification()
  .catch((err) => {
    console.error('VERIFICATION ERROR:', err)
    process.exit(1)
  })
  .finally(() => prisma.$disconnect())
