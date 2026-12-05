/**
 * Mock dashboard data — used until backend API is live.
 * Replace with real API calls via dashboardApi when backend is ready.
 */
import type {
  DashboardSummary, SalesTrendPoint, BranchSalesPoint,
  CategorySalesPoint, GoldSalesPoint, PaymentCollectionPoint,
  TopSellingItem, RecentSale, RecentOrder, PendingApproval,
} from './dashboardApi'

export const mockSummary: DashboardSummary = {
  todaySales:       247500,
  todayCollection:  198000,
  outstanding:      856000,
  stockValue:      12450000,
  grossMargin:       18.4,
  pendingOrders:       14,
  pendingRepairs:       7,
  karigarJobs:          9,
  pendingApprovals:     3,
  lowStockCount:        6,
  date: new Date().toISOString(),
}

export const mockSalesTrend: SalesTrendPoint[] = [
  { date: '01 Aug', sales: 185000, collection: 162000 },
  { date: '02 Aug', sales: 220000, collection: 198000 },
  { date: '03 Aug', sales: 143000, collection: 155000 },
  { date: '04 Aug', sales: 310000, collection: 288000 },
  { date: '05 Aug', sales: 178000, collection: 167000 },
  { date: '06 Aug', sales: 265000, collection: 245000 },
  { date: '07 Aug', sales: 197000, collection: 188000 },
  { date: '08 Aug', sales: 234000, collection: 220000 },
  { date: '09 Aug', sales: 156000, collection: 148000 },
  { date: '10 Aug', sales: 289000, collection: 276000 },
  { date: '11 Aug', sales: 345000, collection: 310000 },
  { date: '12 Aug', sales: 192000, collection: 185000 },
  { date: '13 Aug', sales: 278000, collection: 260000 },
  { date: '14 Aug', sales: 215000, collection: 208000 },
  { date: '15 Aug', sales: 247500, collection: 198000 },
]

export const mockBranchSales: BranchSalesPoint[] = [
  { branch: 'Main Showroom', sales: 1245000, target: 1500000 },
  { branch: 'Bandra',        sales:  820000, target:  900000  },
  { branch: 'Andheri',       sales:  640000, target:  750000  },
  { branch: 'Goregaon',      sales:  490000, target:  600000  },
]

export const mockCategorySales: CategorySalesPoint[] = [
  { category: 'Rings',     value: 890000, pct: 32 },
  { category: 'Necklaces', value: 720000, pct: 26 },
  { category: 'Bangles',   value: 540000, pct: 19 },
  { category: 'Earrings',  value: 390000, pct: 14 },
  { category: 'Chains',    value: 195000, pct:  7 },
  { category: 'Others',    value:  55000, pct:  2 },
]

export const mockGoldSales: GoldSalesPoint[] = [
  { date: '10 Aug', gross: 145.2, fine: 130.8, value: 948300  },
  { date: '11 Aug', gross: 189.5, fine: 170.6, value: 1237150 },
  { date: '12 Aug', gross: 110.8, fine:  99.7, value:  723325 },
  { date: '13 Aug', gross: 162.3, fine: 146.1, value: 1059225 },
  { date: '14 Aug', gross: 134.7, fine: 121.2, value:  879300 },
  { date: '15 Aug', gross:  88.4, fine:  79.6, value:  578100 },
]

export const mockPaymentCollection: PaymentCollectionPoint[] = [
  { method: 'Cash',   amount: 680000, count: 28 },
  { method: 'UPI',    amount: 520000, count: 45 },
  { method: 'Card',   amount: 310000, count: 18 },
  { method: 'Bank',   amount: 240000, count:  7 },
  { method: 'Cheque', amount:  90000, count:  3 },
]

export const mockTopSelling: TopSellingItem[] = [
  { rank: 1, sku: 'SKU-4421', product: 'Diamond Solitaire Ring',  category: 'Rings',     qty: 8,  grossGm:  64.2, value: 885000 },
  { rank: 2, sku: 'SKU-3892', product: '22K Gold Necklace Set',   category: 'Necklaces', qty: 5,  grossGm: 120.5, value: 873625 },
  { rank: 3, sku: 'SKU-5210', product: 'Kundan Bangles (Pair)',    category: 'Bangles',   qty: 12, grossGm:  96.0, value: 696000 },
  { rank: 4, sku: 'SKU-2891', product: 'Gold Hoop Earrings',      category: 'Earrings',  qty: 18, grossGm:  72.0, value: 522000 },
  { rank: 5, sku: 'SKU-6104', product: 'Platinum Chain 18K',      category: 'Chains',    qty: 6,  grossGm:  48.3, value: 398475 },
  { rank: 6, sku: 'SKU-4872', product: 'Antique Temple Necklace', category: 'Necklaces', qty: 3,  grossGm:  85.0, value: 361250 },
  { rank: 7, sku: 'SKU-3341', product: 'Gold Kada (Pair)',        category: 'Bangles',   qty: 4,  grossGm: 110.0, value: 297500 },
]

export const mockRecentSales: RecentSale[] = [
  { invoiceNo: 'INV-2026-1048', date: '18 Aug 13:14', customer: 'Priya Mehta',      items: 2, grossGm:  42.5, total: 308125, paid: 308125, balance:      0, status: 'PAID'    },
  { invoiceNo: 'INV-2026-1047', date: '18 Aug 12:41', customer: 'Ramesh Iyer',      items: 1, grossGm:  18.2, total: 132050, paid:  80000, balance:  52050, status: 'PARTIAL' },
  { invoiceNo: 'INV-2026-1046', date: '18 Aug 11:55', customer: 'Anita Sharma',     items: 3, grossGm:  85.0, total: 616250, paid: 616250, balance:      0, status: 'PAID'    },
  { invoiceNo: 'INV-2026-1045', date: '18 Aug 10:22', customer: 'Suresh Patil',     items: 1, grossGm:  24.8, total: 179900, paid:       0, balance: 179900, status: 'PENDING' },
  { invoiceNo: 'INV-2026-1044', date: '18 Aug 09:45', customer: 'Kavitha Nair',     items: 2, grossGm:  56.0, total: 406000, paid: 406000, balance:      0, status: 'PAID'    },
  { invoiceNo: 'INV-2026-1043', date: '17 Aug 17:30', customer: 'Dinesh Kumar',     items: 1, grossGm:  14.5, total: 105125, paid:  50000, balance:  55125, status: 'PARTIAL' },
  { invoiceNo: 'INV-2026-1042', date: '17 Aug 16:15', customer: 'Meena Pillai',     items: 4, grossGm: 110.0, total: 797500, paid: 797500, balance:      0, status: 'PAID'    },
]

export const mockRecentOrders: RecentOrder[] = [
  { orderNo: 'ORD-2026-0214', date: '15 Aug', customer: 'Anjali Singh',   design: 'Custom Bridal Set',     advance: 250000, balance: 450000, delivery: '25 Aug', status: 'MANUFACTURING' },
  { orderNo: 'ORD-2026-0213', date: '14 Aug', customer: 'Raj Malhotra',   design: 'Antique Necklace',      advance:  80000, balance: 120000, delivery: '22 Aug', status: 'READY'         },
  { orderNo: 'ORD-2026-0212', date: '12 Aug', customer: 'Sunita Verma',   design: 'Diamond Ring',          advance:  50000, balance: 230000, delivery: '30 Aug', status: 'ADVANCE'       },
  { orderNo: 'ORD-2026-0211', date: '10 Aug', customer: 'Arjun Patel',    design: 'Gold Bangles (Pair)',   advance:  40000, balance:  60000, delivery: '20 Aug', status: 'READY'         },
  { orderNo: 'ORD-2026-0210', date: '08 Aug', customer: 'Lakshmi Devi',   design: 'Temple Necklace Set',  advance: 100000, balance: 150000, delivery: '18 Aug', status: 'DELIVERED'     },
  { orderNo: 'ORD-2026-0209', date: '06 Aug', customer: 'Vinod Shah',     design: 'Customised Kada',       advance:  25000, balance:  35000, delivery: '28 Aug', status: 'ORDERED'       },
]

export const mockPendingApprovals: PendingApproval[] = [
  { id: 'APR-001', type: 'Price Override',   user: 'Rohit Sharma',  branch: 'Main Showroom', amount:  15000, reason: 'Customer negotiation on Diamond Ring', date: '18 Aug 12:30', priority: 'HIGH'   },
  { id: 'APR-002', type: 'Stock Adjustment', user: 'Meena Pillai',  branch: 'Bandra',        amount:   null, reason: 'Tag discrepancy found during audit',   date: '18 Aug 10:15', priority: 'MEDIUM' },
  { id: 'APR-003', type: 'Discount Approval',user: 'Arjun Patel',   branch: 'Andheri',       amount:   8500, reason: '5% discount on bulk order',            date: '17 Aug 17:45', priority: 'LOW'    },
]
