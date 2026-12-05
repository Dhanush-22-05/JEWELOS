/**
 * Reports API — /api/v1/reports
 */

import { BASE_URL } from './apiClient'

function authHeaders(): Record<string, string> {
  const token = localStorage.getItem('jwl_access_token') || sessionStorage.getItem('jwl_access_token')
  return token ? { Authorization: `Bearer ${token}` } : {}
}

// ─── Types ────────────────────────────────────────────────────────────────────

export type ReportCategory =
  | 'SALES'
  | 'PURCHASE'
  | 'INVENTORY'
  | 'CUSTOMER'
  | 'KARIGAR'
  | 'MANUFACTURING'
  | 'ACCOUNTING'
  | 'GST'
  | 'AUDIT'

export interface ReportDefinition {
  id: string
  name: string
  category: ReportCategory
  description: string
  columns: string[]
}

export interface ReportFilters {
  dateFrom: string
  dateTo: string
  branch: string
  category: string
  metal: string
  purity: string
  status: string
}

export interface StockReportRow {
  id: string
  tagNumber: string
  sku: string
  product: string
  category: string
  metal: string
  purity: string
  grossWeight: number
  stoneWeight: number
  netWeight: number
  fineWeight: number
  costPrice: number
  sellingPrice: number
  branch: string
  warehouse?: string
  warehouseId?: string | null
  status: string
}

export interface SalesReportRow {
  date: string
  invoiceNo: string
  customer: string
  items: number
  taxableValue: number
  cgst: number
  sgst: number
  igst: number
  totalValue: number
  paymentStatus: string
  branch: string
}

export interface PurchaseReportRow {
  date: string
  poNo: string
  supplier: string
  material: string
  grossWeight: number
  fineWeight: number
  value: number
  gst: number
  totalValue: number
  branch: string
}

export interface CustomerReportRow {
  customerId: string
  customerName: string
  totalPurchases: number
  totalValue: number
  outstanding: number
  loyaltyPoints: number
  lastPurchase: string
  status: string
}

// ─── Report Definitions ───────────────────────────────────────────────────────

export const REPORT_DEFINITIONS: ReportDefinition[] = [
  // Sales
  { id: 'R-SALES-01', name: 'Sales Summary',         category: 'SALES',       description: 'Consolidated sales report by period', columns: ['Date', 'Invoice', 'Customer', 'Items', 'Taxable', 'Tax', 'Total', 'Status', 'Branch'] },
  { id: 'R-SALES-02', name: 'Daily Sales',           category: 'SALES',       description: 'Day-wise sales breakdown', columns: ['Date', 'Invoices', 'Taxable', 'CGST', 'SGST', 'IGST', 'Total'] },
  { id: 'R-SALES-03', name: 'GST Sales (GSTR-1)',    category: 'SALES',       description: 'GSTR-1 eligible sales', columns: ['Invoice', 'GSTIN', 'Value', 'Taxable', 'CGST', 'SGST', 'IGST'] },
  // Purchase
  { id: 'R-PUR-01',   name: 'Purchase Summary',       category: 'PURCHASE',    description: 'All purchases by supplier', columns: ['Date', 'PO', 'Supplier', 'Material', 'Weight', 'Value', 'GST', 'Total'] },
  { id: 'R-PUR-02',   name: 'Gold Purchase',          category: 'PURCHASE',    description: 'Gold-specific purchases', columns: ['Date', 'PO', 'Supplier', 'Purity', 'Gross', 'Fine', 'Rate', 'Value'] },
  // Inventory
  { id: 'R-INV-01',   name: 'Stock Report',           category: 'INVENTORY',   description: 'Current stock position across branches', columns: ['Tag', 'SKU', 'Product', 'Category', 'Metal', 'Purity', 'Gross', 'Stone', 'Net', 'Fine', 'Cost', 'Selling Price', 'Branch', 'Status'] },
  { id: 'R-INV-02',   name: 'Stock Movement',         category: 'INVENTORY',   description: 'Inward/outward stock movements', columns: ['Date', 'Tag', 'Type', 'From', 'To', 'Weight', 'User'] },
  { id: 'R-INV-03',   name: 'Dead Stock',             category: 'INVENTORY',   description: 'Items with no movement in 90+ days', columns: ['Tag', 'SKU', 'Product', 'Weight', 'Value', 'Last Moved', 'Days'] },
  // Customer
  { id: 'R-CUST-01',  name: 'Customer Summary',       category: 'CUSTOMER',    description: 'Purchase history by customer', columns: ['Customer', 'Purchases', 'Total Value', 'Outstanding', 'Loyalty', 'Last Purchase'] },
  { id: 'R-CUST-02',  name: 'Outstanding Report',     category: 'CUSTOMER',    description: 'Pending customer payments', columns: ['Customer', 'Invoices', 'Total', 'Paid', 'Outstanding', 'Days Overdue'] },
  // Karigar
  { id: 'R-KRG-01',   name: 'Karigar Summary',        category: 'KARIGAR',     description: 'Karigar-wise job and material summary', columns: ['Karigar', 'Category', 'Active Jobs', 'Material Balance', 'Labour Owed', 'Status'] },
  { id: 'R-KRG-02',   name: 'Material Issue/Receipt', category: 'KARIGAR',     description: 'Material movement per karigar', columns: ['Date', 'Karigar', 'Type', 'Material', 'Weight', 'Reference'] },
  // Manufacturing
  { id: 'R-MFG-01',   name: 'Production Summary',     category: 'MANUFACTURING', description: 'Job-wise production report', columns: ['Job No', 'Design', 'Karigar', 'Expected', 'Actual', 'Wastage', 'Labour', 'Status'] },
  { id: 'R-MFG-02',   name: 'Wastage Report',         category: 'MANUFACTURING', description: 'Wastage analysis by department', columns: ['Department', 'Jobs', 'Total Expected', 'Total Actual', 'Total Wastage', 'Avg %'] },
  // Accounting
  { id: 'R-ACC-01',   name: 'Trial Balance',          category: 'ACCOUNTING',  description: 'All accounts with debit/credit balances', columns: ['Account', 'Debit', 'Credit', 'Balance'] },
  { id: 'R-ACC-02',   name: 'Profit & Loss',          category: 'ACCOUNTING',  description: 'Income vs expenses', columns: ['Category', 'Amount', 'Type'] },
  { id: 'R-ACC-03',   name: 'Balance Sheet',          category: 'ACCOUNTING',  description: 'Assets, liabilities, equity', columns: ['Account', 'Group', 'Amount'] },
  // GST
  { id: 'R-GST-01',   name: 'GSTR-1 Report',          category: 'GST',         description: 'B2B and B2C outward supplies', columns: ['GSTIN', 'Invoice', 'Value', 'Taxable', 'CGST', 'SGST', 'IGST'] },
  { id: 'R-GST-02',   name: 'GSTR-3B Report',         category: 'GST',         description: 'Monthly return summary', columns: ['Section', 'Description', 'Taxable', 'CGST', 'SGST', 'IGST'] },
  // Audit
  { id: 'R-AUD-01',   name: 'Tag Audit Log',          category: 'AUDIT',       description: 'All tag lifecycle events', columns: ['Date', 'Tag', 'Action', 'User', 'Details'] },
  { id: 'R-AUD-02',   name: 'User Activity Log',      category: 'AUDIT',       description: 'System user actions', columns: ['Date', 'User', 'Action', 'Module', 'Details'] },
]

export const REPORT_CATEGORIES: { id: ReportCategory; label: string; count: number }[] = [
  { id: 'SALES',        label: 'Sales',         count: 3 },
  { id: 'PURCHASE',     label: 'Purchase',      count: 2 },
  { id: 'INVENTORY',    label: 'Inventory',     count: 3 },
  { id: 'CUSTOMER',     label: 'Customer',      count: 2 },
  { id: 'KARIGAR',      label: 'Karigar',       count: 2 },
  { id: 'MANUFACTURING',label: 'Manufacturing', count: 2 },
  { id: 'ACCOUNTING',   label: 'Accounting',    count: 3 },
  { id: 'GST',          label: 'GST',           count: 2 },
  { id: 'AUDIT',        label: 'Audit',         count: 2 },
]

// ─── Mock Stock Report Data ───────────────────────────────────────────────────

export const MOCK_STOCK_REPORT: StockReportRow[] = [
  { id: 'T001', tagNumber: 'TAG-10045', sku: 'SKU-4421', product: 'Diamond Solitaire Ring', category: 'Rings', metal: 'Gold', purity: '18K', grossWeight: 4.500, stoneWeight: 0.200, netWeight: 4.050, fineWeight: 3.038, costPrice: 28000, sellingPrice: 42500, branch: 'Main Branch', warehouse: 'Main Vault', warehouseId: 'wh-1', status: 'IN_STOCK' },
  { id: 'T002', tagNumber: 'TAG-10046', sku: 'SKU-4421', product: 'Diamond Solitaire Ring', category: 'Rings', metal: 'Gold', purity: '18K', grossWeight: 4.520, stoneWeight: 0.200, netWeight: 4.070, fineWeight: 3.053, costPrice: 28200, sellingPrice: 42700, branch: 'Main Branch', warehouse: 'Main Vault', warehouseId: 'wh-1', status: 'SOLD' },
  { id: 'T003', tagNumber: 'TAG-10047', sku: 'SKU-3892', product: 'Temple Necklace 22K', category: 'Necklaces', metal: 'Gold', purity: '22K', grossWeight: 85.000, stoneWeight: 2.500, netWeight: 82.500, fineWeight: 75.625, costPrice: 520000, sellingPrice: 685000, branch: 'Andheri Branch', warehouse: 'Andheri Safe Room', warehouseId: 'wh-2', status: 'IN_STOCK' },
  { id: 'T004', tagNumber: 'TAG-10048', sku: 'SKU-5210', product: 'Gold Bangles Pair', category: 'Bangles', metal: 'Gold', purity: '22K', grossWeight: 48.000, stoneWeight: 2.800, netWeight: 45.200, fineWeight: 41.433, costPrice: 280000, sellingPrice: 385000, branch: 'Main Branch', warehouse: 'Main Vault', warehouseId: 'wh-1', status: 'IN_TRANSIT' },
  { id: 'T005', tagNumber: 'TAG-10049', sku: 'SKU-2891', product: 'Pearl Drop Earrings', category: 'Earrings', metal: 'Gold', purity: '18K', grossWeight: 12.500, stoneWeight: 0, netWeight: 12.500, fineWeight: 9.375, costPrice: 55000, sellingPrice: 85000, branch: 'Main Branch', warehouse: 'Showroom Floor Safe', warehouseId: 'wh-3', status: 'IN_STOCK' },
  { id: 'T006', tagNumber: 'TAG-10050', sku: 'SKU-6104', product: 'Platinum Chain', category: 'Chains', metal: 'Platinum', purity: '950', grossWeight: 15.200, stoneWeight: 0, netWeight: 15.200, fineWeight: 14.440, costPrice: 78000, sellingPrice: 110000, branch: 'Andheri Branch', warehouse: 'Andheri Safe Room', warehouseId: 'wh-2', status: 'REPAIR' },
  { id: 'T007', tagNumber: 'TAG-10051', sku: 'SKU-4872', product: 'Temple Choker Necklace', category: 'Necklaces', metal: 'Gold', purity: '22K', grossWeight: 120.000, stoneWeight: 5.000, netWeight: 115.000, fineWeight: 105.417, costPrice: 680000, sellingPrice: 950000, branch: 'Main Branch', warehouse: 'Main Vault', warehouseId: 'wh-1', status: 'IN_STOCK' },
  { id: 'T008', tagNumber: 'TAG-10052', sku: 'SKU-4421', product: 'Diamond Solitaire Ring', category: 'Rings', metal: 'Gold', purity: '18K', grossWeight: 4.480, stoneWeight: 0.200, netWeight: 4.030, fineWeight: 3.023, costPrice: 27800, sellingPrice: 42300, branch: 'Bandra Branch', warehouse: 'Bandra Retail Vault', warehouseId: 'wh-4', status: 'IN_STOCK' },
  { id: 'T009', tagNumber: 'TAG-10053', sku: 'SKU-7210', product: 'Mangalsutra Pendant', category: 'Pendants', metal: 'Gold', purity: '22K', grossWeight: 8.200, stoneWeight: 1.200, netWeight: 7.000, fineWeight: 6.417, costPrice: 42000, sellingPrice: 62000, branch: 'Main Branch', warehouse: 'Main Vault', warehouseId: 'wh-1', status: 'IN_STOCK' },
  { id: 'T010', tagNumber: 'TAG-10054', sku: 'SKU-3150', product: 'Gold Chain 22K', category: 'Chains', metal: 'Gold', purity: '22K', grossWeight: 22.000, stoneWeight: 0, netWeight: 22.000, fineWeight: 20.167, costPrice: 145000, sellingPrice: 195000, branch: 'Bandra Branch', warehouse: 'Bandra Retail Vault', warehouseId: 'wh-4', status: 'IN_STOCK' },
  { id: 'T011', tagNumber: 'TAG-10055', sku: 'SKU-8001', product: 'Silver Ganesha Idol', category: 'Accessories', metal: 'Silver', purity: '925', grossWeight: 180.000, stoneWeight: 0, netWeight: 180.000, fineWeight: 166.500, costPrice: 15000, sellingPrice: 22000, branch: 'Main Branch', warehouse: 'Main Vault', warehouseId: 'wh-1', status: 'IN_STOCK' },
  { id: 'T012', tagNumber: 'TAG-10056', sku: 'SKU-5502', product: 'Jhumka Earrings', category: 'Earrings', metal: 'Gold', purity: '22K', grossWeight: 16.800, stoneWeight: 0.800, netWeight: 16.000, fineWeight: 14.667, costPrice: 98000, sellingPrice: 135000, branch: 'Andheri Branch', warehouse: 'Andheri Safe Room', warehouseId: 'wh-2', status: 'IN_STOCK' },
]

export const MOCK_BRANCHES = ['Main Branch', 'Andheri Branch', 'Bandra Branch']

// ─── Sales Report Specific Types ──────────────────────────────────────────────

export interface ReportFilterParams {
  startDate?: string
  endDate?: string
  preset?: 'today' | 'yesterday' | 'this_week' | 'this_month' | 'last_month' | 'this_quarter' | 'this_year' | 'last_30_days' | 'all_time' | 'custom'
  branchId?: string
  metal?: string
  purity?: string
  status?: string
  paymentMode?: string
  paymentStatus?: string
  search?: string
  page?: number
  limit?: number
}

export interface SalesSummaryReportData {
  period: {
    startDate: string
    endDate: string
    prevStartDate: string
    prevEndDate: string
    preset: string
  }
  metrics: {
    totalInvoices: number
    cancelledInvoices: number
    grossSales: number
    discounts: number
    returns: number
    netSales: number
    taxableAmount: number
    applicableTaxes: {
      cgst: number
      sgst: number
      igst: number
      totalTax: number
    }
    grandTotal: number
    totalPaid: number
    totalBalance: number
    averageInvoiceValue: number
  }
  comparison: {
    previousNetSales: number
    previousInvoices: number
    previousAvgValue: number
    netSalesChangePct: number
    invoicesChangePct: number
    avgValueChangePct: number
  }
  trend: Array<{
    date: string
    invoices: number
    grossSales: number
    discounts: number
    returns: number
    netSales: number
    tax: number
    grandTotal: number
    paid: number
  }>
  breakdowns: {
    byBranch: Array<{
      branchId: string
      branchName: string
      invoices: number
      grossSales: number
      netSales: number
      paid: number
    }>
    byPaymentMethod: Array<{
      mode: string
      count: number
      amount: number
    }>
    byMetal: Array<{
      metal: string
      itemsCount: number
      grossWeight: number
      netWeight: number
      fineWeight: number
      salesValue: number
    }>
  }
}

export interface InvoiceDetailsReportData {
  invoices: Array<{
    id: string
    invoiceNumber: string
    invoiceDate: string
    dueDate: string | null
    status: string
    customer: {
      id: string
      name: string
      mobile: string
      email?: string | null
    }
    branch: {
      id: string | null
      name: string
    }
    totalGrossWeight: number
    totalNetWeight: number
    totalFineWeight: number
    subtotalAmount: number
    discountAmount: number
    taxableAmount: number
    cgstAmount: number
    sgstAmount: number
    igstAmount: number
    totalTaxAmount: number
    grandTotal: number
    paidAmount: number
    advanceApplied: number
    balanceAmount: number
    paymentStatus: string
    itemsCount: number
    items: Array<{
      id: string
      name: string
      sku: string | null
      barcode: string | null
      itemType: string
      metal: string
      purity: string
      quantity: number
      unit: string
      grossWeight: number
      netWeight: number
      fineWeight: number
      unitRate: number
      metalRate: number
      metalValue: number
      makingCharge: number
      stoneCharge: number
      discountAmount: number
      taxableAmount: number
      taxRate: number
      taxAmount: number
      totalAmount: number
    }>
    payments: Array<{
      id: string
      paymentNumber: string
      paymentDate: string
      paymentMode: string
      amount: number
      referenceNo?: string | null
    }>
  }>
  total: number
  page: number
  limit: number
  totalPages: number
}

export interface MetalWeightsReportData {
  period: {
    startDate: string
    endDate: string
  }
  weightDefinitions: {
    grossWeight: string
    netWeight: string
    fineWeight: string
  }
  metalSummary: Array<{
    metal: string
    itemsSold: number
    grossWeight: number
    netWeight: number
    fineWeight: number
    metalValue: number
    makingCharges: number
    discounts: number
    totalSales: number
  }>
  purityBreakdown: Array<{
    metal: string
    purity: string
    itemsSold: number
    grossWeight: number
    netWeight: number
    fineWeight: number
    totalSales: number
  }>
  branchBreakdown: Array<{
    branchName: string
    metal: string
    itemsSold: number
    grossWeight: number
    netWeight: number
    fineWeight: number
    totalSales: number
  }>
  detailedRows: Array<{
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
  }>
}

export interface PaymentsOutstandingReportData {
  period: {
    startDate: string
    endDate: string
  }
  summary: {
    totalInvoiced: number
    totalReceived: number
    totalOutstanding: number
    totalAdvances: number
    activeAdvances: number
    adjustedAdvances: number
  }
  paymentMethods: Array<{
    mode: string
    count: number
    amount: number
    sharePct: number
  }>
  customerOutstanding: Array<{
    customerId: string
    customerName: string
    mobile: string
    invoicesCount: number
    totalInvoiced: number
    totalPaid: number
    outstandingBalance: number
    lastPaymentDate: string | null
  }>
  invoices: Array<{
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
  }>
  advances: Array<{
    id: string
    advanceNumber: string
    advanceDate: string
    customerName: string
    amount: number
    paymentMode: string
    status: string
    referenceNo?: string | null
  }>
}

export interface ProfitMakingChargesReportData {
  period: {
    startDate: string
    endDate: string
  }
  summary: {
    totalRevenueExTax: number
    totalGrossMakingCharges: number
    totalNetMakingCharges: number
    totalDiscounts: number
    totalCostOfGoods: number
    totalGrossProfit: number
    overallProfitMargin: number | null
    costedItemsCount: number
    uncostedItemsCount: number
    hasMissingCostData: boolean
    costIntegrityNotice: string
  }
  metalAnalysis: Array<{
    metal: string
    revenueExTax: number
    grossMakingCharge: number
    netMakingCharge: number
    cogs: number
    grossProfit: number
    profitMargin: number | null
    costedItems: number
    uncostedItems: number
  }>
  branchAnalysis: Array<{
    branchName: string
    revenueExTax: number
    grossMakingCharge: number
    netMakingCharge: number
    cogs: number
    grossProfit: number
    profitMargin: number | null
  }>
  detailedRows: Array<{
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
  }>
}

// ─── API Calls ────────────────────────────────────────────────────────────────

function buildQuery(filters?: ReportFilterParams): string {
  if (!filters) return ''
  const params = new URLSearchParams()
  if (filters.startDate) params.set('startDate', filters.startDate)
  if (filters.endDate) params.set('endDate', filters.endDate)
  if (filters.preset) params.set('preset', filters.preset)
  if (filters.branchId) params.set('branchId', filters.branchId)
  if (filters.metal) params.set('metal', filters.metal)
  if (filters.purity) params.set('purity', filters.purity)
  if (filters.status) params.set('status', filters.status)
  if (filters.paymentMode) params.set('paymentMode', filters.paymentMode)
  if (filters.paymentStatus) params.set('paymentStatus', filters.paymentStatus)
  if (filters.search) params.set('search', filters.search)
  if (filters.page) params.set('page', String(filters.page))
  if (filters.limit) params.set('limit', String(filters.limit))
  const qs = params.toString()
  return qs ? `?${qs}` : ''
}

async function get<T>(path: string): Promise<T> {
  const headers = authHeaders()
  let res: Response
  try {
    res = await fetch(`${BASE_URL}${path}`, { headers })
  } catch {
    throw new Error('Cannot connect to JewelOS server. Please check your network or ensure the backend server is running on port 3000.')
  }

  if (!res.ok) {
    if (res.status === 401) {
      sessionStorage.removeItem('jwl_access_token')
      localStorage.removeItem('jwl_access_token')
      localStorage.removeItem('jwl_user')
    }
    const err = await res.json().catch(() => ({ message: res.statusText || 'Request failed' }))
    throw err
  }
  const body = await res.json()
  return (body && typeof body === 'object' && 'data' in body) ? body.data : body
}

export const reportsApi = {
  getReportDefinitions: () => get<ReportDefinition[]>('/reports/definitions'),
  getStockReport:       (filters?: Partial<ReportFilters>) => {
    const params = new URLSearchParams()
    if (filters?.dateFrom) params.set('dateFrom', filters.dateFrom)
    if (filters?.dateTo) params.set('dateTo', filters.dateTo)
    if (filters?.branch) params.set('branch', filters.branch)
    if (filters?.category) params.set('category', filters.category)
    if (filters?.metal) params.set('metal', filters.metal)
    if (filters?.status) params.set('status', filters.status)
    const qs = params.toString()
    return get<StockReportRow[]>(`/reports/stock${qs ? `?${qs}` : ''}`)
  },
  getSalesReport:       (filters?: Partial<ReportFilters>) => get<SalesReportRow[]>('/reports/sales'),
  getPurchaseReport:    (filters?: Partial<ReportFilters>) => get<PurchaseReportRow[]>('/reports/purchases'),
  getCustomerReport:    (filters?: Partial<ReportFilters>) => get<CustomerReportRow[]>('/reports/customers'),

  // Complete Sales Reports Suite
  getSalesSummary:          (filters?: ReportFilterParams) => get<SalesSummaryReportData>(`/reports/sales/summary${buildQuery(filters)}`),
  getInvoiceDetails:        (filters?: ReportFilterParams) => get<InvoiceDetailsReportData>(`/reports/sales/invoices${buildQuery(filters)}`),
  getMetalWeights:          (filters?: ReportFilterParams) => get<MetalWeightsReportData>(`/reports/sales/metal-weights${buildQuery(filters)}`),
  getPaymentsOutstanding:   (filters?: ReportFilterParams) => get<PaymentsOutstandingReportData>(`/reports/sales/payments-outstanding${buildQuery(filters)}`),
  getProfitMakingCharges:   (filters?: ReportFilterParams) => get<ProfitMakingChargesReportData>(`/reports/sales/profit-making-charges${buildQuery(filters)}`),
}

