import test, { describe, beforeEach, after } from 'node:test'
import assert from 'node:assert/strict'
import { Prisma } from '@prisma/client'
import { prisma } from '../lib/prisma'
import { InventoryController } from './inventory.controller'
import { InventoryService } from './inventory.service'
import { InventoryRepository } from './inventory.repository'
import { WarehousesRepository } from '../warehouses/warehouses.repository'
import { LogisticsController } from '../logistics/logistics.controller'
import { LogisticsService } from '../logistics/logistics.service'
import { ForbiddenError, BadRequestError } from '../common/errors/app-error'
import type { AuthenticatedUser } from '../middleware/authorization'

describe('JewelOS — Complete Inter-Branch Transfer Lifecycle & Security Suite', () => {
  let controller: InventoryController
  let service: InventoryService
  let repo: InventoryRepository

  // Persistent IDs for test run
  const testCompanyId = `comp-lifecycle-${Date.now()}`
  const branchMainId = `br-main-${Date.now()}`
  const branchTvmId = `br-tvm-${Date.now()}`
  const branchOtherId = `br-other-${Date.now()}`

  let whMainId = ''
  let whTvmId = ''
  let productId = ''
  let inventoryItemId = ''
  let inventoryItem2Id = ''
  let logisticsController: LogisticsController

  // Users
  const receivingUser: AuthenticatedUser = {
    id: `usr-receiver-${Date.now()}`,
    grants: [
      {
        companyId: testCompanyId,
        branchId: branchMainId,
        roleCode: 'MANAGER',
        permissions: ['inventory:view', 'inventory:transfer', 'warehouses:view'],
      },
    ],
  }

  const supplyingUser: AuthenticatedUser = {
    id: `usr-supplier-${Date.now()}`,
    grants: [
      {
        companyId: testCompanyId,
        branchId: branchTvmId,
        roleCode: 'ADMIN',
        permissions: ['inventory:view', 'inventory:transfer', 'inventory:approve', 'warehouses:view'],
      },
    ],
  }

  const otherBranchUser: AuthenticatedUser = {
    id: `usr-other-${Date.now()}`,
    grants: [
      {
        companyId: testCompanyId,
        branchId: branchOtherId,
        roleCode: 'MANAGER',
        permissions: ['inventory:view', 'inventory:transfer', 'inventory:approve', 'warehouses:view'],
      },
    ],
  }

  const companyOwnerUser: AuthenticatedUser = {
    id: `usr-owner-${Date.now()}`,
    grants: [
      {
        companyId: testCompanyId,
        roleCode: 'OWNER',
        permissions: ['inventory:view', 'inventory:transfer', 'inventory:approve', 'warehouses:view'],
      },
    ],
  }

  let createdTransferId = ''
  let createdTransferNumber = ''

  // Helper to execute controller handlers
  function executeHandler(handler: any, req: any, user: AuthenticatedUser): Promise<{ result?: any; error?: any }> {
    return new Promise((resolve) => {
      let resolved = false
      const res: any = {
        locals: { authenticatedUser: user },
        status: (code: number) => res,
        setHeader: (name: string, val: any) => res,
        json: (val: any) => {
          if (!resolved) {
            resolved = true
            resolve({ result: val })
          }
        },
      }
      handler(req, res, (err: any) => {
        if (!resolved) {
          resolved = true
          resolve({ error: err })
        }
      }).catch((err: any) => {
        if (!resolved) {
          resolved = true
          resolve({ error: err })
        }
      })
    })
  }

  beforeEach(async () => {
    repo = new InventoryRepository()
    service = new InventoryService(repo)
    controller = new InventoryController(service)
    logisticsController = new LogisticsController(new LogisticsService(), service)
  })

  test('0. Setup test company, branches, warehouses, product, and supplying stock', async () => {
    // 1. Company
    await prisma.company.create({
      data: {
        id: testCompanyId,
        name: 'JewelOS Inter-Branch Test Org',
      },
    })

    // 2. Branches
    await prisma.branch.createMany({
      data: [
        { id: branchMainId, companyId: testCompanyId, name: 'Main Showroom', status: 'ACTIVE' },
        { id: branchTvmId, companyId: testCompanyId, name: 'Tiruvannamalai Branch', status: 'ACTIVE' },
        { id: branchOtherId, companyId: testCompanyId, name: 'Other Distant Branch', status: 'ACTIVE' },
      ],
    })

    // 3. Warehouses
    const whMain = await prisma.warehouse.create({
      data: {
        companyId: testCompanyId,
        branchId: branchMainId,
        name: 'Main Showroom Vault',
        status: 'ACTIVE',
      },
    })
    whMainId = whMain.id

    const whTvm = await prisma.warehouse.create({
      data: {
        companyId: testCompanyId,
        branchId: branchTvmId,
        name: 'Tiruvannamalai Vault',
        status: 'ACTIVE',
      },
    })
    whTvmId = whTvm.id

    // 4. Product Category and Product
    const category = await prisma.productCategory.create({
      data: {
        name: `Rings-${Date.now()}`,
      },
    })

    const product = await prisma.product.create({
      data: {
        companyId: testCompanyId,
        name: '22K Gold Antique Solitaire Ring',
        sku: `SKU-PROD-${Date.now()}`,
        categoryId: category.id,
        metalType: 'GOLD',
        productType: 'JEWELLERY',
        purity: '22K',
        grossWeight: new Prisma.Decimal(12.5),
        netWeight: new Prisma.Decimal(12.0),
        hsnCode: '71131910',
        status: 'ACTIVE',
      },
    })
    productId = product.id

    // 5. Stock Item in Supplying Store (Tiruvannamalai Vault)
    const stockItem = await prisma.inventoryItem.create({
      data: {
        companyId: testCompanyId,
        branchId: branchTvmId,
        warehouseId: whTvmId,
        productId: productId,
        sku: `SKU-ITEM-${Date.now()}`,
        barcode: `BC-${Date.now()}`,
        itemCode: `RNG-${Date.now()}`,
        name: '22K Gold Antique Solitaire Ring Piece',
        itemType: 'JEWELLERY',
        purity: '22K',
        grossWeight: new Prisma.Decimal(12.5),
        netWeight: new Prisma.Decimal(12.0),
        fineWeight: new Prisma.Decimal(10.992),
        stoneWeight: new Prisma.Decimal(0.5),
        quantity: new Prisma.Decimal(1),
        status: 'IN_STOCK',
      },
    })
    inventoryItemId = stockItem.id
    const secondStockItem = await prisma.inventoryItem.create({
      data: {
        companyId: testCompanyId,
        branchId: branchTvmId,
        warehouseId: whTvmId,
        productId,
        sku: `SKU-ITEM-SECOND-${Date.now()}`,
        barcode: `BC-SECOND-${Date.now()}`,
        itemCode: `RNG-SECOND-${Date.now()}`,
        name: '22K Gold Antique Solitaire Ring Piece - second',
        itemType: 'JEWELLERY',
        purity: '22K',
        grossWeight: new Prisma.Decimal(12.5),
        netWeight: new Prisma.Decimal(12.0),
        fineWeight: new Prisma.Decimal(10.992),
        quantity: new Prisma.Decimal(1),
        status: 'IN_STOCK',
      },
    })
    inventoryItem2Id = secondStockItem.id

    // 6. Initial StockBalance in Supplying Store
    await prisma.stockBalance.create({
      data: {
        companyId: testCompanyId,
        branchId: branchTvmId,
        warehouseId: whTvmId,
        productId: productId,
        quantityOnHand: new Prisma.Decimal(2),
        quantityAvailable: new Prisma.Decimal(2),
        quantityReserved: new Prisma.Decimal(0),
        totalGrossWeight: new Prisma.Decimal(25),
        totalNetWeight: new Prisma.Decimal(24),
        totalFineWeight: new Prisma.Decimal(21.984),
      },
    })
  })

  test('Stage 1 — Receiving branch creates Inter-Branch request & security enforces sender/receiver role bounds', async () => {
    // 1. Receiving branch manager creates transfer request
    const req: any = {
      body: {
        companyId: testCompanyId,
        transferType: 'INTER_BRANCH',
        sourceBranchId: branchMainId, // Requesting Store (Receiver)
        destBranchId: branchTvmId,    // Supplying Store (Sender)
        destWarehouseId: whMainId,    // Final destination warehouse where stock should arrive
        reason: 'Restocking retail counter for festival season',
        items: [
          {
            requestedSku: 'SKU-ITEM-REQ',
            requestedName: '22K Gold Antique Solitaire Ring Piece',
            productId: productId,
            quantity: 1,
            grossWeight: 12.5,
            netWeight: 12.0,
            fineWeight: 10.992,
          },
          {
            requestedSku: 'SKU-ITEM-REQ-SECOND',
            requestedName: '22K Gold Antique Solitaire Ring Piece - second',
            productId,
            quantity: 1,
            grossWeight: 12.5,
            netWeight: 12.0,
            fineWeight: 10.992,
          },
        ],
      },
      headers: { 'x-branch-id': branchMainId },
      query: {},
    }

    const { result, error } = await executeHandler(controller.requestTransfer, req, receivingUser)
    assert.ifError(error)
    assert.ok(result?.data)
    assert.equal(result.data.status, 'REQUESTED')
    assert.equal(result.data.transferType, 'INTER_BRANCH')
    assert.equal(result.data.sourceBranchId, branchMainId)
    assert.equal(result.data.destBranchId, branchTvmId)

    createdTransferId = result.data.id
    createdTransferNumber = result.data.transferNumber

    // SECURITY CHECK 1: Requesting branch user (Receiver) CANNOT accept or approve the request!
    const approveByReceiverReq: any = {
      params: { id: createdTransferId },
      body: { sourceWarehouseId: whTvmId },
      headers: { 'x-branch-id': branchMainId },
      query: {},
    }
    const { error: receiverApproveError } = await executeHandler(controller.approveTransfer, approveByReceiverReq, receivingUser)
    assert.ok(receiverApproveError instanceof ForbiddenError)
    assert.match(receiverApproveError.message, /only authorized supplying branch users/i)

    // SECURITY CHECK 2: User from unrelated branch CANNOT accept
    const approveByOtherReq: any = {
      params: { id: createdTransferId },
      body: { sourceWarehouseId: whTvmId },
      headers: { 'x-branch-id': branchOtherId },
      query: {},
    }
    const { error: otherApproveError } = await executeHandler(controller.approveTransfer, approveByOtherReq, otherBranchUser)
    assert.ok(otherApproveError instanceof ForbiddenError)
    assert.match(otherApproveError.message, /only authorized supplying branch users/i)

    // SECURITY CHECK 3: Forged branch header (receiver attempts to claim x-branch-id: branchTvmId)
    const forgedHeaderReq: any = {
      params: { id: createdTransferId },
      body: { sourceWarehouseId: whTvmId },
      headers: { 'x-branch-id': branchTvmId },
      query: {},
    }
    const { error: forgedError } = await executeHandler(controller.approveTransfer, forgedHeaderReq, receivingUser)
    assert.ok(forgedError instanceof ForbiddenError)
    assert.match(forgedError.message, /not authorized for the requested branch context/i)

    // SECURITY CHECK 4: Supplying branch user CANNOT cancel the request (only receiver can cancel)
    const cancelBySupplierReq: any = {
      params: { id: createdTransferId },
      body: { reason: 'Supplier trying to cancel' },
      headers: { 'x-branch-id': branchTvmId },
      query: {},
    }
    const { error: cancelError } = await executeHandler(controller.cancelTransfer, cancelBySupplierReq, supplyingUser)
    assert.ok(cancelError instanceof ForbiddenError)
    assert.match(cancelError.message, /only authorized requesting branch users/i)
  })

  test('Stage 2 — Supplying branch accepts the Inter-Branch transfer request', async () => {
    const acceptReq: any = {
      params: { id: createdTransferId },
      body: { sourceWarehouseId: whTvmId },
      headers: { 'x-branch-id': branchTvmId },
      query: {},
    }

    const { result, error } = await executeHandler(controller.approveTransfer, acceptReq, supplyingUser)
    assert.ifError(error)
    assert.ok(result?.data)
    assert.equal(result.data.status, 'APPROVED')
    assert.equal(result.data.sourceWarehouseId, whTvmId)

    // Verify transfer record in database
    const dbTransfer = await prisma.stockTransfer.findUnique({ where: { id: createdTransferId } })
    assert.equal(dbTransfer?.status, 'APPROVED')
    assert.equal(dbTransfer?.sourceWarehouseId, whTvmId)
  })

  test('Stage 3 — Supplying branch allocates physical stock to the transfer', async () => {
    // 1. Fetch current transfer items to get line item ID
    const currentTransfer = await prisma.stockTransfer.findUniqueOrThrow({
      where: { id: createdTransferId },
      include: { items: true },
    })
    const transferLineItemId = currentTransfer.items[0]!.id
    const secondTransferLineItemId = currentTransfer.items[1]!.id

    // 2. Supplying store allocates the stock item
    const allocateReq: any = {
      params: { id: createdTransferId },
      body: {
        sourceWarehouseId: whTvmId,
        items: [
          {
            transferItemId: transferLineItemId,
            inventoryItemId: inventoryItemId,
          },
          {
            transferItemId: secondTransferLineItemId,
            inventoryItemId: inventoryItem2Id,
          },
        ],
      },
      headers: { 'x-branch-id': branchTvmId },
      query: {},
    }

    const { result, error } = await executeHandler(controller.allocateTransfer, allocateReq, supplyingUser)
    assert.ifError(error)
    assert.ok(result?.data)
    assert.equal(result.data.status, 'PREPARING')

    // Verify inventoryItem status changed to RESERVED
    const dbItem = await prisma.inventoryItem.findUnique({ where: { id: inventoryItemId } })
    assert.equal(dbItem?.status, 'RESERVED')

    // Verify stockTransferItem assigned inventoryItemId and status RESERVED
    const dbLineItem = await prisma.stockTransferItem.findUnique({ where: { id: transferLineItemId } })
    assert.equal(dbLineItem?.inventoryItemId, inventoryItemId)
    assert.equal(dbLineItem?.status, 'RESERVED')
  })

  test('Stage 4 — Supplying branch marks transfer ready for dispatch', async () => {
    const markReadyReq: any = {
      params: { id: createdTransferId },
      headers: { 'x-branch-id': branchTvmId },
      query: {},
    }

    const { result, error } = await executeHandler(controller.markReadyForDispatch, markReadyReq, supplyingUser)
    assert.ifError(error)
    assert.ok(result?.data)
    assert.equal(result.data.status, 'READY_FOR_DISPATCH')

    const dbTransfer = await prisma.stockTransfer.findUnique({ where: { id: createdTransferId } })
    assert.equal(dbTransfer?.status, 'READY_FOR_DISPATCH')
  })

  test('Stage 5 — Logistics dispatch links stock, posts source ledger, and synchronizes IN_TRANSIT', async () => {
    const eligibleReq: any = {
      body: {},
      headers: { 'x-branch-id': branchTvmId },
      query: {},
    }
    const { result: eligibleResult, error: eligibleError } = await executeHandler(
      logisticsController.getEligibleStockTransfers,
      eligibleReq,
      supplyingUser,
    )
    assert.ifError(eligibleError)
    assert.ok(eligibleResult?.data.some((transfer: any) => transfer.id === createdTransferId))

    const unauthorizedDispatchReq: any = {
      body: {
        stockTransferId: createdTransferId,
        securitySealNo: 'SEAL-UNAUTHORIZED',
        transportMode: 'ARMORED_VAN',
        custodianName: 'Unauthorized Driver',
        dispatchedAt: new Date().toISOString(),
      },
      headers: { 'x-branch-id': branchOtherId },
      query: {},
    }
    const { error: unauthorizedDispatchError } = await executeHandler(
      logisticsController.createTransitDispatch,
      unauthorizedDispatchReq,
      otherBranchUser,
    )
    assert.ok(unauthorizedDispatchError instanceof ForbiddenError)

    const dispatchReq: any = {
      body: {
        stockTransferId: createdTransferId,
        securitySealNo: 'SEAL-LIFECYCLE-001',
        transportMode: 'ARMORED_VAN',
        custodianName: 'Lifecycle Test Driver',
        dispatchedAt: new Date().toISOString(),
        transportReference: 'TRIP-LIFECYCLE-001',
        notes: 'Seal recorded before departure.',
      },
      headers: { 'x-branch-id': branchTvmId },
      query: {},
    }

    const { result, error } = await executeHandler(logisticsController.createTransitDispatch, dispatchReq, supplyingUser)
    assert.ifError(error)
    assert.ok(result?.data)
    assert.equal(result.data.status, 'IN_TRANSIT')
    assert.equal(result.data.transferNumber, createdTransferNumber)
    assert.ok(result.data.dispatchNumber)

    // 1. Existing transfer record is linked and moves to IN_TRANSIT
    const dbTransfer = await prisma.stockTransfer.findUnique({ where: { id: createdTransferId } })
    assert.equal(dbTransfer?.status, 'IN_TRANSIT')
    assert.ok(dbTransfer?.transferredAt)

    const dbDispatch = await prisma.transitDispatch.findUnique({
      where: { stockTransferId: createdTransferId },
      include: { items: true },
    })
    assert.ok(dbDispatch)
    assert.equal(dbDispatch.dispatchNumber, result.data.dispatchNumber)
    assert.equal(dbDispatch.securitySealNo, 'SEAL-LIFECYCLE-001')
    assert.equal(dbDispatch.sourceBranchId, branchTvmId)
    assert.equal(dbDispatch.destBranchId, branchMainId)
    assert.equal(dbDispatch.items.length, 2)

    // 2. Physical Inventory Item is TRANSFERRED (in-transit)
    const dbItem = await prisma.inventoryItem.findUnique({ where: { id: inventoryItemId } })
    assert.equal(dbItem?.status, 'TRANSFERRED')

    // 3. TRANSFER_OUT movement created
    const ledgerOut = await prisma.inventoryLedger.findFirst({
      where: {
        movementType: 'TRANSFER_OUT',
        referenceType: 'TRANSFER_ORDER',
        referenceId: createdTransferNumber,
        inventoryItemId: inventoryItemId,
      },
    })
    assert.ok(ledgerOut)
    assert.equal(ledgerOut.sourceWarehouseId, whTvmId)

    // 4. Supplying store StockBalance decremented
    const sourceBalance = await prisma.stockBalance.findFirst({
      where: { companyId: testCompanyId, warehouseId: whTvmId, productId },
    })
    assert.ok(sourceBalance)
    assert.equal(Number(sourceBalance.quantityOnHand), 0)
    assert.equal(Number(sourceBalance.quantityAvailable), 0)
    assert.equal(ledgerOut.branchId, branchTvmId)

    // 5. SECURITY CHECK: Duplicate dispatch is prevented
    const { error: duplicateDispatchErr } = await executeHandler(logisticsController.createTransitDispatch, dispatchReq, supplyingUser)
    assert.ok(duplicateDispatchErr instanceof ForbiddenError)
    assert.match(duplicateDispatchErr.message, /READY_FOR_DISPATCH/i)
    assert.equal(await prisma.transitDispatch.count({ where: { stockTransferId: createdTransferId } }), 1)
  })

  test('Stage 6 — In-Transit visibility across branches & receive security enforcement', async () => {
    // 1. Dispatched transfer appears in listTransfers with status IN_TRANSIT,TRANSFERRED
    const listReq: any = {
      query: { status: 'IN_TRANSIT,TRANSFERRED' },
      headers: { 'x-branch-id': branchMainId },
    }
    const { result: listResult } = await executeHandler(controller.listTransfers, listReq, receivingUser)
    assert.ok(listResult?.data)
    const foundInTransit = listResult.data.find((t: any) => t.id === createdTransferId)
    assert.ok(foundInTransit, 'Dispatched transfer must appear in In Transit status query')

    // 2. Summary counts reflect inTransit: 1
    const summaryReq: any = {
      query: {},
      headers: { 'x-branch-id': branchMainId },
    }
    const { result: summaryResult } = await executeHandler(controller.transferSummary, summaryReq, receivingUser)
    assert.ok(summaryResult?.data)
    assert.equal(summaryResult.data.inTransit, 1)

    // 3. SECURITY CHECK: Supplying store (sender) CANNOT receive
    const receiveBySenderReq: any = {
      params: { id: createdTransferId },
      body: { discrepancyNotes: '' },
      headers: { 'x-branch-id': branchTvmId },
      query: {},
    }
    const { error: senderReceiveError } = await executeHandler(controller.receiveTransfer, receiveBySenderReq, supplyingUser)
    assert.ok(senderReceiveError instanceof ForbiddenError)
    assert.match(senderReceiveError.message, /only authorized requesting branch users/i)

    // 4. SECURITY CHECK: Other branch CANNOT receive
    const receiveByOtherReq: any = {
      params: { id: createdTransferId },
      body: { discrepancyNotes: '' },
      headers: { 'x-branch-id': branchOtherId },
      query: {},
    }
    const { error: otherReceiveError } = await executeHandler(controller.receiveTransfer, receiveByOtherReq, otherBranchUser)
    assert.ok(otherReceiveError instanceof ForbiddenError)
    assert.match(otherReceiveError.message, /only authorized requesting branch users/i)
  })

  test('Stage 7 — Receiving branch confirms physical receipt & verifies complete inventory relocation', async () => {
    const transferLines = await prisma.stockTransferItem.findMany({
      where: { stockTransferId: createdTransferId },
    })
    const firstLine = transferLines.find(line => line.inventoryItemId === inventoryItemId)
    const secondLine = transferLines.find(line => line.inventoryItemId === inventoryItem2Id)
    assert.ok(firstLine)
    assert.ok(secondLine)
    const receiveReq: any = {
      params: { id: createdTransferId },
      body: {
        discrepancyNotes: 'Seal verified; one article was short and the second article arrived damaged.',
        items: [
          { transferItemId: firstLine.id, receivedQuantity: 1, damagedQuantity: 0 },
          { transferItemId: secondLine.id, receivedQuantity: 0.5, damagedQuantity: 0.25 },
        ],
      },
      headers: { 'x-branch-id': branchMainId },
      query: {},
    }

    const missingReasonReq = {
      ...receiveReq,
      body: { items: receiveReq.body.items },
    }
    const { error: missingReasonError } = await executeHandler(controller.receiveTransfer, missingReasonReq, receivingUser)
    assert.ok(missingReasonError instanceof BadRequestError)
    assert.match(missingReasonError.message, /Provide a reason/i)

    const { result, error } = await executeHandler(controller.receiveTransfer, receiveReq, receivingUser)
    assert.ifError(error)
    assert.ok(result?.data)
    assert.equal(result.data.status, 'RECEIVED')
    assert.equal(result.data.receivedByUserId, receivingUser.id)
    assert.match(result.data.discrepancyNotes, /arrived damaged/i)

    // 1. InventoryItem is now IN_STOCK in destination warehouse (whMainId) and branch (branchMainId)
    const dbItem = await prisma.inventoryItem.findUnique({ where: { id: inventoryItemId } })
    assert.equal(dbItem?.status, 'IN_STOCK')
    assert.equal(dbItem?.warehouseId, whMainId)
    assert.equal(dbItem?.branchId, branchMainId)
    const damagedItem = await prisma.inventoryItem.findUnique({ where: { id: inventoryItem2Id } })
    assert.equal(damagedItem?.status, 'DAMAGED')
    assert.equal(Number(damagedItem?.quantity), 0.5)

    // 2. Transfer item status is RECEIVED
    const dbLineItem = await prisma.stockTransferItem.findFirst({ where: { stockTransferId: createdTransferId } })
    assert.equal(dbLineItem?.status, 'RECEIVED')

    // 3. Immutable TRANSFER_IN ledger entry created
    const ledgerIn = await prisma.inventoryLedger.findFirst({
      where: {
        movementType: 'TRANSFER_IN',
        referenceType: 'TRANSFER_ORDER',
        referenceId: createdTransferNumber,
        inventoryItemId: inventoryItemId,
      },
    })
    assert.ok(ledgerIn)
    assert.equal(ledgerIn.destWarehouseId, whMainId)
    assert.equal(ledgerIn.branchId, branchMainId)
    const partialLedgerIn = await prisma.inventoryLedger.findFirst({
      where: {
        movementType: 'TRANSFER_IN',
        referenceType: 'TRANSFER_ORDER',
        referenceId: createdTransferNumber,
        inventoryItemId: inventoryItem2Id,
      },
    })
    assert.ok(partialLedgerIn)
    assert.equal(Number(partialLedgerIn.quantity), 0.5)

    // 4. Destination warehouse StockBalance incremented
    const destBalance = await prisma.stockBalance.findFirst({
      where: { companyId: testCompanyId, warehouseId: whMainId, productId },
    })
    assert.ok(destBalance)
    assert.equal(Number(destBalance.quantityOnHand), 1.5)
    assert.equal(Number(destBalance.quantityAvailable), 1)

    const dispatchAfterReceipt = await prisma.transitDispatch.findUnique({
      where: { stockTransferId: createdTransferId },
      include: { items: true },
    })
    assert.equal(dispatchAfterReceipt?.status, 'DELIVERED')
    assert.equal(dispatchAfterReceipt?.discrepancyReported, true)
    const firstDispatchItem = dispatchAfterReceipt?.items.find(i => i.stockTransferItemId === firstLine.id)
    const secondDispatchItem = dispatchAfterReceipt?.items.find(i => i.stockTransferItemId === secondLine.id)
    assert.equal(Number(firstDispatchItem?.missingQuantity), 0)
    assert.equal(Number(secondDispatchItem?.missingQuantity), 0.5)
    assert.equal(Number(secondDispatchItem?.damagedQuantity), 0.25)

    // 5. Summary metrics reflect received: 1, inTransit: 0
    const summaryReq: any = { query: {}, headers: { 'x-branch-id': branchMainId } }
    const { result: summaryResult } = await executeHandler(controller.transferSummary, summaryReq, receivingUser)
    assert.ok(summaryResult?.data)
    assert.equal(summaryResult.data.received, 1)
    assert.equal(summaryResult.data.inTransit, 0)

    const { error: duplicateReceiptError } = await executeHandler(controller.receiveTransfer, receiveReq, receivingUser)
    assert.ok(duplicateReceiptError instanceof BadRequestError)
  })

  test('Stage 8 — Accepted inter-branch transfer in APPROVED status is immediately eligible and directly dispatchable via Transit Dispatch', async () => {
    // 0. Seed fresh stock in supplying warehouse
    const stage8Item = await prisma.inventoryItem.create({
      data: {
        companyId: testCompanyId,
        branchId: branchTvmId,
        warehouseId: whTvmId,
        productId,
        sku: `SKU-STAGE8-${Date.now()}`,
        barcode: `BC-STAGE8-${Date.now()}`,
        itemCode: `RNG-STAGE8-${Date.now()}`,
        name: '22K Gold Antique Solitaire Ring Piece - Stage 8',
        itemType: 'JEWELLERY',
        purity: '22K',
        grossWeight: new Prisma.Decimal(12.5),
        netWeight: new Prisma.Decimal(12.0),
        fineWeight: new Prisma.Decimal(10.992),
        quantity: new Prisma.Decimal(1),
        status: 'IN_STOCK',
      },
    })
    await prisma.stockBalance.updateMany({
      where: { companyId: testCompanyId, branchId: branchTvmId, warehouseId: whTvmId, productId },
      data: {
        quantityOnHand: { increment: 1 },
        quantityAvailable: { increment: 1 },
      },
    })

    // 1. Create a new inter-branch request from receiving branch to supplying branch
    const reqBody = {
      companyId: testCompanyId,
      transferType: 'INTER_BRANCH',
      sourceBranchId: branchMainId,
      destBranchId: branchTvmId,
      destWarehouseId: whMainId,
      reason: 'Fulfill VIP customer request for solitaire ring',
      items: [
        {
          productId,
          requestedSku: stage8Item.sku,
          requestedName: stage8Item.name,
          quantity: 1,
          grossWeight: 12.5,
          netWeight: 12.0,
          fineWeight: 10.992,
        },
      ],
    }
    const createReq: any = { body: reqBody, headers: { 'x-branch-id': branchMainId }, query: {} }
    const { result: createRes, error: createErr } = await executeHandler(controller.requestTransfer, createReq, receivingUser)
    assert.ifError(createErr)
    const acceptedTransferId = createRes?.data?.id
    assert.ok(acceptedTransferId)

    // 2. Supplying branch accepts the transfer request (status becomes APPROVED)
    const acceptReq: any = {
      params: { id: acceptedTransferId },
      body: { sourceWarehouseId: whTvmId },
      headers: { 'x-branch-id': branchTvmId },
      query: {},
    }
    const { result: acceptRes, error: acceptErr } = await executeHandler(controller.approveTransfer, acceptReq, supplyingUser)
    assert.ifError(acceptErr)
    assert.equal(acceptRes?.data?.status, 'APPROVED')

    // 3. Transit Dispatch eligible transfers endpoint immediately lists the accepted transfer
    const eligibleReq: any = {
      body: {},
      headers: { 'x-branch-id': branchTvmId },
      query: {},
    }
    const { result: eligibleResult, error: eligibleError } = await executeHandler(
      logisticsController.getEligibleStockTransfers,
      eligibleReq,
      supplyingUser,
    )
    assert.ifError(eligibleError)
    const found = eligibleResult?.data?.find((t: any) => t.id === acceptedTransferId)
    assert.ok(found, 'Accepted stock transfer must be immediately visible in Transit Dispatch eligible transfers')
    assert.equal(found.transferNumber, createRes.data.transferNumber)
    assert.ok(found.sourceBranch?.name || found.sourceWarehouse?.branch?.name)
    assert.ok(found.destBranch?.name || found.destWarehouse?.branch?.name)
    assert.equal(found.items.length, 1)
    assert.equal(Number(found.items[0].quantity), 1)

    // 4. Create Transit Dispatch against the accepted transfer
    const dispatchReq: any = {
      body: {
        stockTransferId: acceptedTransferId,
        securitySealNo: 'SEAL-ACCEPTED-002',
        transportMode: 'SECURED_COURIER',
        custodianName: 'FastTrack Courier Agent',
        dispatchedAt: new Date().toISOString(),
        transportReference: 'WAYBILL-ACCEPTED-002',
        notes: 'Dispatched immediately after branch acceptance.',
      },
      headers: { 'x-branch-id': branchTvmId },
      query: {},
    }
    const { result: dispatchRes, error: dispatchErr } = await executeHandler(
      logisticsController.createTransitDispatch,
      dispatchReq,
      supplyingUser,
    )
    assert.ifError(dispatchErr)
    assert.ok(dispatchRes?.data)
    assert.equal(dispatchRes.data.status, 'IN_TRANSIT')
    assert.equal(dispatchRes.data.transferNumber, createRes.data.transferNumber)
    assert.ok(dispatchRes.data.dispatchNumber)

    // 5. Existing StockTransfer record is updated to IN_TRANSIT with transferredAt
    const updatedTransfer = await prisma.stockTransfer.findUnique({ where: { id: acceptedTransferId } })
    assert.equal(updatedTransfer?.status, 'IN_TRANSIT')
    assert.ok(updatedTransfer?.transferredAt)

    // 6. Confirm receipt at receiving branch
    const transferLine = await prisma.stockTransferItem.findFirst({ where: { stockTransferId: acceptedTransferId } })
    const receiveReq: any = {
      params: { id: acceptedTransferId },
      body: {
        items: [
          {
            transferItemId: transferLine!.id,
            receivedQuantity: 1,
            damagedQuantity: 0,
          },
        ],
      },
      headers: { 'x-branch-id': branchMainId },
      query: {},
    }
    const { result: receiveRes, error: receiveErr } = await executeHandler(
      controller.receiveTransfer,
      receiveReq,
      receivingUser,
    )
    assert.ifError(receiveErr)
    assert.equal(receiveRes?.data?.status, 'RECEIVED')

    // 7. Verify TransitDispatch is DELIVERED and stock transfer lifecycle is complete
    const finalDispatch = await prisma.transitDispatch.findUnique({ where: { stockTransferId: acceptedTransferId } })
    assert.equal(finalDispatch?.status, 'DELIVERED')
  })

  after(async () => {
    // Clean up test data
    try {
      await prisma.gatePass.deleteMany({ where: { companyId: testCompanyId } })
      await prisma.deliveryStatusHistory.deleteMany({ where: { companyId: testCompanyId } })
      await prisma.transitDispatchItem.deleteMany({ where: { companyId: testCompanyId } })
      await prisma.transitDispatch.deleteMany({ where: { companyId: testCompanyId } })
      await prisma.inventoryLedger.deleteMany({ where: { companyId: testCompanyId } })
      await prisma.stockBalance.deleteMany({ where: { companyId: testCompanyId } })
      await prisma.stockTransferItem.deleteMany({ where: { stockTransfer: { companyId: testCompanyId } } })
      await prisma.stockTransfer.deleteMany({ where: { companyId: testCompanyId } })
      await prisma.inventoryItem.deleteMany({ where: { companyId: testCompanyId } })
      await prisma.product.deleteMany({ where: { companyId: testCompanyId } })
      await prisma.warehouse.deleteMany({ where: { companyId: testCompanyId } })
      await prisma.branch.deleteMany({ where: { companyId: testCompanyId } })
      await prisma.company.deleteMany({ where: { id: testCompanyId } })
    } catch {
      // Ignored in cleanup
    }
  })
})
