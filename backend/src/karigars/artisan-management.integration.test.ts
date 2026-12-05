import assert from 'node:assert/strict'
import test from 'node:test'
import { randomUUID } from 'node:crypto'
import { prisma } from '../lib/prisma'
import { karigarsService } from './karigars.service'
import { ManufacturingService } from '../manufacturing/manufacturing.service'

test('Separation of Contract Workers & External Artisans from Employee HR', async () => {
  const ts = Date.now()
  const mfgService = new ManufacturingService()

  // 1. Setup Company and Branch
  const company = await prisma.company.create({
    data: {
      name: `Artisan Jewel Works ${ts}`,
    },
  })

  const branch = await prisma.branch.create({
    data: {
      name: `Main Atelier ${ts}`,
      companyId: company.id,
    },
  })
  const otherBranch = await prisma.branch.create({
    data: {
      name: `Other Atelier ${ts}`,
      companyId: company.id,
    },
  })
  const otherCompany = await prisma.company.create({
    data: { name: `Other Artisan Company ${ts}` },
  })

  const warehouse = await prisma.warehouse.create({
    data: {
      name: `Vault ${ts}`,
      companyId: company.id,
      branchId: branch.id,
    },
  })

  const rawGold = await prisma.product.create({
    data: {
      sku: `RAW-GLD-${ts}`,
      name: '22K Gold Bar',
      productType: 'RAW_MATERIAL',
      metalType: 'GOLD',
      purity: '22K',
      unit: 'GRAM',
      costPrice: 6500,
      sellingPrice: 7000,
      companyId: company.id,
    },
  })

  // Stock Balance for material issues
  await prisma.stockBalance.create({
    data: {
      companyId: company.id,
      branchId: branch.id,
      warehouseId: warehouse.id,
      productId: rawGold.id,
      quantityOnHand: 100,
      quantityAvailable: 100,
      totalGrossWeight: 1000,
      totalNetWeight: 1000,
      totalFineWeight: 916,
    },
  })

  const scope = {
    companyId: company.id,
    branchId: branch.id,
  }

  // 2. Permanent Employee is created ONLY via Employee HR module
  const permanentEmployee = await prisma.employee.create({
    data: {
      name: 'Harish Master Golder',
      phone: `91000${String(ts).slice(-5)}`,
      companyId: company.id,
      branchId: branch.id,
      status: 'ACTIVE',
    },
  })
  assert.ok(permanentEmployee.id, 'Permanent Employee must be created in Employee table')

  // Verify permanent employee is NOT in Karigar table
  const karigarMatches = await prisma.karigar.findMany({
    where: { companyId: company.id, name: 'Harish Master Golder' },
  })
  assert.equal(karigarMatches.length, 0, 'Permanent employee must NOT be duplicated in Karigar table')

  // 3. Create Contract Worker via Karigars module
  const contractWorker = await karigarsService.create(scope, {
    artisanType: 'CONTRACT_WORKER',
    name: 'Dilip Bench Artisan',
    phone: `92000${String(ts).slice(-5)}`,
    address: '42 Workbench Street, Surat',
    specialization: 'Filing & Mounting',
    contractStartDate: new Date('2026-01-01'),
    contractEndDate: new Date('2026-12-31'),
    paymentType: 'PER_JOB',
    labourRate: 250,
    labourRateType: 'FIXED',
    status: 'ACTIVE',
    notes: 'One-year contract worker',
  })
  assert.ok(contractWorker.id, 'Contract Worker created')
  assert.equal(contractWorker.artisanType, 'CONTRACT_WORKER')
  assert.match(contractWorker.code, /^CW-/, 'Contract Worker code must auto-generate with CW- prefix')
  assert.equal(contractWorker.paymentType, 'PER_JOB')

  // 4. Create External Artisan via Karigars module
  const externalArtisan = await karigarsService.create(scope, {
    artisanType: 'EXTERNAL_ARTISAN',
    name: 'Kailash Choksi',
    workshopName: 'Shri Navkar Handcraft Studio',
    phone: `93000${String(ts).slice(-5)}`,
    address: 'Zaveri Bazaar, Mumbai',
    specialization: 'Kundan & Jadau',
    paymentType: 'PER_PIECE',
    labourRate: 400,
    labourRateType: 'PER_PIECE',
    status: 'ACTIVE',
    notes: 'Outsourced specialist studio',
  })
  assert.ok(externalArtisan.id, 'External Artisan created')
  assert.equal(externalArtisan.artisanType, 'EXTERNAL_ARTISAN')
  assert.match(externalArtisan.code, /^EA-/, 'External Artisan code must auto-generate with EA- prefix')
  assert.equal(externalArtisan.workshopName, 'Shri Navkar Handcraft Studio')

  // 5. Verify Repository Filter by artisanType
  const allArtisans = await karigarsService.list(scope, { page: 1, limit: 10 })
  assert.equal(allArtisans.items.length, 2, 'Total artisans created should be 2')

  const cwList = await karigarsService.list(scope, { artisanType: 'CONTRACT_WORKER', page: 1, limit: 10 })
  assert.equal(cwList.items.length, 1, 'Filtered contract workers should be 1')
  assert.ok(cwList.items[0])
  assert.equal(cwList.items[0].id, contractWorker.id)

  const eaList = await karigarsService.list(scope, { artisanType: 'EXTERNAL_ARTISAN', page: 1, limit: 10 })
  assert.equal(eaList.items.length, 1, 'Filtered external artisans should be 1')
  assert.ok(eaList.items[0])
  assert.equal(eaList.items[0].id, externalArtisan.id)

  // 6. Verify Search by Workshop Name
  const searchWorkshop = await karigarsService.list(scope, { search: 'Navkar', page: 1, limit: 10 })
  assert.equal(searchWorkshop.items.length, 1)
  assert.ok(searchWorkshop.items[0])
  assert.equal(searchWorkshop.items[0].id, externalArtisan.id)

  // 7. Manufacturing Integration: Assign all 3 worker types to Job Cards
  const finishedJewel = await prisma.product.create({
    data: {
      sku: `JWL-BRC-${ts}`,
      name: '22K Polki Bracelet',
      productType: 'JEWELLERY',
      metalType: 'GOLD',
      purity: '22K',
      costPrice: 25000,
      sellingPrice: 30000,
      companyId: company.id,
    },
  })

  const order = await mfgService.createManufacturingOrder({
    productId: finishedJewel.id,
    quantity: 3,
    targetWeight: 30,
    priority: 'HIGH',
    materials: [
      {
        itemType: 'METAL',
        description: '22K Gold for casting',
        purity: '22K',
        plannedWeight: 30,
        plannedQuantity: 1,
        unit: 'GRAM',
      },
    ],
  }, company.id, branch.id)
  assert.ok(order.id, 'Manufacturing Order created')

  // Approve manufacturing order to allow Job Card creation
  await prisma.manufacturingOrder.update({
    where: { id: order.id },
    data: { status: 'APPROVED' },
  })

  // Job Card 1: Assigned to Permanent Employee from HR
  const jc1 = await mfgService.createJobCard({
    manufacturingOrderId: order.id,
    operation: 'CASTING',
    plannedQuantity: 1,
    priority: 'HIGH',
    employeeId: permanentEmployee.id,
  }, company.id, branch.id)
  assert.equal(jc1.employeeId, permanentEmployee.id, 'Job Card 1 assigned to Permanent Employee')
  assert.equal(jc1.karigarId, null, 'Job Card 1 karigarId should be null')

  // Job Card 2: Assigned to Contract Worker
  const jc2 = await mfgService.createJobCard({
    manufacturingOrderId: order.id,
    operation: 'FILING',
    plannedQuantity: 1,
    priority: 'HIGH',
    karigarId: contractWorker.id,
    labourRate: 250,
  }, company.id, branch.id)
  assert.equal(jc2.karigarId, contractWorker.id, 'Job Card 2 assigned to Contract Worker')
  assert.equal(jc2.employeeId, null, 'Job Card 2 employeeId should be null')

  // Job Card 3: Assigned to External Artisan
  const jc3 = await mfgService.createJobCard({
    manufacturingOrderId: order.id,
    operation: 'SETTING',
    plannedQuantity: 1,
    priority: 'HIGH',
    karigarId: externalArtisan.id,
    labourRate: 400,
  }, company.id, branch.id)
  assert.equal(jc3.karigarId, externalArtisan.id, 'Job Card 3 assigned to External Artisan')
  assert.equal(jc3.employeeId, null, 'Job Card 3 employeeId should be null')

  // 8. Material Issue & Ledger Integration for Contract Worker
  const issueMove = await karigarsService.issue(scope, {
    idempotencyKey: randomUUID(),
    karigarId: contractWorker.id,
    productId: rawGold.id,
    warehouseId: warehouse.id,
    quantity: 1,
    unit: 'GRAM',
    grossWeight: 10,
    netWeight: 10,
    fineWeight: 9.16,
    jobCardId: jc2.id,
    reference: `ISSUE-${ts}`,
  })
  assert.ok(issueMove.id, 'Material issued to Contract Worker')

  // A company-wide gold loss limit is inherited by a branch-scoped issue.
  const globalGoldLimit = await karigarsService.saveWastageLimit({ companyId: company.id }, undefined, {
    companyId: company.id,
    karigarId: null,
    workerType: 'CONTRACT_WORKER',
    materialType: 'GOLD',
    purity: '22K',
    workType: null,
    allowedPercent: 2.5,
    allowedWeight: null,
    effectiveDate: new Date('2026-01-01'),
    status: 'ACTIVE',
    remarks: 'Default branch gold tolerance',
    isActive: true,
  })
  assert.equal(globalGoldLimit.branchId, null, 'Company-wide wastage limit remains global')
  assert.equal(globalGoldLimit.workerType, 'CONTRACT_WORKER')
  assert.equal(globalGoldLimit.remarks, 'Default branch gold tolerance')
  await assert.rejects(
    karigarsService.saveWastageLimit({ companyId: company.id }, undefined, {
      companyId: company.id,
      karigarId: null,
      workerType: 'CONTRACT_WORKER',
      materialType: 'GOLD',
      purity: '22K',
      workType: null,
      allowedPercent: 3,
      allowedWeight: null,
      status: 'ACTIVE',
      isActive: true,
    }),
    /active wastage limit already exists/i,
  )

  // Completing the return automatically reconciles wastage in fine-weight units.
  const returnInput = {
    idempotencyKey: randomUUID(),
    issueMovementId: issueMove.id,
    quantity: 1,
    unit: 'GRAM',
    grossWeight: 5,
    netWeight: 5,
    fineWeight: 4.08,
    recoverableScrapFineWeight: 0.5,
  }
  const returnMove = await karigarsService.returnMaterial(scope, returnInput)
  assert.ok(returnMove.id, 'Material return recorded from Contract Worker')
  assert.equal((await karigarsService.returnMaterial(scope, returnInput)).id, returnMove.id, 'Return retry does not duplicate reconciliation')

  const wastage = await prisma.artisanWastageRecord.findUniqueOrThrow({ where: { issueMovementId: issueMove.id } })
  assert.equal(wastage.issueFineWeight?.toString(), '9.16')
  assert.equal(wastage.returnedFineWeight?.toString(), '4.08')
  assert.equal(wastage.recoverableScrapFineWeight?.toString(), '0.5')
  assert.equal(wastage.actualLossFineWeight?.toString(), '4.58')
  assert.equal(wastage.allowableLossFineWeight?.toString(), '0.229')
  assert.equal(wastage.excessLossFineWeight?.toString(), '4.351')
  assert.equal(wastage.approvalStatus, 'PENDING')
  assert.equal((await karigarsService.wastageRecords({ companyId: otherCompany.id })).length, 0, 'Wastage records remain tenant-scoped')
  assert.equal((await karigarsService.wastageRecords({ companyId: company.id, branchId: otherBranch.id })).length, 0, 'Wastage records remain branch-scoped')
  const dashboard = await karigarsService.wastageDashboard(scope)
  assert.equal(dashboard.materialInCustodyFineWeight, 0)
  assert.equal(dashboard.actualWastageFineWeight, 4.58)
  assert.equal(dashboard.allowedWastageFineWeight, 0.229)
  assert.equal(dashboard.excessWastageFineWeight, 4.351)
  assert.equal(dashboard.pendingReviews, 1)
  assert.equal(dashboard.recoveryOutstandingFineWeight, 0)
  assert.equal((await karigarsService.wastageDashboard({ companyId: otherCompany.id })).actualWastageFineWeight, 0)
  await assert.rejects(
    karigarsService.approveWastage({ companyId: company.id, branchId: otherBranch.id }, wastage.id, 'APPROVED', 'not authorized'),
    /pending wastage record was not found/i,
  )
  const lossMovements = await prisma.karigarMaterialMovement.findMany({
    where: { issueMovementId: issueMove.id, movementType: 'LOSS' },
    include: { inventoryLedger: true },
  })
  assert.equal(lossMovements.length, 1, 'A reconciled loss has one shared inventory-ledger entry')
  const lossMovement = lossMovements[0]
  assert.ok(lossMovement, 'Loss movement is recorded for the material issue')
  assert.ok(lossMovement.inventoryLedger, 'Loss movement is linked to the shared inventory ledger')
  assert.equal(returnMove.fineWeight.toString(), '4.58', 'Inventory return fine weight includes material and scrap')
  assert.equal(returnMove.recoverableScrapFineWeight.toString(), '0.5')

  const reviewedWastage = await karigarsService.approveWastage(scope, wastage.id, 'APPROVED', 'Reviewed by workshop manager')
  assert.equal(reviewedWastage.approvalStatus, 'RECOVERY_REQUIRED')
  assert.equal(reviewedWastage.reason, 'Automatically reconciled when the material issue was fully returned.', 'Review must preserve the original loss explanation')
  assert.equal(reviewedWastage.reviewReason, 'Reviewed by workshop manager')
  assert.equal((await karigarsService.wastageDashboard(scope)).recoveryOutstandingFineWeight, 4.351)

  const recoveryInput = {
    idempotencyKey: randomUUID(),
    quantity: 0.5,
    unit: 'GRAM',
    grossWeight: 5,
    netWeight: 4.75,
    fineWeight: 4.351,
    reason: 'Fine weight returned after approval',
  }
  const recoveredWastage = await karigarsService.recoverWastage(scope, wastage.id, recoveryInput)
  assert.equal(recoveredWastage.approvalStatus, 'RECOVERED')
  assert.equal(recoveredWastage.recoveredFineWeight.toString(), '4.351')
  assert.equal((await karigarsService.recoverWastage(scope, wastage.id, recoveryInput)).approvalStatus, 'RECOVERED', 'Recovery retry is idempotent')
  const recoveredDashboard = await karigarsService.wastageDashboard(scope)
  assert.equal(recoveredDashboard.materialInCustodyFineWeight, 0, 'Recovery is not double-counted as material still in custody')
  assert.equal(recoveredDashboard.recoveryOutstandingFineWeight, 0)
  const recoveryMovement = await prisma.karigarMaterialMovement.findFirstOrThrow({
    where: { issueMovementId: issueMove.id, movementType: 'RETURN', reference: `WASTAGE-RECOVERY-${wastage.id}` },
    include: { inventoryLedger: true },
  })
  assert.ok(recoveryMovement.inventoryLedger, 'Approved weight recovery posts to the shared inventory ledger')

  // 10. Wastage Limit for External Artisan
  const limit = await karigarsService.saveWastageLimit(scope, undefined, {
    companyId: company.id,
    karigarId: externalArtisan.id,
    workerType: 'EXTERNAL_ARTISAN',
    materialType: 'GOLD',
    purity: '22K',
    workType: 'SETTING',
    allowedPercent: 2.5,
    allowedWeight: null,
    effectiveDate: new Date('2026-01-01'),
    status: 'ACTIVE',
    remarks: 'Stone-setting tolerance',
    isActive: true,
  })
  assert.ok(limit.id, 'Wastage Limit created for External Artisan')
  assert.equal(limit.karigarId, externalArtisan.id)

  // Clean-up created entities safely
  await prisma.jobCard.deleteMany({ where: { manufacturingOrderId: order.id } })
  await prisma.manufacturingOrder.delete({ where: { id: order.id } })
  await prisma.artisanWastageRecord.deleteMany({ where: { companyId: company.id } })
  await prisma.karigarMaterialMovement.deleteMany({ where: { companyId: company.id } })
  await prisma.inventoryLedger.deleteMany({ where: { companyId: company.id } })
  await prisma.stockBalance.deleteMany({ where: { companyId: company.id } })
  await prisma.artisanWastageLimit.deleteMany({ where: { companyId: company.id } })
  await prisma.karigarAuditLog.deleteMany({ where: { companyId: company.id } })
  await prisma.karigar.deleteMany({ where: { companyId: company.id } })
  await prisma.employee.deleteMany({ where: { companyId: company.id } })
  await prisma.product.deleteMany({ where: { companyId: company.id } })
  await prisma.warehouse.deleteMany({ where: { companyId: company.id } })
  await prisma.branch.deleteMany({ where: { companyId: company.id } })
  await prisma.company.deleteMany({ where: { id: company.id } })
  await prisma.branch.deleteMany({ where: { companyId: otherCompany.id } })
  await prisma.company.deleteMany({ where: { id: otherCompany.id } })
})
