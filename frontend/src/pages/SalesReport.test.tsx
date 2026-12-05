import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { SalesReport } from './SalesReport'
import { reportsApi } from '@/api/reportsApi'

// Mock sonner toast
vi.mock('sonner', () => ({
  toast: Object.assign(vi.fn(), {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
  }),
}))

// Mock recharts responsive container to render children
vi.mock('recharts', async () => {
  const actual: any = await vi.importActual('recharts')
  return {
    ...actual,
    ResponsiveContainer: ({ children }: any) => <div data-testid="responsive-container">{children}</div>,
  }
})

// Mock Reports API responses
const mockSummaryData = {
  period: { startDate: '2026-10-01', endDate: '2026-10-31', preset: 'this_month' },
  metrics: {
    totalInvoices: 42,
    cancelledInvoices: 0,
    grossSales: 2500000,
    discounts: 50000,
    returns: 0,
    netSales: 2450000,
    taxableAmount: 2450000,
    applicableTaxes: { cgst: 36750, sgst: 36750, igst: 0, totalTax: 73500 },
    grandTotal: 2523500,
    totalPaid: 2100000,
    totalBalance: 423500,
    averageInvoiceValue: 60083,
  },
  comparison: {
    previousNetSales: 2100000,
    previousInvoices: 38,
    previousAvgValue: 55263,
    netSalesChangePct: 16.7,
    invoicesChangePct: 10.5,
    avgValueChangePct: 8.7,
  },
  trend: [
    { date: '2026-10-01', invoices: 2, grossSales: 120000, discounts: 2000, returns: 0, netSales: 118000, tax: 3540, grandTotal: 121540, paid: 121540 },
  ],
  breakdowns: {
    byBranch: [
      { branchId: 'br-1', branchName: 'Main Showroom', invoices: 30, grossSales: 1800000, netSales: 1760000, paid: 1500000 },
    ],
    byPaymentMethod: [
      { mode: 'UPI', count: 25, amount: 1500000 },
      { mode: 'CASH', count: 17, amount: 600000 },
    ],
    byMetal: [
      { metal: 'GOLD', itemsCount: 35, grossWeight: 250.5, netWeight: 240.2, fineWeight: 220.18, salesValue: 2100000 },
    ],
  },
}

const mockInvoiceData = {
  invoices: [
    {
      id: 'inv-1',
      invoiceNumber: 'INV-2026-001',
      invoiceDate: '2026-10-15',
      dueDate: '2026-10-25',
      status: 'CONFIRMED',
      customer: { id: 'cust-1', name: 'Rohan Mehra', mobile: '9876543210' },
      branch: { id: 'br-1', name: 'Main Showroom' },
      totalGrossWeight: 15.5,
      totalNetWeight: 14.8,
      totalFineWeight: 13.567,
      subtotalAmount: 125000,
      discountAmount: 2500,
      taxableAmount: 122500,
      cgstAmount: 1837.5,
      sgstAmount: 1837.5,
      igstAmount: 0,
      totalTaxAmount: 3675,
      grandTotal: 126175,
      paidAmount: 100000,
      advanceApplied: 25000,
      balanceAmount: 26175,
      paymentStatus: 'PARTIALLY_PAID',
      itemsCount: 1,
      items: [
        {
          id: 'item-1',
          name: '22K Gold Bangles',
          sku: 'TAG-1001',
          barcode: '1001',
          itemType: 'JEWELLERY',
          metal: 'GOLD',
          purity: '22K',
          quantity: 1,
          unit: 'PCS',
          grossWeight: 15.5,
          netWeight: 14.8,
          fineWeight: 13.567,
          unitRate: 7500,
          metalRate: 7500,
          metalValue: 111000,
          makingCharge: 14000,
          stoneCharge: 0,
          discountAmount: 2500,
          taxableAmount: 122500,
          taxRate: 3,
          taxAmount: 3675,
          totalAmount: 126175,
        },
      ],
      payments: [
        {
          id: 'pay-1',
          paymentNumber: 'PAY-1001',
          paymentDate: '2026-10-15',
          paymentMode: 'UPI',
          amount: 75000,
          referenceNo: 'UPI123456',
        },
        {
          id: 'pay-2',
          paymentNumber: 'PAY-1002',
          paymentDate: '2026-10-15',
          paymentMode: 'CUSTOMER_ADVANCE',
          amount: 25000,
          referenceNo: 'ADV-1001',
        },
      ],
    },
  ],
  total: 1,
  page: 1,
  limit: 25,
  totalPages: 1,
}

const mockMetalWeightsData = {
  period: { startDate: '2026-10-01', endDate: '2026-10-31' },
  weightDefinitions: {
    grossWeight: 'Total physical weight of piece including metal, stones, and enamels',
    netWeight: 'Weight of precious metal alloy excluding non-metal components',
    fineWeight: 'Net weight converted to 100% 24K equivalent based on purity',
  },
  metalSummary: [
    {
      metal: 'GOLD',
      itemsSold: 12,
      grossWeight: 145.2,
      netWeight: 140.0,
      fineWeight: 128.33,
      metalValue: 1050000,
      makingCharges: 95000,
      discounts: 5000,
      totalSales: 1140000,
    },
    {
      metal: 'SILVER',
      itemsSold: 20,
      grossWeight: 850.0,
      netWeight: 840.0,
      fineWeight: 777.0,
      metalValue: 75000,
      makingCharges: 12000,
      discounts: 1000,
      totalSales: 86000,
    },
  ],
  purityBreakdown: [
    { metal: 'GOLD', purity: '22K', itemsSold: 10, grossWeight: 120.0, netWeight: 115.0, fineWeight: 105.41, totalSales: 950000 },
    { metal: 'SILVER', purity: '925', itemsSold: 20, grossWeight: 850.0, netWeight: 840.0, fineWeight: 777.0, totalSales: 86000 },
  ],
  branchBreakdown: [
    { branchName: 'Main Showroom', metal: 'GOLD', itemsSold: 12, grossWeight: 145.2, netWeight: 140.0, fineWeight: 128.33, totalSales: 1140000 },
  ],
  detailedRows: [
    {
      invoiceId: 'inv-1',
      invoiceNumber: 'INV-2026-001',
      invoiceDate: '2026-10-15',
      customerName: 'Rohan Mehra',
      branchName: 'Main Showroom',
      itemName: '22K Gold Bangles',
      sku: 'TAG-1001',
      metal: 'GOLD',
      purity: '22K',
      quantity: 1,
      grossWeight: 15.5,
      netWeight: 14.8,
      fineWeight: 13.567,
      metalRate: 7500,
      metalValue: 111000,
      makingCharge: 14000,
      discountAmount: 2500,
      totalAmount: 126175,
    },
  ],
}

const mockPaymentsData = {
  period: { startDate: '2026-10-01', endDate: '2026-10-31' },
  summary: {
    totalInvoiced: 2523500,
    totalReceived: 2100000,
    totalOutstanding: 423500,
    totalAdvances: 150000,
    activeAdvances: 75000,
    adjustedAdvances: 75000,
  },
  paymentMethods: [
    { mode: 'UPI', count: 25, amount: 1500000, sharePct: 71.4 },
    { mode: 'CASH', count: 17, amount: 600000, sharePct: 28.6 },
  ],
  customerOutstanding: [
    {
      customerId: 'cust-1',
      customerName: 'Rohan Mehra',
      mobile: '9876543210',
      invoicesCount: 2,
      totalInvoiced: 150000,
      totalPaid: 100000,
      outstandingBalance: 50000,
      lastPaymentDate: '2026-10-15T10:00:00.000Z',
    },
  ],
  invoices: [
    {
      id: 'inv-1',
      invoiceNumber: 'INV-2026-001',
      invoiceDate: '2026-10-15',
      dueDate: '2026-10-25',
      customerName: 'Rohan Mehra',
      mobile: '9876543210',
      branchName: 'Main Showroom',
      grandTotal: 126175,
      paidAmount: 100000,
      balanceAmount: 26175,
      paymentStatus: 'PARTIALLY_PAID' as const,
    },
  ],
  advances: [
    {
      id: 'adv-1',
      advanceNumber: 'ADV-1001',
      advanceDate: '2026-10-10',
      customerName: 'Rohan Mehra',
      amount: 25000,
      paymentMode: 'UPI',
      status: 'ADJUSTED',
      referenceNo: 'UPI998877',
    },
  ],
}

const mockProfitData = {
  period: { startDate: '2026-10-01', endDate: '2026-10-31' },
  summary: {
    totalRevenueExTax: 2450000,
    totalGrossMakingCharges: 210000,
    totalNetMakingCharges: 180000,
    totalDiscounts: 30000,
    totalCostOfGoods: 2000000,
    totalGrossProfit: 450000,
    overallProfitMargin: 18.4,
    costedItemsCount: 40,
    uncostedItemsCount: 2,
    hasMissingCostData: true,
    costIntegrityNotice: 'Cost basis verified for 40 items. 2 items are missing purchase cost records; their profit is excluded to prevent fabricated figures.',
  },
  metalAnalysis: [
    {
      metal: 'GOLD',
      revenueExTax: 2100000,
      grossMakingCharge: 180000,
      netMakingCharge: 155000,
      cogs: 1720000,
      grossProfit: 380000,
      profitMargin: 18.1,
      costedItems: 35,
      uncostedItems: 1,
    },
  ],
  branchAnalysis: [
    {
      branchName: 'Main Showroom',
      revenueExTax: 2450000,
      grossMakingCharge: 210000,
      netMakingCharge: 180000,
      cogs: 2000000,
      grossProfit: 450000,
      profitMargin: 18.4,
    },
  ],
  detailedRows: [
    {
      invoiceNumber: 'INV-2026-001',
      invoiceDate: '2026-10-15',
      customerName: 'Rohan Mehra',
      branchName: 'Main Showroom',
      itemName: '22K Gold Bangles',
      metal: 'GOLD',
      purity: '22K',
      quantity: 1,
      revenueExTax: 122500,
      grossMakingCharge: 14000,
      discount: 2500,
      netMakingCharge: 11500,
      cogs: 100000,
      grossProfit: 22500,
      profitMargin: 18.4,
      costStatus: 'VERIFIED' as const,
    },
  ],
}

describe('Complete Sales Reports Improvement Suite', () => {
  beforeEach(() => {
    vi.spyOn(reportsApi, 'getSalesSummary').mockResolvedValue(mockSummaryData as any)
    vi.spyOn(reportsApi, 'getInvoiceDetails').mockResolvedValue(mockInvoiceData as any)
    vi.spyOn(reportsApi, 'getMetalWeights').mockResolvedValue(mockMetalWeightsData as any)
    vi.spyOn(reportsApi, 'getPaymentsOutstanding').mockResolvedValue(mockPaymentsData as any)
    vi.spyOn(reportsApi, 'getProfitMakingCharges').mockResolvedValue(mockProfitData as any)
  })

  afterEach(() => {
    cleanup()
    vi.clearAllMocks()
  })

  function renderReport() {
    return render(
      <MemoryRouter initialEntries={['/sales-report']}>
        <Routes>
          <Route path="/sales-report" element={<SalesReport />} />
        </Routes>
      </MemoryRouter>
    )
  }

  it('1. Daily / Monthly Sales Summary: renders metric cards, trend chart, and breakdowns', async () => {
    renderReport()

    expect(screen.getByText('Sales Reports')).toBeTruthy()
    expect(screen.getByText('1. Daily / Monthly Summary')).toBeTruthy()

    await waitFor(() => {
      expect(screen.getByText('Net Sales Revenue')).toBeTruthy()
      expect(screen.getByText('₹24,50,000')).toBeTruthy()
      expect(screen.getByText('Gross Invoiced Sales')).toBeTruthy()
      expect(screen.getByText('₹25,00,000')).toBeTruthy()
      expect(screen.getByText('GST & Taxes Collected')).toBeTruthy()
      expect(screen.getByText('₹73,500')).toBeTruthy()
      expect(screen.getByText('Branch Sales Breakdown')).toBeTruthy()
      expect(screen.getByText('Payment Method Breakdown')).toBeTruthy()
      expect(screen.getByText('Metal Category Sales')).toBeTruthy()
    })
  })

  it('Advanced Filter Engine: toggles open, allows selecting criteria, and resets filters', async () => {
    renderReport()

    const filterBtn = screen.getByTestId('toggle-filters-btn')
    expect(filterBtn).toBeTruthy()

    // Open advanced filter drawer
    fireEvent.click(filterBtn)
    expect(screen.getByText('Advanced Filter Engine')).toBeTruthy()
    expect(screen.getByText('Start Date')).toBeTruthy()
    expect(screen.getByText('End Date')).toBeTruthy()
    expect(screen.getByText('Metal Category')).toBeTruthy()

    // Test quick preset button
    const todayPresetBtn = screen.getByText('Today')
    fireEvent.click(todayPresetBtn)
    expect(reportsApi.getSalesSummary).toHaveBeenCalledWith(expect.objectContaining({ preset: 'today' }))

    // Test Reset Filters button
    const resetBtn = screen.getByTestId('reset-filters-btn')
    fireEvent.click(resetBtn)
    expect(reportsApi.getSalesSummary).toHaveBeenCalledWith(expect.objectContaining({ preset: 'this_month' }))
  })

  it('Sales Invoice Details tab is removed from Sales Reports to prevent duplication with Sales Invoices page', async () => {
    renderReport()

    // Verify invoice details tab is not present in Sales Report
    expect(screen.queryByTestId('tab-invoices')).toBeNull()
    expect(screen.queryByText('Sales Invoice Details')).toBeNull()

    // Verify the 4 analytical report tabs are present
    expect(screen.getByTestId('tab-summary')).toBeTruthy()
    expect(screen.getByTestId('tab-weights')).toBeTruthy()
    expect(screen.getByTestId('tab-payments')).toBeTruthy()
    expect(screen.getByTestId('tab-profit')).toBeTruthy()
  })

  it('2. Gold & Silver Sales (Weight): renders weight definitions banner, metal cards, and purity breakdown', async () => {
    renderReport()

    const weightsTab = screen.getByTestId('tab-weights')
    fireEvent.click(weightsTab)

    await waitFor(() => {
      expect(screen.getByText('Weight Accounting Principles:')).toBeTruthy()
      expect(screen.getByText('GOLD Sales')).toBeTruthy()
      expect(screen.getByText('SILVER Sales')).toBeTruthy()
      expect(screen.getByText('Purity-Wise Breakdown')).toBeTruthy()
      expect(screen.getByText('Detailed Metal Line Items (1 items recorded)')).toBeTruthy()
      expect(screen.getByText('145.200g')).toBeTruthy() // Gold gross wt
    })
  })

  it('3. Payment and Outstanding: renders summary KPIs, payment methods, and switches sub-views', async () => {
    renderReport()

    const paymentsTab = screen.getByTestId('tab-payments')
    fireEvent.click(paymentsTab)

    await waitFor(() => {
      expect(screen.getByText('Total Invoiced Amount')).toBeTruthy()
      expect(screen.getByText('Total Payments Received')).toBeTruthy()
      expect(screen.getByText('Net Outstanding Due')).toBeTruthy()
      expect(screen.getByText('Customer Advances Pool')).toBeTruthy()
      expect(screen.getByText('Customer Outstanding (1)')).toBeTruthy()
    })

    // Switch to Invoice Due Ledger
    const invoicesSubView = screen.getByText('Invoice Due Ledger (1)')
    fireEvent.click(invoicesSubView)
    await waitFor(() => {
      expect(screen.getByText('Balance Due')).toBeTruthy()
      expect(screen.getByText('INV-2026-001')).toBeTruthy()
    })

    // Switch to Customer Advances
    const advancesSubView = screen.getByText('Customer Advances (1)')
    fireEvent.click(advancesSubView)
    await waitFor(() => {
      expect(screen.getByText('ADV-1001')).toBeTruthy()
    })
  })

  it('4. Profit & Making Charges: renders cost data integrity notice, revenue ex-tax, making charges, and cogs', async () => {
    renderReport()

    const profitTab = screen.getByTestId('tab-profit')
    fireEvent.click(profitTab)

    await waitFor(() => {
      expect(screen.getByText('Authoritative Cost & Profit Accounting:')).toBeTruthy()
      expect(screen.getByText('Net Revenue (Ex-Tax)')).toBeTruthy()
      expect(screen.getByText('Net Making Charges')).toBeTruthy()
      expect(screen.getByText('Cost of Goods Sold (COGS)')).toBeTruthy()
      expect(screen.getAllByText('Gross Profit').length).toBeGreaterThan(0)
      expect(screen.getByText('Metal-Wise Profitability')).toBeTruthy()
      expect(screen.getByText('Branch-Wise Profitability')).toBeTruthy()
      expect(screen.getByText('VERIFIED')).toBeTruthy()
    })
  })

  it('CSV Export: triggers CSV download for current active report without throwing', async () => {
    renderReport()

    await waitFor(() => {
      expect(screen.getByTestId('export-csv-btn')).toBeTruthy()
    })

    // Mock URL.createObjectURL and link.click
    const createObjectURLSpy = vi.fn().mockReturnValue('blob:mock-url')
    const revokeObjectURLSpy = vi.fn()
    window.URL.createObjectURL = createObjectURLSpy
    window.URL.revokeObjectURL = revokeObjectURLSpy

    const exportBtn = screen.getByTestId('export-csv-btn')
    fireEvent.click(exportBtn)

    expect(createObjectURLSpy).toHaveBeenCalled()
    expect(revokeObjectURLSpy).toHaveBeenCalled()
  })

  it('8. Interactive Invoice Inspection & Fine Bullion Equivalent: verifies 24K pure bullion equivalent and opens invoice modal', async () => {
    renderReport()

    // 1. Switch to Tab 2 (Weights) and verify 24K pure bullion equivalent card
    const weightsTab = screen.getByTestId('tab-weights')
    fireEvent.click(weightsTab)

    await waitFor(() => {
      expect(screen.getByText('Fine Gold 24K (999.0) Equivalent')).toBeTruthy()
      expect(screen.getByText('Fine Silver (999.0) Equivalent')).toBeTruthy()
      expect(screen.getAllByText('Pure Bullion').length).toBeGreaterThan(0)
    })

    // 2. Click inspect button in Tab 2 line items
    const inspectBtn = screen.getAllByRole('button', { name: /Inspect/i })[0]
    expect(inspectBtn).toBeTruthy()
    fireEvent.click(inspectBtn)

    // 3. Verify invoice quick-view inspection modal opens with invoice details
    await waitFor(() => {
      const dialog = screen.getByRole('dialog')
      expect(dialog).toBeTruthy()
      expect(within(dialog).getByText('Invoice INV-2026-001')).toBeTruthy()
      expect(within(dialog).getByText('Rohan Mehra')).toBeTruthy()
      expect(within(dialog).getByText('22K Gold Bangles')).toBeTruthy()
    })

    // 4. Close the modal
    const closeBtn = screen.getByRole('button', { name: /Close invoice modal/i })
    fireEvent.click(closeBtn)

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull()
    })
  })
})
