import { apiClient } from './apiClient'

// ─── Organization ─────────────────────────────────────────────────────────────
export interface Organization {
  id: string
  name: string
  legalName?: string
  gstin?: string
  pan?: string
  registrationNumber?: string
  addressLine1?: string
  addressLine2?: string
  address?: string
  city?: string
  state?: string
  pincode?: string
  country?: string
  phone?: string
  email?: string
  website?: string
  logoUrl?: string
  timezone?: string
  financialYearStart?: string
  currency?: string
  status?: string
}

export const MOCK_ORGANIZATION: Organization = {
  id: 'org-1',
  name: 'JewelOS Jewellery ERP',
  legalName: 'JewelOS Jewellery ERP Pvt Ltd',
  gstin: '27AAACB1234M1Z5',
  pan: 'AAACB1234M',
  registrationNumber: 'U36911MH2025PTC123456',
  addressLine1: '123, Zaveri Bazaar',
  addressLine2: 'Near Crawford Market, Kalbadevi',
  address: '123, Zaveri Bazaar, Near Crawford Market, Kalbadevi',
  city: 'Mumbai',
  state: 'Maharashtra',
  pincode: '400003',
  country: 'India',
  phone: '+91 22 2345 6789',
  email: 'info@jewelos.com',
  website: 'https://jewelos.com',
  logoUrl: '',
  timezone: 'Asia/Kolkata',
  financialYearStart: '2026-04-01',
  currency: 'INR',
}

// ─── Branches ─────────────────────────────────────────────────────────────────
export interface Branch {
  id: string
  name: string
  code: string
  address: string
  city: string
  state: string
  phone: string
  email: string
  manager: string
  isActive: boolean
  createdAt: string
}

export const MOCK_BRANCHES: Branch[] = [
  { id: 'br-1', name: 'Main Showroom', code: 'MS', address: '123 Zaveri Bazaar', city: 'Mumbai', state: 'Maharashtra', phone: '+91 22 2345 6789', email: 'main@shreejewellers.com', manager: 'Rajesh Kumar', isActive: true, createdAt: '2025-01-01' },
  { id: 'br-2', name: 'Bandra Branch', code: 'BB', address: '45 Hill Road, Bandra West', city: 'Mumbai', state: 'Maharashtra', phone: '+91 22 2648 1234', email: 'bandra@shreejewellers.com', manager: 'Priya Sharma', isActive: true, createdAt: '2025-03-15' },
  { id: 'br-3', name: 'Andheri Branch', code: 'AB', address: '78 Link Road, Andheri West', city: 'Mumbai', state: 'Maharashtra', phone: '+91 22 2678 5678', email: 'andheri@shreejewellers.com', manager: 'Anil Deshmukh', isActive: true, createdAt: '2025-06-20' },
  { id: 'br-4', name: 'Goregaon Store', code: 'GS', address: '12 SV Road, Goregaon West', city: 'Mumbai', state: 'Maharashtra', phone: '+91 22 2876 4321', email: 'goregaon@shreejewellers.com', manager: 'Sunita Patil', isActive: true, createdAt: '2025-09-10' },
  { id: 'br-5', name: 'Pune Branch', code: 'PB', address: '56 FC Road, Shivaji Nagar', city: 'Pune', state: 'Maharashtra', phone: '+91 20 2567 8901', email: 'pune@shreejewellers.com', manager: 'Vikram Joshi', isActive: false, createdAt: '2026-01-05' },
]

// ─── Users ────────────────────────────────────────────────────────────────────
export interface User {
  id: string
  name: string
  email: string
  phone: string
  role: string
  branch: string
  isActive: boolean
  lastLogin: string
  createdAt: string
}

export const MOCK_USERS: User[] = [
  { id: 'u-1', name: 'Rajesh Kumar', email: 'rajesh@shreejewellers.com', phone: '+91 98765 43210', role: 'Owner', branch: 'Main Showroom', isActive: true, lastLogin: '2026-08-18T09:15:00', createdAt: '2025-01-01' },
  { id: 'u-2', name: 'Priya Sharma', email: 'priya@shreejewellers.com', phone: '+91 98765 43211', role: 'Manager', branch: 'Bandra Branch', isActive: true, lastLogin: '2026-08-18T10:30:00', createdAt: '2025-03-15' },
  { id: 'u-3', name: 'Anil Deshmukh', email: 'anil@shreejewellers.com', phone: '+91 98765 43212', role: 'Manager', branch: 'Andheri Branch', isActive: true, lastLogin: '2026-08-17T14:20:00', createdAt: '2025-06-20' },
  { id: 'u-4', name: 'Sunita Patil', email: 'sunita@shreejewellers.com', phone: '+91 98765 43213', role: 'Manager', branch: 'Goregaon Store', isActive: true, lastLogin: '2026-08-18T08:45:00', createdAt: '2025-09-10' },
  { id: 'u-5', name: 'Amit Verma', email: 'amit@shreejewellers.com', phone: '+91 98765 43214', role: 'Sales Executive', branch: 'Main Showroom', isActive: true, lastLogin: '2026-08-18T11:00:00', createdAt: '2025-04-01' },
  { id: 'u-6', name: 'Neha Gupta', email: 'neha@shreejewellers.com', phone: '+91 98765 43215', role: 'Sales Executive', branch: 'Bandra Branch', isActive: true, lastLogin: '2026-08-16T16:30:00', createdAt: '2025-05-10' },
  { id: 'u-7', name: 'Vikram Joshi', email: 'vikram@shreejewellers.com', phone: '+91 98765 43216', role: 'Manager', branch: 'Pune Branch', isActive: false, lastLogin: '2026-07-01T09:00:00', createdAt: '2026-01-05' },
  { id: 'u-8', name: 'Deepak Nair', email: 'deepak@shreejewellers.com', phone: '+91 98765 43217', role: 'Accountant', branch: 'Main Showroom', isActive: true, lastLogin: '2026-08-18T09:00:00', createdAt: '2025-07-20' },
]

// ─── Roles ────────────────────────────────────────────────────────────────────
export interface Role {
  id: string
  name: string
  description: string
  userCount: number
  isSystem: boolean
  permissions: string[]
}

export const MOCK_ROLES: Role[] = [
  { id: 'r-1', name: 'Owner', description: 'Full system access with all permissions', userCount: 1, isSystem: true, permissions: ['dashboard.view', 'pos.manage', 'sales.view', 'sales.manage', 'purchases.view', 'purchases.manage', 'inventory.view', 'inventory.manage', 'customers.view', 'customers.manage', 'orders.view', 'orders.manage', 'repairs.view', 'repairs.manage', 'manufacturing.view', 'manufacturing.manage', 'karigars.view', 'karigars.manage', 'accounting.view', 'accounting.manage', 'reports.view', 'settings.manage', 'users.manage', 'roles.manage'] },
  { id: 'r-2', name: 'Manager', description: 'Manage operations, approvals, and day-to-day activities', userCount: 3, isSystem: true, permissions: ['dashboard.view', 'pos.manage', 'sales.view', 'sales.manage', 'purchases.view', 'purchases.manage', 'inventory.view', 'inventory.manage', 'customers.view', 'customers.manage', 'orders.view', 'orders.manage', 'repairs.view', 'repairs.manage', 'manufacturing.view', 'manufacturing.manage', 'karigars.view', 'karigars.manage', 'accounting.view', 'reports.view'] },
  { id: 'r-3', name: 'Sales Executive', description: 'POS, customer management, and order creation', userCount: 2, isSystem: false, permissions: ['dashboard.view', 'pos.manage', 'sales.view', 'customers.view', 'customers.manage', 'orders.view', 'orders.manage', 'inventory.view'] },
  { id: 'r-4', name: 'Accountant', description: 'Accounting, GST, and financial reports access', userCount: 1, isSystem: false, permissions: ['dashboard.view', 'accounting.view', 'accounting.manage', 'reports.view', 'sales.view', 'purchases.view', 'inventory.view'] },
  { id: 'r-5', name: 'Karigar Supervisor', description: 'Manufacturing and karigar management', userCount: 0, isSystem: false, permissions: ['dashboard.view', 'manufacturing.view', 'manufacturing.manage', 'karigars.view', 'karigars.manage', 'inventory.view'] },
]

// ─── Permissions ──────────────────────────────────────────────────────────────
export interface Permission {
  id: string
  module: string
  actions: string[]
}

export const ALL_PERMISSIONS: Permission[] = [
  { id: 'p-dashboard', module: 'Dashboard', actions: ['view'] },
  { id: 'p-pos', module: 'POS', actions: ['view', 'manage'] },
  { id: 'p-sales', module: 'Sales', actions: ['view', 'manage', 'delete'] },
  { id: 'p-purchases', module: 'Purchases', actions: ['view', 'manage', 'delete'] },
  { id: 'p-inventory', module: 'Inventory', actions: ['view', 'manage'] },
  { id: 'p-customers', module: 'Customers', actions: ['view', 'manage', 'delete'] },
  { id: 'p-orders', module: 'Orders', actions: ['view', 'manage', 'delete'] },
  { id: 'p-repairs', module: 'Repairs', actions: ['view', 'manage'] },
  { id: 'p-manufacturing', module: 'Manufacturing', actions: ['view', 'manage'] },
  { id: 'p-karigars', module: 'Karigars', actions: ['view', 'manage'] },
  { id: 'p-accounting', module: 'Accounting', actions: ['view', 'manage'] },
  { id: 'p-reports', module: 'Reports', actions: ['view', 'export'] },
  { id: 'p-settings', module: 'Settings', actions: ['view', 'manage'] },
  { id: 'p-users', module: 'Users', actions: ['view', 'manage'] },
  { id: 'p-roles', module: 'Roles', actions: ['view', 'manage'] },
]

// ─── Metals ───────────────────────────────────────────────────────────────────
export interface Metal {
  id: string
  name: string
  symbol: string
  density: number
  defaultPurity: string
  isActive: boolean
}

export const MOCK_METALS: Metal[] = [
  { id: 'm-1', name: 'Gold', symbol: 'Au', density: 19.32, defaultPurity: '22K', isActive: true },
  { id: 'm-2', name: 'Silver', symbol: 'Ag', density: 10.49, defaultPurity: '925', isActive: true },
  { id: 'm-3', name: 'Platinum', symbol: 'Pt', density: 21.45, defaultPurity: '950', isActive: true },
  { id: 'm-4', name: 'Palladium', symbol: 'Pd', density: 12.02, defaultPurity: '950', isActive: false },
]

// ─── Purities ─────────────────────────────────────────────────────────────────
export interface Purity {
  id: string
  name: string
  metal: string
  percentage: number
  hallmark: string
  isActive: boolean
}

export const MOCK_PURITIES: Purity[] = [
  { id: 'pu-1', name: '24K', metal: 'Gold', percentage: 99.9, hallmark: '999', isActive: true },
  { id: 'pu-2', name: '22K', metal: 'Gold', percentage: 91.67, hallmark: '916', isActive: true },
  { id: 'pu-3', name: '20K', metal: 'Gold', percentage: 83.33, hallmark: '833', isActive: true },
  { id: 'pu-4', name: '18K', metal: 'Gold', percentage: 75.0, hallmark: '750', isActive: true },
  { id: 'pu-5', name: '14K', metal: 'Gold', percentage: 58.33, hallmark: '585', isActive: true },
  { id: 'pu-6', name: '925 Silver', metal: 'Silver', percentage: 92.5, hallmark: '925', isActive: true },
  { id: 'pu-7', name: '800 Silver', metal: 'Silver', percentage: 80.0, hallmark: '800', isActive: false },
  { id: 'pu-8', name: '950 Platinum', metal: 'Platinum', percentage: 95.0, hallmark: '950', isActive: true },
]

// ─── Categories ───────────────────────────────────────────────────────────────
export interface Category {
  id: string
  name: string
  parent: string | null
  description: string
  isActive: boolean
  itemCount: number
}

export const MOCK_CATEGORIES: Category[] = [
  { id: 'c-1', name: 'Rings', parent: null, description: 'All types of finger rings', isActive: true, itemCount: 45 },
  { id: 'c-2', name: 'Necklaces', parent: null, description: 'Necklace sets and chains', isActive: true, itemCount: 32 },
  { id: 'c-3', name: 'Bangles', parent: null, description: 'Bangles and bracelets', isActive: true, itemCount: 28 },
  { id: 'c-4', name: 'Earrings', parent: null, description: 'All earring styles', isActive: true, itemCount: 38 },
  { id: 'c-5', name: 'Chains', parent: null, description: 'Gold and platinum chains', isActive: true, itemCount: 22 },
  { id: 'c-6', name: 'Solitaire Rings', parent: 'Rings', description: 'Diamond solitaire engagement rings', isActive: true, itemCount: 12 },
  { id: 'c-7', name: 'Gold Bands', parent: 'Rings', description: 'Plain gold wedding bands', isActive: true, itemCount: 8 },
  { id: 'c-8', name: 'Temple Jewellery', parent: 'Necklaces', description: 'South Indian temple necklaces', isActive: true, itemCount: 6 },
  { id: 'c-9', name: 'Chokers', parent: 'Necklaces', description: 'Short choker-style necklaces', isActive: true, itemCount: 10 },
  { id: 'c-10', name: 'Jhumkas', parent: 'Earrings', description: 'Traditional jhumka earrings', isActive: true, itemCount: 15 },
]

// ─── HSN Codes ────────────────────────────────────────────────────────────────
export interface HSNCodes {
  id: string
  code: string
  description: string
  gstRate: number
  cessRate: number
  isActive: boolean
}

export const MOCK_HSN: HSNCodes[] = [
  { id: 'h-1', code: '7113', description: 'Articles of jewellery and parts thereof, of precious metal', gstRate: 3, cessRate: 0.25, isActive: true },
  { id: 'h-2', code: '711311', description: 'Of silver, whether or not plated or clad with other precious metal', gstRate: 3, cessRate: 0.25, isActive: true },
  { id: 'h-3', code: '711319', description: 'Of other precious metal, whether or not plated or clad', gstRate: 3, cessRate: 0.25, isActive: true },
  { id: 'h-4', code: '711320', description: 'Of base metal clad with precious metal', gstRate: 3, cessRate: 0.25, isActive: true },
  { id: 'h-5', code: '7102', description: 'Diamonds', gstRate: 0.25, cessRate: 0, isActive: true },
  { id: 'h-6', code: '7103', description: 'Precious stones (other than diamonds)', gstRate: 0.25, cessRate: 0, isActive: true },
  { id: 'h-7', code: '7104', description: 'Synthetic or reconstructed precious stones', gstRate: 3, cessRate: 0, isActive: false },
  { id: 'h-8', code: '9971', description: 'Other support services to financial intermediation', gstRate: 18, cessRate: 0, isActive: false },
]

// ─── Gold Rates ───────────────────────────────────────────────────────────────
export interface GoldRate {
  id: string
  karat: string
  ratePerGram: number
  effectiveDate: string
  source: string
  updatedBy: string
}

export const MOCK_GOLD_RATES_SETTINGS: GoldRate[] = [
  { id: 'gr-1', karat: '24K', ratePerGram: 7280, effectiveDate: '2026-08-18', source: 'MCX', updatedBy: 'Rajesh Kumar' },
  { id: 'gr-2', karat: '22K', ratePerGram: 6673, effectiveDate: '2026-08-18', source: 'MCX', updatedBy: 'Rajesh Kumar' },
  { id: 'gr-3', karat: '20K', ratePerGram: 6067, effectiveDate: '2026-08-18', source: 'MCX', updatedBy: 'Rajesh Kumar' },
  { id: 'gr-4', karat: '18K', ratePerGram: 5460, effectiveDate: '2026-08-18', source: 'MCX', updatedBy: 'Rajesh Kumar' },
  { id: 'gr-5', karat: '14K', ratePerGram: 4247, effectiveDate: '2026-08-18', source: 'MCX', updatedBy: 'Rajesh Kumar' },
  { id: 'gr-6', karat: 'Silver 925', ratePerGram: 89, effectiveDate: '2026-08-18', source: 'MCX', updatedBy: 'Rajesh Kumar' },
]

// ─── Tax ──────────────────────────────────────────────────────────────────────
export interface TaxSlab {
  id: string
  name: string
  cgst: number
  sgst: number
  igst: number
  cess: number
  effectiveFrom: string
  isActive: boolean
}

export const MOCK_TAX_SLABS: TaxSlab[] = [
  { id: 't-1', name: 'Gold Jewellery', cgst: 1.5, sgst: 1.5, igst: 3, cess: 0.25, effectiveFrom: '2017-07-01', isActive: true },
  { id: 't-2', name: 'Silver Jewellery', cgst: 1.5, sgst: 1.5, igst: 3, cess: 0, effectiveFrom: '2017-07-01', isActive: true },
  { id: 't-3', name: 'Platinum Jewellery', cgst: 1.5, sgst: 1.5, igst: 3, cess: 0, effectiveFrom: '2017-07-01', isActive: true },
  { id: 't-4', name: 'Diamond (Loose)', cgst: 0.125, sgst: 0.125, igst: 0.25, cess: 0, effectiveFrom: '2017-07-01', isActive: true },
  { id: 't-5', name: 'Making Charges', cgst: 9, sgst: 9, igst: 18, cess: 0, effectiveFrom: '2017-07-01', isActive: true },
  { id: 't-6', name: 'Repair Services', cgst: 9, sgst: 9, igst: 18, cess: 0, effectiveFrom: '2017-07-01', isActive: true },
]

// ─── Pricing Rules ────────────────────────────────────────────────────────────
export interface PricingRule {
  id: string
  name: string
  formula: string
  baseField: string
  markupPercent: number
  makingCharge: number
  applicableCategories: string[]
  isActive: boolean
}

export const MOCK_PRICING_RULES: PricingRule[] = [
  { id: 'pr-1', name: 'Gold Jewellery Standard', formula: '(Fine Weight × Gold Rate) + Making Charge', baseField: 'Fine Weight', markupPercent: 0, makingCharge: 350, applicableCategories: ['Rings', 'Necklaces', 'Bangles', 'Earrings', 'Chains'], isActive: true },
  { id: 'pr-2', name: 'Diamond Jewellery Premium', formula: '(Gold Cost + Diamond Cost) × 1.15 + Making', baseField: 'Total Cost', markupPercent: 15, makingCharge: 500, applicableCategories: ['Rings', 'Necklaces', 'Earrings'], isActive: true },
  { id: 'pr-3', name: 'Plain Gold (Low Making)', formula: 'Fine Weight × Gold Rate + Making', baseField: 'Fine Weight', markupPercent: 0, makingCharge: 150, applicableCategories: ['Gold Bands', 'Chains'], isActive: true },
  { id: 'pr-4', name: 'Antique/Temple (Premium Making)', formula: 'Fine Weight × Gold Rate + Making', baseField: 'Fine Weight', markupPercent: 0, makingCharge: 800, applicableCategories: ['Temple Jewellery'], isActive: true },
  { id: 'pr-5', name: 'Silver Articles', formula: 'Gross Weight × Silver Rate × 1.10', baseField: 'Gross Weight', markupPercent: 10, makingCharge: 0, applicableCategories: ['All'], isActive: false },
]

// ─── Approval Rules ───────────────────────────────────────────────────────────
export interface ApprovalRule {
  id: string
  name: string
  module: string
  condition: string
  threshold: number | null
  approvers: string[]
  isActive: boolean
}

export const MOCK_APPROVAL_RULES: ApprovalRule[] = [
  { id: 'ar-1', name: 'High-Value Sale Approval', module: 'POS', condition: 'Invoice total exceeds threshold', threshold: 500000, approvers: ['Manager', 'Owner'], isActive: true },
  { id: 'ar-2', name: 'Discount Approval', module: 'POS', condition: 'Discount percentage exceeds threshold', threshold: 10, approvers: ['Manager'], isActive: true },
  { id: 'ar-3', name: 'Return/Refund Approval', module: 'Sales', condition: 'Any return or refund request', threshold: null, approvers: ['Manager', 'Owner'], isActive: true },
  { id: 'ar-4', name: 'Purchase Approval', module: 'Purchases', condition: 'Purchase order exceeds threshold', threshold: 1000000, approvers: ['Owner'], isActive: true },
  { id: 'ar-5', name: 'Tag Price Override', module: 'Inventory', condition: 'Selling price override exceeds threshold', threshold: 50000, approvers: ['Manager'], isActive: true },
  { id: 'ar-6', name: 'Wastage Tolerance', module: 'Manufacturing', condition: 'Wastage exceeds expected by threshold', threshold: 2, approvers: ['Manager'], isActive: true },
  { id: 'ar-7', name: 'Credit Limit Breach', module: 'Accounting', condition: 'Customer credit limit exceeded', threshold: 0, approvers: ['Manager', 'Owner'], isActive: true },
]

// ─── Numbering ────────────────────────────────────────────────────────────────
export interface NumberingSequence {
  id: string
  name: string
  prefix: string
  suffix: string
  nextNumber: number
  padLength: number
  resetPeriod: 'never' | 'yearly' | 'monthly'
  branchSpecific: boolean
}

export const MOCK_NUMBERING: NumberingSequence[] = [
  { id: 'n-1', name: 'Invoice', prefix: 'INV', suffix: '', nextNumber: 1049, padLength: 4, resetPeriod: 'yearly', branchSpecific: true },
  { id: 'n-2', name: 'Tag', prefix: 'TAG', suffix: '', nextNumber: 5211, padLength: 4, resetPeriod: 'never', branchSpecific: false },
  { id: 'n-3', name: 'Order', prefix: 'ORD', suffix: '', nextNumber: 387, padLength: 4, resetPeriod: 'yearly', branchSpecific: true },
  { id: 'n-4', name: 'Repair', prefix: 'RPR', suffix: '', nextNumber: 92, padLength: 3, resetPeriod: 'yearly', branchSpecific: true },
  { id: 'n-5', name: 'Purchase', prefix: 'PUR', suffix: '', nextNumber: 215, padLength: 4, resetPeriod: 'yearly', branchSpecific: true },
  { id: 'n-6', name: 'Customer', prefix: 'CUS', suffix: '', nextNumber: 1842, padLength: 5, resetPeriod: 'never', branchSpecific: false },
  { id: 'n-7', name: 'Receipt', prefix: 'RCT', suffix: '', nextNumber: 567, padLength: 4, resetPeriod: 'yearly', branchSpecific: true },
  { id: 'n-8', name: 'Payment', prefix: 'PAY', suffix: '', nextNumber: 423, padLength: 4, resetPeriod: 'yearly', branchSpecific: true },
]

export interface GstTaxRate {
  id: string
  name: string
  ratePercent: number
  hsnCode?: string
  isDefault: boolean
}

export const settingsApi = {
  getOrganization: async (): Promise<Organization> => {
    try {
      const res = await apiClient.get<{ success: boolean; data: Organization }>('/settings/organization')
      return res.data || (res as unknown as Organization)
    } catch {
      return MOCK_ORGANIZATION
    }
  },
  updateOrganization: async (data: Partial<Organization>): Promise<Organization> => {
    const res = await apiClient.put<{ success: boolean; data: Organization }>('/settings/organization', data)
    return res.data || (res as unknown as Organization)
  },
  getTaxRates: async (): Promise<GstTaxRate[]> => {
    try {
      const res = await apiClient.get<{ success: boolean; data: GstTaxRate[] }>('/settings/tax-rates')
      return res.data || (res as unknown as GstTaxRate[])
    } catch {
      return [
        { id: 'GST-0', name: '0% (Exempt)', ratePercent: 0, isDefault: false },
        { id: 'GST-0.25', name: '0.25% (Diamonds)', ratePercent: 0.25, isDefault: false },
        { id: 'GST-3', name: '3% (Gold & Jewellery)', ratePercent: 3, isDefault: true },
        { id: 'GST-5', name: '5% (Making / Gemstones)', ratePercent: 5, isDefault: false },
        { id: 'GST-12', name: '12%', ratePercent: 12, isDefault: false },
        { id: 'GST-18', name: '18% (General Services)', ratePercent: 18, isDefault: false },
      ]
    }
  },
  updateTaxRates: async (taxRates: GstTaxRate[]): Promise<GstTaxRate[]> => {
    const res = await apiClient.put<{ success: boolean; data: GstTaxRate[] }>('/settings/tax-rates', { taxRates })
    return res.data || (res as unknown as GstTaxRate[])
  },
  getApprovalPolicy: async (): Promise<{ companyId: string; allowSelfApproval: boolean; enforceMakerChecker: boolean }> => {
    try {
      const res = await apiClient.get<{
        success: boolean
        data: { companyId: string; allowSelfApproval: boolean; enforceMakerChecker: boolean }
      }>('/settings/approval-policy')
      return res.data
    } catch {
      return { companyId: '', allowSelfApproval: false, enforceMakerChecker: true }
    }
  },
  updateApprovalPolicy: async (allowSelfApproval: boolean): Promise<{
    companyId: string
    allowSelfApproval: boolean
    enforceMakerChecker: boolean
  }> => {
    const res = await apiClient.put<{
      success: boolean
      data: { companyId: string; allowSelfApproval: boolean; enforceMakerChecker: boolean }
    }>('/settings/approval-policy', { allowSelfApproval })
    return res.data
  },
}
