import test from 'node:test'
import assert from 'node:assert/strict'
import { prisma } from '../lib/prisma'
import { metalsRepository } from './metals.repository'
import { refiningWorkflowService } from './refining.workflow'

test('Precious Metal Refining Full Lifecycle Real PostgreSQL E2E Suite', async (t) => {
  try {
    await prisma.$queryRaw`SELECT 1`
  } catch (err: any) {
    t.skip(`Skipping live database test: PostgreSQL unreachable (${err.message})`)
    return
  }

  const ts = Date.now()
  const company = await prisma.company.create({
    data: { name: `Refining E2E Co ${ts}`, status: 'ACTIVE' },
  })
  const branch = await prisma.branch.create({
    data: { name: `Refining Branch ${ts}`, companyId: company.id, status: 'ACTIVE' },
  })
  const rawVault = await prisma.warehouse.create({
    data: { name: `Raw Metal Vault ${ts}`, companyId: company.id, branchId: branch.id, status: 'ACTIVE' },
  })
  const mainVault = await prisma.warehouse.create({
    data: { name: `Main Bullion Vault ${ts}`, companyId: company.id, branchId: branch.id, status: 'ACTIVE' },
  })
  const mainBin = await prisma.warehouseLocation.create({
    data: { warehouseId: mainVault.id, bin: 'BIN-FIN-01', zone: 'Z1', status: 'ACTIVE' },
  })
  const supplier = await prisma.supplier.create({
    data: {
      companyId: company.id,
      branchId: branch.id,
      name: `MMTC-PAMP Test Refinery ${ts}`,
      phone: '+91 98111 22233',
      contactPerson: 'Arjun Mehta',
      gstin: '07AAACM1234F1Z2',
      supplierType: 'BULLION_DEALER',
      status: 'ACTIVE',
    },
  })

  try {
    // Seed 3 clean stock lots via metalsRepository.createMetalReceipt so Stock & Ledger start 100% balanced
    const rcpGold22 = await metalsRepository.createMetalReceipt({
      companyId: company.id,
      branchId: branch.id,
      metalType: 'GOLD',
      purity: '22K',
      grossWeight: 60,
      netWeight: 60,
      warehouseId: rawVault.id,
      notes: 'Gold 22K Bar for refining test',
    })
    const rcpGold18 = await metalsRepository.createMetalReceipt({
      companyId: company.id,
      branchId: branch.id,
      metalType: 'GOLD',
      purity: '18K',
      grossWeight: 40,
      netWeight: 40,
      warehouseId: rawVault.id,
      notes: 'Gold 18K Scrap for refining test',
    })
    const rcpSilver = await metalsRepository.createMetalReceipt({
      companyId: company.id,
      branchId: branch.id,
      metalType: 'SILVER',
      purity: '925',
      grossWeight: 100,
      netWeight: 100,
      warehouseId: rawVault.id,
      notes: 'Silver 925 Scrap for refining test',
    })

    const goldItem22 = rcpGold22.inventoryItem!
    const goldItem18 = rcpGold18.inventoryItem!
    const silverItem = rcpSilver.inventoryItem!

    let multiBatchId = ''
    let over100BatchId = ''
    let cancelBatchId = ''

    await t.test('1. Validates metal-specific target purities and rejects cross-metal stock', async () => {
      await assert.rejects(
        () =>
          refiningWorkflowService.createRefiningBatch({
            companyId: company.id,
            branchId: branch.id,
            metalType: 'SILVER',
            inputItems: [{ inventoryItemId: silverItem.id, dispatchedNetWeight: 20 }],
            targetPurity: '916', // Gold purity on Silver -> MUST reject
          }),
        /INVALID_PURITY_FOR_METAL/
      )

      await assert.rejects(
        () =>
          refiningWorkflowService.createRefiningBatch({
            companyId: company.id,
            branchId: branch.id,
            metalType: 'GOLD',
            inputItems: [{ inventoryItemId: silverItem.id, dispatchedNetWeight: 20 }],
            targetPurity: '999.9',
          }),
        /METAL_MISMATCH/
      )

      await assert.rejects(
        () =>
          refiningWorkflowService.createRefiningBatch({
            companyId: company.id,
            branchId: branch.id,
            metalType: 'GOLD',
            inputItems: [
              { inventoryItemId: goldItem22.id, dispatchedNetWeight: 10 },
              { inventoryItemId: goldItem22.id, dispatchedNetWeight: 5 },
            ],
            targetPurity: '999.9',
          }),
        /DUPLICATE_ITEM/
      )
    })

    await t.test('2. Multi-batch partial dispatch moves custody to Refining Transit Vault and keeps reconciliation at 0 discrepancy', async () => {
      // Partial dispatch 40g from 60g 22K + full 40g from 18K = 80g net (36.64 + 30.00 = 66.64g fine)
      const created = await refiningWorkflowService.createRefiningBatch({
        companyId: company.id,
        branchId: branch.id,
        metalType: 'GOLD',
        refiningPurpose: 'OLD_GOLD_REFINING',
        priority: 'HIGH',
        supplierId: supplier.id,
        targetPurity: '999.9',
        expectedRecoveryPct: 99.5,
        sealNumber: 'SEAL-001',
        challanNumber: 'DC-001',
        serviceCharge: 2500,
        labourCharges: 500,
        transportCharges: 400,
        taxAmount: 102,
        vendorInvoiceNumber: `INV-REF-${ts}`,
        paymentStatus: 'UNPAID',
        inputItems: [
          { inventoryItemId: goldItem22.id, dispatchedNetWeight: 40 },
          { inventoryItemId: goldItem18.id, dispatchedNetWeight: 40 },
        ],
        dispatchNow: true,
        idempotencyKey: `batch-idem-${ts}`,
      })

      assert.equal(created.isDuplicate, false)
      const batch = created.refining!
      multiBatchId = batch.id
      assert.match(batch.refiningNumber, /^REF-/)
      assert.equal(batch.status, 'DISPATCHED')
      assert.equal(Number(batch.inputNetWeight), 80)
      assert.equal(Number(batch.inputFineWeight), 66.64)
      assert.equal(Number(batch.recoveryPercentage), 0, 'Must never assume 100% recovery on dispatch')
      assert.equal(batch.inputItems.length, 2)

      // Source partial bar must keep exact 20g in stock; full bar marked REFINED
      const refreshed22 = await prisma.inventoryItem.findUnique({ where: { id: goldItem22.id } })
      const refreshed18 = await prisma.inventoryItem.findUnique({ where: { id: goldItem18.id } })
      assert.equal(Number(refreshed22?.netWeight), 20)
      assert.equal(refreshed22?.status, 'IN_STOCK')
      assert.equal(refreshed18?.status, 'REFINED')

      // Refining Transit Vault holds 80g IN_REFINING, excluded from getMetalStockSummary
      const stockSummary = await metalsRepository.getMetalStockSummary(company.id)
      const hasTransitInStock = stockSummary.items?.some((i: any) => i.status === 'IN_REFINING')
      assert.equal(hasTransitInStock, false, 'In-transit refining stock must not count as available IN_STOCK')

      // Reconciliation must stay 100% balanced while in transit
      const rec = await metalsRepository.reconcileMetalStock(company.id)
      assert.equal(rec.isBalanced, true, `Expected 0 discrepancy while in transit, got anomalies: ${rec.anomalies.join('; ')}`)

      // Idempotent duplicate batch submission returns existing without creating a second batch
      const dup = await refiningWorkflowService.createRefiningBatch({
        companyId: company.id,
        branchId: branch.id,
        metalType: 'GOLD',
        targetPurity: '999.9',
        inputItems: [{ inventoryItemId: goldItem22.id, dispatchedNetWeight: 10 }],
        idempotencyKey: `batch-idem-${ts}`,
      })
      assert.equal(dup.isDuplicate, true)
      assert.equal(dup.refining?.id, batch.id)
    })

    await t.test('3. Multiple partial returns track cumulative recovery, loss, and require closure approval', async () => {
      // Partial Return 1: 35g of 999.9 fine gold
      const r1 = await refiningWorkflowService.receiveRefinedMetal(multiBatchId, {
        companyId: company.id,
        branchId: branch.id,
        refineryReceiptNumber: 'RR-PART-1',
        returnedGrossWeight: 35,
        returnedNetWeight: 35,
        actualPurity: '999.9',
        returnedMetalForm: 'BAR',
        receivingWarehouseId: mainVault.id,
        receivingLocationId: mainBin.id,
        idempotencyKey: `ret1-${ts}`,
      })
      assert.equal(r1.refining?.status, 'PARTIALLY_RETURNED')
      assert.equal(r1.outputItem?.locationId, mainBin.id)

      // Partial Return 2: 31g of 999.9 fine gold -> Total 66g net (65.9934g fine vs 66.64g dispatched -> 99.03%, 0.6466g loss)
      const r2 = await refiningWorkflowService.receiveRefinedMetal(multiBatchId, {
        companyId: company.id,
        branchId: branch.id,
        refineryReceiptNumber: 'RR-PART-2',
        returnedGrossWeight: 31,
        returnedNetWeight: 31,
        actualPurity: '999.9',
        returnedMetalForm: 'INGOT',
        receivingWarehouseId: mainVault.id,
        receivingLocationId: mainBin.id,
        markAllReturned: true,
        idempotencyKey: `ret2-${ts}`,
      })
      assert.equal(r2.refining?.status, 'RETURNED', 'Must not auto-mark COMPLETED before closure approval')
      assert.equal(Number(r2.refining?.recoveryPercentage), 99.03)
      assert.equal(Number(r2.refining?.refiningLossWeight), 0.6466)

      // Reconciliation balanced after returns
      const recMid = await metalsRepository.reconcileMetalStock(company.id)
      assert.equal(recMid.isBalanced, true)

      // Shortfall closure without explanation must be blocked
      await assert.rejects(
        () => refiningWorkflowService.closeRefiningBatch(multiBatchId, { companyId: company.id }),
        /CLOSURE_EXPLANATION_REQUIRED/
      )

      // Closure with authorized explanation marks COMPLETED, settles transit burn, and posts accounting + SupplierLedger
      const closed = await refiningWorkflowService.closeRefiningBatch(multiBatchId, {
        companyId: company.id,
        lossExplanation: 'Normal acid burn & cupellation loss verified on smelter sheet.',
        closureApprovedByName: 'Chief Vault Supervisor',
        postAccounting: true,
      })
      assert.equal(closed.refining?.status, 'COMPLETED')
      assert.equal(closed.refining?.accountingPosted, true)

      // Accounting & SupplierLedger must not duplicate if called again
      const secondPost = await refiningWorkflowService.postRefiningAccounting(multiBatchId, {
        companyId: company.id,
      })
      assert.equal(secondPost.alreadyPosted, true)

      const jeCount = await prisma.journalEntry.count({
        where: { companyId: company.id, sourceTransactionType: 'REFINING_EXPENSE', sourceTransactionId: multiBatchId },
      })
      const slCount = await prisma.supplierLedger.count({
        where: { companyId: company.id, referenceType: 'METAL_REFINING', referenceId: multiBatchId },
      })
      assert.equal(jeCount, 1)
      assert.equal(slCount, 1)

      const recAfterClose = await metalsRepository.reconcileMetalStock(company.id)
      assert.equal(recAfterClose.isBalanced, true, 'Reconciliation after close must have 0 discrepancy')
    })

    await t.test('4. Blocks >100% recovery without assay evidence and permits verified anomaly investigation', async () => {
      // Use 50g Silver 925 (46.25g fine)
      const created = await refiningWorkflowService.createRefiningBatch({
        companyId: company.id,
        branchId: branch.id,
        metalType: 'SILVER',
        supplierId: supplier.id,
        targetPurity: '999',
        inputItems: [{ inventoryItemId: silverItem.id, dispatchedNetWeight: 50 }],
        dispatchNow: true,
      })
      over100BatchId = created.refining!.id

      // 48g of 999 Silver = 47.952g fine > 46.25g input fine (103.68% recovery)
      // Must reject wrong metal purity on receive (Gold purity on Silver batch)
      await assert.rejects(
        () =>
          refiningWorkflowService.receiveRefinedMetal(over100BatchId, {
            companyId: company.id,
            returnedGrossWeight: 40,
            returnedNetWeight: 40,
            actualPurity: '916',
            receivingWarehouseId: mainVault.id,
          }),
        /INVALID_PURITY_FOR_METAL/
      )

      // Must reject >100% even if override is checked & explained when Assay Certificate document is missing
      await assert.rejects(
        () =>
          refiningWorkflowService.receiveRefinedMetal(over100BatchId, {
            companyId: company.id,
            returnedGrossWeight: 48,
            returnedNetWeight: 48,
            actualPurity: '999',
            receivingWarehouseId: mainVault.id,
            recoveryAnomalyOverride: true,
            anomalyExplanation: 'Override without lab assay certificate uploaded.',
          }),
        /ASSAY_EVIDENCE_REQUIRED/
      )

      // Attach assay certificate document and authorize anomaly investigation
      await refiningWorkflowService.attachDocument({
        companyId: company.id,
        refiningId: over100BatchId,
        documentType: 'ASSAY_CERTIFICATE',
        fileName: 'lab-assay-cert.pdf',
        storedName: `ref_${ts}_assay.pdf`,
        mimeType: 'application/pdf',
        fileSize: 1024,
        fileUrl: `/api/v1/metals/refining/documents/file/ref_${ts}_assay.pdf`,
      })

      const returnIdem = `ret-over-${ts}`
      const accepted = await refiningWorkflowService.receiveRefinedMetal(over100BatchId, {
        companyId: company.id,
        returnedGrossWeight: 48,
        returnedNetWeight: 48,
        actualPurity: '999',
        receivingWarehouseId: mainVault.id,
        recoveryAnomalyOverride: true,
        anomalyExplanation: 'Initial scrap was higher grade 960 mixed silverware confirmed by XRF lab assay.',
        idempotencyKey: returnIdem,
      })
      assert.equal(Number(accepted.refining?.recoveryPercentage), 103.68)
      assert.equal(accepted.returnRecord.recoveryAnomalyOverride, true)

      // Duplicate return attempt with same idempotencyKey must NOT double-credit stock
      const dupReturn = await refiningWorkflowService.receiveRefinedMetal(over100BatchId, {
        companyId: company.id,
        returnedGrossWeight: 48,
        returnedNetWeight: 48,
        actualPurity: '999',
        receivingWarehouseId: mainVault.id,
        recoveryAnomalyOverride: true,
        anomalyExplanation: 'Duplicate submit retry test.',
        idempotencyKey: returnIdem,
      })
      assert.equal(dupReturn.isDuplicate, true)
      assert.equal(dupReturn.refining?.returns.length, 1)
    })

    await t.test('5. Enforces workflow status lifecycle, serializes concurrent dispatches, tests insufficient stock, and reverses cancelled transit', async () => {
      // Insufficient available stock (> 20g left on goldItem22)
      await assert.rejects(
        () =>
          refiningWorkflowService.createRefiningBatch({
            companyId: company.id,
            branchId: branch.id,
            metalType: 'GOLD',
            supplierId: supplier.id,
            targetPurity: '999.9',
            inputItems: [{ inventoryItemId: goldItem22.id, dispatchedNetWeight: 200 }],
            dispatchNow: true,
          }),
        /INSUFFICIENT_STOCK/
      )

      // Create DRAFT -> PENDING_APPROVAL -> APPROVED -> READY_FOR_DISPATCH -> DISPATCHED (with idempotency check) -> CANCELLED
      const draftBatch = await refiningWorkflowService.createRefiningBatch({
        companyId: company.id,
        branchId: branch.id,
        metalType: 'SILVER',
        supplierId: supplier.id,
        targetPurity: '999',
        inputItems: [{ inventoryItemId: silverItem.id, dispatchedNetWeight: 20 }],
        initialStatus: 'DRAFT',
      })
      const dbId = draftBatch.refining!.id
      await refiningWorkflowService.transitionStatus(dbId, { companyId: company.id, targetStatus: 'PENDING_APPROVAL' })
      await refiningWorkflowService.transitionStatus(dbId, { companyId: company.id, targetStatus: 'APPROVED' })
      await refiningWorkflowService.transitionStatus(dbId, { companyId: company.id, targetStatus: 'READY_FOR_DISPATCH' })

      const dispIdem = `disp-idem-${ts}`
      const dispatchedFirst = await refiningWorkflowService.dispatchRefiningBatch(dbId, { companyId: company.id, idempotencyKey: dispIdem })
      assert.equal(dispatchedFirst.refining?.status, 'DISPATCHED')
      const dispatchedSecond = await refiningWorkflowService.dispatchRefiningBatch(dbId, { companyId: company.id, idempotencyKey: dispIdem })
      assert.equal(dispatchedSecond.isDuplicate, true)
      await refiningWorkflowService.cancelRefiningBatch(dbId, { companyId: company.id, cancelReason: 'Duplicate dispatch test cleanup' })

      // Remaining goldItem22 has 20g left; race two concurrent dispatches requesting 20g each
      const [rA, rB] = await Promise.allSettled([
        refiningWorkflowService.createRefiningBatch({
          companyId: company.id,
          branchId: branch.id,
          metalType: 'GOLD',
          supplierId: supplier.id,
          targetPurity: '999.9',
          inputItems: [{ inventoryItemId: goldItem22.id, dispatchedNetWeight: 20 }],
          dispatchNow: true,
        }),
        refiningWorkflowService.createRefiningBatch({
          companyId: company.id,
          branchId: branch.id,
          metalType: 'GOLD',
          supplierId: supplier.id,
          targetPurity: '999.9',
          inputItems: [{ inventoryItemId: goldItem22.id, dispatchedNetWeight: 20 }],
          dispatchNow: true,
        }),
      ])

      const fulfilled = [rA, rB].filter((r) => r.status === 'fulfilled') as Array<PromiseFulfilledResult<any>>
      const rejected = [rA, rB].filter((r) => r.status === 'rejected')
      assert.equal(fulfilled.length, 1, 'Exactly one concurrent dispatch from the 20g lot must succeed')
      assert.equal(rejected.length, 1, 'The losing concurrent dispatch must fail cleanly')

      cancelBatchId = fulfilled[0]!.value.refining.id

      // Cancellation before returns restores 20g back to IN_STOCK & removes transit custody cleanly
      const cancelled = await refiningWorkflowService.cancelRefiningBatch(cancelBatchId, {
        companyId: company.id,
        cancelReason: 'Vendor smelter maintenance delayed dispatch.',
      })
      assert.equal(cancelled.status, 'CANCELLED')

      const restored22 = await prisma.inventoryItem.findUnique({ where: { id: goldItem22.id } })
      assert.equal(restored22?.status, 'IN_STOCK')
      assert.equal(Number(restored22?.netWeight), 20)

      // Cancellation on batch with existing returns must be blocked
      await assert.rejects(
        () =>
          refiningWorkflowService.cancelRefiningBatch(over100BatchId, {
            companyId: company.id,
            cancelReason: 'Invalid attempt after receipt',
          }),
        /CANCEL_BLOCKED_HAS_RETURNS/
      )

      // Details query exposes complete stockMovements + metalLedgerEntries + statusLogs
      const details = await refiningWorkflowService.getBatchDetails(company.id, multiBatchId)
      assert.ok(details.stockMovements.length >= 2)
      assert.ok(details.metalLedgerEntries.length >= 4)
      assert.ok(details.statusLogs.length >= 4)

      // Reports query must aggregate active/completed/performance cleanly
      const reports = await refiningWorkflowService.getRefiningReports(company.id, branch.id)
      assert.ok(reports.refineryPerformance.length >= 1)
      assert.ok(reports.expenseLedger.length >= 1)
      assert.ok(reports.returnsAudit.length >= 3)

      const recFinal = await metalsRepository.reconcileMetalStock(company.id)
      assert.equal(recFinal.isBalanced, true, `Final reconciliation must be 100% balanced, got: ${recFinal.anomalies.join('; ')}`)
      assert.equal(recFinal.netDiscrepancy, 0)
    })
  } finally {
    await prisma.tagCounter.deleteMany({ where: { companyId: company.id } })
    await prisma.supplierLedger.deleteMany({ where: { companyId: company.id } })
    await prisma.metalRefiningDocument.deleteMany({ where: { refining: { companyId: company.id } } })
    await prisma.metalRefiningStatusLog.deleteMany({ where: { refining: { companyId: company.id } } })
    await prisma.metalRefiningReturn.deleteMany({ where: { companyId: company.id } })
    await prisma.metalRefiningInputItem.deleteMany({ where: { refining: { companyId: company.id } } })
    await prisma.metalRefining.deleteMany({ where: { companyId: company.id } })
    await prisma.metalLedgerReference.deleteMany({ where: { companyId: company.id } })
    await prisma.inventoryLedger.deleteMany({ where: { companyId: company.id } })
    await prisma.inventoryItem.deleteMany({ where: { companyId: company.id } })
    await prisma.metalReceipt.deleteMany({ where: { companyId: company.id } })
    await prisma.warehouseLocation.deleteMany({ where: { warehouse: { companyId: company.id } } })
    await prisma.stockBalance.deleteMany({ where: { companyId: company.id } })
    await prisma.warehouse.deleteMany({ where: { companyId: company.id } })
    await prisma.supplier.deleteMany({ where: { companyId: company.id } })
    await prisma.branch.deleteMany({ where: { companyId: company.id } })
    await prisma.journalLine.deleteMany({ where: { journalEntry: { companyId: company.id } } })
    await prisma.journalEntry.deleteMany({ where: { companyId: company.id } })
    await prisma.accountMapping.deleteMany({ where: { companyId: company.id } })
    await prisma.account.deleteMany({ where: { companyId: company.id } })
    await prisma.company.deleteMany({ where: { id: company.id } })
  }
})
