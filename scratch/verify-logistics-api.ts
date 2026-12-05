import '../backend/node_modules/dotenv/config'
import assert from 'node:assert/strict'
import { randomUUID } from 'crypto'
import jwt from '../backend/node_modules/jsonwebtoken'
import { prisma } from '../backend/src/lib/prisma'

const API_BASE = 'http://localhost:3000/api/v1'

async function apiRequest(method: string, path: string, token: string, branchId?: string, body?: unknown) {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  }
  if (branchId) headers['x-branch-id'] = branchId
  const res = await fetch(`${API_BASE}${path}`, {
    method,
    headers,
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  })
  const json = await res.json().catch(() => ({}))
  return { status: res.status, json }
}

async function main() {
  const secret = process.env.JWT_SECRET
  if (!secret) throw new Error('JWT_SECRET not loaded from .env')
  const user = await prisma.user.findFirst({
    where: {
      role: { in: ['OWNER', 'SUPER_ADMIN', 'ADMIN'] },
      companyMemberships: { some: {} },
    },
    include: { companyMemberships: { include: { company: true } } },
  })
  if (!user) throw new Error('No admin/owner user found in DB')

  const companyId = user.companyMemberships[0]?.companyId
  if (!companyId) throw new Error('Owner user has no company membership')

  const branch = await prisma.branch.findFirst({ where: { companyId } })
  if (!branch) throw new Error('No branch found for company')

  const token = jwt.sign(
    {
      sub: user.id,
      userId: user.id,
      email: user.email,
      role: user.role,
      tokenVersion: user.tokenVersion,
    },
    secret,
    { expiresIn: '15m' }
  )

  console.log(`Authenticated as ${user.email} (${user.role}) | Company: ${companyId} | Branch: ${branch.name}`)

  // 1. Live GET /logistics/delivery-notes & /logistics/eligible-orders & /logistics/summary
  const listRes = await apiRequest('GET', '/logistics/delivery-notes', token, branch.id)
  assert.equal(listRes.status, 200, `Expected 200 from GET /delivery-notes, got ${listRes.status}: ${JSON.stringify(listRes.json)}`)
  console.log(`✓ GET /logistics/delivery-notes -> 200 (${listRes.json.data.length} notes in DB)`)

  const eligibleBeforeRes = await apiRequest('GET', '/logistics/eligible-orders', token, branch.id)
  assert.equal(eligibleBeforeRes.status, 200, `Expected 200 from GET /eligible-orders, got ${eligibleBeforeRes.status}`)
  console.log(`✓ GET /logistics/eligible-orders -> 200 (${eligibleBeforeRes.json.data.length} eligible orders in DB)`)

  const summaryRes = await apiRequest('GET', '/logistics/summary', token, branch.id)
  assert.equal(summaryRes.status, 200)
  console.log(`✓ GET /logistics/summary -> 200`, summaryRes.json.data.deliveryNotes)

  // 2. Create real temporary Ready-Made + Custom-Mfg order, test full HTTP lifecycle, then clean up
  const tag = randomUUID().slice(0, 8).toUpperCase()
  const warehouse = await prisma.warehouse.findFirst({ where: { companyId, branchId: branch.id } })
    ?? await prisma.warehouse.create({ data: { companyId, branchId: branch.id, name: `API Test Vault ${tag}` } })

  const customer = await prisma.customer.create({
    data: { companyId, branchId: branch.id, firstName: 'LiveAPI', lastName: `Client ${tag}`, mobile: `99000${tag.slice(0, 5)}` },
  })
  const prodRM = await prisma.product.create({
    data: { companyId, name: `API 22K Chain ${tag}`, sku: `API-RM-${tag}` },
  })
  const prodCM = await prisma.product.create({
    data: { companyId, name: `API Custom Ring ${tag}`, sku: `API-CM-${tag}` },
  })
  const order = await prisma.salesOrder.create({
    data: {
      companyId,
      branchId: branch.id,
      customerId: customer.id,
      orderNumber: `SO-API-${tag}`,
      status: 'CONFIRMED',
      totalAmount: 500000,
      items: {
        create: [
          {
            productId: prodRM.id,
            sku: prodRM.sku,
            description: '22K Heritage Gold Chain',
            purity: '22K',
            quantity: 2,
            grossWeight: 20,
            netWeight: 19.8,
            fineWeight: 18.15,
            unitRate: 150000,
            totalAmount: 300000,
          },
          {
            productId: prodCM.id,
            sku: prodCM.sku,
            description: 'Custom 18K Solitaire Ring',
            purity: '18K',
            quantity: 1,
            grossWeight: 6.5,
            netWeight: 6.0,
            fineWeight: 4.5,
            unitRate: 200000,
            totalAmount: 200000,
          },
        ],
      },
    },
    include: { items: true },
  })
  const rmItem = order.items.find((i) => i.productId === prodRM.id)!
  const cmItem = order.items.find((i) => i.productId === prodCM.id)!

  const mo = await prisma.manufacturingOrder.create({
    data: {
      companyId,
      branchId: branch.id,
      orderNumber: `MO-API-${tag}`,
      orderType: 'CUSTOMER_ORDER',
      customerId: customer.id,
      salesOrderId: order.id,
      salesOrderItemId: cmItem.id,
      productId: prodCM.id,
      quantity: 1,
      status: 'IN_PROGRESS',
    },
  })

  const inv = await prisma.salesInvoice.create({
    data: {
      companyId,
      branchId: branch.id,
      customerId: customer.id,
      salesOrderId: order.id,
      invoiceNumber: `INV-API-${tag}`,
      status: 'PAID',
      grandTotal: 500000,
      paidAmount: 500000,
      balanceAmount: 0,
    },
  })

  try {
    // 2a. Unfinished custom item MUST return HTTP 400
    const blockCustomRes = await apiRequest('POST', '/logistics/delivery-notes', token, branch.id, {
      customerId: customer.id,
      salesOrderId: order.id,
      salesInvoiceId: inv.id,
      items: [{ salesOrderItemId: cmItem.id, name: cmItem.description, quantity: 1 }],
    })
    assert.equal(blockCustomRes.status, 400, `Expected 400 for unfinished custom item, got ${blockCustomRes.status}`)
    console.log(`✓ POST /logistics/delivery-notes (unfinished custom item) -> 400 Blocked: "${blockCustomRes.json.message}"`)

    // 2b. Excess ready-made quantity MUST return HTTP 400
    const excessRes = await apiRequest('POST', '/logistics/delivery-notes', token, branch.id, {
      customerId: customer.id,
      salesOrderId: order.id,
      salesInvoiceId: inv.id,
      items: [{ salesOrderItemId: rmItem.id, name: rmItem.description, quantity: 5 }],
    })
    assert.equal(excessRes.status, 400)
    console.log(`✓ POST /logistics/delivery-notes (excess quantity) -> 400 Blocked: "${excessRes.json.message}"`)

    // 2c. Partial delivery of ready-made item (1 of 2) -> HTTP 201
    const createRes = await apiRequest('POST', '/logistics/delivery-notes', token, branch.id, {
      customerId: customer.id,
      salesOrderId: order.id,
      salesInvoiceId: inv.id,
      status: 'READY_FOR_DISPATCH',
      deliveryMethod: 'SHOWROOM_PICKUP',
      deliveredBy: 'Showroom Manager',
      receivedByCustomerName: `${customer.firstName} ${customer.lastName}`,
      receivedByPhone: customer.mobile,
      recipientRelationship: 'SELF',
      recipientIdProofType: 'AADHAAR',
      recipientIdProofNumber: 'XXXX-9911',
      packagingType: 'VELVET_BOX',
      securitySealNo: `SEAL-API-${tag}`,
      generateGatePass: true,
      items: [
        {
          salesOrderItemId: rmItem.id,
          productId: prodRM.id,
          sku: prodRM.sku,
          name: rmItem.description,
          quantity: 1,
          orderedQuantity: 2,
          grossWeight: 10,
          netWeight: 9.9,
          fineWeight: 9.075,
          unitPrice: 150000,
          totalValue: 150000,
        },
      ],
    })
    assert.equal(createRes.status, 201, `Expected 201, got ${createRes.status}: ${JSON.stringify(createRes.json)}`)
    const createdNote = createRes.json.data
    assert.ok(createdNote.deliveryNumber.startsWith('DN-'))
    assert.equal(createdNote.gatePasses.length, 1)
    console.log(`✓ POST /logistics/delivery-notes (partial ready-made 1/2) -> 201 (${createdNote.deliveryNumber}, GatePass: ${createdNote.gatePasses[0].gatePassNumber})`)

    // 2d. GET /logistics/delivery-notes/:id -> HTTP 200 with full details
    const detailRes = await apiRequest('GET', `/logistics/delivery-notes/${createdNote.id}`, token, branch.id)
    assert.equal(detailRes.status, 200)
    assert.equal(detailRes.json.data.items.length, 1)
    assert.equal(detailRes.json.data.statusHistory.length, 1)
    console.log(`✓ GET /logistics/delivery-notes/:id -> 200 (items: ${detailRes.json.data.items.length}, history: ${detailRes.json.data.statusHistory.length})`)

    // 2e. PATCH /logistics/delivery-notes/:id/status -> DELIVERED
    const patchRes = await apiRequest('PATCH', `/logistics/delivery-notes/${createdNote.id}/status`, token, branch.id, {
      status: 'DELIVERED',
      notes: 'Verified signature at showroom counter',
    })
    assert.equal(patchRes.status, 200)
    assert.equal(patchRes.json.data.status, 'DELIVERED')
    assert.equal(patchRes.json.data.statusHistory.length, 2)
    console.log(`✓ PATCH /logistics/delivery-notes/:id/status -> 200 (DELIVERED, history: 2)`)

    // 2f. Add QC APPROVED output for custom item -> now deliverable via HTTP!
    const output = await prisma.manufacturingProductionOutput.create({
      data: {
        companyId,
        branchId: branch.id,
        outputNumber: `MOUT-API-${tag}`,
        manufacturingOrderId: mo.id,
        productId: prodCM.id,
        warehouseId: warehouse.id,
        quantity: 1,
        grossWeight: 6.5,
        netWeight: 6.0,
        fineWeight: 4.5,
        qcStatus: 'APPROVED',
        barcode: `HUID-API-${tag}`,
      },
    })

    const createCustomRes = await apiRequest('POST', '/logistics/delivery-notes', token, branch.id, {
      customerId: customer.id,
      salesOrderId: order.id,
      salesInvoiceId: inv.id,
      status: 'DELIVERED',
      deliveryMethod: 'COMPANY_DELIVERY',
      receivedByCustomerName: `${customer.firstName} ${customer.lastName}`,
      items: [
        {
          salesOrderItemId: cmItem.id,
          productionOrderId: mo.id,
          productionOutputId: output.id,
          productId: prodCM.id,
          sku: prodCM.sku,
          name: cmItem.description,
          quantity: 1,
          grossWeight: 6.5,
          netWeight: 6.0,
          fineWeight: 4.5,
          unitPrice: 200000,
          totalValue: 200000,
        },
      ],
    })
    assert.equal(createCustomRes.status, 201)
    console.log(`✓ POST /logistics/delivery-notes (QC-approved custom item) -> 201 (${createCustomRes.json.data.deliveryNumber})`)

    // 2g. Duplicate delivery of custom item MUST return HTTP 409
    const dupRes = await apiRequest('POST', '/logistics/delivery-notes', token, branch.id, {
      customerId: customer.id,
      salesOrderId: order.id,
      salesInvoiceId: inv.id,
      items: [
        {
          salesOrderItemId: cmItem.id,
          productionOutputId: output.id,
          name: cmItem.description,
          quantity: 1,
        },
      ],
    })
    assert.equal(dupRes.status, 409)
    console.log(`✓ POST /logistics/delivery-notes (duplicate prevention) -> 409 Conflict: "${dupRes.json.message}"`)

    console.log('\n🎉 ALL LIVE HTTP API INTEGRATION CHECKS PASSED!')
  } finally {
    await prisma.deliveryNote.deleteMany({ where: { salesOrderId: order.id } })
    await prisma.gatePass.deleteMany({ where: { remarks: { contains: tag } } })
    await prisma.manufacturingProductionOutput.deleteMany({ where: { manufacturingOrderId: mo.id } })
    await prisma.manufacturingOrder.deleteMany({ where: { id: mo.id } })
    await prisma.salesInvoice.deleteMany({ where: { id: inv.id } })
    await prisma.salesOrder.deleteMany({ where: { id: order.id } })
    await prisma.product.deleteMany({ where: { id: { in: [prodRM.id, prodCM.id] } } })
    await prisma.customer.deleteMany({ where: { id: customer.id } })
  }
}

main()
  .catch((err) => {
    console.error('❌ Live API verification failed:', err)
    process.exit(1)
  })
  .finally(() => prisma.$disconnect())
