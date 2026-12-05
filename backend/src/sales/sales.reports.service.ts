import { Prisma } from '@prisma/client'
import { prisma } from '../lib/prisma'

export interface ReportFilterOptions {
  startDate?: string | undefined
  endDate?: string | undefined
  preset?: 'today' | 'yesterday' | 'this_week' | 'this_month' | 'last_month' | 'this_quarter' | 'this_year' | 'last_30_days' | 'all_time' | 'custom' | undefined
  branchId?: string | undefined
  companyId?: string | undefined
  metal?: string | undefined
  purity?: string | undefined
  status?: string | undefined
  paymentMode?: string | undefined
  paymentStatus?: string | undefined
  search?: string | undefined
  page?: number | undefined
  limit?: number | undefined
}

export function resolveDateRange(filters: ReportFilterOptions): { start: Date; end: Date; prevStart: Date; prevEnd: Date } {
  const now = new Date()
  let start: Date
  let end: Date

  if (filters.preset === 'today') {
    start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0)
    end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999)
  } else if (filters.preset === 'yesterday') {
    const yest = new Date(now)
    yest.setDate(yest.getDate() - 1)
    start = new Date(yest.getFullYear(), yest.getMonth(), yest.getDate(), 0, 0, 0, 0)
    end = new Date(yest.getFullYear(), yest.getMonth(), yest.getDate(), 23, 59, 59, 999)
  } else if (filters.preset === 'this_week') {
    const day = now.getDay()
    const diffToMonday = (day === 0 ? -6 : 1) - day
    const monday = new Date(now)
    monday.setDate(now.getDate() + diffToMonday)
    start = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate(), 0, 0, 0, 0)
    end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999)
  } else if (filters.preset === 'this_month') {
    start = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0)
    end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999)
  } else if (filters.preset === 'last_month') {
    start = new Date(now.getFullYear(), now.getMonth() - 1, 1, 0, 0, 0, 0)
    end = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59, 999)
  } else if (filters.preset === 'this_quarter') {
    const quarterMonth = Math.floor(now.getMonth() / 3) * 3
    start = new Date(now.getFullYear(), quarterMonth, 1, 0, 0, 0, 0)
    end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999)
  } else if (filters.preset === 'this_year') {
    start = new Date(now.getFullYear(), 0, 1, 0, 0, 0, 0)
    end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999)
  } else if (filters.preset === 'last_30_days') {
    start = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000)
    start.setHours(0, 0, 0, 0)
    end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999)
  } else if (filters.preset === 'all_time') {
    start = new Date(2020, 0, 1, 0, 0, 0, 0)
    end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999)
  } else if (filters.startDate || filters.endDate) {
    start = filters.startDate ? new Date(filters.startDate + 'T00:00:00.000Z') : new Date(now.getFullYear(), now.getMonth(), 1)
    end = filters.endDate ? new Date(filters.endDate + 'T23:59:59.999Z') : new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999)
  } else {
    // Default to this month
    start = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0)
    end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999)
  }

  // Calculate prior equivalent period of identical duration
  const durationMs = Math.max(1, end.getTime() - start.getTime() + 1)
  const prevEnd = new Date(start.getTime() - 1)
  const prevStart = new Date(prevEnd.getTime() - durationMs + 1)

  return { start, end, prevStart, prevEnd }
}

function detectMetalCategory(productMetalType?: string | null, name?: string | null, purity?: string | null, itemType?: string | null): string {
  if (productMetalType) {
    const pmt = productMetalType.toUpperCase()
    if (pmt.includes('GOLD')) return 'Gold'
    if (pmt.includes('SILVER')) return 'Silver'
    if (pmt.includes('PLATINUM')) return 'Platinum'
  }
  const str = `${name || ''} ${purity || ''} ${itemType || ''}`.toUpperCase()
  if (str.includes('GOLD') || str.includes('22K') || str.includes('18K') || str.includes('24K') || str.includes('14K') || str.includes('916')) {
    return 'Gold'
  }
  if (str.includes('SILVER') || str.includes('925') || str.includes('999')) {
    return 'Silver'
  }
  if (str.includes('PLATINUM') || str.includes('950')) {
    return 'Platinum'
  }
  if (str.includes('DIAMOND') || itemType === 'DIAMOND') {
    return 'Diamond'
  }
  return 'Other'
}

export class SalesReportsService {
  /**
   * 1. Daily / Monthly Sales Summary
   */
  async getSalesSummary(scope: Prisma.SalesInvoiceWhereInput = {}, filters: ReportFilterOptions = {}) {
    const { start, end, prevStart, prevEnd } = resolveDateRange(filters)

    const baseWhere: Prisma.SalesInvoiceWhereInput = {
      ...scope,
      ...(filters.branchId ? { branchId: filters.branchId } : {}),
      ...(filters.status ? { status: filters.status } : {}),
    }

    const currentWhere: Prisma.SalesInvoiceWhereInput = {
      ...baseWhere,
      invoiceDate: { gte: start, lte: end },
    }

    const prevWhere: Prisma.SalesInvoiceWhereInput = {
      ...baseWhere,
      invoiceDate: { gte: prevStart, lte: prevEnd },
    }

    const [currentInvoices, prevInvoices] = await Promise.all([
      prisma.salesInvoice.findMany({
        where: currentWhere,
        include: {
          branch: { select: { id: true, name: true } },
          customer: { select: { id: true, firstName: true, lastName: true, mobile: true } },
          items: { include: { product: true } },
          payments: true,
          returns: true,
        },
        orderBy: { invoiceDate: 'asc' },
      }),
      prisma.salesInvoice.findMany({
        where: prevWhere,
        include: { returns: true },
      }),
    ])

    // Current period metrics
    let totalInvoices = 0
    let cancelledInvoices = 0
    let grossSales = 0
    let totalDiscounts = 0
    let totalReturns = 0
    let totalTaxable = 0
    let cgst = 0
    let sgst = 0
    let igst = 0
    let totalTax = 0
    let grandTotal = 0
    let totalPaid = 0
    let totalBalance = 0

    const dailyMap = new Map<string, { date: string; invoices: number; grossSales: number; discounts: number; returns: number; netSales: number; tax: number; grandTotal: number; paid: number }>()
    const branchMap = new Map<string, { branchId: string; branchName: string; invoices: number; grossSales: number; netSales: number; paid: number }>()
    const paymentMap = new Map<string, { mode: string; count: number; amount: number }>()
    const metalMap = new Map<string, { metal: string; itemsCount: number; grossWeight: number; netWeight: number; fineWeight: number; salesValue: number }>()

    for (const inv of currentInvoices) {
      if (inv.status === 'CANCELLED') {
        cancelledInvoices++
        continue
      }

      totalInvoices++
      const invGross = Number(inv.subtotalAmount || 0)
      const invDiscount = Number(inv.discountAmount || 0)
      const invTaxable = Number(inv.taxableAmount || 0)
      const invCgst = Number(inv.cgstAmount || 0)
      const invSgst = Number(inv.sgstAmount || 0)
      const invIgst = Number(inv.igstAmount || 0)
      const invTax = Number(inv.totalTaxAmount || 0)
      const invGrand = Number(inv.grandTotal || 0)
      const invPaid = Number(inv.paidAmount || 0)
      const invBalance = Number(inv.balanceAmount || 0)

      let invReturns = 0
      if (inv.returns && inv.returns.length > 0) {
        for (const ret of inv.returns) {
          if (ret.status !== 'CANCELLED') {
            invReturns += Number(ret.refundAmount || ret.totalAmount || 0)
          }
        }
      }

      grossSales += invGross
      totalDiscounts += invDiscount
      totalReturns += invReturns
      totalTaxable += invTaxable
      cgst += invCgst
      sgst += invSgst
      igst += invIgst
      totalTax += invTax
      grandTotal += invGrand
      totalPaid += invPaid
      totalBalance += invBalance

      // Trend: Group by date (YYYY-MM-DD)
      const dateKey = (inv.invoiceDate.toISOString().split('T')[0] as string)
      const existingDaily = dailyMap.get(dateKey) || {
        date: dateKey,
        invoices: 0,
        grossSales: 0,
        discounts: 0,
        returns: 0,
        netSales: 0,
        tax: 0,
        grandTotal: 0,
        paid: 0,
      }
      existingDaily.invoices += 1
      existingDaily.grossSales += invGross
      existingDaily.discounts += invDiscount
      existingDaily.returns += invReturns
      existingDaily.netSales += (invGross - invDiscount - invReturns)
      existingDaily.tax += invTax
      existingDaily.grandTotal += invGrand
      existingDaily.paid += invPaid
      dailyMap.set(dateKey, existingDaily)

      // Branch breakdown
      const branchId = inv.branchId || 'unassigned'
      const branchName = inv.branch?.name || 'Main Showroom'
      const existingBranch = branchMap.get(branchId) || {
        branchId,
        branchName,
        invoices: 0,
        grossSales: 0,
        netSales: 0,
        paid: 0,
      }
      existingBranch.invoices += 1
      existingBranch.grossSales += invGross
      existingBranch.netSales += (invGross - invDiscount - invReturns)
      existingBranch.paid += invPaid
      branchMap.set(branchId, existingBranch)

      // Payment Method Breakdown
      if (inv.payments && inv.payments.length > 0) {
        for (const p of inv.payments) {
          const mode = p.paymentMode || 'CASH'
          const amt = Number(p.amount || 0)
          const existingPay = paymentMap.get(mode) || { mode, count: 0, amount: 0 }
          existingPay.count += 1
          existingPay.amount += amt
          paymentMap.set(mode, existingPay)
        }
      }

      // Metal breakdown from invoice items
      if (inv.items && inv.items.length > 0) {
        for (const itm of inv.items) {
          const metal = detectMetalCategory(itm.product?.metalType, itm.name, itm.purity, itm.itemType)
          const existingMetal = metalMap.get(metal) || {
            metal,
            itemsCount: 0,
            grossWeight: 0,
            netWeight: 0,
            fineWeight: 0,
            salesValue: 0,
          }
          existingMetal.itemsCount += Number(itm.quantity || 1)
          existingMetal.grossWeight += Number(itm.grossWeight || 0)
          existingMetal.netWeight += Number(itm.netWeight || 0)
          existingMetal.fineWeight += Number(itm.fineWeight || 0)
          existingMetal.salesValue += Number(itm.totalAmount || 0)
          metalMap.set(metal, existingMetal)
        }
      }
    }

    const netSales = Math.max(0, grossSales - totalDiscounts - totalReturns)
    const averageInvoiceValue = totalInvoices > 0 ? Number((netSales / totalInvoices).toFixed(2)) : 0

    // Prior period calculations
    let prevTotalInvoices = 0
    let prevGrossSales = 0
    let prevDiscounts = 0
    let prevReturns = 0

    for (const pinv of prevInvoices) {
      if (pinv.status === 'CANCELLED') continue
      prevTotalInvoices++
      prevGrossSales += Number(pinv.subtotalAmount || 0)
      prevDiscounts += Number(pinv.discountAmount || 0)
      if (pinv.returns) {
        for (const pret of pinv.returns) {
          if (pret.status !== 'CANCELLED') {
            prevReturns += Number(pret.refundAmount || pret.totalAmount || 0)
          }
        }
      }
    }
    const prevNetSales = Math.max(0, prevGrossSales - prevDiscounts - prevReturns)
    const prevAvgInvoiceValue = prevTotalInvoices > 0 ? Number((prevNetSales / prevTotalInvoices).toFixed(2)) : 0

    const netSalesChangePct = prevNetSales > 0 ? Number((((netSales - prevNetSales) / prevNetSales) * 100).toFixed(2)) : (netSales > 0 ? 100 : 0)
    const invoicesChangePct = prevTotalInvoices > 0 ? Number((((totalInvoices - prevTotalInvoices) / prevTotalInvoices) * 100).toFixed(2)) : (totalInvoices > 0 ? 100 : 0)
    const avgValueChangePct = prevAvgInvoiceValue > 0 ? Number((((averageInvoiceValue - prevAvgInvoiceValue) / prevAvgInvoiceValue) * 100).toFixed(2)) : (averageInvoiceValue > 0 ? 100 : 0)

    return {
      period: {
        startDate: start.toISOString().split('T')[0],
        endDate: end.toISOString().split('T')[0],
        prevStartDate: prevStart.toISOString().split('T')[0],
        prevEndDate: prevEnd.toISOString().split('T')[0],
        preset: filters.preset || 'custom',
      },
      metrics: {
        totalInvoices,
        cancelledInvoices,
        grossSales: Number(grossSales.toFixed(2)),
        discounts: Number(totalDiscounts.toFixed(2)),
        returns: Number(totalReturns.toFixed(2)),
        netSales: Number(netSales.toFixed(2)),
        taxableAmount: Number(totalTaxable.toFixed(2)),
        applicableTaxes: {
          cgst: Number(cgst.toFixed(2)),
          sgst: Number(sgst.toFixed(2)),
          igst: Number(igst.toFixed(2)),
          totalTax: Number(totalTax.toFixed(2)),
        },
        grandTotal: Number(grandTotal.toFixed(2)),
        totalPaid: Number(totalPaid.toFixed(2)),
        totalBalance: Number(totalBalance.toFixed(2)),
        averageInvoiceValue,
      },
      comparison: {
        previousNetSales: Number(prevNetSales.toFixed(2)),
        previousInvoices: prevTotalInvoices,
        previousAvgValue: prevAvgInvoiceValue,
        netSalesChangePct,
        invoicesChangePct,
        avgValueChangePct,
      },
      trend: Array.from(dailyMap.values()).sort((a, b) => a.date.localeCompare(b.date)),
      breakdowns: {
        byBranch: Array.from(branchMap.values()),
        byPaymentMethod: Array.from(paymentMap.values()),
        byMetal: Array.from(metalMap.values()),
      },
    }
  }

  /**
   * 2. Sales Invoice Details Report
   */
  async getInvoiceDetails(scope: Prisma.SalesInvoiceWhereInput = {}, filters: ReportFilterOptions = {}) {
    const { start, end } = resolveDateRange(filters)
    const page = Math.max(1, filters.page || 1)
    const limit = Math.min(100, Math.max(1, filters.limit || 50))
    const skip = (page - 1) * limit

    const where: Prisma.SalesInvoiceWhereInput = {
      ...scope,
      invoiceDate: { gte: start, lte: end },
      ...(filters.branchId ? { branchId: filters.branchId } : {}),
      ...(filters.status ? { status: filters.status } : {}),
      ...(filters.metal ? {
        items: {
          some: {
            OR: [
              { product: { metalType: { contains: filters.metal, mode: 'insensitive' } } },
              { name: { contains: filters.metal, mode: 'insensitive' } },
            ],
          },
        },
      } : {}),
      ...(filters.search ? {
        OR: [
          { invoiceNumber: { contains: filters.search, mode: 'insensitive' } },
          { customer: { firstName: { contains: filters.search, mode: 'insensitive' } } },
          { customer: { lastName: { contains: filters.search, mode: 'insensitive' } } },
          { customer: { mobile: { contains: filters.search } } },
          {
            items: {
              some: {
                OR: [
                  { name: { contains: filters.search, mode: 'insensitive' } },
                  { sku: { contains: filters.search, mode: 'insensitive' } },
                  { barcode: { contains: filters.search, mode: 'insensitive' } },
                ],
              },
            },
          },
        ],
      } : {}),
    }

    const [total, invoices] = await Promise.all([
      prisma.salesInvoice.count({ where }),
      prisma.salesInvoice.findMany({
        where,
        include: {
          customer: { select: { id: true, firstName: true, lastName: true, mobile: true, email: true } },
          branch: { select: { id: true, name: true } },
          items: {
            include: {
              product: true,
              inventoryItem: true,
            },
          },
          payments: true,
          returns: true,
        },
        orderBy: { invoiceDate: 'desc' },
        skip,
        take: limit,
      }),
    ])

    const mappedInvoices = invoices.map(inv => {
      let advanceApplied = 0
      let totalPaidReceived = 0
      for (const p of inv.payments) {
        const amt = Number(p.amount || 0)
        totalPaidReceived += amt
        if (p.paymentMode === 'CUSTOMER_ADVANCE') {
          advanceApplied += amt
        }
      }

      // Check payment status
      const grandTotal = Number(inv.grandTotal || 0)
      const balanceAmount = Number(inv.balanceAmount || 0)
      const paidAmount = Number(inv.paidAmount || 0)

      let paymentStatus = 'UNPAID'
      if (inv.status === 'CANCELLED') {
        paymentStatus = 'CANCELLED'
      } else if (balanceAmount <= 0 && grandTotal > 0) {
        paymentStatus = 'PAID'
      } else if (paidAmount > 0) {
        paymentStatus = 'PARTIALLY_PAID'
      }

      return {
        id: inv.id,
        invoiceNumber: inv.invoiceNumber,
        invoiceDate: inv.invoiceDate.toISOString().split('T')[0],
        dueDate: inv.dueDate ? inv.dueDate.toISOString().split('T')[0] : null,
        status: inv.status,
        customer: {
          id: inv.customer.id,
          name: `${inv.customer.firstName} ${inv.customer.lastName || ''}`.trim(),
          mobile: inv.customer.mobile,
          email: inv.customer.email,
        },
        branch: {
          id: inv.branch?.id || null,
          name: inv.branch?.name || 'Main Showroom',
        },
        totalGrossWeight: Number(Number(inv.totalGrossWeight || 0).toFixed(3)),
        totalNetWeight: Number(Number(inv.totalNetWeight || 0).toFixed(3)),
        totalFineWeight: Number(Number(inv.totalFineWeight || 0).toFixed(3)),
        subtotalAmount: Number(inv.subtotalAmount || 0),
        discountAmount: Number(inv.discountAmount || 0),
        taxableAmount: Number(inv.taxableAmount || 0),
        cgstAmount: Number(inv.cgstAmount || 0),
        sgstAmount: Number(inv.sgstAmount || 0),
        igstAmount: Number(inv.igstAmount || 0),
        totalTaxAmount: Number(inv.totalTaxAmount || 0),
        grandTotal,
        paidAmount,
        advanceApplied,
        balanceAmount,
        paymentStatus,
        itemsCount: inv.items.length,
        items: inv.items.map(itm => ({
          id: itm.id,
          name: itm.name,
          sku: itm.sku || itm.inventoryItem?.sku || null,
          barcode: itm.barcode || itm.inventoryItem?.barcode || null,
          itemType: itm.itemType,
          metal: detectMetalCategory(itm.product?.metalType, itm.name, itm.purity, itm.itemType),
          purity: itm.purity || itm.product?.purity || itm.inventoryItem?.purity || 'N/A',
          quantity: Number(itm.quantity || 1),
          unit: itm.unit,
          grossWeight: Number(Number(itm.grossWeight || 0).toFixed(3)),
          netWeight: Number(Number(itm.netWeight || 0).toFixed(3)),
          fineWeight: Number(Number(itm.fineWeight || 0).toFixed(3)),
          unitRate: Number(itm.unitRate || 0),
          metalRate: Number(itm.metalRate || 0),
          metalValue: Number(itm.metalValue || 0),
          makingCharge: Number(itm.makingCharge || 0),
          stoneCharge: Number(itm.stoneCharge || 0),
          discountAmount: Number(itm.discountAmount || 0),
          taxableAmount: Number(itm.taxableAmount || 0),
          taxRate: Number(itm.taxRate || 0),
          taxAmount: Number(itm.taxAmount || 0),
          totalAmount: Number(itm.totalAmount || 0),
        })),
        payments: inv.payments.map(p => ({
          id: p.id,
          paymentNumber: p.paymentNumber,
          paymentDate: p.paymentDate.toISOString().split('T')[0],
          paymentMode: p.paymentMode,
          amount: Number(p.amount || 0),
          referenceNo: p.referenceNo,
        })),
      }
    })

    return {
      invoices: mappedInvoices,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit) || 1,
    }
  }

  /**
   * 3. Gold and Silver Sales with Weight Report
   */
  async getMetalWeights(scope: Prisma.SalesInvoiceWhereInput = {}, filters: ReportFilterOptions = {}) {
    const { start, end } = resolveDateRange(filters)

    const invoices = await prisma.salesInvoice.findMany({
      where: {
        ...scope,
        invoiceDate: { gte: start, lte: end },
        status: { not: 'CANCELLED' },
        ...(filters.branchId ? { branchId: filters.branchId } : {}),
      },
      include: {
        branch: { select: { id: true, name: true } },
        customer: { select: { id: true, firstName: true, lastName: true } },
        items: {
          include: {
            product: true,
            inventoryItem: true,
          },
        },
      },
      orderBy: { invoiceDate: 'desc' },
    })

    const metalSummary = new Map<string, {
      metal: string
      itemsSold: number
      grossWeight: number
      netWeight: number
      fineWeight: number
      metalValue: number
      makingCharges: number
      discounts: number
      totalSales: number
    }>()

    const purityBreakdown = new Map<string, {
      metal: string
      purity: string
      itemsSold: number
      grossWeight: number
      netWeight: number
      fineWeight: number
      totalSales: number
    }>()

    const branchBreakdown = new Map<string, {
      branchName: string
      metal: string
      itemsSold: number
      grossWeight: number
      netWeight: number
      fineWeight: number
      totalSales: number
    }>()

    const detailedRows: Array<{
      invoiceId: string
      invoiceNumber: string
      invoiceDate: string
      customerName: string
      branchName: string
      itemName: string
      sku: string | null
      metal: string
      purity: string
      quantity: number
      grossWeight: number
      netWeight: number
      fineWeight: number
      metalRate: number
      metalValue: number
      makingCharge: number
      discountAmount: number
      totalAmount: number
    }> = []

    for (const inv of invoices) {
      const branchName = inv.branch?.name || 'Main Showroom'
      const customerName = `${inv.customer.firstName} ${inv.customer.lastName || ''}`.trim()

      for (const itm of inv.items) {
        const metal = detectMetalCategory(itm.product?.metalType, itm.name, itm.purity, itm.itemType)

        // Filter by metal if specified
        if (filters.metal && filters.metal.toLowerCase() !== 'all' && metal.toLowerCase() !== filters.metal.toLowerCase()) {
          continue
        }

        const purity = itm.purity || itm.product?.purity || itm.inventoryItem?.purity || 'Unrecorded'

        // Filter by purity if specified
        if (filters.purity && filters.purity.toLowerCase() !== 'all' && purity.toLowerCase() !== filters.purity.toLowerCase()) {
          continue
        }

        const qty = Number(itm.quantity || 1)
        const gross = Number(Number(itm.grossWeight || 0).toFixed(3))
        const net = Number(Number(itm.netWeight || 0).toFixed(3))
        const fine = Number(Number(itm.fineWeight || 0).toFixed(3))
        const mRate = Number(itm.metalRate || 0)
        const mValue = Number(itm.metalValue || 0)
        const mCharge = Number(itm.makingCharge || 0)
        const disc = Number(itm.discountAmount || 0)
        const total = Number(itm.totalAmount || 0)

        // Metal summary aggregation
        const exMetal = metalSummary.get(metal) || {
          metal,
          itemsSold: 0,
          grossWeight: 0,
          netWeight: 0,
          fineWeight: 0,
          metalValue: 0,
          makingCharges: 0,
          discounts: 0,
          totalSales: 0,
        }
        exMetal.itemsSold += qty
        exMetal.grossWeight += gross
        exMetal.netWeight += net
        exMetal.fineWeight += fine
        exMetal.metalValue += mValue
        exMetal.makingCharges += mCharge
        exMetal.discounts += disc
        exMetal.totalSales += total
        metalSummary.set(metal, exMetal)

        // Purity breakdown
        const purityKey = `${metal}_${purity}`
        const exPurity = purityBreakdown.get(purityKey) || {
          metal,
          purity,
          itemsSold: 0,
          grossWeight: 0,
          netWeight: 0,
          fineWeight: 0,
          totalSales: 0,
        }
        exPurity.itemsSold += qty
        exPurity.grossWeight += gross
        exPurity.netWeight += net
        exPurity.fineWeight += fine
        exPurity.totalSales += total
        purityBreakdown.set(purityKey, exPurity)

        // Branch breakdown
        const branchKey = `${branchName}_${metal}`
        const exBranch = branchBreakdown.get(branchKey) || {
          branchName,
          metal,
          itemsSold: 0,
          grossWeight: 0,
          netWeight: 0,
          fineWeight: 0,
          totalSales: 0,
        }
        exBranch.itemsSold += qty
        exBranch.grossWeight += gross
        exBranch.netWeight += net
        exBranch.fineWeight += fine
        exBranch.totalSales += total
        branchBreakdown.set(branchKey, exBranch)

        // Detailed row
        detailedRows.push({
          invoiceId: inv.id,
          invoiceNumber: inv.invoiceNumber,
          invoiceDate: (inv.invoiceDate.toISOString().split('T')[0] as string),
          customerName,
          branchName,
          itemName: itm.name,
          sku: itm.sku || itm.inventoryItem?.sku || null,
          metal,
          purity,
          quantity: qty,
          grossWeight: gross,
          netWeight: net,
          fineWeight: fine,
          metalRate: mRate,
          metalValue: mValue,
          makingCharge: mCharge,
          discountAmount: disc,
          totalAmount: total,
        })
      }
    }

    return {
      period: {
        startDate: start.toISOString().split('T')[0],
        endDate: end.toISOString().split('T')[0],
      },
      weightDefinitions: {
        grossWeight: 'Total physical weight of jewelry items including metal and embedded stones (grams)',
        netWeight: 'Weight of pure precious metal after deducting gemstone and diamond weights (grams)',
        fineWeight: 'Equivalent 100% pure precious metal content based on tested hallmark purity (grams)',
      },
      metalSummary: Array.from(metalSummary.values()).map(m => ({
        ...m,
        grossWeight: Number(m.grossWeight.toFixed(3)),
        netWeight: Number(m.netWeight.toFixed(3)),
        fineWeight: Number(m.fineWeight.toFixed(3)),
        metalValue: Number(m.metalValue.toFixed(2)),
        makingCharges: Number(m.makingCharges.toFixed(2)),
        discounts: Number(m.discounts.toFixed(2)),
        totalSales: Number(m.totalSales.toFixed(2)),
      })),
      purityBreakdown: Array.from(purityBreakdown.values()).map(p => ({
        ...p,
        grossWeight: Number(p.grossWeight.toFixed(3)),
        netWeight: Number(p.netWeight.toFixed(3)),
        fineWeight: Number(p.fineWeight.toFixed(3)),
        totalSales: Number(p.totalSales.toFixed(2)),
      })),
      branchBreakdown: Array.from(branchBreakdown.values()).map(b => ({
        ...b,
        grossWeight: Number(b.grossWeight.toFixed(3)),
        netWeight: Number(b.netWeight.toFixed(3)),
        fineWeight: Number(b.fineWeight.toFixed(3)),
        totalSales: Number(b.totalSales.toFixed(2)),
      })),
      detailedRows,
    }
  }

  /**
   * 4. Payment and Outstanding Report
   */
  async getPaymentsOutstanding(scope: Prisma.SalesInvoiceWhereInput = {}, filters: ReportFilterOptions = {}) {
    const { start, end } = resolveDateRange(filters)

    const invoices = await prisma.salesInvoice.findMany({
      where: {
        ...scope,
        invoiceDate: { gte: start, lte: end },
        status: { not: 'CANCELLED' },
        ...(filters.branchId ? { branchId: filters.branchId } : {}),
      },
      include: {
        customer: { select: { id: true, firstName: true, lastName: true, mobile: true, email: true } },
        branch: { select: { id: true, name: true } },
        payments: true,
      },
      orderBy: { invoiceDate: 'desc' },
    })

    let totalInvoiced = 0
    let totalReceived = 0
    let totalOutstanding = 0

    const paymentMethodMap = new Map<string, { mode: string; count: number; amount: number }>()
    const customerMap = new Map<string, {
      customerId: string
      customerName: string
      mobile: string
      invoicesCount: number
      totalInvoiced: number
      totalPaid: number
      outstandingBalance: number
      lastPaymentDate: string | null
    }>()

    const invoiceRows: Array<{
      id: string
      invoiceNumber: string
      invoiceDate: string
      dueDate: string | null
      customerName: string
      mobile: string
      branchName: string
      grandTotal: number
      paidAmount: number
      balanceAmount: number
      paymentStatus: 'PAID' | 'PARTIALLY_PAID' | 'UNPAID'
    }> = []

    for (const inv of invoices) {
      const grand = Number(inv.grandTotal || 0)
      const paid = Number(inv.paidAmount || 0)
      const bal = Number(inv.balanceAmount || 0)

      totalInvoiced += grand
      totalReceived += paid
      totalOutstanding += bal

      let paymentStatus: 'PAID' | 'PARTIALLY_PAID' | 'UNPAID' = 'UNPAID'
      if (bal <= 0 && grand > 0) {
        paymentStatus = 'PAID'
      } else if (paid > 0) {
        paymentStatus = 'PARTIALLY_PAID'
      }

      // Filter by paymentStatus if provided
      if (filters.paymentStatus && filters.paymentStatus.toLowerCase() !== 'all') {
        if (paymentStatus.toLowerCase() !== filters.paymentStatus.toLowerCase()) {
          continue
        }
      }

      const custName = `${inv.customer.firstName} ${inv.customer.lastName || ''}`.trim()

      invoiceRows.push({
        id: inv.id,
        invoiceNumber: inv.invoiceNumber,
        invoiceDate: (inv.invoiceDate.toISOString().split('T')[0] as string),
        dueDate: inv.dueDate ? (inv.dueDate.toISOString().split('T')[0] as string) : null,
        customerName: custName,
        mobile: inv.customer.mobile,
        branchName: inv.branch?.name || 'Main Showroom',
        grandTotal: grand,
        paidAmount: paid,
        balanceAmount: bal,
        paymentStatus,
      })

      // Group payments by mode
      if (inv.payments && inv.payments.length > 0) {
        for (const p of inv.payments) {
          const mode = p.paymentMode || 'CASH'
          const amt = Number(p.amount || 0)
          const exMode = paymentMethodMap.get(mode) || { mode, count: 0, amount: 0 }
          exMode.count += 1
          exMode.amount += amt
          paymentMethodMap.set(mode, exMode)
        }
      }

      // Group by customer
      const cId = inv.customerId
      const exCust = customerMap.get(cId) || {
        customerId: cId,
        customerName: custName,
        mobile: inv.customer.mobile,
        invoicesCount: 0,
        totalInvoiced: 0,
        totalPaid: 0,
        outstandingBalance: 0,
        lastPaymentDate: null,
      }
      exCust.invoicesCount += 1
      exCust.totalInvoiced += grand
      exCust.totalPaid += paid
      exCust.outstandingBalance += bal

      if (inv.payments && inv.payments.length > 0) {
        const latestP = inv.payments[inv.payments.length - 1]
        if (latestP) {
          const pDate = (latestP.paymentDate.toISOString().split('T')[0] as string)
          if (!exCust.lastPaymentDate || pDate > exCust.lastPaymentDate) {
            exCust.lastPaymentDate = pDate
          }
        }
      }
      customerMap.set(cId, exCust)
    }

    // Customer Advances in period
    const advanceWhere: any = {
      advanceDate: { gte: start, lte: end },
    }
    if (typeof scope.companyId === 'string') {
      advanceWhere.companyId = scope.companyId
    }
    if (filters.branchId) {
      advanceWhere.branchId = filters.branchId
    }

    const advances = await prisma.customerAdvance.findMany({
      where: advanceWhere,
      include: {
        customer: { select: { id: true, firstName: true, lastName: true } },
      },
      orderBy: { advanceDate: 'desc' },
    })

    let totalAdvances = 0
    let activeAdvances = 0
    let adjustedAdvances = 0

    const advanceRows = advances.map((adv: any) => {
      const amt = Number(adv.amount || 0)
      totalAdvances += amt
      if (adv.status === 'ACTIVE') activeAdvances += amt
      if (adv.status === 'ADJUSTED') adjustedAdvances += amt

      return {
        id: adv.id,
        advanceNumber: adv.advanceNumber,
        advanceDate: (adv.advanceDate.toISOString().split('T')[0] as string),
        customerName: adv.customer ? `${adv.customer.firstName} ${adv.customer.lastName || ''}`.trim() : 'Unknown Customer',
        amount: amt,
        paymentMode: adv.paymentMode,
        status: adv.status,
        referenceNo: adv.referenceNo,
      }
    })

    return {
      period: {
        startDate: start.toISOString().split('T')[0],
        endDate: end.toISOString().split('T')[0],
      },
      summary: {
        totalInvoiced: Number(totalInvoiced.toFixed(2)),
        totalReceived: Number(totalReceived.toFixed(2)),
        totalOutstanding: Number(totalOutstanding.toFixed(2)),
        totalAdvances: Number(totalAdvances.toFixed(2)),
        activeAdvances: Number(activeAdvances.toFixed(2)),
        adjustedAdvances: Number(adjustedAdvances.toFixed(2)),
      },
      paymentMethods: Array.from(paymentMethodMap.values()).map(pm => ({
        ...pm,
        amount: Number(pm.amount.toFixed(2)),
        sharePct: totalReceived > 0 ? Number(((pm.amount / totalReceived) * 100).toFixed(1)) : 0,
      })),
      customerOutstanding: Array.from(customerMap.values()).map(c => ({
        ...c,
        totalInvoiced: Number(c.totalInvoiced.toFixed(2)),
        totalPaid: Number(c.totalPaid.toFixed(2)),
        outstandingBalance: Number(c.outstandingBalance.toFixed(2)),
      })),
      invoices: invoiceRows,
      advances: advanceRows,
    }
  }

  /**
   * 5. Profit and Making Charges Report
   */
  async getProfitMakingCharges(scope: Prisma.SalesInvoiceWhereInput = {}, filters: ReportFilterOptions = {}) {
    const { start, end } = resolveDateRange(filters)

    const invoices = await prisma.salesInvoice.findMany({
      where: {
        ...scope,
        invoiceDate: { gte: start, lte: end },
        status: { not: 'CANCELLED' },
        ...(filters.branchId ? { branchId: filters.branchId } : {}),
      },
      include: {
        branch: { select: { id: true, name: true } },
        customer: { select: { id: true, firstName: true, lastName: true } },
        items: {
          include: {
            product: true,
            inventoryItem: true,
          },
        },
      },
      orderBy: { invoiceDate: 'desc' },
    })

    let totalRevenueExTax = 0
    let totalGrossMakingCharges = 0
    let totalNetMakingCharges = 0
    let totalDiscounts = 0
    let totalCostOfGoods = 0
    let totalProfit = 0
    let costedItemsCount = 0
    let uncostedItemsCount = 0

    const metalProfitMap = new Map<string, {
      metal: string
      revenueExTax: number
      grossMakingCharge: number
      netMakingCharge: number
      cogs: number
      grossProfit: number
      costedItems: number
      uncostedItems: number
    }>()

    const branchProfitMap = new Map<string, {
      branchName: string
      revenueExTax: number
      grossMakingCharge: number
      netMakingCharge: number
      cogs: number
      grossProfit: number
    }>()

    const detailedRows: Array<{
      invoiceNumber: string
      invoiceDate: string
      customerName: string
      branchName: string
      itemName: string
      metal: string
      purity: string
      quantity: number
      revenueExTax: number
      grossMakingCharge: number
      discount: number
      netMakingCharge: number
      cogs: number | null
      grossProfit: number | null
      profitMargin: number | null
      costStatus: 'VERIFIED' | 'COST_RECORD_PENDING'
    }> = []

    for (const inv of invoices) {
      const branchName = inv.branch?.name || 'Main Showroom'
      const customerName = `${inv.customer.firstName} ${inv.customer.lastName || ''}`.trim()

      for (const itm of inv.items) {
        const metal = detectMetalCategory(itm.product?.metalType, itm.name, itm.purity, itm.itemType)
        if (filters.metal && filters.metal.toLowerCase() !== 'all' && metal.toLowerCase() !== filters.metal.toLowerCase()) {
          continue
        }

        const qty = Number(itm.quantity || 1)
        const revExTax = Number(itm.taxableAmount || 0)
        const gMaking = Number(itm.makingCharge || 0)
        const disc = Number(itm.discountAmount || 0)
        const nMaking = Math.max(0, gMaking - disc)

        // Calculate Cost of Goods Sold (COGS) if reliably recorded
        let itemCogs: number | null = null
        let hasCost = false

        if (itm.inventoryItem?.costPrice && Number(itm.inventoryItem.costPrice) > 0) {
          itemCogs = Number(itm.inventoryItem.costPrice) * qty
          hasCost = true
        } else if (itm.product?.costPrice && Number(itm.product.costPrice) > 0) {
          itemCogs = Number(itm.product.costPrice) * qty
          hasCost = true
        }

        let grossProfit: number | null = null
        let profitMargin: number | null = null

        if (hasCost && itemCogs !== null) {
          grossProfit = revExTax - itemCogs
          profitMargin = revExTax > 0 ? Number(((grossProfit / revExTax) * 100).toFixed(2)) : 0
          totalCostOfGoods += itemCogs
          totalProfit += grossProfit
          costedItemsCount++
        } else {
          uncostedItemsCount++
        }

        totalRevenueExTax += revExTax
        totalGrossMakingCharges += gMaking
        totalNetMakingCharges += nMaking
        totalDiscounts += disc

        // Metal breakdown
        const exMetal = metalProfitMap.get(metal) || {
          metal,
          revenueExTax: 0,
          grossMakingCharge: 0,
          netMakingCharge: 0,
          cogs: 0,
          grossProfit: 0,
          costedItems: 0,
          uncostedItems: 0,
        }
        exMetal.revenueExTax += revExTax
        exMetal.grossMakingCharge += gMaking
        exMetal.netMakingCharge += nMaking
        if (hasCost && itemCogs !== null && grossProfit !== null) {
          exMetal.cogs += itemCogs
          exMetal.grossProfit += grossProfit
          exMetal.costedItems++
        } else {
          exMetal.uncostedItems++
        }
        metalProfitMap.set(metal, exMetal)

        // Branch breakdown
        const exBranch = branchProfitMap.get(branchName) || {
          branchName,
          revenueExTax: 0,
          grossMakingCharge: 0,
          netMakingCharge: 0,
          cogs: 0,
          grossProfit: 0,
        }
        exBranch.revenueExTax += revExTax
        exBranch.grossMakingCharge += gMaking
        exBranch.netMakingCharge += nMaking
        if (hasCost && itemCogs !== null && grossProfit !== null) {
          exBranch.cogs += itemCogs
          exBranch.grossProfit += grossProfit
        }
        branchProfitMap.set(branchName, exBranch)

        detailedRows.push({
          invoiceNumber: inv.invoiceNumber,
          invoiceDate: (inv.invoiceDate.toISOString().split('T')[0] as string),
          customerName,
          branchName,
          itemName: itm.name,
          metal,
          purity: itm.purity || itm.product?.purity || 'N/A',
          quantity: qty,
          revenueExTax: Number(revExTax.toFixed(2)),
          grossMakingCharge: Number(gMaking.toFixed(2)),
          discount: Number(disc.toFixed(2)),
          netMakingCharge: Number(nMaking.toFixed(2)),
          cogs: itemCogs !== null ? Number(itemCogs.toFixed(2)) : null,
          grossProfit: grossProfit !== null ? Number(grossProfit.toFixed(2)) : null,
          profitMargin,
          costStatus: hasCost ? 'VERIFIED' : 'COST_RECORD_PENDING',
        })
      }
    }

    const overallProfitMargin = totalRevenueExTax > 0 && costedItemsCount > 0
      ? Number(((totalProfit / totalRevenueExTax) * 100).toFixed(2))
      : null

    return {
      period: {
        startDate: start.toISOString().split('T')[0],
        endDate: end.toISOString().split('T')[0],
      },
      summary: {
        totalRevenueExTax: Number(totalRevenueExTax.toFixed(2)),
        totalGrossMakingCharges: Number(totalGrossMakingCharges.toFixed(2)),
        totalNetMakingCharges: Number(totalNetMakingCharges.toFixed(2)),
        totalDiscounts: Number(totalDiscounts.toFixed(2)),
        totalCostOfGoods: Number(totalCostOfGoods.toFixed(2)),
        totalGrossProfit: Number(totalProfit.toFixed(2)),
        overallProfitMargin,
        costedItemsCount,
        uncostedItemsCount,
        hasMissingCostData: uncostedItemsCount > 0,
        costIntegrityNotice: uncostedItemsCount > 0
          ? `${uncostedItemsCount} item(s) have unrecorded or pending inventory purchase cost. Profit margin reflects items with verified cost records.`
          : 'All sold items have verified inventory cost records.',
      },
      metalAnalysis: Array.from(metalProfitMap.values()).map(m => ({
        metal: m.metal,
        revenueExTax: Number(m.revenueExTax.toFixed(2)),
        grossMakingCharge: Number(m.grossMakingCharge.toFixed(2)),
        netMakingCharge: Number(m.netMakingCharge.toFixed(2)),
        cogs: Number(m.cogs.toFixed(2)),
        grossProfit: Number(m.grossProfit.toFixed(2)),
        profitMargin: m.revenueExTax > 0 && m.costedItems > 0 ? Number(((m.grossProfit / m.revenueExTax) * 100).toFixed(2)) : null,
        costedItems: m.costedItems,
        uncostedItems: m.uncostedItems,
      })),
      branchAnalysis: Array.from(branchProfitMap.values()).map(b => ({
        branchName: b.branchName,
        revenueExTax: Number(b.revenueExTax.toFixed(2)),
        grossMakingCharge: Number(b.grossMakingCharge.toFixed(2)),
        netMakingCharge: Number(b.netMakingCharge.toFixed(2)),
        cogs: Number(b.cogs.toFixed(2)),
        grossProfit: Number(b.grossProfit.toFixed(2)),
        profitMargin: b.revenueExTax > 0 ? Number(((b.grossProfit / b.revenueExTax) * 100).toFixed(2)) : null,
      })),
      detailedRows,
    }
  }
}

export const salesReportsService = new SalesReportsService()
