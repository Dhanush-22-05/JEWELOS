import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  CUSTOMER_CSV_HEADERS,
  formatCSVAmount,
  formatCSVDate,
  generateCustomersCSV,
  getCustomerExportFilename,
  sanitizeCSVValue,
  downloadCSV,
  exportCustomersToCSV,
} from './csvExport'
import type { Customer } from '@/api/customerApi'

afterEach(() => {
  vi.restoreAllMocks()
})

const sampleCustomers: Customer[] = [
  {
    id: 'CUST-001',
    firstName: 'Arun',
    lastName: 'Kumar',
    mobile: '9876543210',
    email: 'arun@example.com',
    city: 'Chennai',
    state: 'Tamil Nadu',
    pincode: '600001',
    status: 'ACTIVE',
    outstanding: 12500.5,
    loyaltyPoints: 100,
    lastPurchase: '2026-08-15T10:30:00.000Z',
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'CUST-002',
    firstName: 'Priya',
    lastName: 'Sharma',
    mobile: '09845123456', // Leading zero in mobile
    email: 'priya@example.com',
    city: 'Mumbai, Suburban', // Contains comma
    state: 'Maharashtra',
    pincode: '011001', // Leading zero in pin
    status: 'INACTIVE',
    outstanding: 0,
    loyaltyPoints: 0,
    lastPurchase: null,
    createdAt: '2026-02-01T00:00:00.000Z',
  },
  {
    id: 'CUST-003',
    firstName: '=cmd|calc', // Formula injection attempt
    lastName: 'Test',
    mobile: '+919999999999', // Starts with +
    email: '@untrusted.com', // Starts with @
    city: 'Multi\nLine City', // Newline in text
    state: '-SUM(A1:A10)', // Formula injection attempt
    pincode: '625001',
    status: 'ACTIVE',
    outstanding: -250.75, // Negative balance (in credit)
    loyaltyPoints: 0,
    lastPurchase: '2026-09-01',
    createdAt: '2026-03-01T00:00:00.000Z',
  },
]

describe('CSV Export Utility (csvExport.ts)', () => {
  describe('sanitizeCSVValue (RFC 4180 & Formula Injection defense)', () => {
    it('returns empty string for null and undefined', () => {
      expect(sanitizeCSVValue(null)).toBe('')
      expect(sanitizeCSVValue(undefined)).toBe('')
    })

    it('neutralizes formula injection characters (=, +, -, @, \\t, \\r)', () => {
      expect(sanitizeCSVValue('=1+1')).toBe(`'=1+1`)
      expect(sanitizeCSVValue('+919876543210')).toBe(`'+919876543210`)
      expect(sanitizeCSVValue('-50')).toBe(`'-50`)
      expect(sanitizeCSVValue('@domain')).toBe(`'@domain`)
    })

    it('escapes fields containing commas, quotes, and newlines per RFC 4180', () => {
      expect(sanitizeCSVValue('Chennai, Tamil Nadu')).toBe('"Chennai, Tamil Nadu"')
      expect(sanitizeCSVValue('Arun "The Gold" Kumar')).toBe('"Arun ""The Gold"" Kumar"')
      expect(sanitizeCSVValue("Line 1\nLine 2")).toBe('"Line 1\nLine 2"')
    })
  })

  describe('formatCSVAmount', () => {
    it('formats monetary values with 2 decimal places', () => {
      expect(formatCSVAmount(12500.5)).toBe('12500.50')
      expect(formatCSVAmount(0)).toBe('0.00')
      expect(formatCSVAmount(-250.75)).toBe('-250.75')
      expect(formatCSVAmount(null)).toBe('0.00')
    })
  })

  describe('formatCSVDate', () => {
    it('formats dates consistently to YYYY-MM-DD', () => {
      expect(formatCSVDate('2026-08-15T10:30:00.000Z')).toBe('2026-08-15')
      expect(formatCSVDate(null)).toBe('')
      expect(formatCSVDate(undefined)).toBe('')
      expect(formatCSVDate('invalid-date')).toBe('')
    })
  })

  describe('getCustomerExportFilename', () => {
    it('generates filename with local date format JewelOS_Customers_YYYY-MM-DD.csv', () => {
      const fixedDate = new Date(2026, 9, 17) // Oct 17, 2026
      expect(getCustomerExportFilename(fixedDate)).toBe('JewelOS_Customers_2026-10-17.csv')
    })
  })

  describe('generateCustomersCSV', () => {
    it('contains the exact 10 required headers in correct order', () => {
      const csv = generateCustomersCSV([])
      const lines = csv.split('\r\n')
      expect(lines[0]).toBe(CUSTOMER_CSV_HEADERS.join(','))
      expect(CUSTOMER_CSV_HEADERS).toEqual([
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
      ])
    })

    it('generates rows with leading zeros preserved and formula injection safely sanitized', () => {
      const csv = generateCustomersCSV(sampleCustomers)
      const lines = csv.split('\r\n')

      expect(lines.length).toBe(4) // 1 header + 3 rows

      // Row 1: Arun Kumar
      expect(lines[1]).toContain('CUST-001')
      expect(lines[1]).toContain('Arun Kumar')
      expect(lines[1]).toContain('9876543210')
      expect(lines[1]).toContain('12500.50')
      expect(lines[1]).toContain('2026-08-15')
      expect(lines[1]).toContain('ACTIVE')

      // Row 2: Leading zero in mobile (09845123456) and pin (011001)
      expect(lines[2]).toContain(`'09845123456`)
      expect(lines[2]).toContain(`'011001`)
      expect(lines[2]).toContain('"Mumbai, Suburban"')
      expect(lines[2]).toContain('0.00')

      // Row 3: Formula injection protection on name and city
      expect(lines[3]).toContain(`'=cmd|calc`)
      expect(lines[3]).toContain('-250.75')
    })
  })

  describe('downloadCSV and exportCustomersToCSV', () => {
    it('creates Blob with UTF-8 BOM, creates Object URL, and triggers click on anchor', () => {
      let createdBlob: Blob | null = null
      const createObjectURLMock = vi.fn((blob: Blob) => {
        createdBlob = blob
        return 'blob:mock-csv-url'
      })
      const revokeObjectURLMock = vi.fn()

      window.URL.createObjectURL = createObjectURLMock
      window.URL.revokeObjectURL = revokeObjectURLMock

      const appendChildSpy = vi.spyOn(document.body, 'appendChild')
      const clickSpy = vi.fn()

      // Spy on document.createElement for 'a' tag
      const originalCreateElement = document.createElement.bind(document)
      vi.spyOn(document, 'createElement').mockImplementation((tagName: string) => {
        const el = originalCreateElement(tagName)
        if (tagName === 'a') {
          el.click = clickSpy
        }
        return el
      })

      const res = exportCustomersToCSV(sampleCustomers, 'JewelOS_Customers_2026-10-17.csv')

      expect(res.count).toBe(3)
      expect(res.filename).toBe('JewelOS_Customers_2026-10-17.csv')
      expect(createObjectURLMock).toHaveBeenCalled()
      expect(createdBlob).not.toBeNull()
      expect(createdBlob?.type).toBe('text/csv;charset=utf-8;')
      expect(clickSpy).toHaveBeenCalledTimes(1)
    })

    it('throws error when customers array is empty', () => {
      expect(() => exportCustomersToCSV([])).toThrow('No customers available for export.')
    })
  })
})
