/**
 * Repair API — /api/v1/repairs
 */

import { BASE_URL } from './apiClient'

function authHeaders(): Record<string, string> {
  const token = sessionStorage.getItem('jwl_access_token')
  return token ? { Authorization: `Bearer ${token}` } : {}
}

// ─── Types ────────────────────────────────────────────────────────────────────

export type RepairStatus =
  | 'RECEIVED'
  | 'INSPECTION'
  | 'ESTIMATE'
  | 'APPROVED'
  | 'ASSIGNED'
  | 'IN_REPAIR'
  | 'QC'
  | 'READY'
  | 'DELIVERED'

export type QuoteStatus = 'PENDING' | 'SENT' | 'APPROVED' | 'REJECTED'

export interface ArtisanSummary {
  id: string
  name: string
  code: string
  artisanType: 'CONTRACT_WORKER' | 'EXTERNAL_ARTISAN' | 'PERMANENT_EMPLOYEE' | string
  phone?: string
  workshopName?: string | null
  specialization?: string | null
  status?: string
  branchId?: string | null
}

export interface RepairItem {
  id: string
  repairNo: string
  customer: string
  customerId: string
  phone?: string
  item: string
  category: string
  metal: string
  purity: string
  weight: number
  problem: string
  photos: string[]
  estimate: number
  actualCost: number
  assignedTo: string
  assignedKarigarId?: string | null
  assignedKarigar?: ArtisanSummary | null
  assignedAt?: string | null
  status: RepairStatus
  receivedDate: string
  expectedDelivery: string
  deliveredDate: string | null
  notes: string
  // Quote / Estimation breakdown fields
  metalCost?: number
  labourCost?: number
  stoneCost?: number
  otherCost?: number
  quoteStatus?: QuoteStatus
  advancePaid?: number
  // Delivery & Handover & Custody fields
  deliveredWeight?: number
  weightDifference?: number | null
  qcPassed?: boolean
  qcPassedDate?: string | null
  qcNotes?: string | null
  materialsAdded?: any
  materialsRemoved?: any
  paymentMode?: 'CASH' | 'UPI' | 'CARD' | 'BANK_TRANSFER' | 'CHEQUE' | 'NET_BANKING' | 'SPLIT' | 'UNPAID' | 'CUSTOMER_ADVANCE' | string
  deliveredTo?: string
  deliveryNotes?: string
  // Historical Purchase Reference
  originalInvoiceRef?: string | null
  originalPurchaseDate?: string | null
  originalWeight?: number | null
  designRef?: string | null
  salesInvoiceItemId?: string | null
}

export interface CustomerPurchaseHistoryItem {
  id: string
  invoiceId: string
  invoiceNumber: string
  purchaseDate: string
  itemName: string
  itemDescription: string
  category: string
  metal: string
  purity: string
  grossWeight: number
  netWeight: number
  fineWeight?: number
  stoneWeight?: number
  designRef?: string | null
  sku?: string | null
  barcode?: string | null
  productId?: string | null
  unitRate?: number
  totalAmount?: number
}

// ─── Mock Data ────────────────────────────────────────────────────────────────

export const REPAIR_STATUSES: { id: RepairStatus; label: string; color: string }[] = [
  { id: 'RECEIVED',   label: 'Received',    color: 'hsl(220,13%,40%)' },
  { id: 'INSPECTION', label: 'Inspection',  color: 'hsl(217,65%,50%)' },
  { id: 'ESTIMATE',   label: 'Estimate',    color: 'hsl(262,50%,52%)' },
  { id: 'APPROVED',   label: 'Approved',    color: 'hsl(38,65%,40%)' },
  { id: 'IN_REPAIR',  label: 'In Repair',   color: 'hsl(15,80%,50%)' },
  { id: 'QC',         label: 'QC',          color: 'hsl(180,50%,40%)' },
  { id: 'READY',      label: 'Ready',       color: 'hsl(142,52%,35%)' },
  { id: 'DELIVERED',  label: 'Delivered',   color: 'hsl(220,9%,30%)' },
]

export const MOCK_ACTIVE_ARTISANS: ArtisanSummary[] = [
  {
    id: 'K101',
    code: 'ART-001',
    name: 'Rajesh (Gold Smith)',
    artisanType: 'CONTRACT_WORKER',
    specialization: 'Gold Smith / Filigree',
    phone: '+91 98401 23456',
    workshopName: 'Rajesh Fine Jewellery Studio',
    status: 'ACTIVE',
  },
  {
    id: 'K102',
    code: 'ART-002',
    name: 'Vikram (Setter)',
    artisanType: 'EXTERNAL_ARTISAN',
    specialization: 'Diamond & Gemstone Setter',
    phone: '+91 98210 98765',
    workshopName: 'Rathore Gemworks',
    status: 'ACTIVE',
  },
  {
    id: 'K103',
    code: 'EMP-045',
    name: 'Sanjay (Plating)',
    artisanType: 'PERMANENT_EMPLOYEE',
    specialization: 'Rhodium & Polish Specialist',
    phone: '+91 97112 34567',
    workshopName: 'In-House Jewellery Bench',
    status: 'ACTIVE',
  },
]

export const MOCK_REPAIRS: RepairItem[] = [
  {
    id: 'R001', repairNo: 'RPR-1001', customer: 'Arun Kumar', customerId: 'C001',
    phone: '+91 98401 23456',
    item: 'Gold Necklace (clasp broken)', category: 'Necklaces', metal: 'Gold', purity: '22K',
    weight: 45.200, problem: 'Main clasp spring broken, chain link weakened near clasp area.',
    photos: ['https://placehold.co/200x200/e2e8f0/64748b?text=Necklace'],
    estimate: 3500, actualCost: 0,
    assignedTo: 'Rajesh (Gold Smith)',
    assignedKarigarId: 'K101',
    assignedKarigar: MOCK_ACTIVE_ARTISANS[0],
    metalCost: 1500, labourCost: 1800, stoneCost: 200, otherCost: 0,
    quoteStatus: 'PENDING', advancePaid: 1000, qcPassed: false,
    status: 'RECEIVED', receivedDate: '2026-08-16', expectedDelivery: '2026-08-22', deliveredDate: null,
    notes: 'Customer wants same clasp design.',
  },
  {
    id: 'R002', repairNo: 'RPR-1002', customer: 'Priya Mehta', customerId: 'C002',
    phone: '+91 98210 98765',
    item: 'Diamond Ring (prong loose)', category: 'Rings', metal: 'Gold', purity: '18K',
    weight: 5.500, problem: 'Center diamond prong #3 loose, needs tightening and re-check all prongs.',
    photos: [],
    estimate: 2000, actualCost: 0,
    assignedTo: 'Vikram (Setter)',
    assignedKarigarId: 'K102',
    assignedKarigar: MOCK_ACTIVE_ARTISANS[1],
    metalCost: 300, labourCost: 1500, stoneCost: 200, otherCost: 0,
    quoteStatus: 'PENDING', advancePaid: 500, qcPassed: false,
    status: 'INSPECTION', receivedDate: '2026-08-15', expectedDelivery: '2026-08-20', deliveredDate: null,
    notes: 'Customer in a hurry — ring needed for a wedding.',
  },
  {
    id: 'R003', repairNo: 'RPR-1003', customer: 'Sunita Verma', customerId: 'C004',
    phone: '+91 97112 34567',
    item: 'Gold Bangles (pair, resizing)', category: 'Bangles', metal: 'Gold', purity: '22K',
    weight: 82.000, problem: 'Both bangles need to be reduced from 2.6 to 2.4 size. Intricate filigree work — careful handling required.',
    photos: ['https://placehold.co/200x200/e2e8f0/64748b?text=Bangle1', 'https://placehold.co/200x200/e2e8f0/64748b?text=Bangle2'],
    estimate: 8000, actualCost: 0,
    assignedTo: '',
    assignedKarigarId: null,
    assignedKarigar: null,
    metalCost: 2500, labourCost: 5000, otherCost: 500,
    quoteStatus: 'SENT', advancePaid: 2000, qcPassed: false,
    status: 'ESTIMATE', receivedDate: '2026-08-14', expectedDelivery: '2026-08-25', deliveredDate: null,
    notes: 'Risk of filigree damage during resize — estimate includes contingency.',
  },
  {
    id: 'R004', repairNo: 'RPR-1004', customer: 'Ramesh Iyer', customerId: 'C003',
    phone: '+91 94440 11223',
    item: 'Platinum Chain (solder repair)', category: 'Chains', metal: 'Platinum', purity: '950',
    weight: 18.500, problem: 'Solder joint broken at pendant attachment point.',
    photos: [],
    estimate: 4500, actualCost: 4200,
    assignedTo: 'Rajesh (Gold Smith)',
    assignedKarigarId: 'K101',
    assignedKarigar: MOCK_ACTIVE_ARTISANS[0],
    metalCost: 1200, labourCost: 3000, otherCost: 300,
    quoteStatus: 'APPROVED', advancePaid: 2000, qcPassed: false,
    status: 'IN_REPAIR', receivedDate: '2026-08-12', expectedDelivery: '2026-08-19', deliveredDate: null,
    notes: 'Using platinum solder for strength.',
  },
  {
    id: 'R005', repairNo: 'RPR-1005', customer: 'Arjun Patel', customerId: 'C005',
    phone: '+91 99887 66554',
    item: 'Gold Pendant (re-rhodium)', category: 'Pendants', metal: 'Gold', purity: '18K',
    weight: 8.300, problem: 'White gold rhodium plating worn off, needs fresh rhodium dip.',
    photos: ['https://placehold.co/200x200/e2e8f0/64748b?text=Pendant'],
    estimate: 1500, actualCost: 1200,
    assignedTo: 'Sanjay (Plating)',
    assignedKarigarId: 'K103',
    assignedKarigar: MOCK_ACTIVE_ARTISANS[2],
    metalCost: 0, labourCost: 1200, otherCost: 300,
    quoteStatus: 'APPROVED', advancePaid: 1500, qcPassed: true,
    status: 'QC', receivedDate: '2026-08-10', expectedDelivery: '2026-08-16', deliveredDate: null,
    notes: 'Quick turnaround — customer is a VIP.',
  },
  {
    id: 'R006', repairNo: 'RPR-1006', customer: 'Arun Kumar', customerId: 'C001',
    phone: '+91 98401 23456',
    item: 'Gold Earring (post re-fix)', category: 'Earrings', metal: 'Gold', purity: '22K',
    weight: 6.200, problem: 'Earring post bent and needs straightening + re-soldering.',
    photos: [],
    estimate: 1800, actualCost: 1600,
    assignedTo: 'Vikram (Setter)',
    assignedKarigarId: 'K102',
    assignedKarigar: MOCK_ACTIVE_ARTISANS[1],
    metalCost: 300, labourCost: 1300, otherCost: 200,
    quoteStatus: 'APPROVED', advancePaid: 800, qcPassed: true,
    deliveredWeight: 6.250,
    status: 'READY', receivedDate: '2026-08-08', expectedDelivery: '2026-08-14', deliveredDate: null,
    notes: 'Passed QC — ready for pickup.',
  },
  {
    id: 'R007', repairNo: 'RPR-1007', customer: 'Priya Mehta', customerId: 'C002',
    phone: '+91 98210 98765',
    item: 'Gold Necklace (polish)', category: 'Necklaces', metal: 'Gold', purity: '22K',
    weight: 52.000, problem: 'General polish and ultrasonic cleaning.',
    photos: [],
    estimate: 1000, actualCost: 800,
    assignedTo: 'Sanjay (Plating)',
    assignedKarigarId: 'K103',
    assignedKarigar: MOCK_ACTIVE_ARTISANS[2],
    metalCost: 0, labourCost: 800, otherCost: 200,
    quoteStatus: 'APPROVED', advancePaid: 1000, qcPassed: true,
    deliveredWeight: 51.980, paymentMode: 'UPI', deliveredTo: 'Priya Mehta',
    status: 'DELIVERED', receivedDate: '2026-08-05', expectedDelivery: '2026-08-10', deliveredDate: '2026-08-09',
    notes: 'Delivered to customer with invoice.',
  },
  {
    id: 'R008', repairNo: 'RPR-1008', customer: 'Sunita Verma', customerId: 'C004',
    phone: '+91 97112 34567',
    item: 'Silver Thali (cleaning + re-oxidize)', category: 'Pendants', metal: 'Silver', purity: '925',
    weight: 12.000, problem: 'Thali tarnished, needs deep cleaning and oxidation re-application.',
    photos: ['https://placehold.co/200x200/e2e8f0/64748b?text=Thali'],
    estimate: 800, actualCost: 0,
    assignedTo: '',
    assignedKarigarId: null,
    assignedKarigar: null,
    metalCost: 0, labourCost: 800, otherCost: 0,
    quoteStatus: 'APPROVED', advancePaid: 800, qcPassed: false,
    status: 'APPROVED', receivedDate: '2026-08-16', expectedDelivery: '2026-08-20', deliveredDate: null,
    notes: 'Customer approved estimate via WhatsApp.',
  },
]

export const MOCK_CUSTOMER_PURCHASES: Record<string, CustomerPurchaseHistoryItem[]> = {
  C001: [
    {
      id: 'PI-101',
      invoiceId: 'INV-001',
      invoiceNumber: 'INV-2025-0842',
      purchaseDate: '2025-11-15',
      itemName: '22K Traditional Bridal Gold Necklace (Heritage Collection)',
      itemDescription: '22K Traditional Bridal Gold Necklace with intricate filigree work and floral central motif',
      category: 'Necklaces',
      metal: 'Gold',
      purity: '22K',
      grossWeight: 45.200,
      netWeight: 44.500,
      fineWeight: 40.850,
      stoneWeight: 0.700,
      designRef: 'DSG-NK-101',
      sku: 'JWL-NK-001',
      barcode: 'BC-NK-101',
      unitRate: 7250,
      totalAmount: 345000,
    },
    {
      id: 'PI-102',
      invoiceId: 'INV-002',
      invoiceNumber: 'INV-2026-0120',
      purchaseDate: '2026-03-10',
      itemName: '22K Temple Gold Stud Earrings',
      itemDescription: '22K Temple Gold Stud Earrings with screw backs and ruby accents',
      category: 'Earrings',
      metal: 'Gold',
      purity: '22K',
      grossWeight: 6.250,
      netWeight: 6.200,
      fineWeight: 5.690,
      stoneWeight: 0.050,
      designRef: 'DSG-ER-204',
      sku: 'JWL-ER-002',
      barcode: 'BC-ER-204',
      unitRate: 7300,
      totalAmount: 48500,
    },
  ],
  C002: [
    {
      id: 'PI-201',
      invoiceId: 'INV-003',
      invoiceNumber: 'INV-2025-0914',
      purchaseDate: '2025-12-05',
      itemName: '18K Solitaire Diamond Ring (Prong Set)',
      itemDescription: '18K Solitaire Diamond Engagement Ring with 4-prong diamond setting',
      category: 'Rings',
      metal: 'Gold',
      purity: '18K',
      grossWeight: 5.500,
      netWeight: 5.200,
      fineWeight: 3.900,
      stoneWeight: 0.300,
      designRef: 'DSG-RG-308',
      sku: 'JWL-RG-003',
      barcode: 'BC-RG-308',
      unitRate: 6100,
      totalAmount: 89000,
    },
    {
      id: 'PI-202',
      invoiceId: 'INV-004',
      invoiceNumber: 'INV-2026-0245',
      purchaseDate: '2026-04-18',
      itemName: '22K Royal Floral Choker Necklace',
      itemDescription: '22K Royal Floral Choker Necklace with antique polish',
      category: 'Necklaces',
      metal: 'Gold',
      purity: '22K',
      grossWeight: 52.000,
      netWeight: 50.800,
      fineWeight: 46.600,
      stoneWeight: 1.200,
      designRef: 'DSG-NK-112',
      sku: 'JWL-NK-004',
      barcode: 'BC-NK-112',
      unitRate: 7400,
      totalAmount: 410000,
    },
  ],
  C003: [
    {
      id: 'PI-301',
      invoiceId: 'INV-005',
      invoiceNumber: 'INV-2026-0312',
      purchaseDate: '2026-05-22',
      itemName: "950 Platinum Men's Curb Chain",
      itemDescription: "950 Platinum Men's Curb Chain with heavy lobster lock",
      category: 'Chains',
      metal: 'Platinum',
      purity: '950 Platinum',
      grossWeight: 18.500,
      netWeight: 18.500,
      fineWeight: 17.575,
      stoneWeight: 0,
      designRef: 'DSG-CH-405',
      sku: 'JWL-CH-005',
      barcode: 'BC-CH-405',
      unitRate: 4800,
      totalAmount: 98000,
    },
  ],
  C004: [
    {
      id: 'PI-401',
      invoiceId: 'INV-006',
      invoiceNumber: 'INV-2026-0078',
      purchaseDate: '2026-02-14',
      itemName: '22K Filigree Gold Bangles (Pair, Size 2.6)',
      itemDescription: '22K Filigree Gold Bangles Pair with handcrafted openable clasp mechanism',
      category: 'Bangles',
      metal: 'Gold',
      purity: '22K',
      grossWeight: 82.000,
      netWeight: 81.200,
      fineWeight: 74.500,
      stoneWeight: 0.800,
      designRef: 'DSG-BG-501',
      sku: 'JWL-BG-006',
      barcode: 'BC-BG-501',
      unitRate: 7200,
      totalAmount: 625000,
    },
    {
      id: 'PI-402',
      invoiceId: 'INV-007',
      invoiceNumber: 'INV-2025-0610',
      purchaseDate: '2025-09-02',
      itemName: 'Traditional Silver Pooja Thali 925',
      itemDescription: 'Traditional 925 Sterling Silver Engraved Pooja Thali',
      category: 'Pendants',
      metal: 'Silver',
      purity: '925 Silver',
      grossWeight: 12.000,
      netWeight: 11.900,
      fineWeight: 11.000,
      stoneWeight: 0.100,
      designRef: 'DSG-SV-701',
      sku: 'JWL-SV-007',
      barcode: 'BC-SV-701',
      unitRate: 110,
      totalAmount: 14500,
    },
  ],
  C005: [
    {
      id: 'PI-501',
      invoiceId: 'INV-008',
      invoiceNumber: 'INV-2026-0189',
      purchaseDate: '2026-03-30',
      itemName: '18K White Gold Diamond Pendant',
      itemDescription: '18K White Gold Diamond Solitaire Drop Pendant',
      category: 'Pendants',
      metal: 'Gold',
      purity: '18K',
      grossWeight: 8.300,
      netWeight: 8.100,
      fineWeight: 6.075,
      stoneWeight: 0.200,
      designRef: 'DSG-PD-602',
      sku: 'JWL-PD-008',
      barcode: 'BC-PD-602',
      unitRate: 6200,
      totalAmount: 58000,
    },
  ],
}

// ─── API Calls ────────────────────────────────────────────────────────────────

async function parseError(res: Response): Promise<Error> {
  try {
    const data = await res.json()
    const msg = data?.message || data?.error || `Request failed with status ${res.status}`
    return new Error(msg)
  } catch {
    return new Error(`Request failed with status ${res.status}`)
  }
}

async function get<T>(path: string): Promise<T> {
  const res = await fetch(`${BASE_URL}${path}`, { headers: authHeaders() })
  if (!res.ok) throw await parseError(res)
  return res.json()
}

async function post<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(`${BASE_URL}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders() },
    body: JSON.stringify(body),
  })
  if (!res.ok) throw await parseError(res)
  return res.json()
}

async function patch<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(`${BASE_URL}${path}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', ...authHeaders() },
    body: JSON.stringify(body),
  })
  if (!res.ok) throw await parseError(res)
  return res.json()
}

export interface SplitPaymentLine {
  paymentMode: 'CASH' | 'UPI' | 'CARD' | 'BANK_TRANSFER' | 'CHEQUE' | 'CUSTOMER_ADVANCE'
  amount: number
  referenceNo?: string
  notes?: string
}

export interface DeliverRepairInput {
  paymentMode?: string
  deliveredTo?: string
  deliveryNotes?: string
  amountPaid?: number
  referenceNo?: string
  splitPayments?: SplitPaymentLine[]
  deliveredWeight?: number
}

export const repairApi = {
  getRepairs:          () => get<RepairItem[]>('/repairs'),
  getApprovedQueue:    () => get<RepairItem[]>('/repairs/approved'),
  getRepairsByArtisan: (karigarId: string) => get<RepairItem[]>(`/repairs/artisan/${encodeURIComponent(karigarId)}`),
  getRepairById:       (id: string) => get<RepairItem>(`/repairs/${id}`),
  getActiveArtisans:   async (branchId?: string): Promise<ArtisanSummary[]> => {
    try {
      const q = branchId ? `?branchId=${encodeURIComponent(branchId)}` : ''
      return await get<ArtisanSummary[]>(`/repairs/artisans${q}`)
    } catch {
      return MOCK_ACTIVE_ARTISANS
    }
  },
  getCustomerPurchases: async (customerId: string): Promise<CustomerPurchaseHistoryItem[]> => {
    try {
      return await get<CustomerPurchaseHistoryItem[]>(`/repairs/customer/${customerId}/purchases`)
    } catch {
      return MOCK_CUSTOMER_PURCHASES[customerId] || []
    }
  },
  createRepair:        (data: Partial<RepairItem>) => post<RepairItem>('/repairs', data),
  updateRepairStatus:  (id: string, status: RepairStatus) => patch<RepairItem>(`/repairs/${id}`, { status }),
  updateRepair:        (id: string, data: Partial<RepairItem>) => patch<RepairItem>(`/repairs/${id}`, data),
  assignArtisan:       (id: string, karigarId: string, notes?: string) => post<RepairItem>(`/repairs/${id}/assign`, { karigarId, notes }),
  startRepair:         (id: string) => post<RepairItem>(`/repairs/${id}/start`, {}),
  submitQc:            (id: string, data: { passed: boolean; deliveredWeight?: number; notes?: string; materialsAdded?: any[]; materialsRemoved?: any[] }) => post<RepairItem>(`/repairs/${id}/qc`, data),
  deliverRepair:       (id: string, data: DeliverRepairInput) => post<RepairItem>(`/repairs/${id}/deliver`, data),
}
