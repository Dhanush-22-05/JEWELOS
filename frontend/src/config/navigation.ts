import {
  LayoutDashboard,
  Briefcase,
  Users,
  ShoppingBag,
  Package,
  Coins,
  Gem,
  Factory,
  Hammer,
  Palette,
  Wrench,
  ShoppingCart,
  Store,
  Warehouse,
  Calculator,
  Receipt,
  Megaphone,
  Truck,
  CheckCircle,
  BarChart3,
  Building2,
  Bell,
  Shield,
  Settings,
  Terminal,
  Boxes,
  ArrowRightLeft,
  SlidersHorizontal,
  ClipboardCheck,
  Scale,
  Layers,
  Tag,
  History,
  type LucideIcon,
} from 'lucide-react'

export interface SubNavItem {
  label: string
  href: string
  description?: string
  icon?: LucideIcon
}

export interface NavItem {
  id: string
  order: number
  label: string
  href: string
  icon: LucideIcon
  badge?: string
  subItems?: SubNavItem[]
}

/**
 * CANONICAL NAVIGATION CONFIGURATION
 * 
 * Strict top-level order:
 *  1. 🏠 Dashboard
 *  2. 👨‍💼 Human Resources
 *  3. 👥 CRM & Customers
 *  4. 🛍️ Sales
 *  5. 📦 Inventory
 *  6. 🪙 Gold & Precious Metals
 *  7. 💎 Diamond & Gemstones
 *  8. 🏭 Manufacturing
 *  9. 👨‍🔧 Karigar / Artisan
 * 10. 🎨 Design & CAD
 * 11. 🔧 Repair & Service
 * 12. 🛒 Purchase
 * 13. 🏪 Suppliers
 * 14. 🏢 Stores & Warehouses
 * 15. 💰 Accounts & Finance
 * 16. 🧾 Billing & POS
 * 17. 📢 Marketing
 * 18. 📦 Logistics & Delivery
 * 19. 🔍 Quality Control
 * 20. 📊 Reports & Analytics
 * 21. 🏢 Branch Management
 * 22. 🔔 Notifications
 * 23. 🔐 Administration
 * 24. ⚙️ Settings
 * 25. 🛠️ Developer / System
 */
export const CANONICAL_NAV_ITEMS: NavItem[] = [
  // 1. Dashboard
  {
    id: 'dashboard',
    order: 1,
    label: 'Dashboard',
    href: '/',
    icon: LayoutDashboard,
  },

  // 2. Human Resources (MUST BE SECOND)
  {
    id: 'hr',
    order: 2,
    label: 'Human Resources',
    href: '/hr',
    icon: Briefcase,
    subItems: [
      { label: 'HR Dashboard', href: '/hr/dashboard', description: 'Headcount, attendance, and HR metrics overview' },
      { label: 'Employees', href: '/hr/employees', description: 'Employee master, directory, and profiles' },
      { label: 'Departments', href: '/hr/departments', description: 'Department hierarchy and teams' },
      { label: 'Designations', href: '/hr/designations', description: 'Designations, grades, and titles' },
      { label: 'Attendance', href: '/hr/attendance', description: 'Daily biometric and shift attendance' },
      { label: 'Leave Management', href: '/hr/leave', description: 'Leave requests, balances, and holidays' },
      { label: 'Payroll', href: '/hr/payroll', description: 'Salary processing, pay slips, and deductions' },
      { label: 'Recruitment', href: '/hr/recruitment', description: 'Job openings, candidates, and hiring' },
      { label: 'Performance', href: '/hr/performance', description: 'KPIs, appraisal reviews, and goals' },
      { label: 'Training', href: '/hr/training', description: 'Skill development and craft certifications' },
      { label: 'Employee Documents', href: '/hr/documents', description: 'KYC, contracts, and compliance papers' },
      { label: 'Shift Management', href: '/hr/shifts', description: 'Rosters, shift rotations, and timing' },
      { label: 'Expenses & Claims', href: '/hr/expenses', description: 'Travel, reimbursements, and claims' },
      { label: 'HR Reports', href: '/hr/reports', description: 'Statutory, attrition, and payroll reports' },
    ],
  },

  // 3. CRM & Customers
  {
    id: 'crm',
    order: 3,
    label: 'CRM & Customers',
    href: '/customers',
    icon: Users,
    subItems: [
      { label: 'Customer Directory', href: '/customers' },
      { label: 'Customer Advances', href: '/customer-advance' },
      { label: 'VIP & Loyalty Rewards', href: '/vip-customers' },
      { label: 'Sales Leads & Pipeline', href: '/crm-leads' },
      { label: 'Feedback & Complaints', href: '/crm-feedback' },
      { label: 'Offers & Festive Campaigns', href: '/crm-offers' },
    ],
  },

  // 4. Sales
  {
    id: 'sales',
    order: 4,
    label: 'Sales',
    href: '/sales',
    icon: ShoppingBag,
    subItems: [
      { label: 'Sales Invoices', href: '/sales' },
      { label: 'Sales Orders', href: '/orders' },
      { label: 'Sales Report', href: '/sales-report' },
      { label: 'Old Gold Buyback', href: '/old-gold' },
    ],
  },

  // 5. Inventory
  {
    id: 'inventory',
    order: 5,
    label: 'Inventory',
    href: '/inventory',
    icon: Package,
    subItems: [
      { label: 'Inventory Overview', href: '/inventory', description: 'Central stock engine, overview, transfers, audits, and reconciliation', icon: LayoutDashboard },
      { label: 'Current Stock Catalogue', href: '/inventory/stock', description: 'Search and filter all tagged stock', icon: Boxes },
      { label: 'Vault Bins & Storage Locations', href: '/inventory/locations', description: 'Physical vault bins, trays, racks, and safe lockers', icon: Boxes },
      { label: 'Stock Transfers', href: '/inventory/transfers', description: 'Dispatch, approve, receive orders', icon: ArrowRightLeft },
      { label: 'Stock Adjustments', href: '/inventory/adjustments', description: 'Quantity, weight, and variance corrections', icon: SlidersHorizontal },
      { label: 'Physical Audit', href: '/inventory/count', description: 'Audit stock and calculate variances', icon: ClipboardCheck },
      { label: 'Reconciliation', href: '/inventory/reconciliation', description: 'Audit ledger balance differences', icon: Scale },
      { label: 'Stock & Metal Ledger', href: '/inventory/ledger', description: 'Immutable movement ledger, warehouse balances & metal transaction history', icon: History },
      { label: 'Product Master', href: '/products', description: 'Product definitions, categories, and SKU catalogue', icon: Layers },
      { label: 'Tags & HUID', href: '/tags', description: 'Hallmark Unique ID generation and physical tags', icon: Tag },
    ],
  },

  // 6. Gold & Precious Metals
  {
    id: 'metals',
    order: 6,
    label: 'Gold & Precious Metals',
    href: '/metals',
    icon: Coins,
    subItems: [
      { label: 'Overview', href: '/metals' },
      { label: 'Gold & Metal Rates', href: '/metals?tab=rates' },
      { label: 'Melting & Recovery', href: '/metals?tab=melting' },
      { label: 'Refining Operations', href: '/metals?tab=refining' },
    ],
  },

  // 7. Diamond & Gemstones
  {
    id: 'stones',
    order: 7,
    label: 'Diamond & Gemstones',
    href: '/stones',
    icon: Gem,
    subItems: [
      { label: 'New Diamond Stock Entry', href: '/stones?tab=entry' },
      { label: 'Diamond Inventory', href: '/stones?tab=diamonds' },
      { label: 'Gemstone Inventory', href: '/stones?tab=gemstones' },
      { label: '4C Grading & Certification', href: '/stones?tab=certifications' },
      { label: 'Stone Valuation', href: '/stones?tab=valuation' },
      { label: 'Stone Ledger', href: '/stones?tab=ledger' },
    ],
  },

  // 8. Manufacturing
  {
    id: 'manufacturing',
    order: 8,
    label: 'Manufacturing',
    href: '/manufacturing',
    icon: Factory,
    subItems: [
      { label: 'Manufacturing Dashboard', href: '/manufacturing/dashboard' },
      { label: 'Production Orders', href: '/manufacturing/orders' },
      { label: 'Bills of Materials (BOMs)', href: '/manufacturing/boms' },
      { label: 'Job Cards', href: '/manufacturing/job-cards' },
      { label: 'Material Issue and Return', href: '/manufacturing/materials' },
      { label: 'Production Output', href: '/manufacturing/outputs' },
      { label: 'Wastage Management', href: '/manufacturing/wastage' },
      { label: 'Production Costing', href: '/manufacturing/costing' },
    ],
  },

  // 9. Karigar / Artisan
  {
    id: 'karigar',
    order: 9,
    label: 'Karigar / Artisan',
    href: '/karigars',
    icon: Hammer,
    subItems: [
      { label: 'Karigar Directory', href: '/karigars' },
      { label: 'Issued Metal & Stone Ledger', href: '/karigars?tab=ledger' },
      { label: 'Artisan Settlement', href: '/karigars?tab=settlements' },
      { label: 'Loss & Wastage Limits', href: '/karigars?tab=wastage' },
      { label: 'Repair Work', href: '/karigars?tab=repairs' },
    ],
  },

  // 10. Design & CAD
  {
    id: 'design',
    order: 10,
    label: 'Design & CAD',
    href: '/designs',
    icon: Palette,
    subItems: [
      { label: 'Design Catalog', href: '/designs' },
      { label: 'CAD Models', href: '/designs/cad' },
      { label: 'Seasonal Collections', href: '/designs/collections' },
    ],
  },

  // 11. Repair & Service
  {
    id: 'repairs',
    order: 11,
    label: 'Repair & Service',
    href: '/repairs',
    icon: Wrench,
    subItems: [
      { label: 'Repair Orders', href: '/repairs' },
      { label: 'Estimation & Quote', href: '/repairs?tab=estimate' },
      { label: 'Customer Delivery', href: '/repairs?tab=delivery' },
    ],
  },

  // 12. Purchase
  {
    id: 'purchases',
    order: 12,
    label: 'Purchase & Procurement',
    href: '/purchases',
    icon: ShoppingCart,
    subItems: [
      { label: 'Purchase Invoices', href: '/purchases' },
      { label: 'Purchase Orders', href: '/purchases?tab=orders' },
      { label: 'Goods Receipts (GRN)', href: '/purchases?tab=grn' },
      { label: 'Supplier Payments', href: '/purchases?tab=payments' },
      { label: 'Purchase Returns', href: '/purchases?tab=returns' },
    ],
  },

  // 13. Suppliers
  {
    id: 'suppliers',
    order: 13,
    label: 'Suppliers & Vendors',
    href: '/suppliers',
    icon: Store,
    subItems: [
      { label: 'Supplier Directory', href: '/suppliers' },
      { label: 'Supplier Ledger', href: '/suppliers?tab=ledger' },
      { label: 'Vendor Rate Contracts', href: '/suppliers?tab=contracts' },
    ],
  },

  // 14. Stores & Warehouses
  {
    id: 'warehouses',
    order: 14,
    label: 'Stores & Warehouses',
    href: '/warehouses',
    icon: Warehouse,
    subItems: [
      { label: 'Warehouse Master', href: '/warehouses' },
    ],
  },

  // 15. Accounts & Finance
  {
    id: 'accounting',
    order: 15,
    label: 'Accounts & Finance',
    href: '/accounting',
    icon: Calculator,
    subItems: [
      { label: 'Chart of Accounts', href: '/accounting' },
      { label: 'General Ledger', href: '/accounting/ledger' },
      { label: 'Payment Entries', href: '/accounting/payments' },
      { label: 'Receipt Entries', href: '/accounting/receipts' },
      { label: 'Journal Entries', href: '/accounting/journal' },
      { label: 'GST Returns (GSTR 1/3B)', href: '/accounting/gst' },
      { label: 'Financial Reports', href: '/accounting/reports' },
    ],
  },

  // 16. Billing & POS
  {
    id: 'pos',
    order: 16,
    label: 'Billing & POS',
    href: '/pos',
    icon: Receipt,
  },

  // 17. Marketing
  {
    id: 'marketing',
    order: 17,
    label: 'Marketing',
    href: '/marketing',
    icon: Megaphone,
    subItems: [
      { label: 'WhatsApp & SMS Alerts', href: '/marketing' },
      { label: 'Automated Customer Journey Triggers', href: '/marketing?tab=triggers' },
      { label: 'Message Templates Library', href: '/marketing?tab=templates' },
    ],
  },

  // 18. Logistics & Delivery
  {
    id: 'logistics',
    order: 18,
    label: 'Logistics & Delivery',
    href: '/logistics',
    icon: Truck,
    subItems: [
      { label: 'Delivery Notes', href: '/logistics' },
      { label: 'Transit Dispatches', href: '/logistics?tab=dispatches' },
      { label: 'Insurance & Valuables Cargo', href: '/logistics?tab=cargo' },
    ],
  },

  // 19. Quality Control
  {
    id: 'qc',
    order: 19,
    label: 'Quality Control',
    href: '/qc',
    icon: CheckCircle,
    subItems: [
      { label: 'Hallmarking / HUID Logs', href: '/qc' },
      { label: 'Purity Assay Testing', href: '/qc?tab=assay' },
      { label: 'Weight Calibration Checks', href: '/qc?tab=calibration' },
    ],
  },

  // 20. Reports & Analytics
  {
    id: 'reports',
    order: 20,
    label: 'Reports & Analytics',
    href: '/reports',
    icon: BarChart3,
    subItems: [
      { label: 'Stock & Metal Position', href: '/reports?tab=stock' },
    ],
  },

  // 21. Branch Management
  {
    id: 'branches',
    order: 21,
    label: 'Branch Management',
    href: '/branches',
    icon: Building2,
  },

  // 22. Notifications
  {
    id: 'notifications',
    order: 22,
    label: 'Notifications',
    href: '/notifications',
    icon: Bell,
    subItems: [
      { label: 'Alert Center', href: '/notifications' },
      { label: 'System Announcements', href: '/notifications?tab=system' },
      { label: 'Channels & Preferences', href: '/notifications?tab=preferences' },
    ],
  },

  // 23. Administration
  {
    id: 'administration',
    order: 23,
    label: 'Administration',
    href: '/admin',
    icon: Shield,
    subItems: [
      { label: 'Approvals Workflow', href: '/approvals' },
      { label: 'Audit Trail', href: '/audit' },
      { label: 'Branch Admin & Manager Onboarding', href: '/onboarding/review' },
      { label: 'Security & Access Logs', href: '/audit?tab=security' },
    ],
  },

  // 24. Settings
  {
    id: 'settings',
    order: 24,
    label: 'Settings',
    href: '/settings',
    icon: Settings,
    subItems: [
      { label: 'Organization Profile', href: '/settings?tab=organization' },
      { label: 'Roles & Permissions', href: '/settings?tab=roles' },
      { label: 'Metals Master', href: '/settings?tab=metals' },
      { label: 'Purities Master', href: '/settings?tab=purities' },
      { label: 'Categories', href: '/settings?tab=categories' },
      { label: 'HSN Codes', href: '/settings?tab=hsn' },
      { label: 'Tax & GST Rates', href: '/settings?tab=tax' },
      { label: 'Pricing Rules', href: '/settings?tab=pricing-rules' },
      { label: 'Approval Rules', href: '/settings?tab=approval-rules' },
      { label: 'Document Numbering', href: '/settings?tab=numbering' },
    ],
  },

  // 25. Developer / System
  {
    id: 'developer',
    order: 25,
    label: 'Developer / System',
    href: '/developer',
    icon: Terminal,
    subItems: [
      { label: 'API Keys & Secrets', href: '/developer?tab=keys' },
      { label: 'Webhooks & Events', href: '/developer?tab=webhooks' },
      { label: 'System Health & DB', href: '/developer?tab=health' },
      { label: 'Environment Config', href: '/developer?tab=env' },
    ],
  },
]

// ─── Helpers ──────────────────────────────────────────────────────────────────

/**
 * Mobile navigation follows the exact canonical sequence
 */
export const CANONICAL_MOBILE_NAV_ITEMS = CANONICAL_NAV_ITEMS.map((item) => ({
  ...item,
  subItems: item.subItems ? [...item.subItems] : undefined,
}))

/**
 * Default favorites ordering strictly adheres to canonical sequence
 */
export const CANONICAL_FAVORITES_ORDER = [
  '/',             // 1. Dashboard
  '/hr',           // 2. Human Resources
  '/customers',    // 3. CRM & Customers
  '/sales',        // 4. Sales
  '/inventory',    // 5. Inventory
  '/metals',       // 6. Gold & Precious Metals
  '/stones',       // 7. Diamond & Gemstones
  '/manufacturing',// 8. Manufacturing
  '/pos',          // 16. Billing & POS
  '/reports',      // 20. Reports & Analytics
]

/**
 * Quick search / shortcut items following canonical order
 */
export const CANONICAL_QUICK_ACTIONS = [
  { label: 'Dashboard', href: '/', order: 1 },
  { label: 'Human Resources', href: '/hr', order: 2 },
  { label: 'Employees Directory', href: '/hr/employees', order: 2.1 },
  { label: 'HR Attendance', href: '/hr/attendance', order: 2.2 },
  { label: 'Leave Management', href: '/hr/leave', order: 2.3 },
  { label: 'Payroll Processing', href: '/hr/payroll', order: 2.4 },
  { label: 'CRM & Customers', href: '/customers', order: 3 },
  { label: 'Sales Invoices', href: '/sales', order: 4 },
  { label: 'Inventory Stock', href: '/inventory', order: 5 },
  { label: 'Gold & Metals', href: '/metals', order: 6 },
  { label: 'Diamond & Gemstones', href: '/stones', order: 7 },
  { label: 'Manufacturing Dashboard', href: '/manufacturing/dashboard', order: 8 },
  { label: 'New Sale (POS)', href: '/pos', order: 16 },
]

/**
 * Breadcrumb generator based on canonical navigation
 */
export function getCanonicalBreadcrumbs(pathname: string): { label: string; href: string }[] {
  const crumbs: { label: string; href: string }[] = [{ label: 'Dashboard', href: '/' }]
  if (pathname === '/') return crumbs

  if (pathname.startsWith('/inventory')) {
    crumbs.push({ label: 'Inventory', href: '/inventory' })
    const subLabels: Record<string, string> = {
      '/inventory': 'Inventory Hub',
      '/inventory/overview': 'Hub Overview',
      '/inventory/stock': 'Current Stock',
      '/inventory/locations': 'Vault Bins & Storage Locations',
      '/inventory/transfers': 'Stock Transfers',
      '/inventory/adjustments': 'Adjustments',
      '/inventory/count': 'Stock Count & Audit',
      '/inventory/reconciliation': 'Reconciliation',
    }
    if (subLabels[pathname]) {
      crumbs.push({ label: subLabels[pathname], href: pathname })
    }
    return crumbs
  }

  if (pathname.startsWith('/designs') || pathname === '/cad-models' || pathname === '/seasonal-collections') {
    crumbs.push({ label: 'Design & CAD', href: '/designs' })
    if (pathname === '/designs/cad' || pathname === '/cad-models') {
      crumbs.push({ label: 'CAD Models', href: '/designs/cad' })
    } else if (pathname === '/designs/collections' || pathname === '/seasonal-collections') {
      crumbs.push({ label: 'Seasonal Collections', href: '/designs/collections' })
    } else {
      crumbs.push({ label: 'Design Catalog', href: '/designs' })
      if (pathname !== '/designs') {
        const id = pathname.replace('/designs/', '')
        crumbs.push({ label: `Design #${id}`, href: pathname })
      }
    }
    return crumbs
  }

  // Accounting alias routes so direct links resolve to canonical sub-items
  const accountingAliasLabels: Record<string, { label: string; href: string }> = {
    '/accounting/chart': { label: 'Chart of Accounts', href: '/accounting' },
    '/accounting/journal-entries': { label: 'Journal Entries', href: '/accounting/journal' },
    '/accounting/financial-reports': { label: 'Financial Reports', href: '/accounting/reports' },
  }
  if (accountingAliasLabels[pathname]) {
    crumbs.push({ label: 'Accounts & Finance', href: '/accounting' })
    crumbs.push(accountingAliasLabels[pathname])
    return crumbs
  }

  // Check top-level items
  for (const item of CANONICAL_NAV_ITEMS) {
    if (item.href === pathname) {
      crumbs.push({ label: item.label, href: item.href })
      return crumbs
    }
    if (item.subItems) {
      const exactSub = item.subItems.find((sub) => sub.href.split('?')[0] === pathname)
      if (exactSub) {
        crumbs.push({ label: item.label, href: item.href })
        crumbs.push({ label: exactSub.label, href: exactSub.href })
        return crumbs
      }
      for (const sub of item.subItems) {
        const subBase = sub.href.split('?')[0]
        if (subBase !== item.href && subBase !== '/' && pathname.startsWith(subBase + '/')) {
          crumbs.push({ label: item.label, href: item.href })
          crumbs.push({ label: sub.label, href: sub.href })
          return crumbs
        }
      }
    }
    if (item.href !== '/' && pathname.startsWith(item.href)) {
      crumbs.push({ label: item.label, href: item.href })
      return crumbs
    }
  }

  // Fallback for special routes
  const segments = pathname.split('/').filter(Boolean)
  let currentPath = ''
  for (const seg of segments) {
    currentPath += `/${seg}`
    const label = seg.charAt(0).toUpperCase() + seg.slice(1).replace(/-/g, ' ')
    crumbs.push({ label, href: currentPath })
  }

  return crumbs
}
