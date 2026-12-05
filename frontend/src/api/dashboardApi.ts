/**
 * Dashboard API contract — /api/v1/dashboard
 * All endpoints return data for the authenticated user's accessible branches.
 */

import { BASE_URL } from './apiClient'

// ─── Types ────────────────────────────────────────────────────────────────────

export interface DashboardSummary {
  todaySales:        number   // ₹
  todayCollection:   number   // ₹
  outstanding:       number   // ₹
  stockValue:        number   // ₹ at cost
  grossMargin:       number   // %
  pendingOrders:     number
  pendingRepairs:    number
  karigarJobs:       number
  pendingApprovals:  number
  lowStockCount:     number
  date:              string   // ISO
}

export interface SalesTrendPoint {
  date:        string  // 'DD MMM'
  sales:       number
  collection:  number
}

export interface BranchSalesPoint {
  branch: string
  sales:  number
  target: number
}

export interface CategorySalesPoint {
  category: string
  value:    number
  pct:      number
}

export interface GoldSalesPoint {
  date:     string
  gross:    number  // grams
  fine:     number  // grams
  value:    number  // ₹
}

export interface PaymentCollectionPoint {
  method:  string
  amount:  number
  count:   number
}

export interface TopSellingItem {
  rank:      number
  sku:       string
  product:   string
  category:  string
  qty:       number
  grossGm:   number
  value:     number
}

export interface RecentSale {
  invoiceNo:   string
  date:        string
  customer:    string
  items:       number
  grossGm:     number
  total:       number
  paid:        number
  balance:     number
  status:      'PAID' | 'PARTIAL' | 'PENDING'
}

export interface RecentOrder {
  orderNo:    string
  date:       string
  customer:   string
  design:     string
  advance:    number
  balance:    number
  delivery:   string
  status:     'QUOTATION' | 'ORDERED' | 'ADVANCE' | 'MANUFACTURING' | 'READY' | 'DELIVERED'
}

export interface PendingApproval {
  id:        string
  type:      string
  user:      string
  branch:    string
  amount:    number | null
  reason:    string
  date:      string
  priority:  'HIGH' | 'MEDIUM' | 'LOW'
}

// ─── Fetch helpers ────────────────────────────────────────────────────────────

function authHeaders(): Record<string, string> {
  const token = sessionStorage.getItem('jwl_access_token')
  return token ? { Authorization: `Bearer ${token}` } : {}
}

async function get<T>(path: string): Promise<T> {
  const res = await fetch(`${BASE_URL}${path}`, { headers: authHeaders() })
  if (!res.ok) throw await res.json()
  return res.json()
}

export const dashboardApi = {
  getSummary:          ()  => get<DashboardSummary>('/dashboard/summary'),
  getSalesTrend:       (days = 30) => get<SalesTrendPoint[]>(`/dashboard/sales-trend?days=${days}`),
  getBranchSales:      ()  => get<BranchSalesPoint[]>('/dashboard/branch-sales'),
  getCategorySales:    ()  => get<CategorySalesPoint[]>('/dashboard/category-sales'),
  getGoldSales:        ()  => get<GoldSalesPoint[]>('/dashboard/gold-sales'),
  getPaymentCollection:()  => get<PaymentCollectionPoint[]>('/dashboard/payment-collection'),
  getTopSellingItems:  ()  => get<TopSellingItem[]>('/dashboard/top-selling'),
  getRecentSales:      ()  => get<RecentSale[]>('/dashboard/recent-sales'),
  getRecentOrders:     ()  => get<RecentOrder[]>('/dashboard/recent-orders'),
  getPendingApprovals: ()  => get<PendingApproval[]>('/dashboard/pending-approvals'),
}
