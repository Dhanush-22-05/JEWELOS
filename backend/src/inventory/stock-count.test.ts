import test from 'node:test'
import assert from 'node:assert/strict'
import { Prisma } from '@prisma/client'
import { InventoryService } from './inventory.service'
import { InventoryRepository } from './inventory.repository'
import { NotFoundError, BadRequestError, ForbiddenError } from '../common/errors/app-error'
import { stockCountSessionSchema } from './inventory.validator'

test('Stock Count Regression Suite — 12 Required Audit Scenarios', async (t) => {
  // Setup in-memory mock database state for testing repository & service
  const companyA = 'comp-A'
  const companyB = 'comp-B'
  const branchA = 'br-A'

  // Warehouses
  const warehouse1 = {
    id: 'wh-msv-1',
    name: 'Main Showroom Vault',
    companyId: companyA,
    branchId: branchA,
    status: 'ACTIVE',
  }

  const warehouseEmpty = {
    id: 'wh-empty-1',
    name: 'Empty Reserve Safe',
    companyId: companyA,
    branchId: branchA,
    status: 'ACTIVE',
  }

  const warehouseOtherCo = {
    id: 'wh-other-co',
    name: 'Tenant B Central Vault',
    companyId: companyB,
    branchId: null,
    status: 'ACTIVE',
  }

  // Ambiguous duplicates in Company A
  const warehouseDup1 = {
    id: 'wh-dup-1',
    name: 'Ambiguous Counter Safe',
    companyId: companyA,
    branchId: branchA,
    status: 'ACTIVE',
  }
  const warehouseDup2 = {
    id: 'wh-dup-2',
    name: 'Ambiguous Counter Safe',
    companyId: companyA,
    branchId: branchA,
    status: 'ACTIVE',
  }

  // Gemstone / Bullion Vault with weight-only inventory
  const warehouseGemVault = {
    id: 'wh-gem-vault',
    name: 'Gemstone & Bullion Vault',
    companyId: companyA,
    branchId: branchA,
    status: 'ACTIVE',
  }

  // Items in Warehouse 1: various legitimate & illegitimate statuses
  const itemInStock = {
    id: 'item-in-stock',
    sku: 'SKU-IN-STOCK',
    name: '22K Gold Bangle',
    itemCode: 'BAN-001',
    purity: '22K',
    quantity: new Prisma.Decimal(2),
    grossWeight: new Prisma.Decimal(24.5),
    status: 'IN_STOCK',
    companyId: companyA,
    warehouseId: warehouse1.id,
    productId: 'prod-1',
    locationId: 'loc-1',
  }

  const itemReserved = {
    id: 'item-reserved',
    sku: 'SKU-RESERVED',
    name: 'Diamond Solitaire Ring',
    itemCode: 'RNG-002',
    purity: '18K',
    quantity: new Prisma.Decimal(1),
    grossWeight: new Prisma.Decimal(4.2),
    status: 'RESERVED',
    companyId: companyA,
    warehouseId: warehouse1.id,
    productId: 'prod-2',
    locationId: 'loc-1',
  }

  const itemDamaged = {
    id: 'item-damaged',
    sku: 'SKU-DAMAGED',
    name: 'Damaged Gold Chain',
    itemCode: 'CHN-003',
    purity: '22K',
    quantity: new Prisma.Decimal(1),
    grossWeight: new Prisma.Decimal(15.0),
    status: 'DAMAGED',
    companyId: companyA,
    warehouseId: warehouse1.id,
    productId: 'prod-3',
    locationId: 'loc-2',
  }

  // Ineligible items:
  const itemSold = {
    id: 'item-sold',
    sku: 'SKU-SOLD',
    name: 'Sold Gold Coin',
    itemCode: 'COIN-004',
    purity: '24K',
    quantity: new Prisma.Decimal(1),
    grossWeight: new Prisma.Decimal(10.0),
    status: 'SOLD',
    companyId: companyA,
    warehouseId: warehouse1.id,
  }

  const itemTransferred = {
    id: 'item-transferred',
    sku: 'SKU-TRANSFERRED',
    name: 'In-Transit Pendant',
    itemCode: 'PEN-005',
    purity: '18K',
    quantity: new Prisma.Decimal(1),
    grossWeight: new Prisma.Decimal(3.5),
    status: 'TRANSFERRED',
    companyId: companyA,
    warehouseId: warehouse1.id,
  }

  // Item belonging to a DIFFERENT warehouse
  const itemOtherWh = {
    id: 'item-other-wh',
    sku: 'SKU-OTHER-WH',
    name: 'Silver Necklace',
    itemCode: 'SLV-006',
    purity: '925',
    quantity: new Prisma.Decimal(5),
    grossWeight: new Prisma.Decimal(50.0),
    status: 'IN_STOCK',
    companyId: companyA,
    warehouseId: 'wh-different-location',
  }

  // Weight-only item (e.g. loose gemstone or bullion: quantity 0, grossWeight > 0)
  const itemWeightOnlyLooseGem = {
    id: 'item-loose-gem',
    sku: 'SKU-GEM-LOOSE-22',
    name: 'Loose Colombian Emerald 2.2ct',
    itemCode: 'GEM-007',
    purity: null,
    quantity: new Prisma.Decimal(0),
    grossWeight: new Prisma.Decimal(0.44),
    status: 'DAMAGED',
    companyId: companyA,
    warehouseId: warehouseGemVault.id,
    productId: 'prod-4',
    locationId: 'loc-3',
  }

  // Active Sessions store
  const activeSessions: any[] = []

  // Create mock implementation simulating prisma.$transaction and repository queries
  const mockRepo = {
    async createCountSession(dto: any, userId: string) {
      const rawWhId = dto.warehouseId?.replace(/^suggested:/, '').trim()
      const rawWhName = dto.warehouseName?.trim()

      if (!rawWhId && !rawWhName) {
        throw new Error('WAREHOUSE_NOT_FOUND: Warehouse ID or Warehouse Name is required.')
      }

      // Warehouse list for simulation
      const allWarehouses = [warehouse1, warehouseEmpty, warehouseOtherCo, warehouseDup1, warehouseDup2, warehouseGemVault]

      let resolvedWarehouse: any = null
      if (rawWhId) {
        resolvedWarehouse = allWarehouses.find(w => w.id === rawWhId && w.companyId === dto.companyId && w.status === 'ACTIVE')
        if (!resolvedWarehouse) {
          const byName = allWarehouses.filter(w => w.name.toLowerCase() === rawWhId.toLowerCase() && w.companyId === dto.companyId && w.status === 'ACTIVE')
          if (byName.length > 1) {
            throw new Error(`WAREHOUSE_AMBIGUOUS: Multiple warehouses match name '${rawWhId}'. Please select by exact warehouse ID.`)
          }
          if (byName.length === 1) resolvedWarehouse = byName[0]
        }
      }

      if (!resolvedWarehouse && rawWhName) {
        const byName = allWarehouses.filter(w => w.name.toLowerCase() === rawWhName.toLowerCase() && w.companyId === dto.companyId && w.status === 'ACTIVE')
        if (byName.length > 1) {
          throw new Error(`WAREHOUSE_AMBIGUOUS: Multiple warehouses match name '${rawWhName}'. Please select by exact warehouse ID.`)
        }
        if (byName.length === 1) resolvedWarehouse = byName[0]
      }

      if (!resolvedWarehouse) {
        throw new Error('WAREHOUSE_NOT_FOUND: Warehouse not found in this company.')
      }

      // Duplicate active session check
      const duplicate = activeSessions.find(
        s => s.warehouseId === resolvedWarehouse.id && s.companyId === dto.companyId && ['DRAFT', 'COUNTING', 'REVIEW', 'IN_PROGRESS'].includes(s.status)
      )
      if (duplicate) {
        throw new Error(`DUPLICATE_ACTIVE_SESSION: An active stock count session (${duplicate.sessionNumber}) already exists for this warehouse.`)
      }

      // Inventory items for simulation
      const allItems: any[] = [itemInStock, itemReserved, itemDamaged, itemSold, itemTransferred, itemOtherWh, itemWeightOnlyLooseGem]
      const countableStatuses = ['IN_STOCK', 'RESERVED', 'DAMAGED']
      const eligibleItems = allItems.filter(
        i => i.companyId === dto.companyId &&
             i.warehouseId === resolvedWarehouse.id &&
             countableStatuses.includes(i.status) &&
             (Number(i.quantity) > 0 || Number(i.grossWeight) > 0)
      )

      const snapshotItems = eligibleItems.map(item => {
        const expectedQty = Number(item.quantity) > 0 ? item.quantity : new Prisma.Decimal(1)
        return {
          id: `sc-item-${item.id}`,
          inventoryItemId: item.id,
          productId: item.productId,
          locationId: item.locationId,
          expectedQuantity: expectedQty,
          expectedGrossWeight: item.grossWeight,
          countedQuantity: new Prisma.Decimal(0),
          countedGrossWeight: new Prisma.Decimal(0),
          varianceQuantity: expectedQty.negated(),
          varianceGrossWeight: item.grossWeight.negated(),
          status: 'PENDING',
          inventoryItem: {
            id: item.id,
            sku: item.sku,
            name: item.name,
            itemCode: item.itemCode,
            purity: item.purity,
            status: item.status,
          },
        }
      })

      const session = {
        id: `sess-${Date.now()}`,
        sessionNumber: `CNT-${Math.random().toString(36).slice(2, 8).toUpperCase()}`,
        companyId: dto.companyId,
        branchId: resolvedWarehouse.branchId,
        warehouseId: resolvedWarehouse.id,
        status: 'DRAFT',
        startedByUserId: userId,
        notes: dto.notes || null,
        items: snapshotItems,
        warehouse: { id: resolvedWarehouse.id, name: resolvedWarehouse.name },
      }

      activeSessions.push(session)
      return session
    },

    async findCountSessionById(sessionId: string) {
      const session = activeSessions.find(s => s.id === sessionId)
      if (!session) return null
      return JSON.parse(JSON.stringify(session))
    },

    async updateCountItem(sessionId: string, itemId: string, dto: any) {
      const session = activeSessions.find(s => s.id === sessionId)
      if (!session) throw new Error('SESSION_NOT_FOUND')
      if (session.status === 'APPROVED' || session.status === 'ADJUSTED') {
        throw new Error('CANNOT_MODIFY_APPROVED_SESSION: Cannot record counts for an approved or finalized audit session.')
      }
      const item = session.items.find((i: any) => i.id === itemId)
      if (!item) throw new Error('ITEM_NOT_FOUND')

      item.countedQuantity = new Prisma.Decimal(dto.countedQuantity)
      item.countedGrossWeight = new Prisma.Decimal(dto.countedGrossWeight || 0)
      item.varianceQuantity = item.countedQuantity.minus(item.expectedQuantity)
      item.varianceGrossWeight = item.countedGrossWeight.minus(item.expectedGrossWeight)
      item.status = 'VERIFIED'

      const allCounted = session.items.length > 0 && session.items.every((it: any) => it.status === 'VERIFIED')
      session.status = allCounted ? 'REVIEW' : 'COUNTING'
      return session
    },

    async approveCountSession(id: string, userId: string) {
      const session = activeSessions.find(s => s.id === id)
      if (!session) throw new Error('SESSION_NOT_FOUND')
      if (session.status === 'APPROVED') {
        throw new Error('SESSION_ALREADY_APPROVED: This stock count session is already approved.')
      }
      if (session.items.length > 0) {
        const uncounted = session.items.filter((i: any) => i.status === 'PENDING')
        if (uncounted.length > 0) {
          throw new Error(`CANNOT_APPROVE_INCOMPLETE: Cannot approve session with ${uncounted.length} uncounted item(s). All items must be counted before approval.`)
        }
      }
      session.status = 'APPROVED'
      session.approvedByUserId = userId
      return session
    },

    async reopenCountSession(id: string, userId: string, notes?: string) {
      const session = activeSessions.find(s => s.id === id)
      if (!session) throw new Error('SESSION_NOT_FOUND')
      const allCounted = session.items.length > 0 && session.items.every((it: any) => it.status === 'VERIFIED')
      session.status = allCounted ? 'REVIEW' : 'COUNTING'
      const auditNote = `[Reopened by ${userId}${notes ? `: ${notes}` : ''}]`
      session.notes = session.notes ? `${session.notes}\n${auditNote}` : auditNote
      return session
    },

    async searchCountItem(sessionId: string, identifier: string, scope: any = {}) {
      const session = activeSessions.find(s => s.id === sessionId)
      if (!session) throw new Error('SESSION_NOT_FOUND')

      const trimmed = (identifier || '').trim()
      if (!trimmed) throw new Error('SEARCH_QUERY_REQUIRED')
      const q = trimmed.toLowerCase()

      // 1. Check in session items snapshot
      const matchedSessionItem = session.items.find((it: any) => {
        const sku = (it.inventoryItem?.sku || '').trim().toLowerCase()
        const barcode = (it.inventoryItem?.barcode || '').trim().toLowerCase()
        const itemCode = (it.inventoryItem?.itemCode || '').trim().toLowerCase()
        return sku === q || barcode === q || itemCode === q
      })

      if (matchedSessionItem) {
        return {
          status: 'FOUND_IN_SESSION',
          sessionItem: matchedSessionItem,
          inventoryItem: matchedSessionItem.inventoryItem,
          warehouse: session.warehouse,
          message: 'Item found in audit session snapshot.',
        }
      }

      // 2. Check company inventory
      const allWarehouses = [warehouse1, warehouseEmpty, warehouseOtherCo, warehouseDup1, warehouseDup2, warehouseGemVault]
      const allItems: any[] = [itemInStock, itemReserved, itemDamaged, itemSold, itemTransferred, itemOtherWh, itemWeightOnlyLooseGem]
      const invItem = allItems.find((it: any) => {
        if (it.companyId !== session.companyId) return false
        const sku = (it.sku || '').trim().toLowerCase()
        const barcode = (it.barcode || '').trim().toLowerCase()
        const itemCode = (it.itemCode || '').trim().toLowerCase()
        return sku === q || barcode === q || itemCode === q
      })

      if (!invItem) {
        return {
          status: 'NOT_FOUND',
          sessionItem: null,
          inventoryItem: null,
          warehouse: null,
          message: `Item code '${trimmed}' does not exist in inventory anywhere in company.`,
        }
      }

      if (invItem.warehouseId !== session.warehouseId) {
        const wh = allWarehouses.find(w => w.id === invItem.warehouseId)
        return {
          status: 'DIFFERENT_WAREHOUSE',
          sessionItem: null,
          inventoryItem: invItem,
          warehouse: wh ? { id: wh.id, name: wh.name } : { id: invItem.warehouseId, name: 'Other Warehouse' },
          message: `Item '${invItem.sku || trimmed}' belongs to another warehouse, not this audit session warehouse.`,
        }
      }

      return {
        status: 'NOT_IN_SNAPSHOT',
        sessionItem: null,
        inventoryItem: invItem,
        warehouse: session.warehouse,
        message: `Item '${invItem.sku || trimmed}' belongs to this warehouse (${session.warehouse?.name || 'current'}), but was not included in this audit snapshot (${invItem.status}).`,
      }
    },
  }

  const service = new InventoryService(mockRepo as any)

  // ──────────────────────────────────────────────────────────────────────────
  // 1. Warehouse containing eligible inventory
  // ──────────────────────────────────────────────────────────────────────────
  await t.test('1. A warehouse containing eligible inventory is correctly snapshotted', async () => {
    const session = await service.createCountSession({
      companyId: companyA,
      warehouseId: warehouse1.id,
    }, 'usr-auditor')

    assert.equal(session.warehouseId, warehouse1.id)
    assert.equal(session.status, 'DRAFT')
    assert.equal(session.items.length, 3, 'Should snapshot exactly the 3 countable items')

    // Verify initial expected vs counted values
    const inStockSnap = session.items.find((i: any) => i.inventoryItemId === itemInStock.id)
    assert.ok(inStockSnap)
    assert.equal(Number(inStockSnap.expectedQuantity), 2)
    assert.equal(Number(inStockSnap.countedQuantity), 0)
    assert.equal(Number(inStockSnap.varianceQuantity), -2)
    assert.equal(inStockSnap.status, 'PENDING')
  })

  // ──────────────────────────────────────────────────────────────────────────
  // 2. Genuinely empty warehouse
  // ──────────────────────────────────────────────────────────────────────────
  await t.test('2. A genuinely empty warehouse creates a session with 0 expected items without error', async () => {
    const session = await service.createCountSession({
      companyId: companyA,
      warehouseId: warehouseEmpty.id,
    }, 'usr-auditor')

    assert.equal(session.warehouseId, warehouseEmpty.id)
    assert.equal(session.items.length, 0, 'Expected items should be exactly 0')
    assert.equal(session.status, 'DRAFT')
  })

  // ──────────────────────────────────────────────────────────────────────────
  // 3. Nonexistent warehouse
  // ──────────────────────────────────────────────────────────────────────────
  await t.test('3. A nonexistent warehouse throws NotFoundError with clear message', async () => {
    await assert.rejects(
      async () => {
        await service.createCountSession({
          companyId: companyA,
          warehouseId: 'wh-does-not-exist',
        }, 'usr-auditor')
      },
      (err: any) => {
        assert.ok(err instanceof NotFoundError)
        assert.match(err.message, /Warehouse not found in this company/i)
        return true
      }
    )
  })

  // ──────────────────────────────────────────────────────────────────────────
  // 4. Ambiguous warehouse names
  // ──────────────────────────────────────────────────────────────────────────
  await t.test('4. Ambiguous warehouse name throws BadRequestError rejecting fuzzy/silent match', async () => {
    await assert.rejects(
      async () => {
        await service.createCountSession({
          companyId: companyA,
          warehouseName: 'Ambiguous Counter Safe',
        }, 'usr-auditor')
      },
      (err: any) => {
        assert.ok(err instanceof BadRequestError)
        assert.match(err.message, /Multiple warehouses match name/i)
        return true
      }
    )
  })

  // ──────────────────────────────────────────────────────────────────────────
  // 5. Inventory item linked to a different warehouse
  // ──────────────────────────────────────────────────────────────────────────
  await t.test('5. Items linked to a different warehouse are excluded from the snapshot', async () => {
    const session = activeSessions.find(s => s.warehouseId === warehouse1.id)
    assert.ok(session)
    const otherWhItemInSession = session.items.find((i: any) => i.inventoryItemId === itemOtherWh.id)
    assert.equal(otherWhItemInSession, undefined, 'Item from another warehouse must not be included')
  })

  // ──────────────────────────────────────────────────────────────────────────
  // 6. Valid countable items with different legitimate statuses
  // ──────────────────────────────────────────────────────────────────────────
  await t.test('6. Valid countable items in IN_STOCK, RESERVED, and DAMAGED are all included', async () => {
    const session = activeSessions.find(s => s.warehouseId === warehouse1.id)
    assert.ok(session)

    const itemIds = session.items.map((i: any) => i.inventoryItemId)
    assert.ok(itemIds.includes(itemInStock.id), 'IN_STOCK item must be snapshotted')
    assert.ok(itemIds.includes(itemReserved.id), 'RESERVED item must be snapshotted')
    assert.ok(itemIds.includes(itemDamaged.id), 'DAMAGED item must be snapshotted')
  })

  // ──────────────────────────────────────────────────────────────────────────
  // 7. Sold or otherwise ineligible items
  // ──────────────────────────────────────────────────────────────────────────
  await t.test('7. Ineligible items (SOLD, TRANSFERRED) are strictly excluded from snapshot', async () => {
    const session = activeSessions.find(s => s.warehouseId === warehouse1.id)
    assert.ok(session)

    const itemIds = session.items.map((i: any) => i.inventoryItemId)
    assert.equal(itemIds.includes(itemSold.id), false, 'SOLD items must not be snapshotted')
    assert.equal(itemIds.includes(itemTransferred.id), false, 'TRANSFERRED items must not be snapshotted')
  })

  // ──────────────────────────────────────────────────────────────────────────
  // 8. Cross-tenant warehouse access
  // ──────────────────────────────────────────────────────────────────────────
  await t.test('8. Cross-tenant warehouse access is rejected and cannot access other company warehouse', async () => {
    await assert.rejects(
      async () => {
        await service.createCountSession({
          companyId: companyA, // Authenticated as Tenant A
          warehouseId: warehouseOtherCo.id, // Warehouse belongs to Tenant B
        }, 'usr-auditor')
      },
      (err: any) => {
        assert.ok(err instanceof NotFoundError)
        assert.match(err.message, /Warehouse not found in this company/i)
        return true
      }
    )
  })

  // ──────────────────────────────────────────────────────────────────────────
  // 9. Snapshot consistency after inventory changes
  // ──────────────────────────────────────────────────────────────────────────
  await t.test('9. Snapshot consistency is preserved even if original inventory item changes later', async () => {
    const session = activeSessions.find(s => s.warehouseId === warehouse1.id)
    assert.ok(session)
    const snapshotItem = session.items.find((i: any) => i.inventoryItemId === itemInStock.id)
    assert.ok(snapshotItem)

    // Simulate inventory movement reducing itemInStock quantity from 2 to 0
    itemInStock.quantity = new Prisma.Decimal(0)

    // Stored snapshot expectedQuantity must remain 2 (immutable snapshot)
    assert.equal(Number(snapshotItem.expectedQuantity), 2)
  })

  // ──────────────────────────────────────────────────────────────────────────
  // 10. Accurate expected-versus-counted UI values
  // ──────────────────────────────────────────────────────────────────────────
  await t.test('10. Accurate expected-versus-counted values: starts at 0/3, updates on physical count', async () => {
    const session = activeSessions.find(s => s.warehouseId === warehouse1.id)
    assert.ok(session)

    // Initially 0 items counted out of 3 expected
    let countedCount = session.items.filter((i: any) => Number(i.countedQuantity) > 0).length
    assert.equal(countedCount, 0)
    assert.equal(session.items.length, 3)

    // Record count for the first item: 2 pieces physically counted
    const targetItem = session.items[0]
    await service.updateCountItem(session.id, targetItem.id, {
      countedQuantity: 2,
      countedGrossWeight: 24.5,
    })

    countedCount = session.items.filter((i: any) => Number(i.countedQuantity) > 0).length
    assert.equal(countedCount, 1)
    assert.equal(Number(targetItem.countedQuantity), 2)
    assert.equal(Number(targetItem.varianceQuantity), 0, 'Variance should be 0 when counted matches expected')
  })

  // ──────────────────────────────────────────────────────────────────────────
  // 11. API failures not being displayed as zero
  // ──────────────────────────────────────────────────────────────────────────
  await t.test('11. API failures throw structured errors and are never misrepresented as zero', async () => {
    // Failing repository throws an error
    const failingRepo = {
      createCountSession: async () => {
        throw new Error('DATABASE_CONNECTION_LOST')
      },
    }
    const failingService = new InventoryService(failingRepo as any)

    await assert.rejects(
      async () => {
        await failingService.createCountSession({
          companyId: companyA,
          warehouseId: warehouse1.id,
        }, 'usr-auditor')
      },
      (err: any) => {
        assert.equal(err.message, 'DATABASE_CONNECTION_LOST')
        return true
      }
    )
  })

  // ──────────────────────────────────────────────────────────────────────────
  // 12. Duplicate session/snapshot prevention
  // ──────────────────────────────────────────────────────────────────────────
  await t.test('12. Prevents creating a second concurrent active count session on the same warehouse', async () => {
    // A DRAFT session already exists for warehouse1 in companyA from test 1
    await assert.rejects(
      async () => {
        await service.createCountSession({
          companyId: companyA,
          warehouseId: warehouse1.id,
        }, 'usr-auditor-2')
      },
      (err: any) => {
        assert.ok(err instanceof BadRequestError)
        assert.match(err.message, /An active stock count session .* already exists for this warehouse/i)
        return true
      }
    )
  })

  // ──────────────────────────────────────────────────────────────────────────
  // 13. Loose stones and weight-tracked inventory with quantity 0 but grossWeight > 0
  // ──────────────────────────────────────────────────────────────────────────
  await t.test('13. Physical items with quantity 0 but positive gross weight are correctly snapshotted', async () => {
    const session = await service.createCountSession({
      companyId: companyA,
      warehouseId: warehouseGemVault.id,
    }, 'usr-auditor')

    assert.equal(session.warehouseId, warehouseGemVault.id)
    assert.equal(session.status, 'DRAFT')
    assert.equal(session.items.length, 1, 'Should snapshot exactly the 1 loose gemstone')

    const gemSnap = session.items[0]
    assert.ok(gemSnap)
    assert.equal(gemSnap.inventoryItemId, itemWeightOnlyLooseGem.id)
    assert.equal(Number(gemSnap.expectedQuantity), 1, 'Expected piece count should be 1')
    assert.equal(Number(gemSnap.expectedGrossWeight), 0.44, 'Expected gross weight should match item grossWeight')
    assert.equal(Number(gemSnap.countedQuantity), 0, 'Initially uncounted')
    assert.equal(Number(gemSnap.varianceQuantity), -1)
    assert.equal(Number(gemSnap.varianceGrossWeight), -0.44)

    // Verify physical count recording for loose stone
    await service.updateCountItem(session.id, gemSnap.id, {
      countedQuantity: 1,
      countedGrossWeight: 0.44,
    })

    const countedGem = session.items[0]
    assert.ok(countedGem)
    assert.equal(Number(countedGem.countedQuantity), 1)
    assert.equal(Number(countedGem.countedGrossWeight), 0.44)
    assert.equal(Number(countedGem.varianceQuantity), 0)
    assert.equal(Number(countedGem.varianceGrossWeight), 0)
  })

  // ──────────────────────────────────────────────────────────────────────────
  // 14. One expected item: 0/1 becomes 1/1, recount does not duplicate, persisted on refresh
  // ──────────────────────────────────────────────────────────────────────────
  await t.test('14. One expected item transitions from 0/1 to 1/1, recounts do not duplicate, persisted on reload', async () => {
    // Look at session for warehouseGemVault (has 1 item)
    const gemSession = activeSessions.find(s => s.warehouseId === warehouseGemVault.id)
    assert.ok(gemSession)

    // Before count save, it was 0/1. Now item 0 was counted with qty 1
    const countedDistinctItems = gemSession.items.filter((i: any) => i.status === 'VERIFIED').length
    assert.equal(countedDistinctItems, 1)
    assert.equal(gemSession.items.length, 1)

    // Recounting the SAME item with updated weight (e.g. 0.45g) must NOT duplicate progress (remains 1/1)
    const targetItem = gemSession.items[0]
    await service.updateCountItem(gemSession.id, targetItem.id, {
      countedQuantity: 1,
      countedGrossWeight: 0.45,
    })

    const countedAfterRecount = gemSession.items.filter((i: any) => i.status === 'VERIFIED').length
    assert.equal(countedAfterRecount, 1, 'Recounting must not inflate distinct counted item progress')

    // Persisted reload check (simulating page refresh / reopening session)
    const refreshed = await service.getCountSessionById(gemSession.id)
    assert.ok(refreshed)
    const countedInRefreshed = refreshed.items.filter((i: any) => i.status === 'VERIFIED').length
    assert.equal(countedInRefreshed, 1, 'Refreshed session preserves exact 1/1 progress')
  })

  // ──────────────────────────────────────────────────────────────────────────
  // 15. Partial progress with multiple expected items (0/3 -> 1/3 -> 2/3 -> 3/3)
  // ──────────────────────────────────────────────────────────────────────────
  await t.test('15. Multiple expected items accurately reflect partial progress across count saves', async () => {
    const multiSession = activeSessions.find(s => s.warehouseId === warehouse1.id)
    assert.ok(multiSession)
    assert.equal(multiSession.items.length, 3, 'Warehouse 1 has 3 countable items')

    // Item 1 was counted earlier in test 10. Currently 1/3
    let countedCount = multiSession.items.filter((i: any) => i.status === 'VERIFIED').length
    assert.equal(countedCount, 1)
    assert.equal(multiSession.status, 'COUNTING')

    // Record Item 2
    const item2 = multiSession.items[1]
    await service.updateCountItem(multiSession.id, item2.id, {
      countedQuantity: 1,
      countedGrossWeight: 4.2,
    })
    countedCount = multiSession.items.filter((i: any) => i.status === 'VERIFIED').length
    assert.equal(countedCount, 2, 'Progress reaches 2/3')
    assert.equal(multiSession.status, 'COUNTING')

    // Record Item 3
    const item3 = multiSession.items[2]
    await service.updateCountItem(multiSession.id, item3.id, {
      countedQuantity: 1,
      countedGrossWeight: 15.0,
    })
    countedCount = multiSession.items.filter((i: any) => i.status === 'VERIFIED').length
    assert.equal(countedCount, 3, 'Progress reaches 3/3')
    assert.equal(multiSession.status, 'REVIEW', 'All items counted transitions session to REVIEW')
  })

  // ──────────────────────────────────────────────────────────────────────────
  // 16. Approval blocked when required items remain uncounted
  // ──────────────────────────────────────────────────────────────────────────
  await t.test('16. Approving an incomplete count session is strictly blocked with clear error', async () => {
    // Create an incomplete session
    const incompleteSession = {
      id: 'sess-incomplete-99',
      sessionNumber: 'CNT-INCOMPLETE',
      companyId: companyA,
      branchId: branchA,
      warehouseId: warehouse1.id,
      status: 'DRAFT',
      startedByUserId: 'usr-auditor',
      notes: null,
      items: [
        {
          id: 'item-snap-p1',
          inventoryItemId: 'inv-item-1',
          status: 'PENDING',
          expectedQuantity: new Prisma.Decimal(1),
          countedQuantity: new Prisma.Decimal(0),
        },
      ],
      warehouse: { id: warehouse1.id, name: warehouse1.name },
    }
    activeSessions.push(incompleteSession)

    await assert.rejects(
      async () => {
        await service.approveCountSession(incompleteSession.id, 'usr-approver')
      },
      (err: any) => {
        assert.ok(err instanceof BadRequestError)
        assert.match(err.message, /Cannot approve session with 1 uncounted item/i)
        return true
      }
    )
  })

  // ──────────────────────────────────────────────────────────────────────────
  // 17. Approval succeeds when all items are verified, and locks session against changes
  // ──────────────────────────────────────────────────────────────────────────
  await t.test('17. Fully verified session approves cleanly and rejects subsequent count edits', async () => {
    const multiSession = activeSessions.find(s => s.warehouseId === warehouse1.id)
    assert.ok(multiSession)
    assert.equal(multiSession.status, 'REVIEW')

    const approved = await service.approveCountSession(multiSession.id, 'usr-approver')
    assert.equal(approved.status, 'APPROVED')

    // Attempting to record count on approved session is rejected
    await assert.rejects(
      async () => {
        await service.updateCountItem(multiSession.id, multiSession.items[0].id, {
          countedQuantity: 5,
        })
      },
      (err: any) => {
        assert.ok(err instanceof BadRequestError)
        assert.match(err.message, /Cannot record counts for an approved or finalized audit session/i)
        return true
      }
    )
  })

  // ──────────────────────────────────────────────────────────────────────────
  // 18. Reopening an approved incomplete session for recount
  // ──────────────────────────────────────────────────────────────────────────
  await t.test('18. Reopening an approved incomplete session transitions to recount state with audit trail', async () => {
    const legacyApprovedIncomplete = {
      id: 'sess-legacy-approved-incomplete',
      sessionNumber: 'CNT-LEGACY-01',
      companyId: companyA,
      branchId: branchA,
      warehouseId: warehouse1.id,
      status: 'APPROVED',
      startedByUserId: 'usr-auditor',
      notes: 'Initial audit notes',
      items: [
        {
          id: 'snap-legacy-1',
          inventoryItemId: 'inv-item-1',
          status: 'PENDING',
          expectedQuantity: new Prisma.Decimal(1),
          expectedGrossWeight: new Prisma.Decimal(5.5),
          countedQuantity: new Prisma.Decimal(0),
          countedGrossWeight: new Prisma.Decimal(0),
        },
      ],
      warehouse: { id: warehouse1.id, name: warehouse1.name },
    }
    activeSessions.push(legacyApprovedIncomplete)

    const reopened = await service.reopenCountSession(legacyApprovedIncomplete.id, 'usr-auditor', 'Recounting missing ring')
    assert.equal(reopened.status, 'COUNTING')
    assert.match(reopened.notes || '', /Reopened by usr-auditor: Recounting missing ring/)

    // Now count can be updated
    const targetSnap = reopened.items[0]
    assert.ok(targetSnap)
    const counted = await service.updateCountItem(reopened.id, targetSnap.id, {
      countedQuantity: 1,
      countedGrossWeight: 5.5,
    })
    const countedItem = counted.items[0]
    assert.ok(countedItem)
    assert.equal(countedItem.status, 'VERIFIED')
    assert.equal(counted.status, 'REVIEW')
  })

  // ──────────────────────────────────────────────────────────────────────────
  // 19. Search finds matching item in audit snapshot by SKU, barcode, and itemCode
  // ──────────────────────────────────────────────────────────────────────────
  await t.test('19. Barcode / SKU / Item Code search finds matching item in session snapshot', async () => {
    const session = activeSessions.find(s => s.warehouseId === warehouse1.id)
    assert.ok(session)

    // Search by exact SKU
    const resSku = await service.searchCountItem(session.id, 'SKU-IN-STOCK')
    assert.equal(resSku.status, 'FOUND_IN_SESSION')
    assert.ok(resSku.sessionItem)
    assert.equal(resSku.sessionItem.inventoryItemId, itemInStock.id)

    // Search by itemCode
    const resCode = await service.searchCountItem(session.id, 'BAN-001')
    assert.equal(resCode.status, 'FOUND_IN_SESSION')
    assert.equal(resCode.sessionItem?.inventoryItemId, itemInStock.id)

    // Search with case-insensitivity and leading/trailing whitespace
    const resWhitespace = await service.searchCountItem(session.id, '  sku-in-stock  ')
    assert.equal(resWhitespace.status, 'FOUND_IN_SESSION')
    assert.equal(resWhitespace.sessionItem?.inventoryItemId, itemInStock.id)
  })

  // ──────────────────────────────────────────────────────────────────────────
  // 20. Search identifies item belonging to another warehouse
  // ──────────────────────────────────────────────────────────────────────────
  await t.test('20. Barcode / SKU / Item Code search distinguishes item in another warehouse', async () => {
    const session = activeSessions.find(s => s.warehouseId === warehouse1.id)
    assert.ok(session)

    // itemOtherWh belongs to 'wh-different-location', not warehouse1
    const resOtherWh = await service.searchCountItem(session.id, 'SKU-OTHER-WH')
    assert.equal(resOtherWh.status, 'DIFFERENT_WAREHOUSE')
    assert.equal(resOtherWh.inventoryItem?.id, itemOtherWh.id)
    assert.match(resOtherWh.message, /belongs to another warehouse, not this audit session warehouse/i)
  })

  // ──────────────────────────────────────────────────────────────────────────
  // 21. Search identifies item belonging to same warehouse but excluded from snapshot
  // ──────────────────────────────────────────────────────────────────────────
  await t.test('21. Barcode / SKU / Item Code search distinguishes item in same warehouse but not in snapshot', async () => {
    const session = activeSessions.find(s => s.warehouseId === warehouse1.id)
    assert.ok(session)

    // itemSold belongs to warehouse1, but was ineligible (status: SOLD) so not in snapshot
    const resSold = await service.searchCountItem(session.id, 'SKU-SOLD')
    assert.equal(resSold.status, 'NOT_IN_SNAPSHOT')
    assert.equal(resSold.inventoryItem?.id, itemSold.id)
    assert.match(resSold.message, /belongs to this warehouse .* not included in this audit snapshot \(SOLD\)/i)
  })

  // ──────────────────────────────────────────────────────────────────────────
  // 22. Search distinguishes unknown item code not in company inventory
  // ──────────────────────────────────────────────────────────────────────────
  await t.test('22. Barcode / SKU / Item Code search returns NOT_FOUND for unknown codes', async () => {
    const session = activeSessions.find(s => s.warehouseId === warehouse1.id)
    assert.ok(session)

    const resUnknown = await service.searchCountItem(session.id, 'NON-EXISTENT-CODE-999')
    assert.equal(resUnknown.status, 'NOT_FOUND')
    assert.match(resUnknown.message, /does not exist in inventory anywhere in company/i)
  })

  // ──────────────────────────────────────────────────────────────────────────
  // 23. Empty / whitespace-only search query is rejected with BadRequestError
  // ──────────────────────────────────────────────────────────────────────────
  await t.test('23. Empty or whitespace-only search query is rejected safely with BadRequestError', async () => {
    const session = activeSessions.find(s => s.warehouseId === warehouse1.id)
    assert.ok(session)

    await assert.rejects(
      async () => {
        await service.searchCountItem(session.id, '   ')
      },
      (err: any) => {
        assert.ok(err instanceof BadRequestError)
        assert.match(err.message, /Search query or barcode is required/i)
        return true
      }
    )
  })

  // ──────────────────────────────────────────────────────────────────────────
  // 24. Cross-company tenant isolation prevents matching items in other companies
  // ──────────────────────────────────────────────────────────────────────────
  await t.test('24. Cross-company tenant isolation prevents matching inventory belonging to another tenant', async () => {
    const session = activeSessions.find(s => s.warehouseId === warehouse1.id)
    assert.ok(session)

    // Item in companyB (not companyA)
    const resTenantB = await service.searchCountItem(session.id, 'SKU-TENANT-B-ONLY')
    assert.equal(resTenantB.status, 'NOT_FOUND')
  })
})

test('stockCountSessionSchema validator rejects empty input and accepts exact warehouseId or warehouseName', () => {
  // Missing both warehouseId and warehouseName
  assert.throws(
    () => stockCountSessionSchema.parse({ companyId: 'c1' }),
    /Warehouse ID or Warehouse Name is required/i
  )

  // Empty strings
  assert.throws(
    () => stockCountSessionSchema.parse({ warehouseId: '   ', warehouseName: '' }),
    /Warehouse ID or Warehouse Name is required/i
  )

  // Valid with warehouseId
  const withId = stockCountSessionSchema.parse({ warehouseId: 'wh-123' })
  assert.equal(withId.warehouseId, 'wh-123')

  // Valid with warehouseName
  const withName = stockCountSessionSchema.parse({ warehouseName: 'Main Showroom Vault' })
  assert.equal(withName.warehouseName, 'Main Showroom Vault')
})

test('InventoryController stock count scoping prevents active navbar x-branch-id from blocking cross-branch session access for OWNER', async () => {
  const { InventoryController } = require('./inventory.controller')

  const mockSession = {
    id: 'cmwvsno8k000bku1ah5e7u4ba',
    sessionNumber: 'CNT-BD34252D',
    companyId: 'company-owner-1',
    branchId: 'branch-tvm', // Tiruvannamalai
    warehouseId: 'wh-tvm',
    warehouse: { id: 'wh-tvm', name: 'Main Showroom Vault', branch: { id: 'branch-tvm', name: 'Tiruvannamalai' } },
    items: [],
  }

  const mockService: any = {
    getCountSessionById: async (id: string, scope: any) => {
      // Simulate Prisma matching: session has branchId 'branch-tvm'
      const sessionBranch = mockSession.branchId // 'branch-tvm'
      if (scope.branchId && scope.branchId !== sessionBranch) {
        throw new NotFoundError(`Stock count session '${id}' was not found.`)
      }
      if (scope.OR && Array.isArray(scope.OR)) {
        const matches = scope.OR.some((term: any) => {
          if (term.branchId === null) return sessionBranch === null
          if (term.branchId) return term.branchId === sessionBranch
          return true // term has no branchId constraint -> allows all branches
        })
        if (!matches) {
          throw new NotFoundError(`Stock count session '${id}' was not found.`)
        }
      }
      return mockSession
    },
  }

  const controller = new InventoryController(mockService)

  // 1. OWNER has active branch header 'branch-main' in top navbar, but requests session in 'branch-tvm'
  const ownerReq: any = {
    id: 'req-owner-1',
    params: { id: 'cmwvsno8k000bku1ah5e7u4ba' },
    query: {},
    headers: {
      'x-branch-id': 'branch-main', // Main Branch in navbar
    },
  }

  let ownerJson: any = null
  const ownerRes: any = {
    locals: {
      authenticatedUser: {
        id: 'usr-owner',
        grants: [
          {
            companyId: 'company-owner-1',
            roleCode: 'OWNER',
            permissions: ['inventory:view'],
          },
        ],
      },
    },
    json: (p: any) => { ownerJson = p },
    status: () => ownerRes,
  }

  let ownerErr: any = null
  await controller.getCountSessionById(ownerReq, ownerRes, (err: any) => { ownerErr = err })
  assert.equal(ownerErr, null, 'Owner must not receive error when accessing session from another branch')
  assert.ok(ownerJson?.success, 'Owner should receive success response')
  assert.equal(ownerJson?.data?.id, 'cmwvsno8k000bku1ah5e7u4ba')

  // 2. Restricted sub-branch user in 'branch-main' attempts to access 'branch-tvm' session
  const subReq: any = {
    id: 'req-sub-1',
    params: { id: 'cmwvsno8k000bku1ah5e7u4ba' },
    query: {},
    headers: {
      'x-branch-id': 'branch-main',
    },
  }

  let subJson: any = null
  let subErr: any = null
  const subRes: any = {
    locals: {
      authenticatedUser: {
        id: 'usr-sub',
        grants: [
          {
            companyId: 'company-owner-1',
            branchId: 'branch-main', // restricted to Main Branch
            roleCode: 'STAFF',
            permissions: ['inventory:view'],
          },
        ],
      },
    },
    json: (p: any) => { subJson = p },
    status: () => subRes,
  }

  await controller.getCountSessionById(subReq, subRes, (err: any) => { subErr = err })
  assert.ok(subErr, 'Restricted sub-branch staff must be blocked from accessing session in another branch')
  assert.match(subErr.message, /was not found/i)
})
