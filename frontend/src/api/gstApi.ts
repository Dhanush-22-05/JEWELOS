/**
 * GST API — /api/v1/accounting/gst
 */

import { apiClient, ApiError } from './apiClient'

// ─── Types ────────────────────────────────────────────────────────────────────

export interface GstDashboard {
  taxableSales: number
  cgst: number
  sgst: number
  igst: number
  totalTax: number
  totalSales: number
  exemptSales: number
  purchaseITC: number
  netLiability: number
  monthlySales: { month: string; taxable: number; cgst: number; sgst: number; igst: number }[]
  summary: {
    b2b: { invoices: number; taxableValue: number; cgst: number; sgst: number; igst: number }
    b2c: { invoices: number; taxableValue: number; cgst: number; sgst: number; igst: number }
    export: { invoices: number; taxableValue: number; cgst: number; sgst: number; igst: number }
  }
}

export interface Gstr1Item {
  gstin: string
  invoiceNo: string
  invoiceDate: string
  invoiceValue: number
  placeOfSupply: string
  supplyType: 'Taxable' | 'Zero Rated' | 'Exempt'
  reverseCharge: boolean
  taxableValue: number
  cgstRate: number
  cgstAmount: number
  sgstRate: number
  sgstAmount: number
  igstRate: number
  igstAmount: number
  cessAmount: number
}

export interface Gstr3bSection {
  section: string
  description: string
  taxableValue: number
  cgst: number
  sgst: number
  igst: number
}

export interface Gstr3bData {
  period: string
  sections: Gstr3bSection[]
  totalTax: number
  itcClaimed: number
  netPayable: number
}

// ─── Mock Data ────────────────────────────────────────────────────────────────

export const GST_RATE = 3 // Gold jewellery GST rate

export const MOCK_GST_DASHBOARD: GstDashboard = {
  taxableSales: 2450000,
  cgst: 36750,
  sgst: 36750,
  igst: 12250,
  totalTax: 85750,
  totalSales: 2650000,
  exemptSales: 200000,
  purchaseITC: 42000,
  netLiability: 43750,
  monthlySales: [
    { month: 'Mar', taxable: 385000, cgst: 5775, sgst: 5775, igst: 1925 },
    { month: 'Apr', taxable: 420000, cgst: 6300, sgst: 6300, igst: 2100 },
    { month: 'May', taxable: 395000, cgst: 5925, sgst: 5925, igst: 1975 },
    { month: 'Jun', taxable: 480000, cgst: 7200, sgst: 7200, igst: 2400 },
    { month: 'Jul', taxable: 340000, cgst: 5100, sgst: 5100, igst: 1700 },
    { month: 'Aug', taxable: 430000, cgst: 6450, sgst: 6450, igst: 2150 },
  ],
  summary: {
    b2b: { invoices: 28, taxableValue: 1650000, cgst: 24750, sgst: 24750, igst: 8250 },
    b2c: { invoices: 145, taxableValue: 750000, cgst: 11250, sgst: 11250, igst: 3750 },
    export: { invoices: 3, taxableValue: 50000, cgst: 0, sgst: 0, igst: 250 },
  },
}

export const MOCK_GSTR1: Gstr1Item[] = [
  { gstin: '27AABCU9603R1ZM', invoiceNo: 'INV-2026-1048', invoiceDate: '2026-08-01', invoiceValue: 308125, placeOfSupply: '27-Maharashtra', supplyType: 'Taxable', reverseCharge: false, taxableValue: 300000, cgstRate: 3, cgstAmount: 4500, sgstRate: 3, sgstAmount: 4500, igstRate: 0, igstAmount: 0, cessAmount: 0 },
  { gstin: '27AAACG4055M1ZB', invoiceNo: 'INV-2026-1052', invoiceDate: '2026-08-05', invoiceValue: 125000, placeOfSupply: '27-Maharashtra', supplyType: 'Taxable', reverseCharge: false, taxableValue: 121359, cgstRate: 3, cgstAmount: 1820, sgstRate: 3, sgstAmount: 1820, igstRate: 0, igstAmount: 0, cessAmount: 0 },
  { gstin: '27BBBF1234N1Z8', invoiceNo: 'INV-2026-1060', invoiceDate: '2026-08-10', invoiceValue: 385000, placeOfSupply: '27-Maharashtra', supplyType: 'Taxable', reverseCharge: false, taxableValue: 373786, cgstRate: 3, cgstAmount: 5607, sgstRate: 3, sgstAmount: 5607, igstRate: 0, igstAmount: 0, cessAmount: 0 },
  { gstin: '09CCCC7890P1Z6', invoiceNo: 'INV-2026-1065', invoiceDate: '2026-08-15', invoiceValue: 110000, placeOfSupply: '09-Uttar Pradesh', supplyType: 'Taxable', reverseCharge: false, taxableValue: 106796, cgstRate: 0, cgstAmount: 0, sgstRate: 0, sgstAmount: 0, igstRate: 6, igstAmount: 6408, cessAmount: 0 },
  { gstin: '27AADCB2230M1ZP', invoiceNo: 'INV-2026-1068', invoiceDate: '2026-08-16', invoiceValue: 220000, placeOfSupply: '27-Maharashtra', supplyType: 'Taxable', reverseCharge: false, taxableValue: 213592, cgstRate: 3, cgstAmount: 3204, sgstRate: 3, sgstAmount: 3204, igstRate: 0, igstAmount: 0, cessAmount: 0 },
  { gstin: '24DDDD5678Q1Z4', invoiceNo: 'INV-2026-1070', invoiceDate: '2026-08-17', invoiceValue: 185000, placeOfSupply: '24-Gujarat', supplyType: 'Taxable', reverseCharge: false, taxableValue: 179612, cgstRate: 0, cgstAmount: 0, sgstRate: 0, sgstAmount: 0, igstRate: 6, igstAmount: 10777, cessAmount: 0 },
  { gstin: '', invoiceNo: 'INV-2026-1072', invoiceDate: '2026-08-18', invoiceValue: 95000, placeOfSupply: '27-Maharashtra', supplyType: 'Exempt', reverseCharge: false, taxableValue: 0, cgstRate: 0, cgstAmount: 0, sgstRate: 0, sgstAmount: 0, igstRate: 0, igstAmount: 0, cessAmount: 0 },
]

export const MOCK_GSTR3B: Gstr3bData = {
  period: 'August 2026',
  sections: [
    { section: '3.1(a)', description: 'Outward taxable supplies (other than zero rated, nil rated and exempted)', taxableValue: 2450000, cgst: 36750, sgst: 36750, igst: 12250 },
    { section: '3.1(b)', description: 'Outward taxable supplies (zero rated)', taxableValue: 0, cgst: 0, sgst: 0, igst: 0 },
    { section: '3.1(c)', description: 'Other outward supplies (nil rated, exempted)', taxableValue: 200000, cgst: 0, sgst: 0, igst: 0 },
    { section: '3.2',  description: 'Inward supplies (liable to reverse charge)', taxableValue: 0, cgst: 0, sgst: 0, igst: 0 },
    { section: '4',   description: 'Eligible ITC — (A) Total ITC Available', taxableValue: 0, cgst: 21000, sgst: 21000, igst: 0 },
    { section: '5',   description: 'Exempt, Nil-rated and Non-GST supplies', taxableValue: 200000, cgst: 0, sgst: 0, igst: 0 },
    { section: '6.1', description: 'Payment of tax — Tax payable', taxableValue: 0, cgst: 15750, sgst: 15750, igst: 12250 },
  ],
  totalTax: 85750,
  itcClaimed: 42000,
  netPayable: 43750,
}

// ─── API Calls ────────────────────────────────────────────────────────────────

async function safeGstFetch<T>(path: string, fallback: T): Promise<T> {
  try {
    const res = await apiClient.get<{ success?: boolean; data?: T } | T>(path)
    if (res && typeof res === 'object') {
      if ('data' in res && (res as any).data !== undefined) {
        return (res as any).data as T
      }
      return res as T
    }
    return fallback
  } catch (err) {
    if (err instanceof ApiError && err.status >= 500) {
      return fallback
    }
    return fallback
  }
}

export const gstApi = {
  getDashboard: (period?: string) =>
    safeGstFetch<GstDashboard>(
      `/accounting/gst/dashboard${period ? `?period=${encodeURIComponent(period)}` : ''}`,
      MOCK_GST_DASHBOARD
    ),
  getGstr1: (period?: string) =>
    safeGstFetch<Gstr1Item[]>(
      `/accounting/gst/gstr1${period ? `?period=${encodeURIComponent(period)}` : ''}`,
      MOCK_GSTR1
    ),
  getGstr3b: (period?: string) =>
    safeGstFetch<Gstr3bData>(
      `/accounting/gst/gstr3b${period ? `?period=${encodeURIComponent(period)}` : ''}`,
      MOCK_GSTR3B
    ),
}
