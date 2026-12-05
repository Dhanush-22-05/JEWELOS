import { prisma } from '../lib/prisma'
import { accountingEngine } from '../accounting/accounting-engine.service'
import type {
  RepairOrderRecord,
  CreateRepairInput,
  UpdateRepairInput,
  RepairStatus,
  QuoteStatus,
  CustomerPurchaseHistoryItem,
  ArtisanSummary,
  DeliverRepairInput,
  SplitPaymentLine,
} from './repairs.types'

export interface TenantScope {
  companyId?: string | null | undefined
  branchId?: string | null | undefined
}

// Default seed artisans from canonical artisan directory
export const DEFAULT_ARTISANS: (ArtisanSummary & { status: string; companyId?: string | null })[] = [
  {
    id: 'K101',
    code: 'ART-001',
    name: 'Rajesh (Gold Smith)',
    artisanType: 'CONTRACT_WORKER',
    specialization: 'Gold Smith / Filigree',
    phone: '+91 98401 23456',
    workshopName: 'Rajesh Fine Jewellery Studio',
    status: 'ACTIVE',
    branchId: null,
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
    branchId: null,
  },
  {
    id: 'K103',
    code: 'EMP-045',
    name: 'Sanjay (Plating)',
    artisanType: 'PERMANENT_EMPLOYEE',
    specialization: 'Rhodium & Polish Technician',
    phone: '+91 97112 34567',
    workshopName: 'In-House Jewellery Bench',
    status: 'ACTIVE',
    branchId: null,
  },
  {
    id: 'K104',
    code: 'ART-004',
    name: 'Mahesh Swarnakar',
    artisanType: 'CONTRACT_WORKER',
    specialization: 'Casting & Die Maker',
    phone: '+91 91234 56780',
    workshopName: 'Swarna Workshop',
    status: 'INACTIVE',
    branchId: null,
  },
]

// Default seed records referencing canonical customers and active artisans
const DEFAULT_REPAIRS: RepairOrderRecord[] = [
  {
    id: 'R001', repairNo: 'RPR-1001', customerId: 'C001', customer: 'Arun Kumar', phone: '9876543210',
    item: 'Gold Necklace (clasp broken)', category: 'Necklaces', metal: 'Gold', purity: '22K',
    weight: 45.200, problem: 'Main clasp spring broken, chain link weakened near clasp area.',
    photos: [], estimate: 3500, actualCost: 0,
    assignedTo: 'Rajesh (Gold Smith)',
    assignedKarigarId: 'K101',
    assignedKarigar: DEFAULT_ARTISANS[0],
    metalCost: 1500, labourCost: 1800, stoneCost: 200, otherCost: 0,
    quoteStatus: 'PENDING', advancePaid: 1000, qcPassed: false, deliveredWeight: null,
    status: 'RECEIVED', receivedDate: '2026-08-16', expectedDelivery: '2026-08-22', deliveredDate: null,
    notes: 'Customer wants same clasp design.', deliveryNotes: null, paymentMode: null, deliveredTo: null,
    createdAt: '2026-08-16T10:00:00.000Z', updatedAt: '2026-08-16T10:00:00.000Z',
  },
  {
    id: 'R002', repairNo: 'RPR-1002', customerId: 'C002', customer: 'Priya Mehta', phone: '9845123456',
    item: 'Diamond Ring (prong loose)', category: 'Rings', metal: 'Gold', purity: '18K',
    weight: 5.500, problem: 'Center diamond prong #3 loose, needs tightening and re-check all prongs.',
    photos: [], estimate: 2000, actualCost: 0,
    assignedTo: 'Vikram (Setter)',
    assignedKarigarId: 'K102',
    assignedKarigar: DEFAULT_ARTISANS[1],
    metalCost: 300, labourCost: 1500, stoneCost: 200, otherCost: 0,
    quoteStatus: 'PENDING', advancePaid: 500, qcPassed: false, deliveredWeight: null,
    status: 'INSPECTION', receivedDate: '2026-08-15', expectedDelivery: '2026-08-20', deliveredDate: null,
    notes: 'Customer in a hurry — ring needed for a wedding.', deliveryNotes: null, paymentMode: null, deliveredTo: null,
    createdAt: '2026-08-15T11:00:00.000Z', updatedAt: '2026-08-15T11:00:00.000Z',
  },
  {
    id: 'R003', repairNo: 'RPR-1003', customerId: 'C004', customer: 'Sunita Verma', phone: '9988776655',
    item: 'Gold Bangles (pair, resizing)', category: 'Bangles', metal: 'Gold', purity: '22K',
    weight: 82.000, problem: 'Both bangles need to be reduced from 2.6 to 2.4 size. Intricate filigree work — careful handling required.',
    photos: [], estimate: 8000, actualCost: 0,
    assignedTo: '',
    assignedKarigarId: null,
    assignedKarigar: null,
    metalCost: 2500, labourCost: 5000, otherCost: 500,
    quoteStatus: 'SENT', advancePaid: 2000, qcPassed: false, deliveredWeight: null,
    status: 'ESTIMATE', receivedDate: '2026-08-14', expectedDelivery: '2026-08-25', deliveredDate: null,
    notes: 'Risk of filigree damage during resize — estimate includes contingency.', deliveryNotes: null, paymentMode: null, deliveredTo: null,
    createdAt: '2026-08-14T09:30:00.000Z', updatedAt: '2026-08-14T09:30:00.000Z',
  },
  {
    id: 'R004', repairNo: 'RPR-1004', customerId: 'C003', customer: 'Ramesh Iyer', phone: '9912345678',
    item: 'Platinum Chain (solder repair)', category: 'Chains', metal: 'Platinum', purity: '950',
    weight: 18.500, problem: 'Solder joint broken at pendant attachment point.',
    photos: [], estimate: 4500, actualCost: 4200,
    assignedTo: 'Rajesh (Gold Smith)',
    assignedKarigarId: 'K101',
    assignedKarigar: DEFAULT_ARTISANS[0],
    metalCost: 1200, labourCost: 3000, otherCost: 300,
    quoteStatus: 'APPROVED', advancePaid: 2000, qcPassed: false, deliveredWeight: null,
    status: 'IN_REPAIR', receivedDate: '2026-08-12', expectedDelivery: '2026-08-19', deliveredDate: null,
    notes: 'Using platinum solder for strength.', deliveryNotes: null, paymentMode: null, deliveredTo: null,
    createdAt: '2026-08-12T14:15:00.000Z', updatedAt: '2026-08-12T14:15:00.000Z',
  },
  {
    id: 'R005', repairNo: 'RPR-1005', customerId: 'C005', customer: 'Arjun Patel', phone: '9765432109',
    item: 'Gold Pendant (re-rhodium)', category: 'Pendants', metal: 'Gold', purity: '18K',
    weight: 8.300, problem: 'White gold rhodium plating worn off, needs fresh rhodium dip.',
    photos: [], estimate: 1500, actualCost: 1200,
    assignedTo: 'Sanjay (Plating)',
    assignedKarigarId: 'K103',
    assignedKarigar: DEFAULT_ARTISANS[2],
    metalCost: 0, labourCost: 1200, otherCost: 300,
    quoteStatus: 'APPROVED', advancePaid: 1500, qcPassed: true, deliveredWeight: null,
    status: 'QC', receivedDate: '2026-08-10', expectedDelivery: '2026-08-16', deliveredDate: null,
    notes: 'Quick turnaround — customer is a VIP.', deliveryNotes: null, paymentMode: null, deliveredTo: null,
    createdAt: '2026-08-10T16:00:00.000Z', updatedAt: '2026-08-10T16:00:00.000Z',
  },
  {
    id: 'R006', repairNo: 'RPR-1006', customerId: 'C001', customer: 'Arun Kumar', phone: '9876543210',
    item: 'Gold Earring (post re-fix)', category: 'Earrings', metal: 'Gold', purity: '22K',
    weight: 6.200, problem: 'Earring post bent and needs straightening + re-soldering.',
    photos: [], estimate: 1800, actualCost: 1600,
    assignedTo: 'Vikram (Setter)',
    assignedKarigarId: 'K102',
    assignedKarigar: DEFAULT_ARTISANS[1],
    metalCost: 300, labourCost: 1300, otherCost: 200,
    quoteStatus: 'APPROVED', advancePaid: 800, qcPassed: true, deliveredWeight: 6.250,
    status: 'READY', receivedDate: '2026-08-08', expectedDelivery: '2026-08-14', deliveredDate: null,
    notes: 'Passed QC — ready for pickup.', deliveryNotes: null, paymentMode: null, deliveredTo: null,
    createdAt: '2026-08-08T11:45:00.000Z', updatedAt: '2026-08-08T11:45:00.000Z',
  },
  {
    id: 'R007', repairNo: 'RPR-1007', customerId: 'C002', customer: 'Priya Mehta', phone: '9845123456',
    item: 'Gold Necklace (polish)', category: 'Necklaces', metal: 'Gold', purity: '22K',
    weight: 52.000, problem: 'General polish and ultrasonic cleaning.',
    photos: [], estimate: 1000, actualCost: 800,
    assignedTo: 'Sanjay (Plating)',
    assignedKarigarId: 'K103',
    assignedKarigar: DEFAULT_ARTISANS[2],
    metalCost: 0, labourCost: 800, otherCost: 200,
    quoteStatus: 'APPROVED', advancePaid: 1000, qcPassed: true, deliveredWeight: 51.980,
    status: 'DELIVERED', receivedDate: '2026-08-05', expectedDelivery: '2026-08-10', deliveredDate: '2026-08-09',
    notes: 'Delivered to customer with invoice.', deliveryNotes: 'Customer satisfied with polish', paymentMode: 'UPI', deliveredTo: 'Priya Mehta',
    createdAt: '2026-08-05T15:20:00.000Z', updatedAt: '2026-08-09T17:00:00.000Z',
  },
  {
    id: 'R008', repairNo: 'RPR-1008', customerId: 'C004', customer: 'Sunita Verma', phone: '9988776655',
    item: 'Silver Thali (cleaning + re-oxidize)', category: 'Pendants', metal: 'Silver', purity: '925',
    weight: 12.000, problem: 'Thali tarnished, needs deep cleaning and oxidation re-application.',
    photos: [], estimate: 800, actualCost: 0,
    assignedTo: '',
    assignedKarigarId: null,
    assignedKarigar: null,
    metalCost: 0, labourCost: 800, otherCost: 0,
    quoteStatus: 'APPROVED', advancePaid: 800, qcPassed: false, deliveredWeight: null,
    status: 'APPROVED', receivedDate: '2026-08-16', expectedDelivery: '2026-08-20', deliveredDate: null,
    notes: 'Customer approved estimate via WhatsApp.', deliveryNotes: null, paymentMode: null, deliveredTo: null,
    createdAt: '2026-08-16T12:00:00.000Z', updatedAt: '2026-08-16T12:00:00.000Z',
  },
]

const SEED_CUSTOMERS: Record<string, { id: string; name: string; phone: string }> = {
  'C001': { id: 'C001', name: 'Arun Kumar', phone: '9876543210' },
  'C002': { id: 'C002', name: 'Priya Mehta', phone: '9845123456' },
  'C003': { id: 'C003', name: 'Ramesh Iyer', phone: '9912345678' },
  'C004': { id: 'C004', name: 'Sunita Verma', phone: '9988776655' },
  'C005': { id: 'C005', name: 'Arjun Patel', phone: '9765432109' },
}

export const DEFAULT_PURCHASES: (CustomerPurchaseHistoryItem & { customerId: string })[] = [
  {
    id: 'PI-101',
    customerId: 'C001',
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
    customerId: 'C001',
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
  {
    id: 'PI-201',
    customerId: 'C002',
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
    customerId: 'C002',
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
  {
    id: 'PI-301',
    customerId: 'C003',
    invoiceId: 'INV-005',
    invoiceNumber: 'INV-2026-0312',
    purchaseDate: '2026-05-22',
    itemName: '950 Platinum Men\'s Curb Chain',
    itemDescription: '950 Platinum Men\'s Curb Chain with heavy lobster lock',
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
  {
    id: 'PI-401',
    customerId: 'C004',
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
    customerId: 'C004',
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
  {
    id: 'PI-501',
    customerId: 'C005',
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
]

class RepairsRepository {
  private inMemoryRepairs: RepairOrderRecord[] = [...DEFAULT_REPAIRS]
  private inMemoryPurchases: (CustomerPurchaseHistoryItem & { customerId: string })[] = [...DEFAULT_PURCHASES]
  private extraCustomers: Map<string, { id: string; name: string; phone: string }> = new Map()
  private extraArtisans: Map<string, ArtisanSummary & { status: string; companyId?: string | null; branchId?: string | null }> = new Map()
  private counter: number = 1008

  /**
   * For testing and isolation
   */
  addTestCustomer(customer: { id: string; name: string; phone: string }) {
    this.extraCustomers.set(customer.id, customer)
  }

  addTestArtisan(artisan: ArtisanSummary & { status: string; companyId?: string | null; branchId?: string | null }) {
    this.extraArtisans.set(artisan.id, artisan)
  }

  addCustomerPurchase(customerId: string, item: CustomerPurchaseHistoryItem) {
    this.inMemoryPurchases.unshift({ ...item, customerId })
  }

  reset() {
    this.inMemoryRepairs = [...DEFAULT_REPAIRS]
    this.inMemoryPurchases = [...DEFAULT_PURCHASES]
    this.extraCustomers.clear()
    this.extraArtisans.clear()
    this.counter = 1008
  }

  /**
   * Validate that an artisan exists, belongs to company/branch, and is ACTIVE.
   * Checks both Karigar records and Employee records (with isKarigar: true).
   */
  async validateArtisan(
    artisanId: string,
    companyId?: string | null,
    branchId?: string | null
  ): Promise<ArtisanSummary | null> {
    if (!artisanId || typeof artisanId !== 'string') {
      return null
    }

    const isAllBranches = !branchId || branchId.toLowerCase() === 'all' || branchId.toLowerCase() === '__all__' || branchId.toLowerCase() === '__company__'

    try {
      // 1. Check Karigar model
      const karigar = await prisma.karigar.findFirst({
        where: {
          OR: [{ id: artisanId }, { code: artisanId }],
          ...(companyId ? { companyId } : {}),
          status: 'ACTIVE',
        },
      })
      if (karigar) {
        if (!isAllBranches && karigar.branchId && karigar.branchId !== branchId) {
          return null
        }
        return {
          id: karigar.id,
          code: karigar.code,
          name: karigar.name,
          artisanType: karigar.artisanType,
          phone: karigar.phone,
          workshopName: karigar.workshopName,
          specialization: karigar.specialization,
          status: karigar.status,
          branchId: karigar.branchId,
        }
      }

      // 2. Check Employee model (Permanent employees with isKarigar: true)
      const emp = await prisma.employee.findFirst({
        where: {
          id: artisanId,
          isKarigar: true,
          ...(companyId ? { companyId } : {}),
          status: 'ACTIVE',
        },
      })
      if (emp) {
        if (!isAllBranches && emp.branchId && emp.branchId !== branchId) {
          return null
        }
        return {
          id: emp.id,
          code: emp.id,
          name: emp.name,
          artisanType: 'PERMANENT_EMPLOYEE',
          phone: emp.phone,
          workshopName: emp.specialization ? `${emp.specialization} Bench` : 'In-House Bench',
          specialization: emp.specialization,
          status: emp.status,
          branchId: emp.branchId,
        }
      }
    } catch {
      // In offline / fallback test environment
    }

    // 3. Check extra test artisans
    if (this.extraArtisans.has(artisanId)) {
      const art = this.extraArtisans.get(artisanId)!
      if (art.status !== 'ACTIVE') return null
      if (!isAllBranches && art.branchId && art.branchId !== branchId) return null
      return {
        id: art.id,
        code: art.code,
        name: art.name,
        artisanType: art.artisanType,
        phone: art.phone,
        workshopName: art.workshopName,
        specialization: art.specialization,
        status: art.status,
        branchId: art.branchId,
      }
    }

    // 4. Check seed artisans
    const def = DEFAULT_ARTISANS.find(a => a.id === artisanId || a.code === artisanId)
    if (def) {
      if (def.status !== 'ACTIVE') return null
      if (!isAllBranches && def.branchId && def.branchId !== branchId) return null
      return {
        id: def.id,
        code: def.code,
        name: def.name,
        artisanType: def.artisanType,
        phone: def.phone,
        workshopName: def.workshopName,
        specialization: def.specialization,
        status: def.status,
        branchId: def.branchId,
      }
    }

    return null
  }

  /**
   * List active artisans filtered by company and branch.
   * Includes Permanent Employees, Contract Workers, and External Artisans.
   */
  async listArtisans(scope?: {
    companyId?: string | null | undefined
    branchId?: string | null | undefined
    search?: string | undefined
  }): Promise<ArtisanSummary[]> {
    try {
      const [karigars, emps] = await Promise.all([
        prisma.karigar.findMany({
          where: {
            ...(scope?.companyId ? { companyId: scope.companyId } : {}),
            status: 'ACTIVE',
          },
          orderBy: { name: 'asc' },
        }),
        prisma.employee.findMany({
          where: {
            ...(scope?.companyId ? { companyId: scope.companyId } : {}),
            isKarigar: true,
            status: 'ACTIVE',
          },
          orderBy: { name: 'asc' },
        }),
      ])

      const list: ArtisanSummary[] = [
        ...karigars.map(k => ({
          id: k.id,
          code: k.code,
          name: k.name,
          artisanType: k.artisanType,
          phone: k.phone,
          workshopName: k.workshopName,
          specialization: k.specialization,
          status: k.status,
          branchId: k.branchId,
        })),
        ...emps.map(e => ({
          id: e.id,
          code: e.id,
          name: e.name,
          artisanType: 'PERMANENT_EMPLOYEE',
          phone: e.phone,
          workshopName: e.specialization ? `${e.specialization} Bench` : 'In-House Bench',
          specialization: e.specialization,
          status: e.status,
          branchId: e.branchId,
        })),
      ]

      if (list.length > 0) {
        return this.filterArtisanList(list, scope)
      }
    } catch {
      // Offline fallback
    }

    const testArtisans = Array.from(this.extraArtisans.values())
      .filter(a => a.status === 'ACTIVE')
      .map(a => ({
        id: a.id,
        code: a.code,
        name: a.name,
        artisanType: a.artisanType,
        phone: a.phone,
        workshopName: a.workshopName,
        specialization: a.specialization,
        status: a.status,
        branchId: a.branchId,
      }))

    const activeDefaults = DEFAULT_ARTISANS.filter(a => a.status === 'ACTIVE')

    const combined = [...testArtisans, ...activeDefaults]
    return this.filterArtisanList(combined, scope)
  }

  private filterArtisanList(
    artisans: ArtisanSummary[],
    scope?: { branchId?: string | null | undefined; search?: string | undefined }
  ): ArtisanSummary[] {
    return artisans.filter(a => {
      if (scope?.branchId && a.branchId && a.branchId !== scope.branchId) {
        return false
      }
      if (scope?.search) {
        const q = scope.search.trim().toLowerCase()
        const matches =
          a.name.toLowerCase().includes(q) ||
          a.code.toLowerCase().includes(q) ||
          (a.phone && a.phone.includes(q)) ||
          (a.specialization && a.specialization.toLowerCase().includes(q)) ||
          (a.workshopName && a.workshopName.toLowerCase().includes(q))
        if (!matches) return false
      }
      return true
    })
  }

  /**
   * Helper to enrich a repair record with artisan details.
   */
  private enrichRepairArtisan(r: RepairOrderRecord): RepairOrderRecord {
    if (r.assignedKarigar) return r

    if (r.assignedKarigarId) {
      const art =
        this.extraArtisans.get(r.assignedKarigarId) ||
        DEFAULT_ARTISANS.find(a => a.id === r.assignedKarigarId)
      if (art) {
        return {
          ...r,
          assignedKarigar: art,
          assignedTo: r.assignedTo || art.name,
        }
      }
    } else if (r.assignedTo) {
      const art = DEFAULT_ARTISANS.find(
        a =>
          a.name.toLowerCase() === r.assignedTo.toLowerCase() ||
          r.assignedTo.toLowerCase().includes(a.name.toLowerCase())
      )
      if (art) {
        return {
          ...r,
          assignedKarigarId: art.id,
          assignedKarigar: art,
        }
      }
    }

    return r
  }

  /**
   * Validate that a customer exists in the Customer Directory for this company/branch scope.
   */
  async validateCustomer(customerId: string, companyId?: string | null, branchId?: string | null) {
    if (!customerId || typeof customerId !== 'string') {
      return null
    }

    try {
      const customer = await prisma.customer.findFirst({
        where: {
          id: customerId,
          ...(companyId ? { companyId } : {}),
        },
      })
      if (customer) {
        return {
          id: customer.id,
          name: [customer.firstName, customer.lastName].filter(Boolean).join(' ').trim() || 'Customer',
          phone: customer.mobile || '',
        }
      }
    } catch {
      // In offline / fallback test environment where DB is unseeded or mocked
    }

    // Check seed customers
    if (SEED_CUSTOMERS[customerId]) {
      return SEED_CUSTOMERS[customerId]
    }

    if (this.extraCustomers.has(customerId)) {
      return this.extraCustomers.get(customerId)!
    }

    const fallbackCustomer = DEFAULT_REPAIRS.find(r => r.customerId === customerId)
    if (fallbackCustomer) {
      return {
        id: fallbackCustomer.customerId,
        name: fallbackCustomer.customer,
        phone: fallbackCustomer.phone,
      }
    }

    return null
  }

  async listRepairs(scope?: TenantScope): Promise<RepairOrderRecord[]> {
    try {
      const records = await prisma.repairOrder.findMany({
        where: {
          ...(scope?.companyId ? { companyId: scope.companyId } : {}),
          ...(scope?.branchId ? { branchId: scope.branchId } : {}),
        },
        include: {
          customer: {
            select: { id: true, firstName: true, lastName: true, mobile: true },
          },
          assignedKarigar: {
            select: { id: true, code: true, name: true, phone: true, specialization: true, status: true, workshopName: true, artisanType: true, branchId: true },
          },
        },
        orderBy: { createdAt: 'desc' },
      })
      if (records && records.length > 0) {
        return records.map(r => this.enrichRepairArtisan({
          id: r.id,
          repairNo: r.repairNo,
          customerId: r.customerId,
          customer: [r.customer?.firstName, r.customer?.lastName].filter(Boolean).join(' ').trim() || 'Customer',
          phone: r.customer?.mobile || '',
          item: r.item,
          category: r.category,
          metal: r.metal,
          purity: r.purity,
          weight: r.weight,
          problem: r.problem,
          photos: Array.isArray(r.photos) ? (r.photos as string[]) : [],
          estimate: r.estimate,
          actualCost: r.actualCost,
          metalCost: r.metalCost,
          labourCost: r.labourCost,
          stoneCost: r.stoneCost,
          otherCost: r.otherCost,
          advancePaid: r.advancePaid,
          deliveredWeight: r.deliveredWeight,
          qcPassed: r.qcPassed,
          qcPassedDate: r.qcPassedDate ? r.qcPassedDate.toISOString() : null,
          qcNotes: r.qcNotes,
          materialsAdded: r.materialsAdded,
          materialsRemoved: r.materialsRemoved,
          weightDifference: r.weightDifference,
          assignedTo: r.assignedTo || r.assignedKarigar?.name || '',
          assignedKarigarId: r.assignedKarigarId,
          assignedKarigar: r.assignedKarigar ? {
            id: r.assignedKarigar.id,
            code: r.assignedKarigar.code,
            name: r.assignedKarigar.name,
            phone: r.assignedKarigar.phone,
            specialization: r.assignedKarigar.specialization,
            status: r.assignedKarigar.status,
            workshopName: r.assignedKarigar.workshopName,
            artisanType: r.assignedKarigar.artisanType,
            branchId: r.assignedKarigar.branchId,
          } : null,
          assignedAt: r.assignedAt ? r.assignedAt.toISOString() : null,
          status: r.status as RepairStatus,
          quoteStatus: (r.quoteStatus as QuoteStatus) || 'PENDING',
          paymentMode: r.paymentMode,
          deliveredTo: r.deliveredTo,
          receivedDate: r.receivedDate.toISOString().slice(0, 10),
          expectedDelivery: r.expectedDelivery.toISOString().slice(0, 10),
          deliveredDate: r.deliveredDate ? r.deliveredDate.toISOString().slice(0, 10) : null,
          notes: r.notes || '',
          deliveryNotes: r.deliveryNotes,
          companyId: r.companyId,
          branchId: r.branchId,
          originalInvoiceRef: r.originalInvoiceRef,
          originalPurchaseDate: r.originalPurchaseDate ? r.originalPurchaseDate.toISOString().slice(0, 10) : null,
          originalWeight: r.originalWeight,
          designRef: r.designRef,
          salesInvoiceItemId: r.salesInvoiceItemId,
          createdAt: r.createdAt.toISOString(),
          updatedAt: r.updatedAt.toISOString(),
        }))
      }
    } catch {
      // Offline / fallback to inMemoryRepairs
    }

    const filtered = this.inMemoryRepairs.filter(r => {
      if (scope?.companyId && r.companyId && r.companyId !== scope.companyId) return false
      if (scope?.branchId && r.branchId && r.branchId !== scope.branchId) return false
      return true
    })
    return filtered.map(r => this.enrichRepairArtisan(r))
  }

  async getRepairById(id: string): Promise<RepairOrderRecord | null> {
    try {
      const record = await prisma.repairOrder.findFirst({
        where: {
          OR: [{ id }, { repairNo: id }],
        },
        include: {
          customer: {
            select: { id: true, firstName: true, lastName: true, mobile: true },
          },
          assignedKarigar: {
            select: { id: true, code: true, name: true, phone: true, specialization: true, status: true, workshopName: true, artisanType: true, branchId: true },
          },
        },
      })
      if (record) {
        return this.enrichRepairArtisan({
          id: record.id,
          repairNo: record.repairNo,
          customerId: record.customerId,
          customer: [record.customer?.firstName, record.customer?.lastName].filter(Boolean).join(' ').trim() || 'Customer',
          phone: record.customer?.mobile || '',
          item: record.item,
          category: record.category,
          metal: record.metal,
          purity: record.purity,
          weight: record.weight,
          problem: record.problem,
          photos: Array.isArray(record.photos) ? (record.photos as string[]) : [],
          estimate: record.estimate,
          actualCost: record.actualCost,
          metalCost: record.metalCost,
          labourCost: record.labourCost,
          stoneCost: record.stoneCost,
          otherCost: record.otherCost,
          advancePaid: record.advancePaid,
          deliveredWeight: record.deliveredWeight,
          qcPassed: record.qcPassed,
          qcPassedDate: record.qcPassedDate ? record.qcPassedDate.toISOString() : null,
          qcNotes: record.qcNotes,
          materialsAdded: record.materialsAdded,
          materialsRemoved: record.materialsRemoved,
          weightDifference: record.weightDifference,
          assignedTo: record.assignedTo || record.assignedKarigar?.name || '',
          assignedKarigarId: record.assignedKarigarId,
          assignedKarigar: record.assignedKarigar ? {
            id: record.assignedKarigar.id,
            code: record.assignedKarigar.code,
            name: record.assignedKarigar.name,
            phone: record.assignedKarigar.phone,
            specialization: record.assignedKarigar.specialization,
            status: record.assignedKarigar.status,
            workshopName: record.assignedKarigar.workshopName,
            artisanType: record.assignedKarigar.artisanType,
            branchId: record.assignedKarigar.branchId,
          } : null,
          assignedAt: record.assignedAt ? record.assignedAt.toISOString() : null,
          status: record.status as RepairStatus,
          quoteStatus: (record.quoteStatus as QuoteStatus) || 'PENDING',
          paymentMode: record.paymentMode,
          deliveredTo: record.deliveredTo,
          receivedDate: record.receivedDate.toISOString().slice(0, 10),
          expectedDelivery: record.expectedDelivery.toISOString().slice(0, 10),
          deliveredDate: record.deliveredDate ? record.deliveredDate.toISOString().slice(0, 10) : null,
          notes: record.notes || '',
          deliveryNotes: record.deliveryNotes,
          companyId: record.companyId,
          branchId: record.branchId,
          originalInvoiceRef: record.originalInvoiceRef,
          originalPurchaseDate: record.originalPurchaseDate ? record.originalPurchaseDate.toISOString().slice(0, 10) : null,
          originalWeight: record.originalWeight,
          designRef: record.designRef,
          salesInvoiceItemId: record.salesInvoiceItemId,
          createdAt: record.createdAt.toISOString(),
          updatedAt: record.updatedAt.toISOString(),
        })
      }
    } catch {
      // Offline / fallback
    }

    const r = this.inMemoryRepairs.find(r => r.id === id || r.repairNo === id) || null
    return r ? this.enrichRepairArtisan(r) : null
  }

  /**
   * Fetch customer-specific purchase history across invoices.
   * Scoped strictly to the selected customer.
   */
  async getCustomerPurchases(
    customerId: string,
    scope?: { companyId?: string | null | undefined }
  ): Promise<CustomerPurchaseHistoryItem[]> {
    if (!customerId || typeof customerId !== 'string') {
      return []
    }

    // 1. Query live database if reachable
    try {
      const items = await prisma.salesInvoiceItem.findMany({
        where: {
          salesInvoice: {
            customerId,
            ...(scope?.companyId ? { companyId: scope.companyId } : {}),
            status: { not: 'CANCELLED' },
          },
        },
        include: {
          salesInvoice: {
            select: {
              id: true,
              invoiceNumber: true,
              invoiceDate: true,
              customerId: true,
            },
          },
          product: {
            select: {
              id: true,
              name: true,
              sku: true,
              metalType: true,
              purity: true,
              productType: true,
            },
          },
          design: {
            select: {
              id: true,
              designNumber: true,
              name: true,
              category: true,
              metal: true,
              purity: true,
            },
          },
        },
        orderBy: {
          salesInvoice: {
            invoiceDate: 'desc',
          },
        },
      })

      if (items && items.length > 0) {
        return items.map(item => {
          const gross = Number(item.grossWeight || 0)
          const net = Number(item.netWeight || gross)
          const fine = Number(item.fineWeight || 0)
          const stone = Number(item.stoneWeight || 0)

          const category = item.design?.category || item.itemType || 'Jewellery'
          const metal = item.design?.metal || item.product?.metalType || (item.purity?.toLowerCase().includes('platinum') ? 'Platinum' : item.purity?.toLowerCase().includes('silver') ? 'Silver' : 'Gold')
          const purity = item.purity || item.design?.purity || item.product?.purity || '22K'
          const designRef = item.design?.designNumber ? (item.design.name ? `${item.design.designNumber} (${item.design.name})` : item.design.designNumber) : null

          return {
            id: item.id,
            invoiceId: item.salesInvoiceId,
            invoiceNumber: item.salesInvoice.invoiceNumber,
            purchaseDate: item.salesInvoice.invoiceDate ? item.salesInvoice.invoiceDate.toISOString().slice(0, 10) : new Date().toISOString().slice(0, 10),
            itemName: item.name || item.product?.name || 'Jewellery Item',
            itemDescription: item.name,
            category,
            metal,
            purity,
            grossWeight: gross,
            netWeight: net,
            fineWeight: fine,
            stoneWeight: stone,
            designRef,
            sku: item.sku || item.product?.sku || null,
            barcode: item.barcode || null,
            productId: item.productId || null,
            unitRate: Number(item.unitRate || 0),
            totalAmount: Number(item.totalAmount || 0),
          }
        })
      }
    } catch {
      // Database query failed or unseeded, fall back to in-memory store
    }

    // 2. Fall back to in-memory store (strictly scoped to this customerId)
    const matched = this.inMemoryPurchases.filter(p => p.customerId === customerId)
    return matched.map(({ customerId: _cid, ...p }) => p)
  }

  async createRepair(
    input: CreateRepairInput,
    customer: { id: string; name: string; phone: string },
    scope?: TenantScope
  ): Promise<RepairOrderRecord> {
    this.counter += 1
    const repairNo = `RPR-${this.counter}`
    const now = new Date().toISOString()
    const parsedExpDelivery = input.expectedDelivery ? new Date(input.expectedDelivery) : new Date()

    let assignedKarigarId: string | null = null
    let assignedKarigar: ArtisanSummary | null = null
    let assignedTo = (input.assignedTo || '').trim()

    if (input.assignedKarigarId) {
      const validated = await this.validateArtisan(input.assignedKarigarId, scope?.companyId, scope?.branchId)
      if (!validated) {
        throw new Error('Assigned artisan not found, inactive, or not eligible for this branch.')
      }
      assignedKarigarId = validated.id
      assignedKarigar = validated
      assignedTo = validated.name
    } else if (assignedTo) {
      const match =
        Array.from(this.extraArtisans.values()).find(
          a => a.status === 'ACTIVE' && (a.name.toLowerCase() === assignedTo.toLowerCase() || assignedTo.toLowerCase().includes(a.name.toLowerCase()))
        ) ||
        DEFAULT_ARTISANS.find(
          a => a.status === 'ACTIVE' && (a.name.toLowerCase() === assignedTo.toLowerCase() || assignedTo.toLowerCase().includes(a.name.toLowerCase()))
        )
      if (match) {
        assignedKarigarId = match.id
        assignedKarigar = match
      }
    }

    const newRepair: RepairOrderRecord = {
      id: `R-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      repairNo,
      customerId: customer.id,
      customer: customer.name,
      phone: customer.phone,
      item: input.item.trim(),
      category: input.category || 'Other',
      metal: input.metal || 'Gold',
      purity: input.purity || '22K',
      weight: typeof input.weight === 'number' ? input.weight : 0,
      problem: input.problem.trim(),
      photos: input.photos || [],
      estimate: 0,
      actualCost: 0,
      metalCost: 0,
      labourCost: 0,
      stoneCost: 0,
      otherCost: 0,
      advancePaid: 0,
      deliveredWeight: null,
      qcPassed: false,
      assignedTo,
      assignedKarigarId,
      assignedKarigar,
      status: 'RECEIVED',
      quoteStatus: 'PENDING',
      paymentMode: null,
      deliveredTo: null,
      receivedDate: now.slice(0, 10),
      expectedDelivery: input.expectedDelivery,
      deliveredDate: null,
      notes: (input.notes || '').trim(),
      deliveryNotes: null,
      companyId: scope?.companyId || null,
      branchId: scope?.branchId || null,
      originalInvoiceRef: input.originalInvoiceRef || null,
      originalPurchaseDate: input.originalPurchaseDate || null,
      originalWeight: typeof input.originalWeight === 'number' ? input.originalWeight : null,
      designRef: input.designRef || null,
      salesInvoiceItemId: input.salesInvoiceItemId || null,
      createdAt: now,
      updatedAt: now,
    }

    try {
      const createdDb = await prisma.repairOrder.create({
        data: {
          repairNo: newRepair.repairNo,
          customerId: customer.id,
          item: newRepair.item,
          category: newRepair.category,
          metal: newRepair.metal,
          purity: newRepair.purity,
          weight: newRepair.weight,
          problem: newRepair.problem,
          photos: newRepair.photos,
          estimate: newRepair.estimate ?? 0,
          actualCost: newRepair.actualCost ?? 0,
          metalCost: newRepair.metalCost ?? 0,
          labourCost: newRepair.labourCost ?? 0,
          stoneCost: newRepair.stoneCost ?? 0,
          otherCost: newRepair.otherCost ?? 0,
          advancePaid: newRepair.advancePaid ?? 0,
          assignedTo: newRepair.assignedTo,
          assignedKarigarId: newRepair.assignedKarigarId ?? null,
          assignedAt: newRepair.assignedKarigarId ? new Date() : null,
          status: newRepair.status,
          quoteStatus: newRepair.quoteStatus,
          expectedDelivery: parsedExpDelivery,
          notes: newRepair.notes,
          companyId: scope?.companyId || null,
          branchId: scope?.branchId || null,
          originalInvoiceRef: newRepair.originalInvoiceRef ?? null,
          originalPurchaseDate: newRepair.originalPurchaseDate ? new Date(newRepair.originalPurchaseDate) : null,
          originalWeight: newRepair.originalWeight ?? null,
          designRef: newRepair.designRef ?? null,
          salesInvoiceItemId: newRepair.salesInvoiceItemId ?? null,
        },
      })
      if (createdDb) {
        newRepair.id = createdDb.id
      }
    } catch {
      // In-memory fallback if DB unavailable or customer is not seeded in DB
    }

    this.inMemoryRepairs.unshift(newRepair)
    return newRepair
  }

  async updateRepair(id: string, input: UpdateRepairInput, scope?: TenantScope): Promise<RepairOrderRecord | null> {
    let idx = this.inMemoryRepairs.findIndex(r => r.id === id || r.repairNo === id)
    if (idx === -1) {
      const dbRecord = await this.getRepairById(id)
      if (dbRecord) {
        this.inMemoryRepairs.push(dbRecord)
        idx = this.inMemoryRepairs.length - 1
      } else {
        return null
      }
    }

    const existing = this.inMemoryRepairs[idx]
    if (!existing) return null

    const updated = {
      ...existing,
      updatedAt: new Date().toISOString(),
    } as RepairOrderRecord

    for (const [key, val] of Object.entries(input)) {
      if (val !== undefined) {
        (updated as any)[key] = val
      }
    }

    if (input.assignedKarigarId !== undefined) {
      if (input.assignedKarigarId) {
        const validated = await this.validateArtisan(input.assignedKarigarId, existing.companyId, existing.branchId)
        if (!validated) {
          throw new Error('Assigned artisan not found, inactive, or not eligible for this branch.')
        }
        updated.assignedKarigarId = validated.id
        updated.assignedKarigar = validated
        updated.assignedTo = validated.name
        if (!updated.assignedAt) {
          updated.assignedAt = new Date().toISOString()
        }
      } else {
        updated.assignedKarigarId = null
        updated.assignedKarigar = null
        updated.assignedTo = ''
        updated.assignedAt = null
      }
    } else if (input.assignedTo !== undefined) {
      updated.assignedTo = input.assignedTo
      if (input.assignedTo) {
        const match =
          Array.from(this.extraArtisans.values()).find(
            a => a.status === 'ACTIVE' && (a.name.toLowerCase() === input.assignedTo!.toLowerCase() || input.assignedTo!.toLowerCase().includes(a.name.toLowerCase()))
          ) ||
          DEFAULT_ARTISANS.find(
            a => a.status === 'ACTIVE' && (a.name.toLowerCase() === input.assignedTo!.toLowerCase() || input.assignedTo!.toLowerCase().includes(a.name.toLowerCase()))
          )
        if (match) {
          updated.assignedKarigarId = match.id
          updated.assignedKarigar = match
          if (!updated.assignedAt) {
            updated.assignedAt = new Date().toISOString()
          }
        }
      } else {
        updated.assignedKarigarId = null
        updated.assignedKarigar = null
        updated.assignedAt = null
      }
    }

    // Automatically sync quotation status with lifecycle status
    if (
      (updated.status === 'APPROVED' ||
        updated.status === 'ASSIGNED' ||
        updated.status === 'IN_REPAIR' ||
        updated.status === 'QC' ||
        updated.status === 'READY' ||
        updated.status === 'DELIVERED') &&
      input.quoteStatus === undefined
    ) {
      updated.quoteStatus = 'APPROVED'
    } else if (updated.status === 'ESTIMATE' && input.quoteStatus === undefined && updated.quoteStatus !== 'APPROVED') {
      updated.quoteStatus = 'SENT'
    }

    // Persist to Postgres database
    try {
      await prisma.repairOrder.update({
        where: { id: existing.id },
        data: {
          status: updated.status,
          quoteStatus: updated.quoteStatus,
          ...(input.estimate !== undefined ? { estimate: input.estimate } : {}),
          ...(input.actualCost !== undefined ? { actualCost: input.actualCost } : {}),
          ...(input.metalCost !== undefined ? { metalCost: input.metalCost } : {}),
          ...(input.labourCost !== undefined ? { labourCost: input.labourCost } : {}),
          ...(input.stoneCost !== undefined ? { stoneCost: input.stoneCost } : {}),
          ...(input.otherCost !== undefined ? { otherCost: input.otherCost } : {}),
          ...(input.advancePaid !== undefined ? { advancePaid: input.advancePaid } : {}),
          ...(input.deliveredWeight !== undefined ? { deliveredWeight: input.deliveredWeight } : {}),
          ...(input.qcPassed !== undefined ? { qcPassed: input.qcPassed } : {}),
          ...(input.qcPassedDate !== undefined ? { qcPassedDate: input.qcPassedDate ? new Date(input.qcPassedDate) : null } : {}),
          ...(input.qcNotes !== undefined ? { qcNotes: input.qcNotes } : {}),
          ...(input.materialsAdded !== undefined ? { materialsAdded: input.materialsAdded } : {}),
          ...(input.materialsRemoved !== undefined ? { materialsRemoved: input.materialsRemoved } : {}),
          ...(input.weightDifference !== undefined ? { weightDifference: input.weightDifference } : {}),
          ...(input.assignedTo !== undefined ? { assignedTo: updated.assignedTo } : {}),
          ...(input.assignedKarigarId !== undefined ? { assignedKarigarId: updated.assignedKarigarId ?? null } : {}),
          ...(updated.assignedAt ? { assignedAt: new Date(updated.assignedAt) } : {}),
          ...(input.notes !== undefined ? { notes: input.notes } : {}),
          ...(input.deliveryNotes !== undefined ? { deliveryNotes: input.deliveryNotes } : {}),
          ...(input.paymentMode !== undefined ? { paymentMode: input.paymentMode } : {}),
          ...(input.deliveredTo !== undefined ? { deliveredTo: input.deliveredTo } : {}),
          ...(input.deliveredDate !== undefined ? { deliveredDate: input.deliveredDate ? new Date(input.deliveredDate) : null } : {}),
        },
      })
    } catch {
      // Offline fallback
    }

    this.inMemoryRepairs[idx] = updated
    return updated
  }

  async assignArtisan(
    repairId: string,
    karigarId: string,
    scope?: TenantScope,
    notes?: string
  ): Promise<RepairOrderRecord> {
    const repair = await this.getRepairById(repairId)
    if (!repair) {
      throw new Error(`Repair order ${repairId} not found`)
    }

    if (scope?.companyId && repair.companyId && repair.companyId !== scope.companyId) {
      throw new Error('Access denied: Company tenant mismatch')
    }

    if (repair.quoteStatus === 'REJECTED') {
      throw new Error('Rejected quotations cannot be assigned.')
    }

    if (repair.quoteStatus !== 'APPROVED' && !['APPROVED', 'ASSIGNED', 'IN_REPAIR', 'QC', 'READY'].includes(repair.status)) {
      throw new Error('Quotations must be approved before assigning an artisan for repair execution.')
    }

    if (repair.status === 'DELIVERED') {
      throw new Error('Delivered repairs cannot be reassigned.')
    }

    const artisan = await this.validateArtisan(karigarId, scope?.companyId || repair.companyId, scope?.branchId || repair.branchId)
    if (!artisan) {
      throw new Error('The selected artisan is either inactive, suspended, or not eligible for this branch.')
    }

    // Idempotent duplicate check
    if (repair.assignedKarigarId === artisan.id && (repair.status === 'ASSIGNED' || repair.status === 'IN_REPAIR')) {
      return repair
    }

    const now = new Date().toISOString()
    const updatedNotes = notes
      ? (repair.notes ? `${repair.notes}\n[Assigned to ${artisan.name}]: ${notes}` : `[Assigned to ${artisan.name}]: ${notes}`)
      : repair.notes

    const updated = await this.updateRepair(repair.id, {
      assignedKarigarId: artisan.id,
      assignedTo: artisan.name,
      assignedAt: now,
      status: repair.status === 'IN_REPAIR' ? 'IN_REPAIR' : 'ASSIGNED',
      notes: updatedNotes,
    })

    if (!updated) {
      throw new Error(`Failed to assign repair ${repairId}`)
    }
    return updated
  }

  async startRepair(
    repairId: string,
    scope?: TenantScope
  ): Promise<RepairOrderRecord> {
    const repair = await this.getRepairById(repairId)
    if (!repair) {
      throw new Error(`Repair order ${repairId} not found`)
    }
    if (scope?.companyId && repair.companyId && repair.companyId !== scope.companyId) {
      throw new Error('Access denied: Company tenant mismatch')
    }
    if (!repair.assignedKarigarId) {
      throw new Error('An active artisan must be assigned before starting repair work.')
    }
    const isApproved =
      repair.status === 'APPROVED' ||
      repair.quoteStatus === 'APPROVED' ||
      repair.status === 'ASSIGNED' ||
      repair.status === 'IN_REPAIR'
    if (!isApproved) {
      throw new Error('Repair quotation must be approved before work can begin.')
    }
    const updated = await this.updateRepair(repair.id, {
      status: 'IN_REPAIR',
    })
    if (!updated) {
      throw new Error(`Failed to start repair ${repairId}`)
    }
    return updated
  }

  async submitQc(
    repairId: string,
    input: { passed: boolean; deliveredWeight?: number; notes?: string; materialsAdded?: any[]; materialsRemoved?: any[] },
    scope?: TenantScope
  ): Promise<RepairOrderRecord> {
    const repair = await this.getRepairById(repairId)
    if (!repair) {
      throw new Error(`Repair order ${repairId} not found`)
    }
    if (scope?.companyId && repair.companyId && repair.companyId !== scope.companyId) {
      throw new Error('Access denied: Company tenant mismatch')
    }
    if (repair.status !== 'IN_REPAIR' && repair.status !== 'QC') {
      throw new Error('Repair must be in repair or under inspection before submitting QC results.')
    }

    const now = new Date().toISOString()
    if (input.passed) {
      if (typeof input.deliveredWeight !== 'number' || input.deliveredWeight <= 0) {
        throw new Error('Final delivered weight must be recorded for quality check approval.')
      }
      const origWt = repair.originalWeight ?? repair.weight
      const weightDiff = Number((input.deliveredWeight - origWt).toFixed(3))
      const updated = await this.updateRepair(repair.id, {
        status: 'READY',
        qcPassed: true,
        qcPassedDate: now,
        deliveredWeight: input.deliveredWeight,
        weightDifference: weightDiff,
        qcNotes: input.notes || 'QC Passed. Ready for delivery.',
        materialsAdded: input.materialsAdded,
        materialsRemoved: input.materialsRemoved,
      })
      if (!updated) throw new Error(`Failed to complete QC for ${repairId}`)
      return updated
    } else {
      const updated = await this.updateRepair(repair.id, {
        status: 'IN_REPAIR',
        qcPassed: false,
        qcNotes: input.notes || 'QC Failed. Returned to artisan for rework.',
      })
      if (!updated) throw new Error(`Failed to update QC for ${repairId}`)
      return updated
    }
  }

  async deliverRepair(
    repairId: string,
    input: DeliverRepairInput,
    scope?: TenantScope
  ): Promise<RepairOrderRecord> {
    const repair = await this.getRepairById(repairId)
    if (!repair) {
      throw new Error(`Repair order ${repairId} not found`)
    }
    // Prevent duplicate settlement / delivery
    if (repair.status === 'DELIVERED') {
      throw new Error(`Repair order ${repair.repairNo} has already been delivered and settled.`)
    }
    if (scope?.companyId && repair.companyId && repair.companyId !== scope.companyId) {
      throw new Error('Access denied: Company tenant mismatch')
    }
    if (scope?.branchId && repair.branchId && repair.branchId !== scope.branchId) {
      throw new Error('Access denied: Branch tenant mismatch')
    }
    if (repair.status !== 'READY') {
      throw new Error('Repair order must pass QC and be in READY status before customer delivery.')
    }

    const now = new Date().toISOString()
    const totalCost = repair.actualCost > 0 ? repair.actualCost : (repair.estimate || 0)
    const advance = repair.advancePaid || 0
    const balanceDue = Math.max(0, Number((totalCost - advance).toFixed(2)))

    let amountToCollect = 0
    let finalPaymentMode = input.paymentMode ? input.paymentMode.toUpperCase() : 'CASH'
    const splitRecords: SplitPaymentLine[] = []

    if (balanceDue === 0) {
      // Full amount pre-settled
      amountToCollect = 0
      finalPaymentMode = input.paymentMode?.toUpperCase() || repair.paymentMode || 'CUSTOMER_ADVANCE'
    } else {
      if (input.splitPayments && input.splitPayments.length > 0) {
        let sum = 0
        for (const line of input.splitPayments) {
          const lineAmt = Number(line.amount || 0)
          if (isNaN(lineAmt) || lineAmt <= 0) {
            throw new Error('Each split payment entry must have an amount greater than zero.')
          }
          if (!line.paymentMode) {
            throw new Error('Each split payment entry must specify a valid payment method.')
          }
          sum += lineAmt
          splitRecords.push({
            paymentMode: line.paymentMode,
            amount: Number(lineAmt.toFixed(2)),
            referenceNo: line.referenceNo ?? undefined,
            notes: line.notes ?? undefined,
          })
        }
        sum = Number(sum.toFixed(2))
        if (sum < balanceDue) {
          throw new Error(`Underpayment not allowed. Outstanding balance of ₹${balanceDue.toLocaleString('en-IN')} must be settled in full to complete delivery (collected ₹${sum.toLocaleString('en-IN')}).`)
        }
        if (sum > balanceDue) {
          throw new Error(`Overpayment not allowed. Collected amount ₹${sum.toLocaleString('en-IN')} exceeds outstanding balance of ₹${balanceDue.toLocaleString('en-IN')}.`)
        }
        amountToCollect = sum
        finalPaymentMode = 'SPLIT'
      } else {
        if (input.amountPaid === undefined || input.amountPaid === null || isNaN(Number(input.amountPaid))) {
          throw new Error(`Payment required. Outstanding balance of ₹${balanceDue.toLocaleString('en-IN')} must be collected before delivery.`)
        }
        const singleAmt = Number(Number(input.amountPaid).toFixed(2))
        if (singleAmt < balanceDue) {
          throw new Error(`Underpayment not allowed. Outstanding balance of ₹${balanceDue.toLocaleString('en-IN')} must be settled in full to complete delivery (collected ₹${singleAmt.toLocaleString('en-IN')}).`)
        }
        if (singleAmt > balanceDue) {
          throw new Error(`Overpayment not allowed. Collected amount ₹${singleAmt.toLocaleString('en-IN')} exceeds outstanding balance of ₹${balanceDue.toLocaleString('en-IN')}.`)
        }
        if (!input.paymentMode) {
          throw new Error('Payment method is required.')
        }
        const validModes = ['CASH', 'UPI', 'CARD', 'BANK_TRANSFER', 'CHEQUE', 'NET_BANKING', 'CUSTOMER_ADVANCE', 'SPLIT']
        if (!validModes.includes(input.paymentMode.toUpperCase())) {
          throw new Error(`Invalid payment method: ${input.paymentMode}`)
        }
        amountToCollect = singleAmt
        finalPaymentMode = input.paymentMode.toUpperCase()
      }
    }

    const newAdvance = Number((advance + amountToCollect).toFixed(2))
    const deliveredWeight = input.deliveredWeight ?? repair.deliveredWeight ?? repair.weight

    // Format delivery notes to include payment receipt references
    let fullNotes = input.deliveryNotes || repair.deliveryNotes || ''
    if (amountToCollect > 0) {
      if (finalPaymentMode === 'SPLIT' && splitRecords.length > 0) {
        const splitSummary = splitRecords.map(r => `${r.paymentMode}: ₹${r.amount}${r.referenceNo ? ` (Ref: ${r.referenceNo})` : ''}`).join(', ')
        fullNotes = fullNotes ? `${fullNotes} | Split Settlement: [${splitSummary}]` : `Split Settlement: [${splitSummary}]`
      } else if (input.referenceNo) {
        fullNotes = fullNotes ? `${fullNotes} | ${finalPaymentMode} Ref: ${input.referenceNo}` : `${finalPaymentMode} Ref: ${input.referenceNo}`
      }
    }

    // ─── PostgreSQL Transactional Persistence ───
    try {
      await prisma.$transaction(async (tx) => {
        // 1. Update RepairOrder
        await tx.repairOrder.update({
          where: { id: repair.id },
          data: {
            status: 'DELIVERED',
            deliveredDate: new Date(now),
            deliveredTo: input.deliveredTo || repair.customer,
            advancePaid: newAdvance,
            paymentMode: finalPaymentMode,
            deliveryNotes: fullNotes,
            deliveredWeight,
          },
        })

        // 2. Persist SalesPayment and CustomerLedger if customer exists in DB and payment > 0
        const dbCustomer = await tx.customer.findFirst({
          where: { id: repair.customerId },
        })

        if (dbCustomer && amountToCollect > 0) {
          const defaultCompany = await tx.company.findFirst()
          const companyId = repair.companyId || dbCustomer.companyId || defaultCompany?.id

          if (companyId) {
            if (finalPaymentMode === 'SPLIT' && splitRecords.length > 0) {
              for (let i = 0; i < splitRecords.length; i++) {
                const line = splitRecords[i]
                if (!line) continue
                const payNum = `PAY-RPR-${repair.repairNo}-${i + 1}-${Date.now().toString(36).toUpperCase()}`
                await tx.salesPayment.create({
                  data: {
                    paymentNumber: payNum,
                    companyId,
                    branchId: repair.branchId || dbCustomer.branchId || null,
                    customerId: dbCustomer.id,
                    paymentDate: new Date(now),
                    paymentMode: line.paymentMode,
                    referenceNo: line.referenceNo || null,
                    amount: line.amount,
                    notes: `Repair ${repair.repairNo} split settlement (${line.paymentMode})`,
                  },
                })
              }
            } else {
              const payNum = `PAY-RPR-${repair.repairNo}-${Date.now().toString(36).toUpperCase()}`
              await tx.salesPayment.create({
                data: {
                  paymentNumber: payNum,
                  companyId,
                  branchId: repair.branchId || dbCustomer.branchId || null,
                  customerId: dbCustomer.id,
                  paymentDate: new Date(now),
                  paymentMode: finalPaymentMode,
                  referenceNo: input.referenceNo || null,
                  amount: amountToCollect,
                  notes: `Repair ${repair.repairNo} delivery balance settlement`,
                },
              })
            }

            // CustomerLedger
            const ledgerNum = `CL-RPR-${repair.repairNo}-${Date.now().toString(36).toUpperCase()}`
            await tx.customerLedger.create({
              data: {
                transactionNumber: ledgerNum,
                companyId,
                branchId: repair.branchId || dbCustomer.branchId || null,
                customerId: dbCustomer.id,
                transactionDate: new Date(now),
                transactionType: 'CUSTOMER_PAYMENT',
                referenceType: 'REPAIR_ORDER',
                referenceId: repair.id,
                debitAmount: 0,
                creditAmount: amountToCollect,
                balanceAmount: 0,
                notes: `Repair ${repair.repairNo} balance settlement payment (${finalPaymentMode})`,
              },
            })

            // Automatic Accounting Journal Entry
            await accountingEngine.postRepairDelivery({
              id: repair.id,
              companyId,
              branchId: repair.branchId || dbCustomer.branchId || null,
              repairNo: repair.repairNo,
              customerId: dbCustomer.id,
              totalCost: Number(totalCost || 0),
              advancePaid: Number(repair.advancePaid || 0),
              balanceCollected: amountToCollect,
              paymentMode: finalPaymentMode,
            }, tx)
          }
        }
      })
    } catch {
      // Offline fallback
    }

    const updated = await this.updateRepair(repair.id, {
      status: 'DELIVERED',
      deliveredDate: now.slice(0, 10),
      deliveredTo: input.deliveredTo || repair.customer,
      advancePaid: newAdvance,
      deliveryNotes: fullNotes,
      paymentMode: finalPaymentMode,
      deliveredWeight,
    })
    if (!updated) throw new Error(`Failed to deliver repair ${repairId}`)
    return updated
  }

  async listApprovedRepairs(scope?: TenantScope): Promise<RepairOrderRecord[]> {
    const all = await this.listRepairs(scope)
    return all.filter(r =>
      (r.status === 'APPROVED' || r.quoteStatus === 'APPROVED' || ['ASSIGNED', 'IN_REPAIR', 'QC', 'READY'].includes(r.status)) &&
      r.status !== 'DELIVERED'
    )
  }

  async listRepairsByArtisan(
    karigarId: string,
    scope?: TenantScope
  ): Promise<RepairOrderRecord[]> {
    const all = await this.listRepairs(scope)
    return all.filter(r => r.assignedKarigarId === karigarId)
  }
}

export const repairsRepository = new RepairsRepository()
