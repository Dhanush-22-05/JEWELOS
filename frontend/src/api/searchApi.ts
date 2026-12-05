/**
 * Global Search API — /api/v1/search
 * Searches across all entity types with a single query string.
 */

import { BASE_URL } from './apiClient'

function authHeaders(): Record<string, string> {
  const t = sessionStorage.getItem('jwl_access_token')
  return t ? { Authorization: `Bearer ${t}` } : {}
}

// ─── Types ────────────────────────────────────────────────────────────────────

export type SearchEntityType =
  | 'HR' | 'CUSTOMER' | 'INVOICE' | 'TAG' | 'ORDER' | 'REPAIR' | 'KARIGAR' | 'SKU'

export interface SearchResultItem {
  type:       SearchEntityType
  id:         string
  title:      string       // primary label (name, invoice no, tag id…)
  subtitle?:  string       // secondary info (mobile, category, status…)
  meta?:      string       // right-side detail (amount, weight…)
  href:       string       // navigation path
  badge?:     string       // optional status badge text
}

export interface SearchResponse {
  query:    string
  total:    number
  groups:   SearchGroup[]
  took_ms:  number
}

export interface SearchGroup {
  type:    SearchEntityType
  label:   string          // display label e.g. 'Customers'
  items:   SearchResultItem[]
}

// ─── Mock data ────────────────────────────────────────────────────────────────

const MOCK_CUSTOMERS: SearchResultItem[] = [
  { type: 'CUSTOMER', id: 'C001', title: 'Arun Kumar',   subtitle: '9876543210', meta: '₹1,24,500 outstanding', href: '/customers/C001' },
  { type: 'CUSTOMER', id: 'C002', title: 'Priya Mehta',  subtitle: '9845123456', meta: '₹0 outstanding',        href: '/customers/C002' },
  { type: 'CUSTOMER', id: 'C003', title: 'Ramesh Iyer',  subtitle: '9912345678', meta: '₹52,050 outstanding',   href: '/customers/C003' },
  { type: 'CUSTOMER', id: 'C004', title: 'Sunita Verma', subtitle: '9988776655', meta: '₹2,30,000 outstanding', href: '/customers/C004' },
  { type: 'CUSTOMER', id: 'C005', title: 'Arjun Patel',  subtitle: '9765432109', meta: '₹60,000 outstanding',   href: '/customers/C005' },
  { type: 'CUSTOMER', id: 'C006', title: 'Anjali Singh',  subtitle: '9811223344', meta: '₹4,50,000 outstanding', href: '/customers/C006' },
  { type: 'CUSTOMER', id: 'C007', title: 'Kavitha Nair',  subtitle: '9900112233', meta: '₹0 outstanding',       href: '/customers/C007' },
]

const MOCK_INVOICES: SearchResultItem[] = [
  { type: 'INVOICE', id: 'I001', title: 'INV-2026-1048', subtitle: 'Priya Mehta · 18 Aug',    meta: '₹3,08,125', href: '/sales/I001', badge: 'Paid'    },
  { type: 'INVOICE', id: 'I002', title: 'INV-2026-1047', subtitle: 'Ramesh Iyer · 18 Aug',    meta: '₹1,32,050', href: '/sales/I002', badge: 'Partial' },
  { type: 'INVOICE', id: 'I003', title: 'INV-2026-1046', subtitle: 'Anita Sharma · 18 Aug',   meta: '₹6,16,250', href: '/sales/I003', badge: 'Paid'    },
  { type: 'INVOICE', id: 'I004', title: 'INV-2026-1045', subtitle: 'Suresh Patil · 18 Aug',   meta: '₹1,79,900', href: '/sales/I004', badge: 'Pending' },
  { type: 'INVOICE', id: 'I005', title: 'INV-2026-1001', subtitle: 'Dinesh Kumar · 01 Aug',   meta: '₹95,000',   href: '/sales/I005', badge: 'Paid'    },
]

const MOCK_TAGS: SearchResultItem[] = [
  { type: 'TAG', id: 'T001', title: 'TAG-2026-0441', subtitle: '22K Ring · 4.52g',        meta: 'SKU-4421', href: '/tags/T001', badge: 'In Stock'  },
  { type: 'TAG', id: 'T002', title: 'TAG-2026-0389', subtitle: '22K Necklace · 22.10g',   meta: 'SKU-3892', href: '/tags/T002', badge: 'Sold'      },
  { type: 'TAG', id: 'T003', title: 'HUID-A1B2C3D4', subtitle: '22K Bangle · 18.50g',    meta: 'SKU-5210', href: '/tags/T003', badge: 'In Stock'  },
  { type: 'TAG', id: 'T004', title: 'HUID-E5F6G7H8', subtitle: '18K Chain · 8.30g',      meta: 'SKU-6104', href: '/tags/T004', badge: 'Reserved' },
]

const MOCK_ORDERS: SearchResultItem[] = [
  { type: 'ORDER', id: 'O001', title: 'ORD-2026-0214', subtitle: 'Anjali Singh · Custom Bridal Set', meta: '₹7,00,000', href: '/orders/O001', badge: 'Mfg.'      },
  { type: 'ORDER', id: 'O002', title: 'ORD-2026-0213', subtitle: 'Raj Malhotra · Antique Necklace',  meta: '₹2,00,000', href: '/orders/O002', badge: 'Ready'     },
  { type: 'ORDER', id: 'O003', title: 'ORD-2026-0212', subtitle: 'Sunita Verma · Diamond Ring',      meta: '₹2,80,000', href: '/orders/O003', badge: 'Advance'   },
]

const MOCK_REPAIRS: SearchResultItem[] = [
  { type: 'REPAIR', id: 'R001', title: 'REP-2026-0089', subtitle: 'Kavitha Nair · Gold Chain repair', meta: '₹850',   href: '/repairs/R001', badge: 'In Progress' },
  { type: 'REPAIR', id: 'R002', title: 'REP-2026-0088', subtitle: 'Dinesh Kumar · Ring sizing',       meta: '₹350',   href: '/repairs/R002', badge: 'Ready'       },
]

const MOCK_KARIGARS: SearchResultItem[] = [
  { type: 'KARIGAR', id: 'K001', title: 'Ramji Soni',   subtitle: 'Ring Specialist · Main Branch', meta: '3 active jobs',  href: '/karigars/K001' },
  { type: 'KARIGAR', id: 'K002', title: 'Suleman Khan', subtitle: 'Necklace Maker · Main Branch',  meta: '2 active jobs',  href: '/karigars/K002' },
  { type: 'KARIGAR', id: 'K003', title: 'Arjun Mistri', subtitle: 'Chain Maker · Bandra',          meta: '1 active job',   href: '/karigars/K003' },
]

const MOCK_SKUS: SearchResultItem[] = [
  { type: 'SKU', id: 'S001', title: 'SKU-4421', subtitle: 'Diamond Solitaire Ring · 22K',  meta: '8 in stock',  href: '/inventory?sku=SKU-4421' },
  { type: 'SKU', id: 'S002', title: 'SKU-3892', subtitle: '22K Gold Necklace Set',          meta: '3 in stock',  href: '/inventory?sku=SKU-3892' },
  { type: 'SKU', id: 'S003', title: 'SKU-5210', subtitle: 'Kundan Bangles (Pair)',           meta: '5 in stock',  href: '/inventory?sku=SKU-5210' },
]

const MOCK_HR: SearchResultItem[] = [
  { type: 'HR', id: 'EMP-001', title: 'Ramesh Sharma',   subtitle: 'Head Goldsmith · Manufacturing', meta: 'EMP-001', href: '/hr/employees' },
  { type: 'HR', id: 'EMP-002', title: 'Pooja Verma',    subtitle: 'Store Manager · Showroom Sales',  meta: 'EMP-002', href: '/hr/employees' },
  { type: 'HR', id: 'EMP-003', title: 'Amit Desai',      subtitle: 'Senior Gemologist · Quality',     meta: 'EMP-003', href: '/hr/employees' },
  { type: 'HR', id: 'HR-DASH', title: 'HR Dashboard',    subtitle: 'Workforce KPIs & Attendance Rate', meta: 'Overview', href: '/hr/dashboard' },
  { type: 'HR', id: 'HR-PAY',  title: 'Payroll Processing', subtitle: 'Salary Slips & Disbursements', meta: 'Payroll', href: '/hr/payroll' },
  { type: 'HR', id: 'HR-ATT',  title: 'Attendance Punch', subtitle: 'Biometric Shifts & Check-ins',   meta: 'Attendance', href: '/hr/attendance' },
  { type: 'HR', id: 'HR-LEV',  title: 'Leave Management', subtitle: 'Leave Balances & Holiday Calendar', meta: 'Leave', href: '/hr/leave' },
]

const ALL_MOCK: SearchResultItem[] = [
  ...MOCK_HR, ...MOCK_CUSTOMERS, ...MOCK_INVOICES, ...MOCK_TAGS,
  ...MOCK_ORDERS, ...MOCK_REPAIRS, ...MOCK_KARIGARS, ...MOCK_SKUS,
]

const GROUP_CONFIG: Record<SearchEntityType, { label: string; order: number }> = {
  HR:       { label: 'Human Resources', order: 1 },
  CUSTOMER: { label: 'Customers',       order: 2 },
  INVOICE:  { label: 'Invoices',        order: 3 },
  TAG:      { label: 'Tags & HUID',     order: 4 },
  ORDER:    { label: 'Orders',          order: 5 },
  REPAIR:   { label: 'Repairs',         order: 6 },
  KARIGAR:  { label: 'Karigars',        order: 7 },
  SKU:      { label: 'SKU / Items',     order: 8 },
}

// Fuzzy-style local search on mock data
export function localSearch(query: string): SearchResponse {
  const q = query.toLowerCase().trim()
  if (!q) return { query, total: 0, groups: [], took_ms: 0 }

  const matched = ALL_MOCK.filter(item =>
    item.title.toLowerCase().includes(q)    ||
    item.subtitle?.toLowerCase().includes(q)||
    item.meta?.toLowerCase().includes(q)    ||
    item.id.toLowerCase().includes(q)
  ).slice(0, 20)

  const byType: Partial<Record<SearchEntityType, SearchResultItem[]>> = {}
  for (const item of matched) {
    if (!byType[item.type]) byType[item.type] = []
    byType[item.type]!.push(item)
  }

  const groups: SearchGroup[] = Object.entries(byType)
    .sort(([a], [b]) => GROUP_CONFIG[a as SearchEntityType].order - GROUP_CONFIG[b as SearchEntityType].order)
    .map(([type, items]) => ({
      type: type as SearchEntityType,
      label: GROUP_CONFIG[type as SearchEntityType].label,
      items: items!,
    }))

  return { query, total: matched.length, groups, took_ms: 2 }
}

// Real API (wire when backend is ready)
export async function searchApi(query: string): Promise<SearchResponse> {
  const res = await fetch(`${BASE_URL}/search?q=${encodeURIComponent(query)}&limit=20`, {
    headers: authHeaders(),
  })
  if (!res.ok) throw await res.json()
  return res.json()
}
