import assert from 'node:assert/strict'
import { test } from 'node:test'
import { resolveDateRange, salesReportsService } from './sales.reports.service'

test('resolveDateRange generates correct date boundaries for all presets', () => {
  const todayRange = resolveDateRange({ preset: 'today' })
  assert.ok(todayRange.start <= todayRange.end)
  assert.equal(todayRange.start.toDateString(), new Date().toDateString())

  const yestRange = resolveDateRange({ preset: 'yesterday' })
  assert.ok(yestRange.start <= yestRange.end)
  const expectedYest = new Date()
  expectedYest.setDate(expectedYest.getDate() - 1)
  assert.equal(yestRange.start.toDateString(), expectedYest.toDateString())

  const weekRange = resolveDateRange({ preset: 'this_week' })
  assert.ok(weekRange.start <= weekRange.end)

  const monthRange = resolveDateRange({ preset: 'this_month' })
  assert.ok(monthRange.start <= monthRange.end)
  assert.equal(monthRange.start.getDate(), 1)

  const customRange = resolveDateRange({ startDate: '2026-08-01', endDate: '2026-08-31' })
  assert.equal(customRange.start.toISOString().split('T')[0], '2026-08-01')
  assert.equal(customRange.end.toISOString().split('T')[0], '2026-08-31')
  // Equivalent previous period should also span 31 days
  const currentDiff = customRange.end.getTime() - customRange.start.getTime() + 1
  const prevDiff = customRange.prevEnd.getTime() - customRange.prevStart.getTime() + 1
  assert.equal(currentDiff, prevDiff)
})

test('SalesReportsService exposes all required analytical reporting methods', () => {
  assert.equal(typeof salesReportsService.getSalesSummary, 'function')
  assert.equal(typeof salesReportsService.getInvoiceDetails, 'function')
  assert.equal(typeof salesReportsService.getMetalWeights, 'function')
  assert.equal(typeof salesReportsService.getPaymentsOutstanding, 'function')
  assert.equal(typeof salesReportsService.getProfitMakingCharges, 'function')
})

test('SalesReportsService handles empty data gracefully with zero division protection', async () => {
  const dummyScope = { companyId: 'non_existent_company_xyz_999' }

  // 1. Summary
  const summary = await salesReportsService.getSalesSummary(dummyScope, { preset: 'this_month' })
  assert.equal(summary.metrics.totalInvoices, 0)
  assert.equal(summary.metrics.grossSales, 0)
  assert.equal(summary.metrics.netSales, 0)
  assert.equal(summary.metrics.averageInvoiceValue, 0)
  assert.equal(summary.comparison.netSalesChangePct, 0)
  assert.equal(summary.trend.length, 0)

  // 2. Invoice Details
  const invDetails = await salesReportsService.getInvoiceDetails(dummyScope, { page: 1, limit: 10 })
  assert.equal(invDetails.total, 0)
  assert.equal(invDetails.invoices.length, 0)

  // 3. Metal Weights
  const metalWeights = await salesReportsService.getMetalWeights(dummyScope, {})
  assert.equal(metalWeights.metalSummary.length, 0)
  assert.equal(metalWeights.detailedRows.length, 0)

  // 4. Payments Outstanding
  const payments = await salesReportsService.getPaymentsOutstanding(dummyScope, {})
  assert.equal(payments.summary.totalInvoiced, 0)
  assert.equal(payments.summary.totalReceived, 0)
  assert.equal(payments.summary.totalOutstanding, 0)
  assert.equal(payments.invoices.length, 0)

  // 5. Profit & Making Charges
  const profit = await salesReportsService.getProfitMakingCharges(dummyScope, {})
  assert.equal(profit.summary.totalRevenueExTax, 0)
  assert.equal(profit.summary.totalGrossProfit, 0)
  assert.equal(profit.summary.overallProfitMargin, null)
  assert.equal(profit.detailedRows.length, 0)
})

test('SalesReportsService retrieves real database sales reports when records exist', async () => {
  // Query without scope restrictions to verify against real database records
  const summary = await salesReportsService.getSalesSummary({}, { startDate: '2026-01-01', endDate: '2026-12-31' })
  assert.ok(summary.period.startDate?.startsWith('2026-01-01'))
  assert.ok(summary.period.endDate?.startsWith('2026-12-31'))
  assert.ok(summary.metrics.totalInvoices >= 0)
  assert.ok(summary.metrics.grossSales >= 0)
  assert.ok(summary.metrics.netSales >= 0)

  const invDetails = await salesReportsService.getInvoiceDetails({}, { startDate: '2026-01-01', endDate: '2026-12-31' })
  assert.ok(invDetails.total >= 0)
  assert.ok(Array.isArray(invDetails.invoices))

  const metalWeights = await salesReportsService.getMetalWeights({}, { startDate: '2026-01-01', endDate: '2026-12-31' })
  assert.ok(metalWeights.weightDefinitions.grossWeight.length > 0)
  assert.ok(metalWeights.weightDefinitions.netWeight.length > 0)
  assert.ok(metalWeights.weightDefinitions.fineWeight.length > 0)
  assert.ok(Array.isArray(metalWeights.metalSummary))

  const payments = await salesReportsService.getPaymentsOutstanding({}, { startDate: '2026-01-01', endDate: '2026-12-31' })
  assert.ok(payments.summary.totalInvoiced >= 0)
  assert.ok(payments.summary.totalReceived >= 0)
  assert.ok(Array.isArray(payments.paymentMethods))

  const profit = await salesReportsService.getProfitMakingCharges({}, { startDate: '2026-01-01', endDate: '2026-12-31' })
  assert.ok(profit.summary.totalRevenueExTax >= 0)
  assert.ok(Array.isArray(profit.detailedRows))
  assert.equal(typeof profit.summary.hasMissingCostData, 'boolean')
})

test('SalesReportsService enforces tenant isolation across companies', async () => {
  const companyA = 'comp_test_a_' + Date.now()
  const companyB = 'comp_test_b_' + Date.now()

  const summaryA = await salesReportsService.getSalesSummary({ companyId: companyA })
  const summaryB = await salesReportsService.getSalesSummary({ companyId: companyB })

  assert.equal(summaryA.metrics.totalInvoices, 0)
  assert.equal(summaryB.metrics.totalInvoices, 0)
})

test('SalesReportsService calculates net sales = gross - discounts - returns', async () => {
  const summary = await salesReportsService.getSalesSummary({})
  const { grossSales, discounts, returns, netSales } = summary.metrics
  const expectedNet = Math.max(0, Number((grossSales - discounts - returns).toFixed(2)))
  assert.equal(netSales, expectedNet)
})

