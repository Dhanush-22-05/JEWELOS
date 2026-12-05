import assert from 'node:assert/strict'
import { test, beforeEach } from 'node:test'
import { repairsRepository } from './repairs.repository'
import { repairsController } from './repairs.controller'

function createMockRes() {
  const res: any = {
    statusCode: 200,
    data: null,
    status(code: number) {
      this.statusCode = code
      return this
    },
    json(payload: any) {
      this.data = payload
      return this
    },
  }
  return res
}

beforeEach(() => {
  repairsRepository.reset()
})

test('repairsRepository.validateCustomer validates canonical customer directory existence', async () => {
  // Empty or non-string customerId
  const emptyRes = await repairsRepository.validateCustomer('')
  assert.equal(emptyRes, null)

  // Non-existent customer
  const missingRes = await repairsRepository.validateCustomer('NON_EXISTENT_ID')
  assert.equal(missingRes, null)

  // Seed / canonical customer from directory
  const validRes = await repairsRepository.validateCustomer('C001')
  assert.ok(validRes)
  assert.equal(validRes.id, 'C001')
  assert.equal(validRes.name, 'Arun Kumar')
  assert.equal(validRes.phone, '9876543210')

  // Dynamic registered customer
  repairsRepository.addTestCustomer({ id: 'C999', name: 'Kavitha Devi', phone: '9123456789' })
  const dynamicRes = await repairsRepository.validateCustomer('C999')
  assert.ok(dynamicRes)
  assert.equal(dynamicRes.id, 'C999')
  assert.equal(dynamicRes.name, 'Kavitha Devi')
  assert.equal(dynamicRes.phone, '9123456789')
})

test('repairsController.createRepair rejects requests with missing or unlinked customer', async () => {
  // 1. Missing customerId
  const req1: any = {
    user: { companyId: 'comp-1', branchId: 'br-1' },
    body: {
      item: 'Gold Bangle',
      problem: 'Broken hinge',
      expectedDelivery: '2026-09-01',
    },
  }
  const res1 = createMockRes()
  await repairsController.createRepair(req1, res1)
  assert.equal(res1.statusCode, 400)
  assert.equal(res1.data.code, 'CUSTOMER_REQUIRED')

  // 2. Non-existent customerId (unlinked or arbitrary string)
  const req2: any = {
    user: { companyId: 'comp-1', branchId: 'br-1' },
    body: {
      customerId: 'FAKE_CUSTOMER_123',
      item: 'Gold Bangle',
      problem: 'Broken hinge',
      expectedDelivery: '2026-09-01',
    },
  }
  const res2 = createMockRes()
  await repairsController.createRepair(req2, res2)
  assert.equal(res2.statusCode, 400)
  assert.equal(res2.data.code, 'CUSTOMER_NOT_FOUND')
})

test('repairsController.createRepair validates mandatory fields (item, problem, expectedDelivery)', async () => {
  // Missing item description
  const req1: any = {
    user: { companyId: 'comp-1' },
    body: {
      customerId: 'C002',
      item: '',
      problem: 'Prong bent',
      expectedDelivery: '2026-09-01',
    },
  }
  const res1 = createMockRes()
  await repairsController.createRepair(req1, res1)
  assert.equal(res1.statusCode, 400)
  assert.equal(res1.data.code, 'INVALID_REQUEST')
  assert.match(res1.data.message, /Jewellery item description is required/)

  // Missing problem description
  const req2: any = {
    user: { companyId: 'comp-1' },
    body: {
      customerId: 'C002',
      item: 'Diamond Ring',
      problem: '',
      expectedDelivery: '2026-09-01',
    },
  }
  const res2 = createMockRes()
  await repairsController.createRepair(req2, res2)
  assert.equal(res2.statusCode, 400)
  assert.match(res2.data.message, /Problem \/ defect description is required/)

  // Missing expectedDelivery
  const req3: any = {
    user: { companyId: 'comp-1' },
    body: {
      customerId: 'C002',
      item: 'Diamond Ring',
      problem: 'Prong bent',
      expectedDelivery: '',
    },
  }
  const res3 = createMockRes()
  await repairsController.createRepair(req3, res3)
  assert.equal(res3.statusCode, 400)
  assert.match(res3.data.message, /Expected delivery date is required/)
})

test('repairsController.createRepair successfully creates repair order bound to canonical customer', async () => {
  const req: any = {
    user: { companyId: 'comp-1', branchId: 'br-1' },
    body: {
      customerId: 'C002',
      item: 'Ruby Necklace (repair)',
      category: 'Necklaces',
      metal: 'Gold',
      purity: '22K',
      weight: 32.5,
      problem: 'Center stone setting needs tightening',
      expectedDelivery: '2026-09-10',
      assignedTo: 'Vikram (Setter)',
      notes: 'Customer attending family wedding on 12th',
    },
  }
  const res = createMockRes()
  await repairsController.createRepair(req, res)

  assert.equal(res.statusCode, 201)
  assert.ok(res.data.id)
  assert.match(res.data.repairNo, /^RPR-\d+$/)
  assert.equal(res.data.customerId, 'C002')
  // Verified that canonical customer name & phone are populated from directory
  assert.equal(res.data.customer, 'Priya Mehta')
  assert.equal(res.data.phone, '9845123456')
  assert.equal(res.data.item, 'Ruby Necklace (repair)')
  assert.equal(res.data.weight, 32.5)
  assert.equal(res.data.status, 'RECEIVED')
  assert.equal(res.data.quoteStatus, 'PENDING')
})

test('repairsController.listRepairs and updateRepair workflow', async () => {
  // List
  const listReq: any = { user: { companyId: 'comp-1' } }
  const listRes = createMockRes()
  await repairsController.listRepairs(listReq, listRes)
  assert.equal(listRes.statusCode, 200)
  assert.ok(Array.isArray(listRes.data))
  assert.ok(listRes.data.length >= 8)

  // Update status & quotation
  const updateReq: any = {
    params: { id: 'R001' },
    body: {
      status: 'APPROVED',
      quoteStatus: 'APPROVED',
      estimate: 4000,
      advancePaid: 1500,
    },
  }
  const updateRes = createMockRes()
  await repairsController.updateRepair(updateReq, updateRes)
  assert.equal(updateRes.statusCode, 200)
  assert.equal(updateRes.data.status, 'APPROVED')
  assert.equal(updateRes.data.quoteStatus, 'APPROVED')
  assert.equal(updateRes.data.estimate, 4000)
  assert.equal(updateRes.data.advancePaid, 1500)
})

test('repairsRepository.getCustomerPurchases retrieves customer-specific purchase history and isolates customers', async () => {
  // 1. Customer C001 should retrieve multiple purchases across invoices
  const c001Purchases = await repairsRepository.getCustomerPurchases('C001')
  assert.ok(Array.isArray(c001Purchases))
  assert.ok(c001Purchases.length >= 2)
  assert.ok(c001Purchases.some(p => p.invoiceNumber === 'INV-2025-0842' && p.category === 'Necklaces'))
  assert.ok(c001Purchases.some(p => p.invoiceNumber === 'INV-2026-0120' && p.category === 'Earrings'))

  // 2. Customer C002 should retrieve Priya Mehta's purchases only
  const c002Purchases = await repairsRepository.getCustomerPurchases('C002')
  assert.ok(c002Purchases.some(p => p.invoiceNumber === 'INV-2025-0914' && p.category === 'Rings'))

  // 3. Customer isolation: Customer C001 purchases must not contain Customer C002 items
  const c001Invoices = c001Purchases.map(p => p.invoiceNumber)
  assert.ok(!c001Invoices.includes('INV-2025-0914'))

  // 4. Customer with zero purchase history returns empty array
  const zeroPurchases = await repairsRepository.getCustomerPurchases('C_ZERO_HISTORY')
  assert.deepEqual(zeroPurchases, [])

  // 5. Empty or missing customer ID returns empty array
  const emptyPurchases = await repairsRepository.getCustomerPurchases('')
  assert.deepEqual(emptyPurchases, [])
})

test('repairsController.getCustomerPurchases returns 200 with purchases and validates customerId parameter', async () => {
  // 1. Valid customer with purchases
  const req1: any = {
    params: { customerId: 'C001' },
    user: { companyId: 'comp-1' },
  }
  const res1 = createMockRes()
  await repairsController.getCustomerPurchases(req1, res1)
  assert.equal(res1.statusCode, 200)
  assert.ok(Array.isArray(res1.data))
  assert.ok(res1.data.length >= 2)
  assert.equal(res1.data[0].category, 'Necklaces')
  assert.equal(res1.data[0].metal, 'Gold')
  assert.equal(res1.data[0].purity, '22K')
  assert.equal(res1.data[0].grossWeight, 45.2)

  // 2. Missing customerId in params
  const req2: any = {
    params: { customerId: '   ' },
    user: { companyId: 'comp-1' },
  }
  const res2 = createMockRes()
  await repairsController.getCustomerPurchases(req2, res2)
  assert.equal(res2.statusCode, 400)
  assert.equal(res2.data.code, 'INVALID_REQUEST')
})

test('repairsController.createRepair persists historical purchase linkage and keeps repair fields editable', async () => {
  // Scenario 1: Repair created from a historical jewellery purchase
  const req1: any = {
    user: { companyId: 'comp-1', branchId: 'br-1' },
    body: {
      customerId: 'C001',
      item: '22K Traditional Bridal Gold Necklace (Heritage Collection)',
      category: 'Necklaces',
      metal: 'Gold',
      purity: '22K',
      weight: 44.850, // Intake weight measured during intake (different from purchase weight)
      problem: 'Chain link separated near clasp, needs laser welding',
      expectedDelivery: '2026-09-15',
      assignedTo: 'Rajesh (Gold Smith)',
      notes: 'Customer provided original purchase invoice',
      // Auto-populated historical purchase fields
      originalInvoiceRef: 'INV-2025-0842',
      originalPurchaseDate: '2025-11-15',
      originalWeight: 45.200, // Original purchase weight
      designRef: 'DSG-NK-101',
      salesInvoiceItemId: 'PI-101',
    },
  }
  const res1 = createMockRes()
  await repairsController.createRepair(req1, res1)

  assert.equal(res1.statusCode, 201)
  assert.equal(res1.data.customerId, 'C001')
  assert.equal(res1.data.customer, 'Arun Kumar')
  assert.equal(res1.data.weight, 44.850) // Intake weight
  assert.equal(res1.data.originalWeight, 45.200) // Historical purchase weight preserved separately!
  assert.equal(res1.data.originalInvoiceRef, 'INV-2025-0842')
  assert.equal(res1.data.originalPurchaseDate, '2025-11-15')
  assert.equal(res1.data.designRef, 'DSG-NK-101')
  assert.equal(res1.data.salesInvoiceItemId, 'PI-101')

  // Scenario 2: Manual entry for external jewellery without purchase history
  const req2: any = {
    user: { companyId: 'comp-1', branchId: 'br-1' },
    body: {
      customerId: 'C004',
      item: 'Vintage Silver Spoon (custom heirloom)',
      category: 'Other',
      metal: 'Silver',
      purity: '925 Silver',
      weight: 15.000,
      problem: 'Dent on bowl rim',
      expectedDelivery: '2026-09-20',
      assignedTo: 'Sanjay (Plating)',
    },
  }
  const res2 = createMockRes()
  await repairsController.createRepair(req2, res2)

  assert.equal(res2.statusCode, 201)
  assert.equal(res2.data.customerId, 'C004')
  assert.equal(res2.data.originalInvoiceRef, null)
  assert.equal(res2.data.salesInvoiceItemId, null)
  assert.equal(res2.data.originalWeight, null)
})

test('repairsRepository.validateArtisan validates active karigars and rejects inactive/ineligible artisans', async () => {
  // 1. Valid active seed artisan (Contract worker)
  const art1 = await repairsRepository.validateArtisan('K101')
  assert.ok(art1)
  assert.equal(art1.id, 'K101')
  assert.equal(art1.name, 'Rajesh (Gold Smith)')
  assert.equal(art1.artisanType, 'CONTRACT_WORKER')

  // 2. Valid active permanent employee artisan
  const art3 = await repairsRepository.validateArtisan('K103')
  assert.ok(art3)
  assert.equal(art3.id, 'K103')
  assert.equal(art3.artisanType, 'PERMANENT_EMPLOYEE')

  // 3. Inactive artisan is rejected
  const inactiveArt = await repairsRepository.validateArtisan('K104')
  assert.equal(inactiveArt, null)

  // 4. Non-existent artisan is rejected
  const fakeArt = await repairsRepository.validateArtisan('NON_EXISTENT_ARTISAN')
  assert.equal(fakeArt, null)

  // 5. Branch-scoped artisan check
  repairsRepository.addTestArtisan({
    id: 'K-BR1-ONLY',
    code: 'ART-BR1',
    name: 'Branch 1 Master Setter',
    artisanType: 'CONTRACT_WORKER',
    specialization: 'Setting',
    phone: '9811122233',
    status: 'ACTIVE',
    branchId: 'br-1',
  })

  // Same branch allowed
  const allowedBr1 = await repairsRepository.validateArtisan('K-BR1-ONLY', 'comp-1', 'br-1')
  assert.ok(allowedBr1)
  assert.equal(allowedBr1.name, 'Branch 1 Master Setter')

  // Different branch rejected
  const rejectedBr2 = await repairsRepository.validateArtisan('K-BR1-ONLY', 'comp-1', 'br-2')
  assert.equal(rejectedBr2, null)
})

test('repairsController.listActiveArtisans returns only active artisans and filters by branch', async () => {
  const req: any = {
    user: { companyId: 'comp-1', branchId: 'br-1' },
    query: {},
  }
  const res = createMockRes()
  await repairsController.listActiveArtisans(req, res)

  assert.equal(res.statusCode, 200)
  assert.ok(Array.isArray(res.data))
  assert.ok(res.data.length >= 3)
  // Ensure inactive K104 is not listed
  assert.equal(res.data.some((a: any) => a.id === 'K104'), false)
  // Ensure active K101 is listed
  assert.equal(res.data.some((a: any) => a.id === 'K101'), true)
})

test('repairsController.createRepair with assignedKarigarId binds artisan and rejects invalid artisan', async () => {
  // 1. Success case: create repair with valid active artisan
  const req1: any = {
    user: { companyId: 'comp-1', branchId: 'br-1' },
    body: {
      customerId: 'C001',
      item: 'Gold Ring',
      problem: 'Sizing',
      expectedDelivery: '2026-09-20',
      assignedKarigarId: 'K101',
    },
  }
  const res1 = createMockRes()
  await repairsController.createRepair(req1, res1)

  assert.equal(res1.statusCode, 201)
  assert.equal(res1.data.assignedKarigarId, 'K101')
  assert.equal(res1.data.assignedTo, 'Rajesh (Gold Smith)')
  assert.ok(res1.data.assignedKarigar)
  assert.equal(res1.data.assignedKarigar.id, 'K101')
  assert.equal(res1.data.assignedKarigar.artisanType, 'CONTRACT_WORKER')

  // 2. Error case: create repair with inactive artisan (K104)
  const req2: any = {
    user: { companyId: 'comp-1', branchId: 'br-1' },
    body: {
      customerId: 'C001',
      item: 'Gold Ring',
      problem: 'Sizing',
      expectedDelivery: '2026-09-20',
      assignedKarigarId: 'K104',
    },
  }
  const res2 = createMockRes()
  await repairsController.createRepair(req2, res2)

  assert.equal(res2.statusCode, 400)
  assert.equal(res2.data.code, 'INVALID_ARTISAN')

  // 3. Error case: create repair with non-existent artisan ID
  const req3: any = {
    user: { companyId: 'comp-1', branchId: 'br-1' },
    body: {
      customerId: 'C001',
      item: 'Gold Ring',
      problem: 'Sizing',
      expectedDelivery: '2026-09-20',
      assignedKarigarId: 'UNKNOWN_999',
    },
  }
  const res3 = createMockRes()
  await repairsController.createRepair(req3, res3)

  assert.equal(res3.statusCode, 400)
  assert.equal(res3.data.code, 'INVALID_ARTISAN')
})

test('repairsController.updateRepair reassigns active artisan and allows unassigning', async () => {
  // Start with RPR-1003 (which is unassigned)
  const req1: any = {
    user: { companyId: 'comp-1', branchId: 'br-1' },
    params: { id: 'RPR-1003' },
    body: {
      assignedKarigarId: 'K102',
    },
  }
  const res1 = createMockRes()
  await repairsController.updateRepair(req1, res1)

  assert.equal(res1.statusCode, 200)
  assert.equal(res1.data.assignedKarigarId, 'K102')
  assert.equal(res1.data.assignedTo, 'Vikram (Setter)')
  assert.equal(res1.data.assignedKarigar?.artisanType, 'EXTERNAL_ARTISAN')

  // Now unassign by passing assignedKarigarId: null
  const req2: any = {
    user: { companyId: 'comp-1', branchId: 'br-1' },
    params: { id: 'RPR-1003' },
    body: {
      assignedKarigarId: null,
    },
  }
  const res2 = createMockRes()
  await repairsController.updateRepair(req2, res2)

  assert.equal(res2.statusCode, 200)
  assert.equal(res2.data.assignedKarigarId, null)
  assert.equal(res2.data.assignedTo, '')
  assert.equal(res2.data.assignedKarigar, null)
})

test('repairsController.assignArtisan assigns an active artisan to an intake/estimate repair job (RPR-1003)', async () => {
  await repairsRepository.updateRepair('R003', { quoteStatus: 'APPROVED', status: 'APPROVED' })
  const req1: any = {
    user: { companyId: 'comp-1', branchId: 'br-1', role: 'ADMIN' },
    params: { id: 'RPR-1003' },
    body: {
      karigarId: 'K101',
      notes: 'Please reduce bangle size from 2.6 to 2.4 with care for filigree',
    },
  }
  const res1 = createMockRes()
  await repairsController.assignArtisan(req1, res1)

  assert.equal(res1.statusCode, 200)
  assert.equal(res1.data.assignedKarigarId, 'K101')
  assert.equal(res1.data.assignedTo, 'Rajesh (Gold Smith)')
  assert.equal(res1.data.status, 'ASSIGNED')
})


