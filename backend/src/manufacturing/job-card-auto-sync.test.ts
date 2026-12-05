import test from 'node:test'
import assert from 'node:assert/strict'
import path from 'path'
import dotenv from 'dotenv'
dotenv.config({ path: path.resolve(__dirname, '../../.env') })

import { prisma } from '../lib/prisma'
import { ManufacturingService } from './manufacturing.service'

test('JewelOS Manufacturing Job Card Auto-Sync & Allocation Suite', async (t) => {
  try {
    await prisma.$queryRaw`SELECT 1`
  } catch (err: any) {
    t.skip(`Skipping live database test: PostgreSQL server is not reachable (${err.message})`)
    return
  }

  const mfgService = new ManufacturingService()
  const timestamp = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`

  // 1. Setup isolated test company and branch
  const company = await prisma.company.create({
    data: {
      name: `JobCard Sync Co ${timestamp}`,
      status: 'ACTIVE',
    },
  })

  const branch = await prisma.branch.create({
    data: {
      name: `JobCard Sync Branch ${timestamp}`,
      companyId: company.id,
      status: 'ACTIVE',
    },
  })

  const vault = await prisma.warehouse.create({
    data: {
      name: `Vault ${timestamp}`,
      companyId: company.id,
      branchId: branch.id,
      status: 'ACTIVE',
    },
  })

  const karigar = await prisma.employee.create({
    data: {
      name: `Artisan Rameshwar ${timestamp}`,
      phone: `98765${String(Date.now()).slice(-5)}`,
      companyId: company.id,
      branchId: branch.id,
      status: 'ACTIVE',
    },
  })

  // Create an approved Production Order with quantity = 10
  const order = await mfgService.createManufacturingOrder({
    orderNumber: `MO-SYNC-${Date.now().toString(36).toUpperCase()}`,
    quantity: 10,
    targetWeight: 50.0,
    priority: 'HIGH',
    sourceWarehouseId: vault.id,
    targetWarehouseId: vault.id,
  }, company.id, branch.id)

  await mfgService.approveOrder(order.id, company.id, undefined, branch.id)

  await t.test('1. Production Order with no Job Cards: 100% quantity is unassigned', async () => {
    const fetched = await mfgService.getManufacturingOrderById(order.id, company.id, branch.id, 'Casting')
    assert.equal(Number(fetched.quantity), 10)
    assert.equal(fetched.totalAssignedActiveJobCardQuantity, 0)
    assert.equal(fetched.remainingUnassignedQuantity, 10)
  })

  await t.test('2. Production Order with partially assigned quantity: card 1 assigns 4 pcs to Casting', async () => {
    const card1 = await mfgService.createJobCard({
      manufacturingOrderId: order.id,
      operation: 'Casting',
      plannedQuantity: 4,
      employeeId: karigar.id,
      priority: 'HIGH',
    }, company.id, branch.id)

    assert.equal(card1.status, 'ASSIGNED')
    assert.equal(Number(card1.plannedQuantity), 4)

    const fetched = await mfgService.getManufacturingOrderById(order.id, company.id, branch.id, 'Casting')
    assert.equal(fetched.totalAssignedActiveJobCardQuantity, 4)
    assert.equal(fetched.remainingUnassignedQuantity, 6)

    // Attempting to assign 7 pcs for Casting (4 + 7 = 11 > 10) must be rejected
    await assert.rejects(
      async () => {
        await mfgService.createJobCard({
          manufacturingOrderId: order.id,
          operation: 'Casting',
          plannedQuantity: 7,
          employeeId: karigar.id,
        }, company.id, branch.id)
      },
      /exceeds remaining unassigned production quantity/
    )

    // Assigning 3 pcs for Casting succeeds (4 + 3 = 7 <= 10)
    const card2 = await mfgService.createJobCard({
      manufacturingOrderId: order.id,
      operation: 'Casting',
      plannedQuantity: 3,
      employeeId: karigar.id,
    }, company.id, branch.id)

    assert.equal(Number(card2.plannedQuantity), 3)

    const fetchedAfter = await mfgService.getManufacturingOrderById(order.id, company.id, branch.id, 'Casting')
    assert.equal(fetchedAfter.totalAssignedActiveJobCardQuantity, 7)
    assert.equal(fetchedAfter.remainingUnassignedQuantity, 3)
  })

  await t.test('3. Production Order with fully assigned quantity for Casting: remaining is 0', async () => {
    // Assign remaining 3 pcs for Casting (7 + 3 = 10)
    const card3 = await mfgService.createJobCard({
      manufacturingOrderId: order.id,
      operation: 'Casting',
      plannedQuantity: 3,
      employeeId: karigar.id,
    }, company.id, branch.id)

    assert.equal(Number(card3.plannedQuantity), 3)

    const fetched = await mfgService.getManufacturingOrderById(order.id, company.id, branch.id, 'Casting')
    assert.equal(fetched.totalAssignedActiveJobCardQuantity, 10)
    assert.equal(fetched.remainingUnassignedQuantity, 0)

    // Attempting any further Job Card creation for Casting must be rejected with 0 remaining message
    await assert.rejects(
      async () => {
        await mfgService.createJobCard({
          manufacturingOrderId: order.id,
          operation: 'Casting',
          plannedQuantity: 1,
          employeeId: karigar.id,
        }, company.id, branch.id)
      },
      /Remaining unassigned quantity is 0/
    )

    // Sequential operations (Casting -> Filing) must NOT consume each other's allocation:
    // Filing & Mounting stage has its own full 10 pcs remaining!
    const filingFetched = await mfgService.getManufacturingOrderById(order.id, company.id, branch.id, 'Filing & Mounting')
    assert.equal(filingFetched.totalAssignedActiveJobCardQuantity, 0)
    assert.equal(filingFetched.remainingUnassignedQuantity, 10)

    const filingCard = await mfgService.createJobCard({
      manufacturingOrderId: order.id,
      operation: 'Filing & Mounting',
      plannedQuantity: 10,
      employeeId: karigar.id,
    }, company.id, branch.id)
    assert.equal(Number(filingCard.plannedQuantity), 10)
  })

  await t.test('4. Production Order with cancelled Job Cards: quantity is released back for that operation', async () => {
    // Find the second Casting card (which has plannedQuantity = 3) and cancel it
    const cards = await prisma.jobCard.findMany({
      where: { manufacturingOrderId: order.id, operation: 'Casting' },
    })
    const cardToCancel = cards.find(c => Number(c.plannedQuantity) === 3 && c.status === 'ASSIGNED')
    assert.ok(cardToCancel)
    await mfgService.cancelJobCard(cardToCancel.id, company.id, branch.id, 'Cancelled for testing release')

    const fetched = await mfgService.getManufacturingOrderById(order.id, company.id, branch.id, 'Casting')
    assert.equal(fetched.totalAssignedActiveJobCardQuantity, 7)
    assert.equal(fetched.remainingUnassignedQuantity, 3)

    // Now assigning 3 pcs again for Casting succeeds
    const replacementCard = await mfgService.createJobCard({
      manufacturingOrderId: order.id,
      operation: 'Casting',
      plannedQuantity: 3,
      employeeId: karigar.id,
    }, company.id, branch.id)

    assert.equal(Number(replacementCard.plannedQuantity), 3)

    const fetchedAfter = await mfgService.getManufacturingOrderById(order.id, company.id, branch.id, 'Casting')
    assert.equal(fetchedAfter.totalAssignedActiveJobCardQuantity, 10)
    assert.equal(fetchedAfter.remainingUnassignedQuantity, 0)
  })

  await t.test('5. Production Order with stale frontend data: backend is authoritative', async () => {
    // Stale client thinks remaining quantity is 10 for Casting, but actual remaining is 0
    await assert.rejects(
      async () => {
        await mfgService.createJobCard({
          manufacturingOrderId: order.id,
          operation: 'Casting',
          plannedQuantity: 5, // Client attempts to send 5
          employeeId: karigar.id,
        }, company.id, branch.id)
      },
      /Remaining unassigned quantity is 0/
    )
  })

  await t.test('6. Concurrent Job Card creation: database transaction locks order and prevents over-allocation', async () => {
    // Create new order for 5 pcs
    const orderConcurrent = await mfgService.createManufacturingOrder({
      orderNumber: `MO-CONCUR-${Date.now().toString(36).toUpperCase()}`,
      quantity: 5,
      targetWeight: 25.0,
      priority: 'MEDIUM',
      sourceWarehouseId: vault.id,
      targetWarehouseId: vault.id,
    }, company.id, branch.id)
    await mfgService.approveOrder(orderConcurrent.id, company.id, undefined, branch.id)

    // Simultaneously fire two createJobCard requests requesting 3 pcs each for Casting (3 + 3 = 6 > 5)
    const results = await Promise.allSettled([
      mfgService.createJobCard({
        manufacturingOrderId: orderConcurrent.id,
        operation: 'Casting',
        plannedQuantity: 3,
        employeeId: karigar.id,
      }, company.id, branch.id),
      mfgService.createJobCard({
        manufacturingOrderId: orderConcurrent.id,
        operation: 'Casting',
        plannedQuantity: 3,
        employeeId: karigar.id,
      }, company.id, branch.id),
    ])

    const fulfilled = results.filter(r => r.status === 'fulfilled')
    const rejected = results.filter(r => r.status === 'rejected')

    // Exactly one must succeed and one must fail
    assert.equal(fulfilled.length, 1, 'Exactly one concurrent creation must succeed')
    assert.equal(rejected.length, 1, 'Exactly one concurrent creation must be rejected')

    // Verify order state
    const fetched = await mfgService.getManufacturingOrderById(orderConcurrent.id, company.id, branch.id, 'Casting')
    assert.equal(fetched.totalAssignedActiveJobCardQuantity, 3)
    assert.equal(fetched.remainingUnassignedQuantity, 2)
  })

  await t.test('7. Backend validation & Database transaction: negative/zero quantity and unapproved status blocked', async () => {
    // Zero quantity blocked
    await assert.rejects(
      async () => {
        await mfgService.createJobCard({
          manufacturingOrderId: order.id,
          operation: 'Casting',
          plannedQuantity: 0,
          employeeId: karigar.id,
        }, company.id, branch.id)
      },
      /Planned quantity must be greater than zero/
    )

    // Draft order blocked
    const draftOrder = await mfgService.createManufacturingOrder({
      orderNumber: `MO-DRAFT-${Date.now().toString(36).toUpperCase()}`,
      quantity: 2,
      targetWeight: 10.0,
      priority: 'LOW',
      sourceWarehouseId: vault.id,
      targetWarehouseId: vault.id,
    }, company.id, branch.id)

    await assert.rejects(
      async () => {
        await mfgService.createJobCard({
          manufacturingOrderId: draftOrder.id,
          operation: 'Casting',
          plannedQuantity: 1,
          employeeId: karigar.id,
        }, company.id, branch.id)
      },
      /Cannot create job card for a manufacturing order with status DRAFT/
    )
  })

  await t.test('8. COMPLETED Job Cards count towards allocated production and prevent over-allocation', async () => {
    // Create new order for 5 pcs
    const order5 = await mfgService.createManufacturingOrder({
      orderNumber: `MO-COMPL-${Date.now().toString(36).toUpperCase()}`,
      quantity: 5,
      targetWeight: 25.0,
      priority: 'MEDIUM',
      sourceWarehouseId: vault.id,
      targetWarehouseId: vault.id,
    }, company.id, branch.id)
    await mfgService.approveOrder(order5.id, company.id, undefined, branch.id)

    // 1. Create Job Card A for 3 pcs Casting
    const cardA = await mfgService.createJobCard({
      manufacturingOrderId: order5.id,
      operation: 'Casting',
      plannedQuantity: 3,
      employeeId: karigar.id,
    }, company.id, branch.id)

    // Complete Job Card A (completed production of 3 pcs)
    await mfgService.updateJobCard(cardA.id, { status: 'IN_PROGRESS' }, company.id, branch.id)
    await mfgService.completeJobCard(cardA.id, { completedQuantity: 3 }, company.id, branch.id)

    // Verify order allocation: remaining must be 2 (5 - 3)
    const fetched = await mfgService.getManufacturingOrderById(order5.id, company.id, branch.id, 'Casting')
    assert.equal(fetched.totalAssignedActiveJobCardQuantity, 3, 'COMPLETED card must count as allocated production')
    assert.equal(fetched.remainingUnassignedQuantity, 2, 'Remaining unassigned must be 2 pcs')

    // 2. Attempting to allocate 3 pcs for Casting (3 + 3 = 6 > 5) must be rejected
    await assert.rejects(
      async () => {
        await mfgService.createJobCard({
          manufacturingOrderId: order5.id,
          operation: 'Casting',
          plannedQuantity: 3,
          employeeId: karigar.id,
        }, company.id, branch.id)
      },
      /exceeds remaining unassigned production quantity \(2 pcs\)/
    )

    // 3. Allocating exactly remaining 2 pcs for Casting succeeds
    const cardB = await mfgService.createJobCard({
      manufacturingOrderId: order5.id,
      operation: 'Casting',
      plannedQuantity: 2,
      employeeId: karigar.id,
    }, company.id, branch.id)
    assert.equal(Number(cardB.plannedQuantity), 2)

    const fullyAllocated = await mfgService.getManufacturingOrderById(order5.id, company.id, branch.id, 'Casting')
    assert.equal(fullyAllocated.totalAssignedActiveJobCardQuantity, 5)
    assert.equal(fullyAllocated.remainingUnassignedQuantity, 0)
  })

  await t.test('9. Auto-created initial Job Card on order creation consumes full order quantity for Casting', async () => {
    // When an order is created with an assigned artisan/karigar, JewelOS auto-creates an initial Job Card
    const orderWithArtisan = await mfgService.createManufacturingOrder({
      orderNumber: `MO-AUTO-${Date.now().toString(36).toUpperCase()}`,
      quantity: 5,
      targetWeight: 25.0,
      priority: 'HIGH',
      employeeId: karigar.id,
      sourceWarehouseId: vault.id,
      targetWarehouseId: vault.id,
    }, company.id, branch.id)

    // Approve the order
    await mfgService.approveOrder(orderWithArtisan.id, company.id, undefined, branch.id)

    // Verify order has exactly 1 linked Job Card with plannedQuantity = 5
    const fetched = await mfgService.getManufacturingOrderById(orderWithArtisan.id, company.id, branch.id, 'Casting')
    assert.equal(Number(fetched.quantity), 5)
    assert.equal(fetched.totalAssignedActiveJobCardQuantity, 5, 'All 5 pcs allocated to initial auto-created Job Card')
    assert.equal(fetched.remainingUnassignedQuantity, 0, 'Remaining unassigned quantity is 0')

    // Attempting to create an additional Job Card for Casting in modal must be blocked with 0 remaining message
    await assert.rejects(
      async () => {
        await mfgService.createJobCard({
          manufacturingOrderId: orderWithArtisan.id,
          operation: 'Casting',
          plannedQuantity: 1,
          employeeId: karigar.id,
        }, company.id, branch.id)
      },
      /Remaining unassigned quantity is 0/
    )
  })

  await t.test('10. Multi-status lifecycle: ACTIVE (ASSIGNED/IN_PROGRESS) vs CANCELLED vs COMPLETED for an operation', async () => {
    // Order for 6 pcs
    const order6 = await mfgService.createManufacturingOrder({
      orderNumber: `MO-MULTI-${Date.now().toString(36).toUpperCase()}`,
      quantity: 6,
      targetWeight: 30.0,
      priority: 'MEDIUM',
      sourceWarehouseId: vault.id,
      targetWarehouseId: vault.id,
    }, company.id, branch.id)
    await mfgService.approveOrder(order6.id, company.id, undefined, branch.id)

    // Card 1: ASSIGNED (2 pcs of Casting) -> remaining = 4
    const c1 = await mfgService.createJobCard({
      manufacturingOrderId: order6.id,
      operation: 'Casting',
      plannedQuantity: 2,
      employeeId: karigar.id,
    }, company.id, branch.id)
    assert.equal(c1.status, 'ASSIGNED')

    // Card 2: IN_PROGRESS (2 pcs of Casting) -> remaining = 2
    const c2 = await mfgService.createJobCard({
      manufacturingOrderId: order6.id,
      operation: 'Casting',
      plannedQuantity: 2,
      employeeId: karigar.id,
    }, company.id, branch.id)
    await mfgService.updateJobCard(c2.id, { status: 'IN_PROGRESS' }, company.id, branch.id)

    // Card 3: create for 2 pcs of Casting, then CANCEL it -> remaining stays 2
    const c3 = await mfgService.createJobCard({
      manufacturingOrderId: order6.id,
      operation: 'Casting',
      plannedQuantity: 2,
      employeeId: karigar.id,
    }, company.id, branch.id)
    await mfgService.cancelJobCard(c3.id, company.id, branch.id, 'Cancelled duplicate test')

    const afterCancel = await mfgService.getManufacturingOrderById(order6.id, company.id, branch.id, 'Casting')
    assert.equal(afterCancel.totalAssignedActiveJobCardQuantity, 4, 'Only active cards (c1 + c2) count, c3 is excluded')
    assert.equal(afterCancel.remainingUnassignedQuantity, 2, '2 pcs released back by cancellation')

    // Card 4: COMPLETED (2 pcs of Casting) -> remaining = 0
    const c4 = await mfgService.createJobCard({
      manufacturingOrderId: order6.id,
      operation: 'Casting',
      plannedQuantity: 2,
      employeeId: karigar.id,
    }, company.id, branch.id)
    await mfgService.updateJobCard(c4.id, { status: 'IN_PROGRESS' }, company.id, branch.id)
    await mfgService.completeJobCard(c4.id, { completedQuantity: 2 }, company.id, branch.id)

    const finalState = await mfgService.getManufacturingOrderById(order6.id, company.id, branch.id, 'Casting')
    assert.equal(finalState.totalAssignedActiveJobCardQuantity, 6, 'All 6 pcs allocated across ACTIVE and COMPLETED cards')
    assert.equal(finalState.remainingUnassignedQuantity, 0, 'No remaining unassigned pieces')

    // Card 5: Attempting to create duplicate or excess allocation for Casting fails
    await assert.rejects(
      async () => {
        await mfgService.createJobCard({
          manufacturingOrderId: order6.id,
          operation: 'Casting',
          plannedQuantity: 1,
          employeeId: karigar.id,
        }, company.id, branch.id)
      },
      /Remaining unassigned quantity is 0/
    )
  })
})
