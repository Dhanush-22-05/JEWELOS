import path from 'path'
import dotenv from 'dotenv'
dotenv.config({ path: path.join(__dirname, '../backend/.env') })

import { app } from '../backend/src/app'
import { prisma } from '../backend/src/lib/prisma'
import jwt from 'jsonwebtoken'
import http from 'http'

const JWT_SECRET = process.env.JWT_SECRET || 'fe2e12156ccbd4dbf10a63dbd7891d791191ac5056ace6da89bde5b375d484a3'

async function request(server: http.Server, method: string, urlPath: string, token?: string, body?: any) {
  const addr = server.address() as any
  const port = addr.port
  const postData = body ? JSON.stringify(body) : ''

  return new Promise<{ status: number; body: any }>((resolve, reject) => {
    const req = http.request(
      {
        hostname: '127.0.0.1',
        port,
        path: urlPath,
        method,
        headers: {
          'Content-Type': 'application/json',
          ...(postData ? { 'Content-Length': Buffer.byteLength(postData) } : {}),
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      },
      (res) => {
        let raw = ''
        res.on('data', (c) => (raw += c))
        res.on('end', () => {
          let parsed: any = raw
          try {
            parsed = JSON.parse(raw)
          } catch {}
          resolve({ status: res.statusCode || 500, body: parsed })
        })
      }
    )
    req.on('error', reject)
    if (postData) req.write(postData)
    req.end()
  })
}

async function run() {
  console.log('=================================================================')
  console.log('JEWELOS — COMPREHENSIVE LIVE WORKFLOW & INTEGRATION VERIFICATION')
  console.log('Testing: Warehouse First -> Product Second -> Stock Adjustment')
  console.log('=================================================================\n')

  // Start ephemeral server
  const server = http.createServer(app)
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()))
  const addr = server.address() as any
  console.log(`Live Express test server listening on http://127.0.0.1:${addr.port}`)

  try {
    // 1. Setup Auth Context
    const company = await prisma.company.findFirst()
    if (!company) throw new Error('No company in database')

    const branch = await prisma.branch.findFirst({
      where: { companyId: company.id, status: 'ACTIVE' },
    })
    if (!branch) throw new Error('No active branch found')

    let adminUser = await prisma.user.findFirst({ where: { role: 'OWNER' } })
    if (!adminUser) adminUser = await prisma.user.findFirst()
    if (!adminUser) throw new Error('No user found in database')

    // Find or create role with OWNER permissions
    const ownerRole = await prisma.role.findFirst({ where: { code: 'OWNER' } })
    if (ownerRole) {
      const mem = await prisma.userBranchMembership.findFirst({
        where: { userId: adminUser.id, branchId: branch.id },
      })
      if (!mem) {
        await prisma.userBranchMembership.create({
          data: { userId: adminUser.id, branchId: branch.id, companyId: branch.companyId, roleId: ownerRole.id },
        })
      }
    }

    const adminToken = jwt.sign(
      { userId: adminUser.id, tokenVersion: adminUser.tokenVersion ?? 0, email: adminUser.email },
      JWT_SECRET,
      { expiresIn: '1h' }
    )

    // Unauthorized user token (without INVENTORY_ADJUST permission)
    let restrictedUser = await prisma.user.findFirst({
      where: { role: 'SALES_EXECUTIVE' },
    })
    if (!restrictedUser) {
      restrictedUser = await prisma.user.create({
        data: {
          email: `sales.staff.${Date.now()}@jewelos.internal`,
          passwordHash: 'hash',
          firstName: 'Sales',
          lastName: 'Executive',
          role: 'SALES_EXECUTIVE',
          status: 'ACTIVE',
        },
      })
    }
    const unauthorizedToken = jwt.sign(
      { userId: restrictedUser.id, tokenVersion: restrictedUser.tokenVersion ?? 0, email: restrictedUser.email },
      JWT_SECRET,
      { expiresIn: '1h' }
    )

    // 2. Setup Two Test Warehouses
    let wh1 = await prisma.warehouse.findFirst({
      where: { companyId: company.id, name: 'Main Vault' },
    })
    if (!wh1) {
      wh1 = await prisma.warehouse.create({
        data: {
          name: 'Main Vault',
          companyId: company.id,
          branchId: branch.id,
          status: 'ACTIVE',
        },
      })
    }

    let wh2 = await prisma.warehouse.findFirst({
      where: { companyId: company.id, name: 'Raw Metal Vault' },
    })
    if (!wh2) {
      wh2 = await prisma.warehouse.create({
        data: {
          name: 'Raw Metal Vault',
          companyId: company.id,
          branchId: branch.id,
          status: 'ACTIVE',
        },
      })
    }

    // Ensure bin location in wh1
    let bin1 = await prisma.warehouseLocation.findFirst({ where: { warehouseId: wh1.id } })
    if (!bin1) {
      bin1 = await prisma.warehouseLocation.create({
        data: { warehouseId: wh1.id, bin: 'BIN-MV-01', rack: 'RACK-1', zone: 'VAULT-A', status: 'ACTIVE' },
      })
    }

    // Ensure bin location in wh2
    let bin2 = await prisma.warehouseLocation.findFirst({ where: { warehouseId: wh2.id } })
    if (!bin2) {
      bin2 = await prisma.warehouseLocation.create({
        data: { warehouseId: wh2.id, bin: 'BIN-RAW-01', rack: 'RACK-B', zone: 'INGOT-BAY', status: 'ACTIVE' },
      })
    }

    // Ensure test product in wh1
    const item1Code = `MV-RING-${Date.now().toString().slice(-6)}`
    const testItemWh1 = await prisma.inventoryItem.create({
      data: {
        companyId: company.id,
        branchId: branch.id,
        warehouseId: wh1.id,
        locationId: bin1.id,
        itemCode: item1Code,
        sku: `SKU-${item1Code}`,
        barcode: `BC-${item1Code}`,
        name: '22K Kundan Gold Choker',
        itemType: 'JEWELLERY',
        purity: '22K',
        grossWeight: 42.5,
        netWeight: 40.0,
        stoneWeight: 2.5,
        fineWeight: 36.64,
        quantity: 1,
        unit: 'PIECE',
        status: 'IN_STOCK',
      },
    })

    // Ensure test product in wh2
    const item2Code = `RAW-BAR-${Date.now().toString().slice(-6)}`
    const testItemWh2 = await prisma.inventoryItem.create({
      data: {
        companyId: company.id,
        branchId: branch.id,
        warehouseId: wh2.id,
        locationId: bin2.id,
        itemCode: item2Code,
        sku: `SKU-${item2Code}`,
        barcode: `BC-${item2Code}`,
        name: '24K Raw Gold Bullion Grain',
        itemType: 'GOLD_BULLION',
        purity: '24K',
        grossWeight: 100.0,
        netWeight: 100.0,
        stoneWeight: 0,
        fineWeight: 99.9,
        quantity: 1,
        unit: 'PIECE',
        status: 'IN_STOCK',
      },
    })

    console.log(`[PASS] Setup Test Environment:`)
    console.log(`       Warehouse 1: ${wh1.name} (ID: ${wh1.id}) with Item ${testItemWh1.sku}`)
    console.log(`       Warehouse 2: ${wh2.name} (ID: ${wh2.id}) with Item ${testItemWh2.sku}`)

    // ─── TEST 1 & 2: Warehouse First Selection & Warehouse-Filtered Products ──
    console.log('\n--- VERIFICATION 1 & 2: Warehouse First -> Load Warehouse Products ---')
    const resWhList = await request(server, 'GET', '/api/v1/warehouses', adminToken)
    console.log(`GET /api/v1/warehouses status: ${resWhList.status}`)
    if (resWhList.status !== 200) throw new Error('Failed to list warehouses')
    const whList = resWhList.body.data || resWhList.body
    const hasWh1 = whList.some((w: any) => w.id === wh1.id)
    const hasWh2 = whList.some((w: any) => w.id === wh2.id)
    console.log(`Warehouses returned include Main Vault (${hasWh1}) and Raw Metal Vault (${hasWh2})`)

    // Query products strictly for Warehouse 1
    const resWh1Items = await request(server, 'GET', `/api/v1/inventory?warehouseId=${wh1.id}&status=IN_STOCK&limit=100`, adminToken)
    console.log(`GET /api/v1/inventory?warehouseId=${wh1.id}&status=IN_STOCK status: ${resWh1Items.status}`)
    if (resWh1Items.status !== 200) throw new Error('Failed to query products for warehouse 1')
    const wh1Items = resWh1Items.body.data || []
    const containsWh1Item = wh1Items.some((it: any) => it.id === testItemWh1.id)
    const containsWh2ItemInWh1 = wh1Items.some((it: any) => it.id === testItemWh2.id)
    console.log(`Warehouse 1 Products count: ${wh1Items.length}`)
    console.log(`Contains testItemWh1 (${testItemWh1.sku}): ${containsWh1Item}`)
    console.log(`Strictly excludes testItemWh2 from Warehouse 2: ${!containsWh2ItemInWh1}`)
    if (!containsWh1Item || containsWh2ItemInWh1) {
      throw new Error('FAIL: Warehouse 1 product list contains cross-warehouse products or misses warehouse 1 item!')
    }
    console.log('[PASS] Verification 1 & 2: Only Warehouse 1 products appear when Warehouse 1 is selected.')

    // ─── TEST 3 & 4: Automatically Fetch Authoritative Product Details ──────────
    console.log('\n--- VERIFICATION 3 & 4: Product Selection -> Auto-Fetch Authoritative Details ---')
    const resItemDetail = await request(server, 'GET', `/api/v1/inventory/${testItemWh1.id}`, adminToken)
    console.log(`GET /api/v1/inventory/${testItemWh1.id} status: ${resItemDetail.status}`)
    if (resItemDetail.status !== 200) throw new Error('Failed to fetch item details')
    const itemDetail = resItemDetail.body.data || resItemDetail.body
    console.log(`Authoritative Details for ${itemDetail.name}:`)
    console.log(`  - SKU: ${itemDetail.sku}`)
    console.log(`  - Barcode: ${itemDetail.barcode}`)
    console.log(`  - Warehouse: ${itemDetail.warehouse?.name} (${itemDetail.warehouseId})`)
    console.log(`  - Bin: ${itemDetail.location?.bin}`)
    console.log(`  - Gross Weight: ${itemDetail.grossWeight}g`)
    console.log(`  - Net Weight: ${itemDetail.netWeight}g`)
    console.log(`  - Stone Weight: ${itemDetail.stoneWeight}g`)
    console.log(`  - Fine Weight: ${itemDetail.fineWeight}g`)
    console.log(`  - Purity: ${itemDetail.purity}`)
    console.log(`  - Available Quantity: ${itemDetail.quantity} ${itemDetail.unit}`)
    if (Number(itemDetail.grossWeight) !== 42.5 || Number(itemDetail.stoneWeight) !== 2.5) {
      throw new Error('FAIL: Authoritative details do not match database record!')
    }
    console.log('[PASS] Verification 3 & 4: Product details fetched from authoritative backend inventory record.')

    // ─── TEST 5 & 6: Warehouse Change Behaviour (Switch to Warehouse 2) ─────────
    console.log('\n--- VERIFICATION 5 & 6: Warehouse Change Behaviour ---')
    const resWh2Items = await request(server, 'GET', `/api/v1/inventory?warehouseId=${wh2.id}&status=IN_STOCK&limit=100`, adminToken)
    console.log(`GET /api/v1/inventory?warehouseId=${wh2.id}&status=IN_STOCK status: ${resWh2Items.status}`)
    const wh2Items = resWh2Items.body.data || []
    const containsWh2Item = wh2Items.some((it: any) => it.id === testItemWh2.id)
    const containsWh1ItemInWh2 = wh2Items.some((it: any) => it.id === testItemWh1.id)
    console.log(`Warehouse 2 Products count: ${wh2Items.length}`)
    console.log(`Contains testItemWh2 (${testItemWh2.sku}): ${containsWh2Item}`)
    console.log(`Strictly excludes testItemWh1: ${!containsWh1ItemInWh2}`)
    if (!containsWh2Item || containsWh1ItemInWh2) {
      throw new Error('FAIL: Warehouse 2 product list is contaminated or missing warehouse 2 items!')
    }
    console.log('[PASS] Verification 5 & 6: Changing warehouse switches product list and isolates inventory.')

    // ─── TEST 7: Controlled Test Adjustment (Deduct 0.100g Polishing Loss) ─────
    console.log('\n--- VERIFICATION 7 & 8: Perform Controlled Stock Adjustment & Verify Balances ---')
    const startGross = Number(testItemWh1.grossWeight)
    const adjGrossDelta = 0.100
    const expectedResultingGross = Math.round((startGross - adjGrossDelta) * 1000) / 1000

    const adjPayload = {
      warehouseId: wh1.id,
      inventoryItemId: testItemWh1.id,
      adjustmentType: 'DECREASE',
      grossWeight: adjGrossDelta,
      quantity: 0,
      reason: 'Polishing Loss / Scrap: Shank buffing scrap deduction',
      notes: 'Reduced 0.100g gross gold due to ring shank resizing polish loss; measured resulting piece at 42.400g.',
    }

    const resAdj = await request(server, 'POST', '/api/v1/inventory/adjustments', adminToken, adjPayload)
    console.log(`POST /api/v1/inventory/adjustments status: ${resAdj.status}`)
    if (resAdj.status !== 201) {
      console.error('Adjustment response:', resAdj.body)
      throw new Error(`FAIL: Stock adjustment failed with status ${resAdj.status}`)
    }
    const createdAdj = resAdj.body.data || resAdj.body
    console.log(`Created Adjustment Number: ${createdAdj.adjustmentNumber} (ID: ${createdAdj.id})`)

    // Verify updated stock balances in database
    const updatedItem = await prisma.inventoryItem.findUnique({ where: { id: testItemWh1.id } })
    if (!updatedItem) throw new Error('Item vanished!')
    const actualGrossAfter = Number(updatedItem.grossWeight)
    const actualNetAfter = Number(updatedItem.netWeight)
    console.log(`Inventory Balances for ${updatedItem.sku}:`)
    console.log(`  - Gross Weight Before: ${startGross}g ➔ After: ${actualGrossAfter}g (Expected: ${expectedResultingGross}g)`)
    console.log(`  - Net Weight: ${actualNetAfter}g`)
    console.log(`  - Fine Weight: ${Number(updatedItem.fineWeight)}g`)
    if (Math.abs(actualGrossAfter - expectedResultingGross) > 0.0001) {
      throw new Error(`FAIL: Resulting gross weight ${actualGrossAfter} does not match expected ${expectedResultingGross}!`)
    }
    console.log('[PASS] Verification 7 & 8: Inventory balance updated accurately in database.')

    // ─── TEST 9 & 10: Stock Ledger & Immutable Audit History ──────────────────
    console.log('\n--- VERIFICATION 9 & 10: Stock Ledger & Immutable Audit History ---')
    const ledgerEntry = await prisma.inventoryLedger.findFirst({
      where: {
        inventoryItemId: testItemWh1.id,
        referenceId: createdAdj.adjustmentNumber,
      },
    })
    if (!ledgerEntry) throw new Error('FAIL: Inventory ledger entry not found!')
    console.log(`Immutable Ledger Entry verified:`)
    console.log(`  - Movement Number: ${ledgerEntry.movementNumber}`)
    console.log(`  - Movement Type: ${ledgerEntry.movementType}`)
    console.log(`  - Reference: ${ledgerEntry.referenceType} ${ledgerEntry.referenceId}`)
    console.log(`  - Gross Delta: ${Number(ledgerEntry.grossWeight)}g`)
    console.log(`  - Fine Delta: ${Number(ledgerEntry.fineWeight)}g`)
    console.log(`  - Reason: ${ledgerEntry.reason}`)
    console.log(`  - Notes: ${ledgerEntry.notes}`)

    const resHistory = await request(server, 'GET', `/api/v1/inventory/adjustments/${createdAdj.id}/history`, adminToken)
    console.log(`GET /api/v1/inventory/adjustments/${createdAdj.id}/history status: ${resHistory.status}`)
    if (resHistory.status !== 200) throw new Error('FAIL: Failed to fetch adjustment audit history!')
    console.log('[PASS] Verification 9 & 10: Stock ledger and audit history verified.')

    // ─── TEST 11: Unauthorized Users Cannot Adjust Stock ──────────────────────
    console.log('\n--- VERIFICATION 11: Unauthorized User Protection ---')
    const resUnauthorized = await request(server, 'POST', '/api/v1/inventory/adjustments', unauthorizedToken, adjPayload)
    console.log(`POST /api/v1/inventory/adjustments with unauthorized user token status: ${resUnauthorized.status}`)
    if (resUnauthorized.status !== 403) {
      throw new Error(`FAIL: Expected 403 Forbidden for unauthorized user, got ${resUnauthorized.status}!`)
    }
    console.log('[PASS] Verification 11: Unauthorized user access correctly blocked (403 Forbidden).')

    // ─── TEST 12: Invalid Products & Warehouses Rejection ─────────────────────
    console.log('\n--- VERIFICATION 12: Invalid Warehouse & Product Cross-Checks ---')
    // 12a. Warehouse Mismatch: Attempt to adjust testItemWh1 while passing warehouseId of wh2
    const resMismatch = await request(server, 'POST', '/api/v1/inventory/adjustments', adminToken, {
      ...adjPayload,
      warehouseId: wh2.id, // Does NOT match testItemWh1's warehouse
      inventoryItemId: testItemWh1.id,
    })
    console.log(`POST with cross-warehouse mismatch status: ${resMismatch.status}`)
    if (resMismatch.status !== 400 || !JSON.stringify(resMismatch.body).includes('ITEM_WAREHOUSE_MISMATCH')) {
      throw new Error(`FAIL: Expected 400 ITEM_WAREHOUSE_MISMATCH, got ${resMismatch.status}`)
    }
    console.log(`  - ITEM_WAREHOUSE_MISMATCH rejected: ${resMismatch.body.error?.message || resMismatch.body.message}`)

    // 12b. Invalid Warehouse ID: Non-existent warehouse
    const resInvalidWh = await request(server, 'POST', '/api/v1/inventory/adjustments', adminToken, {
      ...adjPayload,
      warehouseId: 'non-existent-vault-id',
    })
    console.log(`POST with invalid warehouse ID status: ${resInvalidWh.status}`)
    if (resInvalidWh.status !== 404 && resInvalidWh.status !== 400) {
      throw new Error(`FAIL: Expected 404/400 for invalid warehouse, got ${resInvalidWh.status}`)
    }
    console.log(`  - Invalid warehouse rejected: ${resInvalidWh.body.error?.message || resInvalidWh.body.message}`)

    // 12c. Ineligible Item (SOLD status)
    const soldItem = await prisma.inventoryItem.create({
      data: {
        companyId: company.id,
        branchId: branch.id,
        warehouseId: wh1.id,
        itemCode: `SOLD-RING-${Date.now().toString().slice(-6)}`,
        sku: `SKU-SOLD-${Date.now().toString().slice(-6)}`,
        name: 'Sold Gold Ring',
        itemType: 'JEWELLERY',
        purity: '22K',
        grossWeight: 5.0,
        netWeight: 5.0,
        quantity: 1,
        status: 'SOLD',
      },
    })
    const resSold = await request(server, 'POST', '/api/v1/inventory/adjustments', adminToken, {
      ...adjPayload,
      inventoryItemId: soldItem.id,
    })
    console.log(`POST with SOLD item status: ${resSold.status}`)
    if (resSold.status !== 400 || !JSON.stringify(resSold.body).includes('INELIGIBLE_ITEM')) {
      throw new Error(`FAIL: Expected 400 INELIGIBLE_ITEM for sold item, got ${resSold.status}`)
    }
    console.log(`  - Ineligible item rejected: ${resSold.body.error?.message || resSold.body.message}`)

    // 12d. Insufficient stock (deduction exceeds gross weight)
    const resExcess = await request(server, 'POST', '/api/v1/inventory/adjustments', adminToken, {
      ...adjPayload,
      grossWeight: 999.0, // Exceeds stock
    })
    console.log(`POST with excess deduction status: ${resExcess.status}`)
    if (resExcess.status !== 400 || !JSON.stringify(resExcess.body).includes('INSUFFICIENT_STOCK')) {
      throw new Error(`FAIL: Expected 400 INSUFFICIENT_STOCK, got ${resExcess.status}`)
    }
    console.log(`  - Insufficient stock rejected: ${resExcess.body.error?.message || resExcess.body.message}`)
    console.log('[PASS] Verification 12: Invalid products, warehouses, and insufficient stocks rejected.')

    // ─── GENERAL STOCK CORRECTION VERIFICATION ─────────────────────────────────
    console.log('\n--- VERIFICATION 13: General Stock Correction (Warehouse Aggregate) ---')
    const generalAdjPayload = {
      warehouseId: wh1.id,
      // inventoryItemId omitted for general untagged correction
      adjustmentType: 'INCREASE',
      grossWeight: 1.250,
      quantity: 1,
      reason: 'Unrecorded Surplus Found: Foundry casting cleanout surplus',
      notes: 'Unrecorded loose gold alloy button located during vault safe cleaning; recorded as aggregate warehouse stock.',
    }
    const resGenAdj = await request(server, 'POST', '/api/v1/inventory/adjustments', adminToken, generalAdjPayload)
    console.log(`POST /api/v1/inventory/adjustments (General Correction) status: ${resGenAdj.status}`)
    if (resGenAdj.status !== 201) {
      throw new Error(`FAIL: General stock correction failed with status ${resGenAdj.status}`)
    }
    const genAdj = resGenAdj.body.data || resGenAdj.body
    console.log(`Created General Adjustment: ${genAdj.adjustmentNumber} in warehouse ${genAdj.warehouseId}`)
    const genLedger = await prisma.inventoryLedger.findFirst({
      where: { referenceId: genAdj.adjustmentNumber },
    })
    if (!genLedger || genLedger.inventoryItemId !== null) {
      throw new Error('FAIL: General correction should not attach to specific item!')
    }
    console.log(`Verified General Ledger Entry: movementNumber=${genLedger.movementNumber}, destWarehouseId=${genLedger.destWarehouseId}`)
    console.log('[PASS] Verification 13: General Stock Correction records aggregate warehouse variance.')

    console.log('\n=================================================================')
    console.log('ALL 13 END-TO-END WORKFLOW VERIFICATIONS PASSED SUCCESSFULLY!')
    console.log('=================================================================')
  } finally {
    server.close()
    await prisma.$disconnect()
  }
}

run().catch((err) => {
  console.error('\n❌ VERIFICATION TEST FAILED:', err)
  process.exit(1)
})

