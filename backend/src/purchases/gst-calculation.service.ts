/**
 * JewelOS GST Calculation Engine
 * 
 * Reusable GST service with currency rounding protection, support for:
 * - Intra-state transactions: CGST (taxRate / 2) + SGST (taxRate / 2)
 * - Inter-state transactions: IGST (taxRate)
 * - Zero-rated / Tax-exempt (0%)
 * - Standard jewellery tax rates (0.25%, 3%, 5%, 12%, 18%, etc.)
 * - Purchase Returns tax reversal calculations
 */

import { BadRequestError } from '../common/errors/app-error'

export interface GstLineInput {
  description?: string
  hsnCode?: string | null
  quantity?: number
  unitPrice?: number // For invoices / returns
  unitRate?: number  // For orders
  grossWeight?: number
  netWeight?: number
  fineWeight?: number
  discountAmount?: number
  taxRate?: number
}

export interface GstLineResult {
  description: string
  hsnCode: string
  quantity: number
  unitPrice: number
  grossWeight: number
  netWeight: number
  fineWeight: number
  subtotalAmount: number
  discountAmount: number
  taxableAmount: number
  taxRate: number
  cgstRate: number
  sgstRate: number
  igstRate: number
  cgstAmount: number
  sgstAmount: number
  igstAmount: number
  totalTaxAmount: number
  totalAmount: number
}

export interface GstSummaryResult {
  subtotalAmount: number
  discountAmount: number
  taxableAmount: number
  cgstAmount: number
  sgstAmount: number
  igstAmount: number
  totalTaxAmount: number
  totalAmount: number
  isInterState: boolean
  items: GstLineResult[]
}

/**
 * Currency rounding helper using Number.EPSILON to prevent floating point inaccuracies.
 */
export function roundCurrency(value: number): number {
  if (!Number.isFinite(value)) return 0
  return Math.round((value + Number.EPSILON) * 100) / 100
}

/**
 * Validates a tax rate against allowed non-negative thresholds.
 */
export function validateGstRate(rate: number): void {
  if (typeof rate !== 'number' || Number.isNaN(rate)) {
    throw new BadRequestError('Tax rate must be a valid number.')
  }
  if (rate < 0 || rate > 100) {
    throw new BadRequestError('Tax rate must be between 0% and 100%.')
  }
}

/**
 * Checks whether the transaction is inter-state by comparing supplier state / GSTIN
 * with company / branch state / GSTIN.
 * In India, the first 2 characters of a GSTIN represent the 2-digit state code.
 */
export function isInterStateTransaction(
  supplier?: { state?: string | null; gstin?: string | null } | null,
  companyOrBranch?: { state?: string | null; gstin?: string | null } | null,
  overrideIsInterState?: boolean
): boolean {
  if (typeof overrideIsInterState === 'boolean') {
    return overrideIsInterState
  }

  if (!supplier) {
    return false // Default to intra-state (CGST + SGST)
  }

  // 1. Compare GSTIN state prefixes if both are valid (>= 2 chars)
  const supGstin = supplier.gstin?.trim().toUpperCase()
  const compGstin = companyOrBranch?.gstin?.trim().toUpperCase()

  if (supGstin && compGstin && supGstin.length >= 2 && compGstin.length >= 2) {
    const supStateCode = supGstin.slice(0, 2)
    const compStateCode = compGstin.slice(0, 2)
    // If state codes are valid 2-digit numbers
    if (/^\d{2}$/.test(supStateCode) && /^\d{2}$/.test(compStateCode)) {
      return supStateCode !== compStateCode
    }
  }

  // 2. Compare State names if provided
  const supState = supplier.state?.trim().toLowerCase()
  const compState = (companyOrBranch?.state?.trim().toLowerCase()) || 'maharashtra' // Default system headquarters

  if (supState && compState) {
    return supState !== compState
  }

  return false
}

export interface GstCalculationParams {
  items: GstLineInput[]
  discountAmount?: number | undefined
  isInterState?: boolean | undefined
  defaultTaxRate?: number | undefined
}

/**
 * Calculates line-level and summary GST for purchase records.
 */
export function calculatePurchaseGst(params: GstCalculationParams): GstSummaryResult {
  const isInterState = Boolean(params.isInterState)
  const defaultTaxRate = params.defaultTaxRate !== undefined ? params.defaultTaxRate : 3.0

  let totalSubtotal = 0
  let totalLineDiscounts = 0
  let totalTaxable = 0
  let totalCgst = 0
  let totalSgst = 0
  let totalIgst = 0
  let totalTax = 0

  const items: GstLineResult[] = (params.items || []).map(item => {
    const qty = item.quantity !== undefined && item.quantity > 0 ? item.quantity : 1
    const price = item.unitPrice !== undefined ? item.unitPrice : (item.unitRate !== undefined ? item.unitRate : 0)
    const lineSubtotal = roundCurrency(qty * price)
    const lineDiscount = roundCurrency(item.discountAmount || 0)
    const taxable = Math.max(0, roundCurrency(lineSubtotal - lineDiscount))

    const taxRate = item.taxRate !== undefined ? item.taxRate : defaultTaxRate
    validateGstRate(taxRate)

    let cgstRate = 0
    let sgstRate = 0
    let igstRate = 0
    let cgstAmount = 0
    let sgstAmount = 0
    let igstAmount = 0
    let lineTax = 0

    if (isInterState) {
      igstRate = taxRate
      igstAmount = roundCurrency((taxable * igstRate) / 100)
      lineTax = igstAmount
    } else {
      cgstRate = Number((taxRate / 2).toFixed(4))
      sgstRate = Number((taxRate / 2).toFixed(4))
      cgstAmount = roundCurrency((taxable * cgstRate) / 100)
      sgstAmount = roundCurrency((taxable * sgstRate) / 100)
      lineTax = roundCurrency(cgstAmount + sgstAmount)
    }

    const lineTotal = roundCurrency(taxable + lineTax)

    totalSubtotal = roundCurrency(totalSubtotal + lineSubtotal)
    totalLineDiscounts = roundCurrency(totalLineDiscounts + lineDiscount)
    totalTaxable = roundCurrency(totalTaxable + taxable)
    totalCgst = roundCurrency(totalCgst + cgstAmount)
    totalSgst = roundCurrency(totalSgst + sgstAmount)
    totalIgst = roundCurrency(totalIgst + igstAmount)
    totalTax = roundCurrency(totalTax + lineTax)

    return {
      description: item.description || '',
      hsnCode: item.hsnCode || '7113',
      quantity: qty,
      unitPrice: price,
      grossWeight: item.grossWeight || 0,
      netWeight: item.netWeight || 0,
      fineWeight: item.fineWeight || 0,
      subtotalAmount: lineSubtotal,
      discountAmount: lineDiscount,
      taxableAmount: taxable,
      taxRate,
      cgstRate,
      sgstRate,
      igstRate,
      cgstAmount,
      sgstAmount,
      igstAmount,
      totalTaxAmount: lineTax,
      totalAmount: lineTotal,
    }
  })

  // Global invoice discount if supplied
  const globalDiscount = roundCurrency(params.discountAmount || 0)
  const finalDiscount = roundCurrency(totalLineDiscounts + globalDiscount)
  const finalTaxable = Math.max(0, roundCurrency(totalSubtotal - finalDiscount))

  // If there was a global discount not allocated to line items, scale tax accordingly
  let finalCgst = totalCgst
  let finalSgst = totalSgst
  let finalIgst = totalIgst
  let finalTotalTax = totalTax

  if (globalDiscount > 0 && totalSubtotal > 0 && totalTaxable > 0) {
    const ratio = finalTaxable / totalTaxable
    if (isInterState) {
      finalIgst = roundCurrency(totalIgst * ratio)
      finalTotalTax = finalIgst
      finalCgst = 0
      finalSgst = 0
    } else {
      finalCgst = roundCurrency(totalCgst * ratio)
      finalSgst = roundCurrency(totalSgst * ratio)
      finalTotalTax = roundCurrency(finalCgst + finalSgst)
      finalIgst = 0
    }
  }

  const grandTotal = roundCurrency(finalTaxable + finalTotalTax)

  return {
    subtotalAmount: totalSubtotal,
    discountAmount: finalDiscount,
    taxableAmount: finalTaxable,
    cgstAmount: finalCgst,
    sgstAmount: finalSgst,
    igstAmount: finalIgst,
    totalTaxAmount: finalTotalTax,
    totalAmount: grandTotal,
    isInterState,
    items,
  }
}
