import test from 'node:test'
import assert from 'node:assert/strict'
import { prisma } from '../lib/prisma'
import { metalsRepository } from './metals.repository'
import { salesRepository } from '../sales/sales.repository'
import { inventoryRepository } from '../inventory/inventory.repository'

test('Metal Ledger & Workflow Real PostgreSQL E2E Suite', async (t) => {
  try {
    await prisma.$queryRaw`SELECT 1`
  } catch (err: any) {
    t.skip(`Skipping live database test: PostgreSQL server is not reachable at 127.0.0.1:5432 (${err.message})`)
    return
  }

  const timestamp = Date.now()
  const testCompanyName = `Metals E2E Co ${timestamp}`

  // 1. Setup isolated test tenant
  const company = await prisma.company.create({
    data: {
      name: testCompanyName,
      status: 'ACTIVE',
    },
  })

  const branchA = await prisma.branch.create({
    data: {
      name: `Branch Alpha ${timestamp}`,
      companyId: company.id,
      status: 'ACTIVE',
    },
  })

  const branchB = await prisma.branch.create({
    data: {
      name: `Branch Beta ${timestamp}`,
      companyId: company.id,
      status: 'ACTIVE',
    },
  })

  const warehouseA = await prisma.warehouse.create({
    data: {
      name: `Main Vault A ${timestamp}`,
      companyId: company.id,
      branchId: branchA.id,
      status: 'ACTIVE',
    },
  })

  const warehouseB = await prisma.warehouse.create({
    data: {
      name: `Branch B Vault ${timestamp}`,
      companyId: company.id,
      branchId: branchB.id,
      status: 'ACTIVE',
    },
  })

  // Seed crude silver stock into Warehouse B to test chemical refining consumption
  await prisma.inventoryItem.create({
    data: {
      sku: `SILVER-CRUDE-${timestamp}`,
      itemCode: `CRUDE-AG-${timestamp}`,
      name: 'Crude Silver Scrap (925)',
      itemType: 'SILVER_BULLION',
      companyId: company.id,
      branchId: branchB.id,
      warehouseId: warehouseB.id,
      purity: '925',
      grossWeight: 100.0,
      netWeight: 100.0,
      fineWeight: 92.5,
      quantity: 1,
      unit: 'PIECE',
      status: 'IN_STOCK',
    },
  })

  await prisma.metalLedgerReference.create({
    data: {
      transactionNumber: `MLREF-CRUDE-${timestamp}`,
      companyId: company.id,
      branchId: branchB.id,
      transactionType: 'METAL_RECEIPT',
      metalType: 'SILVER',
      purity: '925',
      debitWeight: 0,
      creditWeight: 100.0,
      fineWeight: 92.5,
      warehouseId: warehouseB.id,
      notes: 'Crude Silver Scrap Intake',
    },
  })

  try {
    // ─── WORKFLOW 1: Inward Metal Receipt & Ledger Posting ───────────────────
    let createdReceiptId = ''
    await t.test('1. Inward metal receipt atomically creates receipt, inventory, and MetalLedgerReference', async () => {
      const idempotencyKey = `idem-receipt-${timestamp}`
      const result = await metalsRepository.createMetalReceipt({
        companyId: company.id,
        branchId: branchA.id,
        warehouseId: warehouseA.id,
        metalType: 'GOLD',
        purity: '22K',
        grossWeight: 50.0,
        netWeight: 50.0,
        ratePerGram: 7250,
        idempotencyKey,
      })

      assert.ok(result.receipt, 'Receipt record must be returned')
      assert.ok(result.receipt.id, 'Receipt must have an ID')
      assert.ok(result.receipt.receiptNumber.startsWith('MRCP-'), 'Receipt number must follow MRCP sequence')
      assert.ok(result.metalLedger, 'MetalLedgerReference must be returned')
      assert.ok(result.metalLedger.transactionNumber.startsWith('MLREF-'), 'Ledger must follow MLREF sequence')
      assert.equal(result.metalLedger.transactionType, 'METAL_RECEIPT')
      assert.equal(result.metalLedger.metalType, 'GOLD')
      assert.equal(result.metalLedger.purity, '22K')
      assert.equal(Number(result.metalLedger.creditWeight), 50.0)
      assert.equal(Number(result.metalLedger.debitWeight), 0)
      // 50.0g * 0.916 fineness = 45.80g fine gold
      assert.equal(Number(result.metalLedger.fineWeight), 45.8)

      createdReceiptId = result.receipt.id

      // Direct PostgreSQL verification
      const dbReceipt = await prisma.metalReceipt.findUnique({ where: { id: result.receipt.id } })
      assert.ok(dbReceipt, 'Receipt must exist in PostgreSQL')

      const dbLedgers = await prisma.metalLedgerReference.findMany({
        where: { referenceType: 'METAL_RECEIPT', referenceId: result.receipt.id },
      })
      assert.equal(dbLedgers.length, 1, 'Exactly one immutable MetalLedgerReference must be persisted')
      assert.ok(dbLedgers[0])
      assert.equal(dbLedgers[0].transactionNumber, result.metalLedger.transactionNumber)
    })

    // ─── WORKFLOW 2: Prevent Duplicate Receipts on Retry ─────────────────────
    await t.test('2. Submitting receipt with same idempotency key prevents duplicate postings', async () => {
      const idempotencyKey = `idem-receipt-${timestamp}`
      const retryResult = await metalsRepository.createMetalReceipt({
        companyId: company.id,
        branchId: branchA.id,
        warehouseId: warehouseA.id,
        metalType: 'GOLD',
        purity: '22K',
        grossWeight: 50.0,
        netWeight: 50.0,
        ratePerGram: 7250,
        idempotencyKey,
      })

      assert.equal((retryResult as any).isDuplicate, true, 'Retry must be flagged as duplicate')
      assert.equal(retryResult.receipt.id, createdReceiptId, 'Must return the original receipt')

      // Assert total receipts and ledgers in DB did NOT increment
      const totalReceipts = await prisma.metalReceipt.count({ where: { companyId: company.id } })
      const receiptLedgers = await prisma.metalLedgerReference.count({
        where: { referenceType: 'METAL_RECEIPT', referenceId: createdReceiptId },
      })
      assert.equal(totalReceipts, 1, 'Total receipts must remain 1')
      assert.equal(receiptLedgers, 1, 'Receipt ledgers must remain 1')
    })

    // ─── WORKFLOW 3: Metal Issue to Workshop ─────────────────────────────────
    await t.test('3. Issue metal to workshop updates inventory and creates debit MetalLedgerReference', async () => {
      const idempotencyKey = `idem-issue-${timestamp}`
      const issueResult = await metalsRepository.createMetalIssue({
        companyId: company.id,
        branchId: branchA.id,
        sourceWarehouseId: warehouseA.id,
        metalType: 'GOLD',
        purity: '22K',
        grossWeight: 20.0,
        netWeight: 20.0,
        destination: 'Master Karigar Workshop',
        purpose: 'Handmade Bangle Making',
        idempotencyKey,
      })

      assert.ok(issueResult.issueRecord.issueNumber.startsWith('MISS-'))
      assert.ok(issueResult.metalLedger)
      assert.equal(issueResult.metalLedger.transactionType, 'METAL_ISSUE')
      assert.equal(Number(issueResult.metalLedger.debitWeight), 20.0)
      assert.equal(Number(issueResult.metalLedger.creditWeight), 0)
      // 20.0g * 0.916 fineness = 18.32g fine gold
      assert.equal(Number(issueResult.metalLedger.fineWeight), 18.32)

      // Test Issue idempotency retry
      const issueRetry = await metalsRepository.createMetalIssue({
        companyId: company.id,
        branchId: branchA.id,
        sourceWarehouseId: warehouseA.id,
        metalType: 'GOLD',
        purity: '22K',
        grossWeight: 20.0,
        netWeight: 20.0,
        destination: 'Master Karigar Workshop',
        purpose: 'Handmade Bangle Making',
        idempotencyKey,
      })
      assert.equal((issueRetry as any).isDuplicate, true)

      const dbIssues = await prisma.metalIssue.count({ where: { companyId: company.id } })
      assert.equal(dbIssues, 1, 'Duplicate issue must be prevented')
    })

    // ─── WORKFLOW 4: Metal Melting ───────────────────────────────────────────
    await t.test('4. Metal melting records inputs, outputs, recovery %, and creates MELTING ledger entry', async () => {
      const idempotencyKey = `idem-melting-${timestamp}`
      const meltingResult = await metalsRepository.createMetalMelting({
        companyId: company.id,
        branchId: branchA.id,
        warehouseId: warehouseA.id,
        metalType: 'GOLD',
        inputPurity: '22K',
        inputGrossWeight: 30.0,
        inputNetWeight: 30.0,
        outputPurity: '24K',
        outputGrossWeight: 27.0,
        outputNetWeight: 27.0,
        operatorName: 'Ramesh Furnace Master',
        idempotencyKey,
      })

      assert.ok(meltingResult.melting.meltingNumber.startsWith('MELT-'))
      assert.ok(meltingResult.outputItem?.itemCode?.startsWith('BAR-CODE-MELT-'))
      assert.ok(meltingResult.metalLedger)
      assert.equal(meltingResult.metalLedger.transactionType, 'MELTING')
      assert.equal(Number(meltingResult.metalLedger.debitWeight), 30.0)
      assert.equal(Number(meltingResult.metalLedger.creditWeight), 27.0)

      // Retry idempotency
      const meltingRetry = await metalsRepository.createMetalMelting({
        companyId: company.id,
        branchId: branchA.id,
        warehouseId: warehouseA.id,
        metalType: 'GOLD',
        inputPurity: '22K',
        inputGrossWeight: 30.0,
        inputNetWeight: 30.0,
        outputPurity: '24K',
        outputGrossWeight: 27.0,
        outputNetWeight: 27.0,
        operatorName: 'Ramesh Furnace Master',
        idempotencyKey,
      })
      assert.equal((meltingRetry as any).isDuplicate, true)
    })

    // ─── WORKFLOW 5: Metal Refining ──────────────────────────────────────────
    await t.test('5. Metal refining records refinery lot, outputs, and creates REFINING ledger entry', async () => {
      const idempotencyKey = `idem-refining-${timestamp}`
      const refiningResult = await metalsRepository.createMetalRefining({
        companyId: company.id,
        branchId: branchB.id,
        warehouseId: warehouseB.id,
        metalType: 'SILVER',
        inputPurity: '925',
        inputGrossWeight: 100.0,
        inputNetWeight: 100.0,
        targetPurity: '999',
        outputGrossWeight: 92.0,
        outputNetWeight: 92.0,
        refinerVendorName: 'National Silver Refinery',
        idempotencyKey,
      })

      assert.ok(refiningResult.refining.refiningNumber.startsWith('REFINE-'))
      assert.ok(refiningResult.outputItem?.itemCode?.startsWith('REF-CODE-REFINE-'))
      assert.ok(refiningResult.metalLedger)
      assert.equal(refiningResult.metalLedger.transactionType, 'REFINING')
      assert.equal(Number(refiningResult.metalLedger.debitWeight), 100.0)
      assert.equal(Number(refiningResult.metalLedger.creditWeight), 92.0)

      // Retry idempotency
      const refiningRetry = await metalsRepository.createMetalRefining({
        companyId: company.id,
        branchId: branchB.id,
        warehouseId: warehouseB.id,
        metalType: 'SILVER',
        inputPurity: '925',
        inputGrossWeight: 100.0,
        inputNetWeight: 100.0,
        targetPurity: '999',
        outputGrossWeight: 92.0,
        outputNetWeight: 92.0,
        refinerVendorName: 'National Silver Refinery',
        idempotencyKey,
      })
      assert.equal((refiningRetry as any).isDuplicate, true)
    })

    // ─── WORKFLOW 6: Company-Wide vs Branch-Scoped Ledger Queries ─────────────
    await t.test('6. Ledger queries accurately partition by company and branch without mixing data', async () => {
      // Company-wide query (all branches)
      const allCompanyLedger = await metalsRepository.getMetalLedger({ companyId: company.id })
      assert.equal(allCompanyLedger.length, 5, 'Company ledger must have 5 total movements (Branch A: 3, Branch B: 2)')

      // Branch A query
      const branchALedger = await metalsRepository.getMetalLedger({
        companyId: company.id,
        OR: [{ branchId: branchA.id }, { branchId: null }],
      })
      assert.equal(branchALedger.length, 3, 'Branch A must have 3 movements')
      assert.ok(branchALedger.every(l => l.branchId === branchA.id || l.branchId === null))

      // Branch B query
      const branchBLedger = await metalsRepository.getMetalLedger({
        companyId: company.id,
        OR: [{ branchId: branchB.id }, { branchId: null }],
      })
      assert.equal(branchBLedger.length, 2, 'Branch B must have 2 movements (Receipt + Refining)')
      assert.ok(branchBLedger.every(l => l.metalType === 'SILVER'))
    })

    // ─── WORKFLOW 7: Stock Validation & Insufficient Stock Rejection ──────────
    await t.test('7. Insufficient stock is strictly rejected with INSUFFICIENT_STOCK error', async () => {
      await assert.rejects(
        async () => {
          await metalsRepository.createMetalIssue({
            companyId: company.id,
            branchId: branchA.id,
            sourceWarehouseId: warehouseA.id,
            metalType: 'GOLD',
            purity: '22K',
            grossWeight: 500.0,
            netWeight: 500.0,
            destination: 'Workshop Overflow',
          })
        },
        /INSUFFICIENT_STOCK/,
        'Must reject issue when warehouse lacks available stock'
      )
    })

    // ─── WORKFLOW 8: Physical Sanity Checks & Numeric Overflow Prevention ─────
    await t.test('8. Physically impossible recovery (> 125%) is strictly rejected', async () => {
      await assert.rejects(
        async () => {
          await metalsRepository.createMetalMelting({
            companyId: company.id,
            branchId: branchA.id,
            warehouseId: warehouseA.id,
            metalType: 'GOLD',
            inputPurity: '22K',
            inputGrossWeight: 10.0,
            inputNetWeight: 10.0,
            outputPurity: '24K',
            outputGrossWeight: 500.0,
            outputNetWeight: 500.0,
          })
        },
        /INVALID_RECOVERY/,
        'Must reject melting batch with impossible output recovery'
      )
    })

    // ─── WORKFLOW 9: Stock & Ledger Reconciliation Diagnostic ────────────────
    await t.test('9. Stock and Ledger Reconciliation verifies 100% balance agreement', async () => {
      const reconciliation = await metalsRepository.reconcileMetalStock(company.id)
      assert.equal(reconciliation.isBalanced, true, 'Reconciliation must be balanced across all warehouses and metals')
      assert.equal(reconciliation.anomalies.length, 0, 'No anomalies or discrepancies should be detected')
      assert.ok(reconciliation.breakdown.length > 0, 'Reconciliation breakdown should contain warehouse entries')

      const balancedEntries = reconciliation.breakdown.filter((b) => b.status === 'BALANCED')
      assert.equal(balancedEntries.length, reconciliation.breakdown.length, 'All entries must be BALANCED')
    })

    // ─── WORKFLOW 10: Old Gold Buyback Intake, Inventory Posting & Melting Traceability ──
    await t.test('10. Old gold buyback posts scrap inventory, ledger, and is consumed in melting with full traceability', async () => {
      const customer = await prisma.customer.create({
        data: {
          firstName: 'Sita',
          lastName: 'Devi',
          mobile: `98888${Math.floor(10000 + Math.random() * 90000)}`,
          companyId: company.id,
        },
      })

      const buyback = await salesRepository.createOldGoldReceipt({
        companyId: company.id,
        branchId: branchA.id,
        customerId: customer.id,
        warehouseId: warehouseA.id,
        itemDescription: 'Old 22K Gold Chain',
        purity: '22K',
        grossWeight: 15.0,
        netWeight: 15.0,
        ratePerGram: 7200,
      })

      assert.ok(buyback.buybackNumber.startsWith('OGB-'), 'Buyback number must follow OGB format')

      // Verify physical Scrap InventoryItem was created
      const scrapItem = await prisma.inventoryItem.findFirst({
        where: {
          companyId: company.id,
          itemCode: `SCRAP-${buyback.buybackNumber}`,
        },
      })
      assert.ok(scrapItem, 'Scrap inventory item must be created for old gold')
      assert.equal(scrapItem.status, 'IN_STOCK', 'Scrap item must be IN_STOCK')
      assert.equal(Number(scrapItem.netWeight), 15.0)

      // Verify MetalLedgerReference was posted for buyback
      const bbLedger = await prisma.metalLedgerReference.findFirst({
        where: {
          referenceType: 'OLD_GOLD_BUYBACK',
          referenceId: buyback.id,
        },
      })
      assert.ok(bbLedger, 'MetalLedgerReference must be posted for old gold receipt')
      assert.equal(Number(bbLedger.creditWeight), 15.0)

      // Melt this old gold scrap
      const meltResult = await metalsRepository.createMetalMelting({
        companyId: company.id,
        branchId: branchA.id,
        warehouseId: warehouseA.id,
        metalType: 'GOLD',
        inputPurity: '22K',
        inputGrossWeight: 15.0,
        inputNetWeight: 15.0,
        outputPurity: '24K',
        outputGrossWeight: 13.5,
        outputNetWeight: 13.5,
        sourceBuybackNumber: buyback.buybackNumber,
      })

      // Verify scrap item updated to MELTED
      const meltedScrap = await prisma.inventoryItem.findUnique({ where: { id: scrapItem.id } })
      assert.equal(meltedScrap?.status, 'MELTED', 'Scrap item status must transition to MELTED')

      // Verify output bar created
      assert.ok(meltResult.outputItem, 'Molten output bar must be created')
      assert.equal(meltResult.outputItem.status, 'IN_STOCK')
      assert.equal(Number(meltResult.outputItem.netWeight), 13.5)

      // Verify Traceability Graph
      const trace = await metalsRepository.getOldGoldTraceability(company.id, buyback.buybackNumber)
      assert.ok(trace.stages.length >= 3, 'Traceability must connect BUYBACK -> SCRAP_INVENTORY -> MELTING')
      assert.equal(trace.stages[0]?.stage, 'BUYBACK')
      assert.equal(trace.stages[1]?.stage, 'SCRAP_INVENTORY')
      assert.equal(trace.stages[2]?.stage, 'MELTING')

      // Verify reconciliation remains 100% balanced
      const postReconcile = await metalsRepository.reconcileMetalStock(company.id)
      assert.equal(postReconcile.isBalanced, true, 'Reconciliation must remain balanced after old gold melting')
      assert.equal(postReconcile.anomalies.length, 0)
    })

    // ─── WORKFLOW 11: Issue Metal Custom & Standard Destination Persistence ──
    await t.test('11. Issue metal with custom destination trims whitespace, persists to DB, and survives fresh query', async () => {
      // 1. Seed stock for testing custom destination in warehouseB
      await metalsRepository.createMetalReceipt({
        companyId: company.id,
        branchId: branchB.id,
        warehouseId: warehouseB.id,
        metalType: 'GOLD',
        purity: '24K',
        grossWeight: 50.0,
        netWeight: 50.0,
        ratePerGram: 7850,
      })

      // 2. Issue with custom destination containing leading/trailing whitespace
      const customDestResult = await metalsRepository.createMetalIssue({
        companyId: company.id,
        branchId: branchB.id,
        sourceWarehouseId: warehouseB.id,
        metalType: 'GOLD',
        purity: '24K',
        grossWeight: 10.0,
        netWeight: 10.0,
        destination: '   Hallmarking Center   ',
        recipientName: 'Bureau of Indian Standards',
        purpose: 'HUID Hallmarking Batch',
      })

      // Verify returned record has trimmed destination
      assert.equal(customDestResult.issueRecord.destination, 'Hallmarking Center')

      // Direct PostgreSQL query verification (survives fresh DB read)
      const freshIssue = await prisma.metalIssue.findUnique({
        where: { id: customDestResult.issueRecord.id },
      })
      assert.ok(freshIssue, 'Fresh issue record must be found in PostgreSQL')
      assert.equal(freshIssue.destination, 'Hallmarking Center', 'Custom destination must be persisted with whitespace trimmed')

      // Verify repository findIssues returns persisted custom destination
      const listedIssues = await metalsRepository.findIssues({ id: customDestResult.issueRecord.id })
      assert.equal(listedIssues.length, 1)
      assert.ok(listedIssues[0])
      assert.equal(listedIssues[0].destination, 'Hallmarking Center')

      // Verify Inventory Ledger movement recorded custom destination in reason
      const inventoryMovement = await prisma.inventoryLedger.findFirst({
        where: { referenceType: 'METAL_ISSUE', referenceId: customDestResult.issueRecord.id },
      })
      assert.ok(inventoryMovement)
      assert.equal(inventoryMovement.reason, 'Metal Issue to Hallmarking Center')

      // 3. Issue with standard destination key (e.g. 'HALLMARKING')
      const stdDestResult = await metalsRepository.createMetalIssue({
        companyId: company.id,
        branchId: branchB.id,
        sourceWarehouseId: warehouseB.id,
        metalType: 'GOLD',
        purity: '24K',
        grossWeight: 10.0,
        netWeight: 10.0,
        destination: 'HALLMARKING',
        recipientName: 'Govt Assay Lab',
      })
      assert.equal(stdDestResult.issueRecord.destination, 'HALLMARKING')
      const freshStdIssue = await prisma.metalIssue.findUnique({
        where: { id: stdDestResult.issueRecord.id },
      })
      assert.equal(freshStdIssue?.destination, 'HALLMARKING')

      // 4. Verify transaction safety: failing issue rolls back cleanly without partial inventory deduct
      const currentStockBefore = await prisma.inventoryItem.findMany({
        where: { companyId: company.id, warehouseId: warehouseB.id, purity: '24K', status: 'IN_STOCK' },
      })
      const totalNetBefore = currentStockBefore.reduce((sum, i) => sum + Number(i.netWeight || 0), 0)

      await assert.rejects(async () => {
        await metalsRepository.createMetalIssue({
          companyId: company.id,
          branchId: branchB.id,
          sourceWarehouseId: warehouseB.id,
          metalType: 'GOLD',
          purity: '24K',
          grossWeight: 9999.0, // Insufficient stock
          netWeight: 9999.0,
          destination: 'Exhibition / Consignment',
        })
      }, /INSUFFICIENT_STOCK/)

      const currentStockAfter = await prisma.inventoryItem.findMany({
        where: { companyId: company.id, warehouseId: warehouseB.id, purity: '24K', status: 'IN_STOCK' },
      })
      const totalNetAfter = currentStockAfter.reduce((sum, i) => sum + Number(i.netWeight || 0), 0)
      assert.equal(totalNetAfter, totalNetBefore, 'Stock balance must remain unchanged when transaction fails')
    })

    // ─── WORKFLOW 12: Concurrent Issues Prevent Negative Stock & Over-Allocation ──
    await t.test('12. Concurrent issue requests cannot produce negative stock', async () => {
      // 1. Seed exact 30.0g of Platinum 950 in warehouseA
      await metalsRepository.createMetalReceipt({
        companyId: company.id,
        branchId: branchA.id,
        warehouseId: warehouseA.id,
        metalType: 'PLATINUM',
        purity: '950',
        grossWeight: 30.0,
        netWeight: 30.0,
        ratePerGram: 3600,
      })

      // 2. Fire 2 concurrent issues for 20.0g each (total 40g requested, only 30g available)
      const results = await Promise.allSettled([
        metalsRepository.createMetalIssue({
          companyId: company.id,
          branchId: branchA.id,
          sourceWarehouseId: warehouseA.id,
          metalType: 'PLATINUM',
          purity: '950',
          grossWeight: 20.0,
          netWeight: 20.0,
          destination: 'Concurrent Karigar 1',
        }),
        metalsRepository.createMetalIssue({
          companyId: company.id,
          branchId: branchA.id,
          sourceWarehouseId: warehouseA.id,
          metalType: 'PLATINUM',
          purity: '950',
          grossWeight: 20.0,
          netWeight: 20.0,
          destination: 'Concurrent Karigar 2',
        }),
      ])

      const fulfilled = results.filter((r) => r.status === 'fulfilled')
      const rejected = results.filter((r) => r.status === 'rejected')

      // Exactly one must succeed, the other must be rejected
      assert.equal(fulfilled.length, 1, 'Exactly one concurrent issue must succeed')
      assert.equal(rejected.length, 1, 'The over-allocating concurrent issue must be rejected')

      // 3. Verify physical remaining stock is exactly 10.0g (30g - 20g), never negative
      const ptItems = await prisma.inventoryItem.findMany({
        where: { companyId: company.id, warehouseId: warehouseA.id, purity: '950', status: 'IN_STOCK' },
      })
      const remainingPt = ptItems.reduce((acc, it) => acc + Number(it.netWeight || 0), 0)
      assert.equal(remainingPt, 10.0, 'Remaining stock must be exactly 10.0g, never negative')

      // 4. Verify reconciliation remains 100% balanced across all warehouses and metals
      const finalReconcile = await metalsRepository.reconcileMetalStock(company.id)
      assert.equal(finalReconcile.isBalanced, true, 'Reconciliation must remain balanced after concurrent tests')
      assert.equal(finalReconcile.anomalies.length, 0)
    })

    // ─── WORKFLOW 13: Send For Refining Stock Selection, Partial Deduction & Tenant Isolation ──
    await t.test('13. Send For Refining displays real gold/silver stock, validates limits, and safely deducts', async () => {
      // 1. Create a foreign company to verify strict company isolation
      const foreignCompany = await prisma.company.create({
        data: { name: `Foreign Corp ${timestamp}`, status: 'ACTIVE' },
      })
      const foreignBranch = await prisma.branch.create({
        data: { name: `Foreign Branch ${timestamp}`, companyId: foreignCompany.id, status: 'ACTIVE' },
      })
      const foreignWarehouse = await prisma.warehouse.create({
        data: { name: `Foreign Vault ${timestamp}`, companyId: foreignCompany.id, branchId: foreignBranch.id, status: 'ACTIVE' },
      })
      const foreignItem = await prisma.inventoryItem.create({
        data: {
          sku: `FOR-BULLION-${timestamp}`,
          itemCode: `FOR-CODE-${timestamp}`,
          name: 'Foreign Gold Bullion',
          itemType: 'GOLD_BULLION',
          companyId: foreignCompany.id,
          branchId: foreignBranch.id,
          warehouseId: foreignWarehouse.id,
          purity: '22K',
          grossWeight: 100.0,
          netWeight: 100.0,
          fineWeight: 91.6,
          quantity: 1,
          unit: 'PIECE',
          status: 'IN_STOCK',
        },
      })

      // 2. Seed legitimate stock into Company A
      const goldStockReceipt = await metalsRepository.createMetalReceipt({
        companyId: company.id,
        branchId: branchA.id,
        warehouseId: warehouseA.id,
        metalType: 'GOLD',
        purity: '22K',
        grossWeight: 50.0,
        netWeight: 50.0,
        ratePerGram: 7200,
      })

      const silverStockReceipt = await metalsRepository.createMetalReceipt({
        companyId: company.id,
        branchId: branchA.id,
        warehouseId: warehouseA.id,
        metalType: 'SILVER',
        purity: '925',
        grossWeight: 75.0,
        netWeight: 75.0,
        ratePerGram: 92,
      })

      // 3. Verify getEligibleRefiningBars fetches both Gold and Silver stock for Company A
      const eligibleStock = await metalsRepository.getEligibleRefiningBars(company.id)
      assert.ok(eligibleStock.length >= 2, 'Must return at least the 2 newly seeded items')

      const foundGold = eligibleStock.find((i) => i.metalType === 'GOLD' && Number(i.netWeight) === 50.0)
      const foundSilver = eligibleStock.find((i) => i.metalType === 'SILVER' && Number(i.netWeight) === 75.0)

      assert.ok(foundGold, 'Gold stock item must be returned in eligible stock')
      assert.ok(foundSilver, 'Silver stock item must be returned in eligible stock')
      assert.equal(foundGold?.status, 'IN_STOCK')
      assert.equal(foundSilver?.status, 'IN_STOCK')
      assert.ok(foundGold?.itemCode)
      assert.ok(foundGold?.warehouseName)

      // Strict Company Isolation: Foreign item must NOT appear in Company A's list
      assert.equal(
        eligibleStock.some((i) => i.id === foreignItem.id),
        false,
        'Foreign stock item must NEVER be leaked to another company'
      )

      // 4. Attempting to refine foreign item in Company A must be strictly rejected
      await assert.rejects(
        async () => {
          await metalsRepository.createMetalRefining({
            companyId: company.id,
            branchId: branchA.id,
            warehouseId: warehouseA.id,
            sourceInventoryItemId: foreignItem.id,
            metalType: 'GOLD',
            inputPurity: '22K',
            inputGrossWeight: 20.0,
            inputNetWeight: 20.0,
            targetPurity: '24K',
            outputGrossWeight: 18.0,
            outputNetWeight: 18.0,
          })
        },
        /ITEM_NOT_FOUND/,
        'Must reject attempt to refine item belonging to another company'
      )

      // 5. Insufficient quantity: requesting more than item's available net weight must fail
      await assert.rejects(
        async () => {
          await metalsRepository.createMetalRefining({
            companyId: company.id,
            branchId: branchA.id,
            warehouseId: warehouseA.id,
            sourceInventoryItemId: foundGold!.id,
            metalType: 'GOLD',
            inputPurity: '22K',
            inputGrossWeight: 60.0, // Exceeds available 50g
            inputNetWeight: 60.0,
            targetPurity: '24K',
            outputGrossWeight: 54.0,
            outputNetWeight: 54.0,
          })
        },
        /INSUFFICIENT_STOCK/,
        'Must reject refining when requested weight exceeds selected item available weight'
      )

      // 6. Valid Partial Refining: Send 20.0g from the 50.0g item
      const idempotencyKey = `idem-refining-partial-${timestamp}`
      const partialRefiningResult = await metalsRepository.createMetalRefining({
        companyId: company.id,
        branchId: branchA.id,
        warehouseId: warehouseA.id,
        sourceInventoryItemId: foundGold!.id,
        metalType: 'GOLD',
        inputPurity: '22K',
        inputGrossWeight: 20.0,
        inputNetWeight: 20.0,
        targetPurity: '24K',
        outputGrossWeight: 18.2,
        outputNetWeight: 18.2,
        refinerVendorName: 'Apex Refinery Limited',
        idempotencyKey,
      })

      assert.ok(partialRefiningResult.refining.refiningNumber.startsWith('REFINE-'))
      assert.ok(partialRefiningResult.outputItem)
      assert.equal(partialRefiningResult.outputItem.status, 'IN_STOCK')
      assert.equal(Number(partialRefiningResult.outputItem.netWeight), 18.2)

      // Verify source item remained IN_STOCK with exactly 30.0g (50g - 20g)
      const updatedSourceItem = await prisma.inventoryItem.findUnique({
        where: { id: foundGold!.id },
      })
      assert.ok(updatedSourceItem)
      assert.equal(updatedSourceItem.status, 'IN_STOCK', 'Source item must remain IN_STOCK after partial deduction')
      assert.equal(Number(updatedSourceItem.netWeight), 30.0, 'Remaining weight must be exactly 30.0g')

      // Verify Inventory Ledger recorded the ISSUE movement
      const issueMovement = await prisma.inventoryLedger.findFirst({
        where: {
          companyId: company.id,
          inventoryItemId: foundGold!.id,
          movementType: 'ISSUE',
          referenceType: 'STOCK_REFINING',
        },
      })
      assert.ok(issueMovement, 'InventoryLedger ISSUE movement must be recorded for dispatched stock')
      assert.equal(Number(issueMovement.netWeight), 20.0)

      // 7. Duplicate submission protection: retry with same idempotency key
      const duplicateRetry = await metalsRepository.createMetalRefining({
        companyId: company.id,
        branchId: branchA.id,
        warehouseId: warehouseA.id,
        sourceInventoryItemId: foundGold!.id,
        metalType: 'GOLD',
        inputPurity: '22K',
        inputGrossWeight: 20.0,
        inputNetWeight: 20.0,
        targetPurity: '24K',
        outputGrossWeight: 18.2,
        outputNetWeight: 18.2,
        refinerVendorName: 'Apex Refinery Limited',
        idempotencyKey,
      })
      assert.equal((duplicateRetry as any).isDuplicate, true, 'Retry must return duplicate flag')

      // Source stock must NOT have been deducted a second time
      const itemAfterRetry = await prisma.inventoryItem.findUnique({
        where: { id: foundGold!.id },
      })
      assert.equal(Number(itemAfterRetry?.netWeight), 30.0, 'Retry must not deduct stock twice')

      // 8. Reconcile stock: verify 100% balance agreement
      const postRefineReconcile = await metalsRepository.reconcileMetalStock(company.id)
      assert.equal(postRefineReconcile.isBalanced, true, 'Reconciliation must remain 100% balanced')
      assert.equal(postRefineReconcile.anomalies.length, 0)

      // Teardown foreign company records
      await prisma.inventoryItem.deleteMany({ where: { companyId: foreignCompany.id } })
      await prisma.warehouse.deleteMany({ where: { companyId: foreignCompany.id } })
      await prisma.branch.deleteMany({ where: { companyId: foreignCompany.id } })
      await prisma.company.delete({ where: { id: foreignCompany.id } })
    })

    await t.test('14. End-to-end Karigar metal return, inter-vault transfer, and adjustment with strict ledger reconciliation', async () => {
      // 1. Inward metal receipt of 40.0g 22K Gold into warehouseA
      const rcpResult = await metalsRepository.createMetalReceipt({
        companyId: company.id,
        branchId: branchA.id,
        warehouseId: warehouseA.id,
        metalType: 'GOLD',
        purity: '22K',
        grossWeight: 40.0,
        netWeight: 40.0,
        ratePerGram: 6000,
      })
      assert.ok(rcpResult.receipt)

      // 2. Issue 25.0g to Karigar (leaving 15.0g in warehouseA)
      const issueResult = await metalsRepository.createMetalIssue({
        companyId: company.id,
        branchId: branchA.id,
        sourceWarehouseId: warehouseA.id,
        metalType: 'GOLD',
        purity: '22K',
        grossWeight: 25.0,
        netWeight: 25.0,
        destination: 'Karigar Artisan Unit',
        recipientName: 'Master Goldsmith Suresh',
      })
      assert.ok(issueResult.issueRecord)

      // 3. Karigar returns 10.0g unworked scrap back into warehouseA
      const returnResult = await metalsRepository.createMetalReturn({
        companyId: company.id,
        branchId: branchA.id,
        destinationWarehouseId: warehouseA.id,
        metalType: 'GOLD',
        purity: '22K',
        grossWeight: 10.0,
        netWeight: 10.0,
        sourceIssueId: issueResult.issueRecord.id,
        returnerName: 'Master Goldsmith Suresh',
        reason: 'Unworked casting scrap return',
      })
      assert.ok(returnResult.returnItem)
      assert.ok(returnResult.metalLedger)
      assert.equal(returnResult.metalLedger.transactionType, 'METAL_RETURN')
      assert.equal(Number(returnResult.metalLedger.creditWeight), 10.0)
      assert.equal(Number(returnResult.metalLedger.debitWeight), 0.0)

      // 4. Inter-vault transfer: Transfer 10.0g from warehouseA to warehouseB
      const transferResult = await metalsRepository.createMetalTransfer({
        companyId: company.id,
        branchId: branchA.id,
        sourceWarehouseId: warehouseA.id,
        destinationWarehouseId: warehouseB.id,
        metalType: 'GOLD',
        purity: '22K',
        grossWeight: 10.0,
        netWeight: 10.0,
        reason: 'Restock showroom vault B',
      })
      assert.ok(transferResult.destItem)
      assert.ok(transferResult.outLedger)
      assert.ok(transferResult.inLedger)
      assert.equal(transferResult.outLedger.transactionType, 'METAL_TRANSFER')
      assert.equal(Number(transferResult.outLedger.debitWeight), 10.0)
      assert.equal(transferResult.inLedger.transactionType, 'METAL_TRANSFER')
      assert.equal(Number(transferResult.inLedger.creditWeight), 10.0)

      // 5. Audit stock adjustment: +2.0g surplus in warehouseB
      const adjResult = await metalsRepository.createMetalAdjustment({
        companyId: company.id,
        branchId: branchA.id,
        warehouseId: warehouseB.id,
        metalType: 'GOLD',
        purity: '22K',
        adjustmentType: 'INCREASE',
        netWeight: 2.0,
        reason: 'Annual vault physical audit surplus',
      })
      assert.ok(adjResult.metalLedger)
      assert.equal(adjResult.metalLedger.transactionType, 'ADJUSTMENT')
      assert.equal(Number(adjResult.metalLedger.creditWeight), 2.0)

      // 6. Verification: Check stock summary commodity breakdown and exclusion of retail jewellery
      // Seed a finished retail jewellery item (which must NOT be included in metal bullion stock)
      const retailJewellery = await prisma.inventoryItem.create({
        data: {
          sku: `JEW-RING-${Date.now()}`,
          itemCode: `JEW-RING-${Date.now()}`,
          name: '22K Gold Diamond Engagement Ring',
          itemType: 'JEWELLERY',
          purity: '22K',
          grossWeight: 8.5,
          netWeight: 7.2,
          fineWeight: 6.595,
          costPrice: 50000,
          sellingPrice: 75000,
          status: 'IN_STOCK',
          warehouseId: warehouseA.id,
          companyId: company.id,
        },
      })

      const stockSummary = await metalsRepository.getMetalStockSummary(company.id)
      assert.ok(stockSummary.byMetal)
      assert.ok(stockSummary.byMetal.GOLD)
      assert.ok(stockSummary.byMetal.SILVER)
      assert.ok(stockSummary.byMetal.PLATINUM)

      // Verify that retail jewellery ring (7.2g net) was strictly excluded from bullion stock items
      const hasJewellery = stockSummary.items?.some((i) => i.id === retailJewellery.id)
      assert.equal(hasJewellery, false, 'Finished retail jewellery must NEVER be counted in bullion metal stock')

      // 7. Full Reconciliation across all vaults
      const reconcileAll = await metalsRepository.reconcileMetalStock(company.id)
      assert.equal(reconcileAll.isBalanced, true, 'Metal stock and ledger must be 100% balanced with 0 discrepancy')
      assert.equal(reconcileAll.anomalies.length, 0, 'No balance anomalies must be detected')

      // Clean up the retail jewellery test item
      await prisma.inventoryItem.delete({ where: { id: retailJewellery.id } })
    })

    await t.test('15. Inventory Single Source of Truth: receipt, issue, return, melting, refining & stock balance queries', async () => {
      const retProduct = await prisma.product.create({
        data: {
          companyId: company.id,
          name: 'Silver 925 Return Bullion Master',
          sku: `SIL-RET-${timestamp}`,
          metalType: 'SILVER',
          purity: '925',
          status: 'ACTIVE',
        },
      })

      // 1. Record Metal Return with wastage directly through Inventory receipt workflow
      const retResult = await inventoryRepository.createReceipt(
        {
          productId: retProduct.id,
          name: 'Karigar Scrap Return Silver 925',
          itemType: 'SILVER_BULLION',
          companyId: company.id,
          branchId: branchA.id,
          warehouseId: warehouseA.id,
          purity: '925',
          grossWeight: 18,
          netWeight: 17.5,
          fineWeight: 16.1875,
          wastageWeight: 0.5,
          quantity: 1,
          unit: 'PIECE',
          movementType: 'METAL_RETURN',
          referenceType: 'METAL_RETURN',
          referenceId: 'RET-E2E-101',
          reason: 'Karigar silver remnant return inward',
          notes: 'Returned by: Karigar Suresh',
          generateTag: false,
          metadata: {
            metalType: 'SILVER',
            purity: '925',
            wastageWeight: 0.5,
            returnerName: 'Karigar Suresh',
            referenceNumber: 'RET-E2E-101',
          },
        },
        undefined
      )
      assert.ok(retResult.item?.id, 'Metal return item must be stored in Inventory')
      assert.equal(retResult.ledger.movementType, 'METAL_RETURN')
      assert.equal(Number((retResult.item.metadata as any)?.wastageWeight ?? 0), 0.5)

      // Verify corresponding audit MetalLedgerReference was created
      const retRef = await prisma.metalLedgerReference.findFirst({
        where: { inventoryLedgerId: retResult.ledger.id },
      })
      assert.ok(retRef, 'MetalLedgerReference audit link must be created for METAL_RETURN')
      assert.equal(retRef.transactionType, 'METAL_RETURN')

      // 2. Query single-source Inventory Ledger with metalType=METALS report filter
      const metalHistory = await inventoryRepository.findLedgerMovements(
        { companyId: company.id },
        { metalType: 'METALS', take: 100 }
      )
      assert.ok(metalHistory.records.length >= 5, 'Consolidated Inventory ledger must include receipt, issue, return, melting, and refining rows')

      const hasReceipt = metalHistory.records.some((m) => m.movementType === 'PURCHASE_RECEIPT' || m.movementType === 'RECEIPT' || m.referenceType === 'METAL_RECEIPT')
      const hasIssue = metalHistory.records.some((m) => m.movementType === 'ISSUE' || m.referenceType === 'METAL_ISSUE')
      const returnRow = metalHistory.records.find((m) => m.id === retResult.ledger.id)
      const meltingRow = metalHistory.records.find((m) => m.movementType === 'MELTING' || m.referenceType === 'STOCK_MELTING' || m.referenceType === 'METAL_MELTING')
      const refiningRow = metalHistory.records.find((m) => ['STOCK_REFINING', 'METAL_REFINING', 'METAL_REFINING_DISPATCH', 'METAL_REFINING_RETURN'].includes(m.referenceType || '') || m.movementType === 'REFINING_DISPATCH' || m.movementType === 'REFINING_RETURN')

      assert.ok(hasReceipt, 'Metal receipt must be present in consolidated Inventory ledger')
      assert.ok(hasIssue, 'Metal issue must be present in consolidated Inventory ledger')
      assert.ok(returnRow, 'Metal return must be present in consolidated Inventory ledger')
      assert.ok(meltingRow, 'Melting movement must be present in consolidated Inventory ledger')
      assert.ok(refiningRow, 'Refining movement must be present in consolidated Inventory ledger')

      assert.equal(returnRow.metalDetails?.metalType, 'SILVER')
      assert.equal(returnRow.metalDetails?.purity, '925')
      assert.equal(returnRow.metalDetails?.wastageWeight, 0.5)
      assert.equal(returnRow.metalDetails?.referenceNumber, 'RET-E2E-101')
      assert.equal(returnRow.destWarehouse?.id, warehouseA.id)

      assert.ok(meltingRow.metalDetails?.referenceNumber, 'Melting row must include referenceNumber in metalDetails')
      assert.ok(refiningRow.metalDetails?.referenceNumber, 'Refining row must include referenceNumber in metalDetails')

      // 3. Filter specifically by movementType='MELTING'
      const meltingOnly = await inventoryRepository.findLedgerMovements(
        { companyId: company.id },
        { movementType: 'MELTING', take: 50 }
      )
      assert.ok(meltingOnly.records.length >= 1)
      assert.ok(
        meltingOnly.records.every((row) => row.movementType === 'MELTING' || row.referenceType === 'STOCK_MELTING' || row.referenceType === 'METAL_MELTING'),
        'MELTING filter must return only melting movements'
      )

      // 4. Verify single-source StockBalance & Summary reflect updated Inventory weights
      const balances = await inventoryRepository.findStockBalances({ companyId: company.id, productId: retProduct.id })
      assert.equal(balances.length, 1, 'Authoritative StockBalance record must exist in Inventory')
      assert.equal(Number(balances[0]!.totalNetWeight), 17.5)
      const summary = await inventoryRepository.getSummaryMetrics({ companyId: company.id })
      assert.ok(Number(summary.totalGrossWeight) > 0, 'Inventory summary must reflect active metal stock')
    })
  } finally {
    // Clean up test-owned data
    await prisma.metalLedgerReference.deleteMany({ where: { companyId: company.id } })
    await prisma.inventoryLedger.deleteMany({ where: { companyId: company.id } })
    await prisma.inventoryItem.deleteMany({ where: { companyId: company.id } })
    await prisma.inventoryItemCodeReservation.deleteMany({ where: { companyId: company.id } })
    await prisma.inventoryItemCodeCounter.deleteMany({ where: { companyId: company.id } })
    await prisma.metalReceipt.deleteMany({ where: { companyId: company.id } })
    await prisma.metalIssue.deleteMany({ where: { companyId: company.id } })
    await prisma.metalMeltingInputItem.deleteMany({ where: { melting: { companyId: company.id } } })
    await prisma.metalMelting.deleteMany({ where: { companyId: company.id } })
    await prisma.metalRefining.deleteMany({ where: { companyId: company.id } })
    await prisma.oldGoldBuyback.deleteMany({ where: { companyId: company.id } })
    await prisma.customer.deleteMany({ where: { companyId: company.id } })
    await prisma.tagCounter.deleteMany({ where: { companyId: company.id } })
    await prisma.stockBalance.deleteMany({ where: { companyId: company.id } })
    await prisma.product.deleteMany({ where: { companyId: company.id } })
    await prisma.warehouse.deleteMany({ where: { companyId: company.id } })
    await prisma.branch.deleteMany({ where: { companyId: company.id } })
    await prisma.journalLine.deleteMany({ where: { journalEntry: { companyId: company.id } } })
    await prisma.journalEntry.deleteMany({ where: { companyId: company.id } })
    await prisma.accountMapping.deleteMany({ where: { companyId: company.id } })
    await prisma.account.deleteMany({ where: { companyId: company.id } })
    await prisma.company.deleteMany({ where: { id: company.id } })
  }
})
