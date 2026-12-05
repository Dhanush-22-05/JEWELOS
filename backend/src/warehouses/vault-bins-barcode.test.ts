import test from 'node:test'
import assert from 'node:assert/strict'
import { prisma } from '../lib/prisma'
import { WarehousesRepository } from './warehouses.repository'
import { WarehousesService } from './warehouses.service'
import { WarehousesController } from './warehouses.controller'
import { moveStockLocationSchema } from './warehouses.validator'
import { StandardPermissions } from '../common/constants/permissions'
import type { AuthenticatedUser } from '../middleware/authorization'
import { ConflictError, NotFoundError, BadRequestError, ForbiddenError } from '../common/errors/app-error'

test('Vault Bins & Storage Locations - Barcode-First Backend Test Suite', async (t) => {
  try {
    await prisma.$queryRaw`SELECT 1`
  } catch (err: any) {
    t.skip(`Skipping live database test: PostgreSQL server is not reachable at 127.0.0.1:5432 (${err.message})`)
    return
  }

  const timestamp = Date.now()
  const repo = new WarehousesRepository()
  const service = new WarehousesService(repo)
  const controller = new WarehousesController(service)

  // 1. Setup isolated test company and branch
  const company = await prisma.company.create({
    data: {
      name: `Vault Test Co ${timestamp}`,
      status: 'ACTIVE',
    },
  })

  const branch = await prisma.branch.create({
    data: {
      name: `Vault Test Branch ${timestamp}`,
      companyId: company.id,
      status: 'ACTIVE',
    },
  })

  const warehouse1 = await prisma.warehouse.create({
    data: {
      name: `Main Vault A ${timestamp}`,
      description: 'High security gold storage',
      address: '101 Gold Bazaar',
      city: 'Mumbai',
      state: 'Maharashtra',
      companyId: company.id,
      branchId: branch.id,
      status: 'ACTIVE',
    },
  })

  const warehouse2 = await prisma.warehouse.create({
    data: {
      name: `Showroom Counter B ${timestamp}`,
      description: 'Retail display showcases',
      address: '101 Gold Bazaar, Floor 1',
      city: 'Mumbai',
      state: 'Maharashtra',
      companyId: company.id,
      branchId: branch.id,
      status: 'ACTIVE',
    },
  })

  const category = await prisma.productCategory.create({
    data: {
      name: `Diamond Bangles ${timestamp}`,
      companyId: company.id,
    },
  })

  const productMaster = await prisma.product.create({
    data: {
      name: '22K Royal Heritage Bangle',
      sku: `PROD-BGL-${timestamp}`,
      companyId: company.id,
      categoryId: category.id,
      metalType: 'GOLD',
      purity: '22K',
      sellingPrice: 125000,
      costPrice: 110000,
      status: 'ACTIVE',
    },
  })

  let bin1Barcode = `BIN-BARCODE-01-${timestamp}`
  let bin1Record: any = null
  let bin2Record: any = null
  let testItem1: any = null
  let testItem2: any = null

  await t.test('1. Barcode-first vault bin creation: Auto-generates unique Bin ID and barcode when omitted', async () => {
    const createdBin = await service.createBarcodeBin({
      warehouseId: warehouse1.id,
      zone: 'VAULT-ALPHA',
      rack: 'RACK-1',
      description: 'High-value 22K bangles tray',
      status: 'ACTIVE',
    }, company.id)

    assert.ok(createdBin.id, 'Bin ID must be generated')
    assert.ok(createdBin.bin, 'Bin code must be auto-generated')
    assert.ok(createdBin.barcode, 'Bin barcode must be auto-generated')
    assert.match(createdBin.bin, /^VAU-|^BIN-/, 'Auto-generated bin code should follow zone or BIN prefix')
    assert.equal(createdBin.warehouseId, warehouse1.id)
    assert.equal(createdBin.status, 'ACTIVE')
    assert.equal(createdBin.warehouse.name, warehouse1.name)
  })

  await t.test('2. Barcode-first creation with specific scanned barcode and bin code', async () => {
    bin1Record = await service.createBarcodeBin({
      warehouseId: warehouse1.id,
      bin: `LOCKER-01-${timestamp.toString().slice(-4)}`,
      barcode: bin1Barcode,
      zone: 'SECURE-VAULT',
      rack: 'TOWER-A',
      description: 'Customer bridal jewellery safe box',
      status: 'ACTIVE',
    }, company.id)

    assert.equal(bin1Record.barcode, bin1Barcode)
    assert.equal(bin1Record.warehouseId, warehouse1.id)
    assert.equal(bin1Record.description, 'Customer bridal jewellery safe box')
    assert.equal(bin1Record.warehouse.city, 'Mumbai')
  })

  await t.test('3. Duplicate barcode rejection: Rejects attempt to register an existing barcode', async () => {
    await assert.rejects(
      async () => {
        await service.createBarcodeBin({
          warehouseId: warehouse2.id,
          bin: `TRAY-99-${timestamp.toString().slice(-4)}`,
          barcode: bin1Barcode, // Duplicate barcode!
          zone: 'SHOWROOM',
          rack: 'CASE-1',
        }, company.id)
      },
      (err: any) => {
        assert.ok(err instanceof ConflictError || err.message.includes('already assigned'))
        assert.match(err.message, new RegExp(bin1Barcode))
        return true
      }
    )
  })

  await t.test('4. Existing bin barcode scanning: Retrieves warehouse, vault, bin, zone, rack, status, and description', async () => {
    const scanned = await service.scanBin(bin1Barcode, company.id)

    assert.ok(scanned)
    assert.equal(scanned.id, bin1Record.id)
    assert.equal(scanned.barcode, bin1Barcode)
    assert.equal(scanned.bin, bin1Record.bin)
    assert.equal(scanned.zone, 'SECURE-VAULT')
    assert.equal(scanned.rack, 'TOWER-A')
    assert.equal(scanned.status, 'ACTIVE')
    assert.equal(scanned.description, 'Customer bridal jewellery safe box')
    assert.equal(scanned.warehouse.id, warehouse1.id)
    assert.equal(scanned.warehouse.name, warehouse1.name)
    assert.equal(scanned.warehouse.branchId, branch.id)
    assert.ok(Array.isArray(scanned.inventoryItems))
    assert.equal(scanned.inventoryItems.length, 0, 'Initial items count is 0')
  })

  await t.test('5. Seed physical jewellery inventory item and test product barcode lookup', async () => {
    // Create an inventory item assigned to warehouse1 and bin1Record
    testItem1 = await prisma.inventoryItem.create({
      data: {
        sku: `SKU-BGL-01-${timestamp}`,
        barcode: `JWL-BC-01-${timestamp}`,
        itemCode: `JWL-CODE-01-${timestamp}`,
        name: '22K Traditional Antique Gold Bangle',
        itemType: 'JEWELLERY',
        productId: productMaster.id,
        categoryId: category.id,
        companyId: company.id,
        branchId: branch.id,
        warehouseId: warehouse1.id,
        locationId: bin1Record.id,
        purity: '22K',
        grossWeight: 24.5,
        netWeight: 24.2,
        fineWeight: 22.1672,
        quantity: 1,
        unit: 'PIECE',
        status: 'IN_STOCK',
        sellingPrice: 165000,
        costPrice: 148000,
      },
      include: {
        warehouse: true,
        location: true,
      },
    })

    const foundProduct = await service.lookupProduct(testItem1.barcode, company.id)
    assert.ok(foundProduct)
    assert.equal(foundProduct.id, testItem1.id)
    assert.equal(foundProduct.barcode, testItem1.barcode)
    assert.equal(foundProduct.name, testItem1.name)
    assert.equal(foundProduct.warehouse?.id, warehouse1.id)
    assert.equal(foundProduct.location?.id, bin1Record.id)
    assert.equal(foundProduct.location?.bin, bin1Record.bin)
    assert.equal(foundProduct.location?.zone, 'SECURE-VAULT')
    assert.equal(foundProduct.location?.rack, 'TOWER-A')
  })

  await t.test('6. Bin barcode scan returns currently assigned inventory items', async () => {
    const scanned = await service.scanBin(bin1Barcode, company.id)
    assert.equal(scanned.inventoryItems?.length, 1)
    const item = scanned.inventoryItems?.[0]
    assert.ok(item)
    assert.equal(item.barcode, testItem1.barcode)
    assert.equal(item.sku, testItem1.sku)
    assert.equal(Number(item.grossWeight), 24.5)
  })

  await t.test('7. Stock movement between bins: Scan product barcode -> scan destination bin barcode -> atomically update & record ledger', async () => {
    // Create destination bin in warehouse2 (Showroom counter)
    const destBarcode = `BIN-SHOWROOM-02-${timestamp}`
    bin2Record = await service.createBarcodeBin({
      warehouseId: warehouse2.id,
      bin: `SHOWCASE-TRAY-02-${timestamp.toString().slice(-4)}`,
      barcode: destBarcode,
      zone: 'SHOWROOM-FLOOR',
      rack: 'GLASS-TOWER-1',
      description: 'Bridal demo tray',
      status: 'ACTIVE',
    }, company.id)

    const movementResult = await service.moveStock({
      productBarcode: testItem1.barcode!,
      destinationBinBarcode: destBarcode,
      notes: 'Moved for customer showcase presentation',
    }, 'test-user-vault-mgr', company.id)

    assert.ok(movementResult)
    assert.equal(movementResult.item.id, testItem1.id)
    assert.equal(movementResult.item.locationId, bin2Record.id)
    assert.equal(movementResult.item.warehouseId, warehouse2.id)
    assert.equal(movementResult.to.location.bin, bin2Record.bin)
    assert.equal(movementResult.to.warehouse.id, warehouse2.id)

    // Verify audit entry in InventoryLedger
    assert.ok(movementResult.ledger)
    assert.equal(movementResult.ledger.inventoryItemId, testItem1.id)
    assert.equal(movementResult.ledger.sourceWarehouseId, warehouse1.id)
    assert.equal(movementResult.ledger.sourceLocationId, bin1Record.id)
    assert.equal(movementResult.ledger.destWarehouseId, warehouse2.id)
    assert.equal(movementResult.ledger.destLocationId, bin2Record.id)
    assert.equal(movementResult.ledger.performedByUserId, 'test-user-vault-mgr')
    assert.match(movementResult.ledger.notes, /customer showcase presentation/)

    // Verify database state directly
    const dbItem = await prisma.inventoryItem.findUnique({ where: { id: testItem1.id } })
    assert.equal(dbItem?.locationId, bin2Record.id)
    assert.equal(dbItem?.warehouseId, warehouse2.id)

    // Verify source bin now has 0 items and destination bin has 1 item
    const sourceBin = await service.scanBin(bin1Barcode, company.id)
    assert.equal(sourceBin.inventoryItems?.length, 0)

    const targetBin = await service.scanBin(destBarcode, company.id)
    assert.equal(targetBin.inventoryItems?.length, 1)
    const targetBinItem = targetBin.inventoryItems?.[0]
    assert.ok(targetBinItem)
    assert.equal(targetBinItem.id, testItem1.id)
  })

  await t.test('8. Rejection of invalid movements (e.g. item already in destination bin, or inactive bin)', async () => {
    // Attempting to move the same item to bin2 again should be rejected
    await assert.rejects(
      async () => {
        await service.moveStock({
          productBarcode: testItem1.barcode!,
          destinationBinBarcode: bin2Record.barcode!,
        }, 'test-user', company.id)
      },
      (err: any) => {
        assert.ok(err instanceof BadRequestError)
        assert.match(err.message, /already stored in bin/i)
        return true
      }
    )

    // Inactive bin rejection
    const inactiveBarcode = `BIN-INACTIVE-${timestamp}`
    await service.createBarcodeBin({
      warehouseId: warehouse1.id,
      bin: `DECOMMISSIONED-${timestamp.toString().slice(-4)}`,
      barcode: inactiveBarcode,
      status: 'INACTIVE',
    }, company.id)

    await assert.rejects(
      async () => {
        await service.moveStock({
          productBarcode: testItem1.barcode!,
          destinationBinBarcode: inactiveBarcode,
        }, 'test-user', company.id)
      },
      (err: any) => {
        assert.ok(err instanceof BadRequestError)
        assert.match(err.message, /is INACTIVE and cannot accept stock/i)
        return true
      }
    )
  })

  await t.test('9. Safe bulk assignment of existing inventory to vault bin', async () => {
    // Create two new unassigned or raw inventory items
    testItem2 = await prisma.inventoryItem.create({
      data: {
        sku: `SKU-BGL-02-${timestamp}`,
        barcode: `JWL-BC-02-${timestamp}`,
        itemCode: `JWL-CODE-02-${timestamp}`,
        name: '18K Diamond Solitaire Bangle',
        itemType: 'JEWELLERY',
        productId: productMaster.id,
        categoryId: category.id,
        companyId: company.id,
        branchId: branch.id,
        warehouseId: warehouse1.id,
        locationId: null, // Currently unassigned to any bin
        purity: '18K',
        grossWeight: 18.0,
        netWeight: 17.5,
        fineWeight: 13.125,
        quantity: 1,
        unit: 'PIECE',
        status: 'IN_STOCK',
      },
    })

    const bulkResult = await service.bulkAssignStock({
      destinationBinBarcode: bin1Barcode,
      inventoryItemIds: [testItem2.id],
      notes: 'Initial warehouse intake assignment',
    }, 'test-intake-user', company.id)

    assert.equal(bulkResult.updatedCount, 1)
    assert.equal(bulkResult.destination.id, bin1Record.id)

    const updatedItem2 = await prisma.inventoryItem.findUnique({ where: { id: testItem2.id } })
    assert.equal(updatedItem2?.locationId, bin1Record.id)
    assert.equal(updatedItem2?.warehouseId, bin1Record.warehouseId)

    // Verify ledger entry for bulk assignment
    const ledgerEntry = await prisma.inventoryLedger.findFirst({
      where: {
        inventoryItemId: testItem2.id,
        destLocationId: bin1Record.id,
        referenceType: 'BULK_BIN_ASSIGNMENT',
      },
    })
    assert.ok(ledgerEntry)
    assert.equal(ledgerEntry.performedByUserId, 'test-intake-user')
  })

  await t.test('10. Controller RBAC & Endpoint Verification: Enforces authorization and returns formatted responses', async () => {
    const authorizedUser: AuthenticatedUser = {
      id: 'usr-vault-operator-1',
      grants: [
        {
          companyId: company.id,
          branchId: branch.id,
          roleCode: 'INVENTORY_MANAGER',
          permissions: [
            StandardPermissions.INVENTORY_VIEW,
            StandardPermissions.INVENTORY_CREATE,
            StandardPermissions.INVENTORY_TRANSFER,
            StandardPermissions.INVENTORY_UPDATE,
          ],
        },
      ],
    }

    // A. Scan Bin endpoint
    const reqScan: any = {
      params: { barcode: bin1Barcode },
      id: 'req-scan-1',
    }
    let resData: any = null
    const resScan: any = {
      locals: { authenticatedUser: authorizedUser },
      status: (code: number) => resScan,
      json: (payload: any) => {
        resData = payload
        return resScan
      },
    }
    await controller.scanBin(reqScan, resScan, (err) => { if (err) throw err })
    assert.ok(resData.success)
    assert.equal(resData.data.barcode, bin1Barcode)
    assert.equal(resData.data.bin, bin1Record.bin)

    // B. Scan Product endpoint
    const reqProd: any = {
      query: { barcode: testItem1.barcode },
      id: 'req-prod-1',
    }
    let resProdData: any = null
    const resProd: any = {
      locals: { authenticatedUser: authorizedUser },
      status: (code: number) => resProd,
      json: (payload: any) => {
        resProdData = payload
        return resProd
      },
    }
    await controller.scanProduct(reqProd, resProd, (err) => { if (err) throw err })
    assert.ok(resProdData.success)
    assert.equal(resProdData.data.barcode, testItem1.barcode)
    assert.equal(resProdData.data.location?.id, bin2Record.id)

    // C. List all bins with inventory counts
    const reqList: any = {
      query: { warehouseId: 'ALL', status: 'ALL' },
      id: 'req-list-bins-1',
    }
    let resListData: any = null
    const resList: any = {
      locals: { authenticatedUser: authorizedUser },
      status: (code: number) => resList,
      json: (payload: any) => {
        resListData = payload
        return resList
      },
    }
    await controller.listAllBins(reqList, resList, (err) => { if (err) throw err })
    assert.ok(resListData.success)
    assert.ok(Array.isArray(resListData.data))
    const foundBinInList = resListData.data.find((b: any) => b.id === bin1Record.id)
    assert.ok(foundBinInList)
    assert.equal(foundBinInList._count?.inventoryItems, 1)
  })

  await t.test('11. Sequential unique Bin IDs, product-vs-bin barcode separation, unknown/duplicate bulk guards & inventory preservation', async () => {
    const seq1 = await service.createBarcodeBin({
      warehouseId: warehouse1.id,
      zone: 'VAULT-SEQ',
      description: 'Sequential bin 1',
    }, company.id)
    const seq2 = await service.createBarcodeBin({
      warehouseId: warehouse1.id,
      zone: 'VAULT-SEQ',
      description: 'Sequential bin 2',
    }, company.id)

    assert.notEqual(seq1.bin, seq2.bin, 'Auto-generated Bin IDs must be unique')
    assert.notEqual(seq1.barcode, seq2.barcode, 'Auto-generated Barcodes must be unique')

    // Reject product barcode used as a bin barcode
    await assert.rejects(
      async () => {
        await service.createBarcodeBin({
          warehouseId: warehouse1.id,
          bin: `CONFLICT-BIN-${timestamp.toString().slice(-4)}`,
          barcode: testItem1.barcode!,
        }, company.id)
      },
      (err: any) => {
        assert.ok(err instanceof ConflictError)
        assert.match(err.message, /jewellery product/i)
        return true
      }
    )

    // Reject unknown product in bulk assignment without modifying valid item
    await assert.rejects(
      async () => {
        await service.bulkAssignStock({
          destinationBinBarcode: seq1.barcode!,
          productBarcodes: [testItem2.barcode!, `NONEXISTENT-ITEM-${timestamp}`],
        }, 'test-bulk-user', company.id)
      },
      (err: any) => {
        assert.ok(err instanceof NotFoundError)
        assert.match(err.message, /Unknown or unauthorized product/i)
        return true
      }
    )
    const item2AfterFailedBulk = await prisma.inventoryItem.findUnique({ where: { id: testItem2.id } })
    assert.equal(item2AfterFailedBulk?.locationId, bin1Record.id, 'Failed bulk assignment must roll back cleanly')
    assert.equal(Number(item2AfterFailedBulk?.quantity), 1, 'Existing quantity preserved')
    assert.equal(Number(item2AfterFailedBulk?.grossWeight), 18, 'Existing grossWeight preserved')

    // Duplicate assignment guard (testItem2 is already in bin1Record)
    await assert.rejects(
      async () => {
        await service.bulkAssignStock({
          destinationBinBarcode: bin1Barcode,
          inventoryItemIds: [testItem2.id],
        }, 'test-bulk-user', company.id)
      },
      (err: any) => {
        assert.ok(err instanceof BadRequestError)
        assert.match(err.message, /already stored in bin/i)
        return true
      }
    )
  })

  await t.test('12. Strict Company & Branch Isolation RBAC + Bin Audit History API', async () => {
    const branch2 = await prisma.branch.create({
      data: {
        name: `Isolated Branch 2 ${timestamp}`,
        companyId: company.id,
        status: 'ACTIVE',
      },
    })
    const branch2Warehouse = await prisma.warehouse.create({
      data: {
        name: `Branch 2 Vault ${timestamp}`,
        companyId: company.id,
        branchId: branch2.id,
        status: 'ACTIVE',
      },
    })
    const branch2Bin = await service.createBarcodeBin({
      warehouseId: branch2Warehouse.id,
      bin: `B2-LOCKER-${timestamp.toString().slice(-4)}`,
      barcode: `B2-BC-${timestamp}`,
    }, company.id)

    // Sub-branch user authorized ONLY for branch 1 (NO branches:switch permission)
    const branch1OnlyUser: AuthenticatedUser = {
      id: 'usr-branch1-restricted',
      grants: [
        {
          companyId: company.id,
          branchId: branch.id,
          roleCode: 'BRANCH_STAFF',
          permissions: [
            StandardPermissions.INVENTORY_VIEW,
            StandardPermissions.INVENTORY_CREATE,
            StandardPermissions.INVENTORY_TRANSFER,
            StandardPermissions.INVENTORY_UPDATE,
          ],
        },
      ],
    }

    // Cannot create bin in Branch 2's warehouse
    let createErr: any = null
    await controller.createBarcodeBin(
      {
        body: {
          warehouseId: branch2Warehouse.id,
          bin: `UNAUTH-BIN-${timestamp.toString().slice(-4)}`,
          barcode: `UNAUTH-BC-${timestamp}`,
        },
        id: 'req-unauth-bin-create',
      } as any,
      { locals: { authenticatedUser: branch1OnlyUser }, status: () => ({}), json: () => ({}) } as any,
      (err) => { createErr = err }
    )
    assert.ok(createErr)

    // Cannot update Branch 2's bin
    let updateErr: any = null
    await controller.updateLocation(
      {
        params: { locationId: branch2Bin.id },
        body: { description: 'Unauthorized tamper' },
        id: 'req-unauth-bin-update',
      } as any,
      { locals: { authenticatedUser: branch1OnlyUser }, status: () => ({}), json: () => ({}) } as any,
      (err) => { updateErr = err }
    )
    assert.ok(updateErr)
    assert.match(updateErr.message, /Branch isolation violation/i)

    // Cannot move item from Branch 1 into Branch 2's bin without branch switch authorization
    let moveErr: any = null
    await controller.moveStock(
      {
        body: {
          productBarcode: testItem2.barcode,
          destinationBinBarcode: branch2Bin.barcode,
        },
        id: 'req-unauth-crossbranch-move',
      } as any,
      { locals: { authenticatedUser: branch1OnlyUser }, status: () => ({}), json: () => ({}) } as any,
      (err) => { moveErr = err }
    )
    assert.ok(moveErr)
    assert.match(moveErr.message, /Branch isolation violation/i)

    // Audit History API returns recorded BIN_BARCODE_TRANSFER and BULK_BIN_ASSIGNMENT events
    let historyPayload: any = null
    const resHistory: any = {
      locals: { authenticatedUser: branch1OnlyUser },
      json: (p: any) => {
        historyPayload = p
        return resHistory
      },
    }
    await controller.listBinHistory(
      { query: { limit: '10' }, id: 'req-bin-history' } as any,
      resHistory,
      (err) => { if (err) throw err }
    )
    assert.ok(historyPayload?.success)
    assert.ok(Array.isArray(historyPayload.data))
    assert.ok(historyPayload.data.length >= 2, 'Must include stock movement and bulk assignment audit records')
    assert.ok(historyPayload.data.some((h: any) => h.referenceType === 'BIN_BARCODE_TRANSFER'))
    assert.ok(historyPayload.data.some((h: any) => h.referenceType === 'BULK_BIN_ASSIGNMENT'))
  })

  await t.test('13. Warehouse-only stock movement: allocates active bin automatically without destinationBinBarcode and records audit trail', async () => {
    // Create a clean destination warehouse in branch 1 with an active bin
    const destWarehouse3 = await prisma.warehouse.create({
      data: {
        name: `Auto-Allocation Showroom ${timestamp}`,
        companyId: company.id,
        branchId: branch.id,
        status: 'ACTIVE',
      },
    })
    const autoDestBin = await service.createBarcodeBin({
      warehouseId: destWarehouse3.id,
      bin: `DEFAULT-TRAY-${timestamp.toString().slice(-4)}`,
      barcode: `BIN-AUTO-${timestamp}`,
      zone: 'DISPLAY',
      status: 'ACTIVE',
    }, company.id)

    // Schema must validate warehouse-only payload without destinationBinBarcode
    const parsed = moveStockLocationSchema.parse({
      productBarcode: testItem1.barcode!,
      destinationWarehouseId: destWarehouse3.id,
      notes: 'Warehouse-only relocation via scan flow',
    })
    assert.equal(parsed.destinationWarehouseId, destWarehouse3.id)
    assert.equal(parsed.destinationBinBarcode, undefined)

    // Execute controller endpoint to verify end-to-end controller + service + repo flow
    const authorizedUser: AuthenticatedUser = {
      id: 'usr-vault-operator-1',
      grants: [
        {
          companyId: company.id,
          branchId: branch.id,
          roleCode: 'INVENTORY_MANAGER',
          permissions: [
            StandardPermissions.INVENTORY_VIEW,
            StandardPermissions.INVENTORY_TRANSFER,
            StandardPermissions.INVENTORY_UPDATE,
          ],
        },
      ],
    }

    let movePayload: any = null
    const resMove: any = {
      locals: { authenticatedUser: authorizedUser },
      json: (p: any) => {
        movePayload = p
        return resMove
      },
    }
    await controller.moveStock(
      {
        body: parsed,
        id: 'req-wh-only-move',
      } as any,
      resMove,
      (err) => { if (err) throw err }
    )

    assert.ok(movePayload?.success)
    assert.equal(movePayload.data.item.warehouseId, destWarehouse3.id)
    assert.equal(movePayload.data.item.locationId, autoDestBin.id)
    assert.equal(movePayload.data.to.warehouse.id, destWarehouse3.id)
    assert.equal(movePayload.data.to.location.id, autoDestBin.id)
    assert.match(movePayload.data.ledger.notes, /Warehouse-only relocation via scan flow/)

    const dbUpdatedItem = await prisma.inventoryItem.findUnique({ where: { id: testItem1.id } })
    assert.equal(dbUpdatedItem?.warehouseId, destWarehouse3.id)
    assert.equal(dbUpdatedItem?.locationId, autoDestBin.id)
  })

  await t.test('14. Warehouse-only stock movement guards: rejects same warehouse, inactive warehouse, and warehouse with no active bins', async () => {
    const emptyWarehouse = await prisma.warehouse.create({
      data: {
        name: `No Bins Warehouse ${timestamp}`,
        companyId: company.id,
        branchId: branch.id,
        status: 'ACTIVE',
      },
    })
    const inactiveWarehouse = await prisma.warehouse.create({
      data: {
        name: `Inactive Vault ${timestamp}`,
        companyId: company.id,
        branchId: branch.id,
        status: 'INACTIVE',
      },
    })

    // 1. Reject moving into a warehouse with NO active bins (must not invent a bin)
    await assert.rejects(
      async () => {
        await service.moveStock({
          productBarcode: testItem1.barcode!,
          destinationWarehouseId: emptyWarehouse.id,
        }, 'test-user', company.id)
      },
      (err: any) => {
        assert.ok(err instanceof BadRequestError)
        assert.match(err.message, /No active storage bin is available/i)
        return true
      }
    )

    // 2. Reject moving into an INACTIVE warehouse
    await assert.rejects(
      async () => {
        await service.moveStock({
          productBarcode: testItem1.barcode!,
          destinationWarehouseId: inactiveWarehouse.id,
        }, 'test-user', company.id)
      },
      (err: any) => {
        assert.ok(err instanceof BadRequestError)
        assert.match(err.message, /INACTIVE/i)
        return true
      }
    )

    // 3. Reject moving into the item's current warehouse
    const currentItem = await prisma.inventoryItem.findUniqueOrThrow({ where: { id: testItem1.id } })
    await assert.rejects(
      async () => {
        await service.moveStock({
          productBarcode: testItem1.barcode!,
          destinationWarehouseId: currentItem.warehouseId!,
        }, 'test-user', company.id)
      },
      (err: any) => {
        assert.ok(err instanceof BadRequestError)
        assert.match(err.message, /already stored in warehouse/i)
        return true
      }
    )
  })

  await t.test('15. Bulk assignment from another bin: Preserves complete movement history with previous bin/warehouse in inventoryLedger, and verifies zero changes to quantity, weight, purity, or valuation', async () => {
    // 1. Create a destination warehouse and bin
    const tsStr = String(timestamp)
    const destWh = await prisma.warehouse.create({
      data: {
        name: `Dest Vault WH ${tsStr}`,
        companyId: company.id,
        branchId: branch.id,
        status: 'ACTIVE',
      },
    })
    const destBin = await prisma.warehouseLocation.create({
      data: {
        warehouseId: destWh.id,
        bin: `BIN-DEST-${tsStr.slice(-4)}`,
        barcode: `BC-DEST-${tsStr.slice(-4)}`,
        zone: 'HIGH-SECURITY-VAULT',
        rack: 'RACK-DEST-1',
        status: 'ACTIVE',
      },
    })

    // 2. Create physical jewellery inventory item initially residing in warehouse1 / bin1Record
    const initialItem = await prisma.inventoryItem.create({
      data: {
        sku: `SKU-RELOC-${tsStr}`,
        barcode: `JWL-BC-RELOC-${tsStr}`,
        itemCode: `JWL-CODE-RELOC-${tsStr}`,
        name: '22K Kundan Choker Necklace',
        itemType: 'JEWELLERY',
        productId: productMaster.id,
        categoryId: category.id,
        companyId: company.id,
        branchId: branch.id,
        warehouseId: warehouse1.id,
        locationId: bin1Record.id, // currently stored in bin1
        purity: '22K',
        grossWeight: 45.65,
        netWeight: 42.10,
        fineWeight: 38.59,
        quantity: 1,
        unit: 'PIECE',
        costPrice: 285000,
        sellingPrice: 345000,
        status: 'IN_STOCK',
      },
    })

    // 3. Perform bulk assignment of this product to destBin
    const bulkRes = await service.bulkAssignStock({
      destinationBinBarcode: destBin.barcode!,
      productBarcodes: [initialItem.barcode!],
      notes: 'Transfer from initial bin to high-security vault bin',
    }, 'test-reloc-user', company.id)

    assert.equal(bulkRes.updatedCount, 1)
    assert.equal(bulkRes.destination.id, destBin.id)
    assert.equal(bulkRes.destination.warehouseName, destWh.name)

    // 4. Verify item in DB: warehouse & storage location determined automatically by destination bin
    const movedItem = await prisma.inventoryItem.findUniqueOrThrow({ where: { id: initialItem.id } })
    assert.equal(movedItem.locationId, destBin.id, 'Location must be updated to destination bin')
    assert.equal(movedItem.warehouseId, destWh.id, 'Warehouse must be updated to destination warehouse automatically')

    // 5. Verify quantity, weight, purity, valuation are COMPLETELY UNTOUCHED
    assert.equal(Number(movedItem.quantity), 1, 'Quantity preserved')
    assert.equal(Number(movedItem.grossWeight), 45.65, 'Gross weight preserved')
    assert.equal(Number(movedItem.netWeight), 42.10, 'Net weight preserved')
    assert.equal(Number(movedItem.fineWeight), 38.59, 'Fine weight preserved')
    assert.equal(movedItem.purity, '22K', 'Purity preserved')
    assert.equal(Number(movedItem.costPrice), 285000, 'Cost price preserved')
    assert.equal(Number(movedItem.sellingPrice), 345000, 'Selling price preserved')

    // 6. Verify movement history in inventoryLedger
    const ledgerEntry = await prisma.inventoryLedger.findFirst({
      where: {
        inventoryItemId: initialItem.id,
        referenceType: 'BULK_BIN_ASSIGNMENT',
      },
    })
    assert.ok(ledgerEntry, 'Movement ledger record must exist')
    assert.equal(ledgerEntry.sourceWarehouseId, warehouse1.id, 'Previous warehouse preserved in history')
    assert.equal(ledgerEntry.sourceLocationId, bin1Record.id, 'Previous bin preserved in history')
    assert.equal(ledgerEntry.destWarehouseId, destWh.id, 'Destination warehouse recorded')
    assert.equal(ledgerEntry.destLocationId, destBin.id, 'Destination bin recorded')
    assert.equal(ledgerEntry.movementType, 'TRANSFER_IN')
    assert.equal(Number(ledgerEntry.grossWeight), 45.65)
    assert.equal(Number(ledgerEntry.netWeight), 42.10)
  })

  await t.test('16. Bin Management: Relocating a bin between warehouses updates bin warehouse, migrates assigned stock & balances, logs ledger history, and enforces conflicts & RBAC', async () => {
    const tsStr = String(Date.now())

    const sourceWh = await prisma.warehouse.create({
      data: {
        name: `Source Vault BinReloc ${tsStr}`,
        companyId: company.id,
        branchId: branch.id,
        status: 'ACTIVE',
      },
    })
    const destWh = await prisma.warehouse.create({
      data: {
        name: `Target Showroom BinReloc ${tsStr}`,
        companyId: company.id,
        branchId: branch.id,
        status: 'ACTIVE',
      },
    })
    const inactiveDestWh = await prisma.warehouse.create({
      data: {
        name: `Inactive Dest BinReloc ${tsStr}`,
        companyId: company.id,
        branchId: branch.id,
        status: 'INACTIVE',
      },
    })

    const relocBin = await service.createBarcodeBin({
      warehouseId: sourceWh.id,
      bin: `RELOC-BIN-${tsStr.slice(-4)}`,
      barcode: `BC-RELOCBIN-${tsStr}`,
      zone: 'VAULT-SRC',
      rack: 'RACK-S1',
      description: 'Entire diamond ring tray bin',
      status: 'ACTIVE',
    }, company.id)

    // Assign an inventory item and stock balance to this bin inside sourceWh
    const relocItem = await prisma.inventoryItem.create({
      data: {
        sku: `SKU-BINRELOC-${tsStr}`,
        barcode: `JWL-BINRELOC-${tsStr}`,
        itemCode: `CODE-BINRELOC-${tsStr}`,
        name: '22K Bridal Diamond Choker',
        itemType: 'JEWELLERY',
        productId: productMaster.id,
        categoryId: category.id,
        companyId: company.id,
        branchId: branch.id,
        warehouseId: sourceWh.id,
        locationId: relocBin.id,
        purity: '22K',
        grossWeight: 33.25,
        netWeight: 31.1,
        fineWeight: 28.5,
        quantity: 1,
        unit: 'PIECE',
        costPrice: 180000,
        sellingPrice: 215000,
        status: 'IN_STOCK',
      },
    })

    await prisma.stockBalance.create({
      data: {
        companyId: company.id,
        branchId: branch.id,
        warehouseId: sourceWh.id,
        locationId: relocBin.id,
        productId: productMaster.id,
        quantityOnHand: 1,
        quantityReserved: 0,
        quantityAvailable: 1,
        totalGrossWeight: 33.25,
        totalNetWeight: 31.1,
        totalFineWeight: 28.5,
      },
    })

    const authorizedUser: AuthenticatedUser = {
      id: 'usr-bin-mgmt-1',
      grants: [
        {
          companyId: company.id,
          branchId: branch.id,
          roleCode: 'INVENTORY_MANAGER',
          permissions: [
            StandardPermissions.INVENTORY_VIEW,
            StandardPermissions.INVENTORY_UPDATE,
            StandardPermissions.INVENTORY_TRANSFER,
          ],
        },
      ],
    }

    // 1. Relocate bin from sourceWh -> destWh via controller.updateLocation
    let updatePayload: any = null
    const resReloc: any = {
      locals: { authenticatedUser: authorizedUser },
      json: (p: any) => {
        updatePayload = p
        return resReloc
      },
    }
    await controller.updateLocation(
      {
        params: { locationId: relocBin.id },
        body: {
          warehouseId: destWh.id,
          zone: 'SHOWROOM-NEW',
          rack: 'CASE-9',
          notes: 'Moved whole showcase tray from Vault A to Showroom B',
        },
        id: 'req-bin-reloc-1',
      } as any,
      resReloc,
      (err) => { if (err) throw err }
    )

    assert.ok(updatePayload?.success)
    assert.equal(updatePayload.data.warehouseId, destWh.id)
    assert.equal(updatePayload.data.zone, 'SHOWROOM-NEW')
    assert.equal(updatePayload.data.rack, 'CASE-9')

    // 2. Verify DB bin and contained InventoryItem + StockBalance migrated atomically while weights/valuation stay intact
    const dbBin = await prisma.warehouseLocation.findUniqueOrThrow({ where: { id: relocBin.id } })
    assert.equal(dbBin.warehouseId, destWh.id)

    const dbItem = await prisma.inventoryItem.findUniqueOrThrow({ where: { id: relocItem.id } })
    assert.equal(dbItem.locationId, relocBin.id)
    assert.equal(dbItem.warehouseId, destWh.id)
    assert.equal(Number(dbItem.grossWeight), 33.25)
    assert.equal(Number(dbItem.sellingPrice), 215000)

    const dbBalance = await prisma.stockBalance.findFirst({
      where: { locationId: relocBin.id, productId: productMaster.id },
    })
    assert.ok(dbBalance)
    assert.equal(dbBalance.warehouseId, destWh.id)
    assert.equal(Number(dbBalance.quantityOnHand), 1)

    // 3. Verify InventoryLedger & listBinHistory record BIN_WAREHOUSE_RELOCATION
    const ledger = await prisma.inventoryLedger.findFirst({
      where: {
        inventoryItemId: relocItem.id,
        referenceType: 'BIN_WAREHOUSE_RELOCATION',
      },
    })
    assert.ok(ledger)
    assert.equal(ledger.sourceWarehouseId, sourceWh.id)
    assert.equal(ledger.destWarehouseId, destWh.id)
    assert.match(ledger.notes || '', /Moved whole showcase tray/i)

    // 4. Verify inactive destination warehouse rejection
    await assert.rejects(
      async () => {
        await service.updateLocation(
          relocBin.id,
          { warehouseId: inactiveDestWh.id },
          { companyIds: [company.id] }
        )
      },
      (err: any) => {
        assert.ok(err instanceof BadRequestError)
        assert.match(err.message, /INACTIVE/i)
        return true
      }
    )

    // 5. Verify duplicate bin code conflict in destination warehouse rejection
    const collidingBinInSource = await service.createBarcodeBin({
      warehouseId: sourceWh.id,
      bin: relocBin.bin, // same bin code as relocBin now residing in destWh
      barcode: `BC-COLLIDE-${tsStr}`,
    }, company.id)

    await assert.rejects(
      async () => {
        await service.updateLocation(
          collidingBinInSource.id,
          { warehouseId: destWh.id },
          { companyIds: [company.id] }
        )
      },
      (err: any) => {
        assert.ok(err instanceof ConflictError)
        assert.match(err.message, /already exists in warehouse/i)
        return true
      }
    )

    // 6. Verify branch isolation guard when sub-branch user attempts cross-branch bin relocation
    const otherBranch = await prisma.branch.create({
      data: { name: `Blocked Branch ${tsStr}`, companyId: company.id, status: 'ACTIVE' },
    })
    const otherBranchWh = await prisma.warehouse.create({
      data: { name: `Blocked Wh ${tsStr}`, companyId: company.id, branchId: otherBranch.id, status: 'ACTIVE' },
    })

    let rbacErr: any = null
    await controller.updateLocation(
      {
        params: { locationId: relocBin.id },
        body: { warehouseId: otherBranchWh.id },
        id: 'req-bin-reloc-unauth',
      } as any,
      { locals: { authenticatedUser: authorizedUser }, status: () => ({}), json: () => ({}) } as any,
      (err) => { rbacErr = err }
    )
    assert.ok(rbacErr instanceof ForbiddenError)
    assert.match(rbacErr.message, /Branch isolation violation/i)
  })
})
