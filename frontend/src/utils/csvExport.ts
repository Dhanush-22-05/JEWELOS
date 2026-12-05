/**
 * JewelOS CSV Export Utility
 * Production-quality, RFC 4180 compliant CSV generator with:
 * - UTF-8 Byte Order Mark (\uFEFF) for Microsoft Excel Unicode compatibility (e.g. Indian names)
 * - CSV Formula Injection (CWE-1236) sanitization
 * - Proper quote and delimiter escaping
 * - Preservation of leading zeros for phone numbers and postal codes
 * - Safe object URL lifecycle management without premature revocation
 */

import type { Customer } from '@/api/customerApi'
import { formatCustomerName } from '@/api/customerApi'
import { normalizeIndianState } from './postalLookup'

export const CUSTOMER_CSV_HEADERS = [
  'Customer ID',
  'Customer Name',
  'Mobile Number',
  'Email',
  'City',
  'State',
  'PIN Code',
  'Outstanding Balance (INR)',
  'Last Purchase Date',
  'Customer Status',
] as const

/**
 * Sanitizes a field against CSV Formula Injection and escapes for RFC 4180.
 * If a field begins with '=', '+', '-', '@', '\t', or '\r', prefixes with a single quote "'"
 * so spreadsheet software (Excel, LibreOffice, Google Sheets) treats it strictly as text.
 */
export function sanitizeCSVValue(value: unknown): string {
  if (value === null || value === undefined) return ''
  let str = String(value)

  // Neutralize CSV formula injection in spreadsheet applications (Excel, Calc)
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`
  }

  // RFC 4180: If field contains comma, quote, newline, or carriage return, enclose in quotes and double internal quotes
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`
  }

  return str
}

/**
 * Formats a date string or Date object into YYYY-MM-DD for spreadsheet compatibility.
 */
export function formatCSVDate(val: string | Date | null | undefined): string {
  if (!val) return ''
  try {
    const d = new Date(val)
    if (isNaN(d.getTime())) return ''
    return d.toISOString().slice(0, 10)
  } catch {
    return ''
  }
}

/**
 * Formats monetary amounts consistently with 2 decimal places.
 */
export function formatCSVAmount(val: number | string | null | undefined): string {
  if (val === null || val === undefined) return '0.00'
  const num = typeof val === 'number' ? val : parseFloat(String(val))
  if (isNaN(num)) return '0.00'
  return num.toFixed(2)
}

/**
 * Generates dynamic filename: JewelOS_Customers_YYYY-MM-DD.csv
 */
export function getCustomerExportFilename(date: Date = new Date()): string {
  const yyyy = date.getFullYear()
  const mm = String(date.getMonth() + 1).padStart(2, '0')
  const dd = String(date.getDate()).padStart(2, '0')
  return `JewelOS_Customers_${yyyy}-${mm}-${dd}.csv`
}

/**
 * Converts an array of Customer objects to an RFC 4180 CSV string with the required 10 columns.
 */
export function generateCustomersCSV(customers: Customer[]): string {
  const headerLine = CUSTOMER_CSV_HEADERS.map(h => sanitizeCSVValue(h)).join(',')

  const dataLines = customers.map(c => {
    // Preserve leading zeros for mobile numbers and PIN codes
    const mobile = c.mobile ? (c.mobile.startsWith('0') ? `'${c.mobile}` : c.mobile) : ''
    const pincode = c.pincode ? (c.pincode.startsWith('0') ? `'${c.pincode}` : c.pincode) : ''
    const state = normalizeIndianState(c.state) || c.state || ''

    const row = [
      sanitizeCSVValue(c.id),
      sanitizeCSVValue(formatCustomerName(c)),
      sanitizeCSVValue(mobile),
      sanitizeCSVValue(c.email || ''),
      sanitizeCSVValue(c.city || ''),
      sanitizeCSVValue(state),
      sanitizeCSVValue(pincode),
      formatCSVAmount(c.outstanding),
      formatCSVDate(c.lastPurchase),
      sanitizeCSVValue(c.status || 'ACTIVE'),
    ]

    return row.join(',')
  })

  return [headerLine, ...dataLines].join('\r\n')
}

/**
 * Initiates a real browser download for CSV content using UTF-8 BOM and Blob URL.
 */
export function downloadCSV(csvContent: string, filename: string): void {
  // UTF-8 BOM (\uFEFF) ensures Excel properly parses UTF-8 encoding (Tamil, Hindi, special chars)
  const blob = new Blob(['\uFEFF', csvContent], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.setAttribute('download', filename)
  link.style.display = 'none'
  document.body.appendChild(link)
  link.click()

  // Clean up anchor and safely revoke object URL without premature cancellation
  setTimeout(() => {
    if (document.body.contains(link)) {
      document.body.removeChild(link)
    }
    URL.revokeObjectURL(url)
  }, 1000)
}

/**
 * Exports customers to CSV file and triggers browser download.
 * Returns metadata about the export or throws on failure.
 */
export function exportCustomersToCSV(customers: Customer[], filename?: string): { count: number; filename: string } {
  if (!customers || customers.length === 0) {
    throw new Error('No customers available for export.')
  }

  const exportFilename = filename || getCustomerExportFilename()
  const csvContent = generateCustomersCSV(customers)
  downloadCSV(csvContent, exportFilename)

  return {
    count: customers.length,
    filename: exportFilename,
  }
}

