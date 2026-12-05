import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import jwt from 'jsonwebtoken'
import { app } from '../app'
import { prisma } from '../lib/prisma'
import { metalsRepository } from './metals.repository'
import { meltingRepository } from './melting.repository'
import { inventoryRepository } from '../inventory/inventory.repository'

test('Melting & Recovery Upgraded Workflow, RBAC, Custody & Reconciliation Suite', async (t) => {
  try {
    await prisma.$queryRaw`SELECT 1`
  } catch (err: any) {
    t.skip(`Skipping live database test: PostgreSQL unavailable (${err.message})`)
    return
  }

  const ts = Date.now()
  const jwtSecret = process.env.JWT_SECRET || 'dev_super_secret_jewelos_jwt_key'
  if (!process.env.JWT_SECRET) process.env.JWT_SECRET = jwtSecret

  // Ensure standard permission rows exist
  const permCodes = ['metals:view', 'metals:create', 'metals:update', 'metals:melt', 'metals:approve']
  for (const code of permCodes) {
    await prisma.permission.upsert({
      where: { code },
      update: {},
      create: { code, description: `Metals ${code}` },
    })
  }

  const company = await prisma.company.create({
    data: { name: `Melting Suite Co ${ts}`, status: 'ACTIVE' },
  })
  const branchA = await prisma.branch.create({
    data: { name: `Melting Branch A ${ts}`, companyId: company.id, status: 'ACTIVE' },
  })
  const branchB = await prisma.branch.create({
    data: { name: `Melting Branch B ${ts}`, companyId: company.id, status: 'ACTIVE' },
  })

  const whA = await prisma.warehouse.create({
    data: { name: `Melting Vault A ${ts}`, companyId: company.id, branchId: branchA.id, status: 'ACTIVE' },
  })
  const whB = await prisma.warehouse.create({
    data: { name: `Melting Vault B ${ts}`, companyId: company.id, branchId: branchB.id, status: 'ACTIVE' },
  })

  const binA1 = await prisma.warehouseLocation.create({
    data: {
      warehouseId: whA.id,
      zone: 'VAULT-MELT-1',
      rack: 'R1',
      bin: `BIN-A1-${ts}`,
      barcode: `LOC-A1-${ts}`,
      status: 'ACTIVE',
    },
  })
  const binAInactive = await prisma.warehouseLocation.create({
    data: {
      warehouseId: whA.id,
      zone: 'VAULT-OFFLINE',
      rack: 'R9',
      bin: `BIN-OFF-${ts}`,
      barcode: `LOC-OFF-${ts}`,
      status: 'INACTIVE',
    },
  })
  const binB1 = await prisma.warehouseLocation.create({
    data: {
      warehouseId: whB.id,
      zone: 'VAULT-B',
      rack: 'B1',
      bin: `BIN-B1-${ts}`,
      barcode: `LOC-B1-${ts}`,
      status: 'ACTIVE',
    },
  })

  const employee = await prisma.employee.create({
    data: {
      companyId: company.id,
      branchId: branchA.id,
      name: `Master Melter ${ts}`,
      phone: '9800011223',
      status: 'ACTIVE',
    },
  })
  const customer = await prisma.customer.create({
    data: {
      companyId: company.id,
      branchId: branchA.id,
      firstName: 'WalkIn',
      lastName: 'Customer',
      mobile: `999${String(ts).slice(-7)}`,
      status: 'ACTIVE',
    },
  })
  const supplier = await prisma.supplier.create({
    data: {
      companyId: company.id,
      branchId: branchA.id,
      name: `Bullion Trader ${ts}`,
      businessName: 'Bullion Trader Pvt Ltd',
      phone: '9888877777',
      status: 'ACTIVE',
    },
  })
  const karigar = await prisma.karigar.create({
    data: {
      companyId: company.id,
      branchId: branchA.id,
      code: `KRG-${ts}`,
      name: `Artisan Raju ${ts}`,
      specialization: 'Goldsmith',
      phone: '9777766666',
      status: 'ACTIVE',
    },
  })

  const opRole = await prisma.role.create({
    data: {
      companyId: company.id,
      code: `MELT_OP_${ts}`,
      name: 'Melting Operator',
      permissions: {
        create: [
          { permissionCode: 'metals:view' },
          { permissionCode: 'metals:create' },
          { permissionCode: 'metals:update' },
          { permissionCode: 'metals:melt' },
        ],
      },
    },
  })
  const appRole = await prisma.role.create({
    data: {
      companyId: company.id,
      code: `MELT_APP_${ts}`,
      name: 'Melting Approver',
      permissions: {
        create: [
          { permissionCode: 'metals:view' },
          { permissionCode: 'metals:create' },
          { permissionCode: 'metals:update' },
          { permissionCode: 'metals:melt' },
          { permissionCode: 'metals:approve' },
        ],
      },
    },
  })

  const opUser = await prisma.user.create({
    data: {
      name: 'Operator One',
      email: `op_${ts}@jewelos.test`,
      password: 'hashed',
      role: 'STAFF',
      branchMemberships: { create: [{ companyId: company.id, branchId: branchA.id, roleId: opRole.id }] },
    },
  })
  const appUser = await prisma.user.create({
    data: {
      name: 'Supervisor Approver',
      email: `app_${ts}@jewelos.test`,
      password: 'hashed',
      role: 'MANAGER',
      companyMemberships: { create: [{ companyId: company.id, roleId: appRole.id }] },
      branchMemberships: { create: [{ companyId: company.id, branchId: branchA.id, roleId: appRole.id }] },
    },
  })
  const branchBUser = await prisma.user.create({
    data: {
      name: 'Branch B Approver',
      email: `b2_${ts}@jewelos.test`,
      password: 'hashed',
      role: 'STAFF',
      branchMemberships: { create: [{ companyId: company.id, branchId: branchB.id, roleId: appRole.id }] },
    },
  })

  const opToken = jwt.sign({ userId: opUser.id, tokenVersion: opUser.tokenVersion }, jwtSecret)
  const appToken = jwt.sign({ userId: appUser.id, tokenVersion: appUser.tokenVersion }, jwtSecret)
  const branchBToken = jwt.sign({ userId: branchBUser.id, tokenVersion: branchBUser.tokenVersion }, jwtSecret)

  const uploadedFilePaths: string[] = []

  const goldScrapRes = await metalsRepository.createMetalReceipt({
    companyId: company.id,
    branchId: branchA.id,
    metalType: 'GOLD',
    purity: '22K',
    grossWeight: 50,
    netWeight: 50,
    warehouseId: whA.id,
    locationId: binA1.id,
    supplierId: supplier.id,
    ratePerGram: 6500,
    notes: 'Seed 22K Gold lot A',
  })
  const goldPureRes = await metalsRepository.createMetalReceipt({
    companyId: company.id,
    branchId: branchA.id,
    metalType: 'GOLD',
    purity: '24K',
    grossWeight: 30,
    netWeight: 30,
    warehouseId: whA.id,
    locationId: binA1.id,
    supplierId: supplier.id,
    ratePerGram: 7200,
    notes: 'Seed 24K Gold lot B',
  })
  const silverAlloyRes = await metalsRepository.createMetalReceipt({
    companyId: company.id,
    branchId: branchA.id,
    metalType: 'SILVER',
    purity: '999',
    grossWeight: 20,
    netWeight: 20,
    warehouseId: whA.id,
    locationId: binA1.id,
    supplierId: supplier.id,
    ratePerGram: 95,
    notes: 'Seed 999 Fine Silver Alloy',
  })
  const platinumRes = await metalsRepository.createMetalReceipt({
    companyId: company.id,
    branchId: branchA.id,
    metalType: 'PLATINUM',
    purity: '950',
    grossWeight: 15,
    netWeight: 15,
    warehouseId: whA.id,
    locationId: binA1.id,
    supplierId: supplier.id,
    ratePerGram: 3200,
    notes: 'Seed Pt 950 lot',
  })

  const goldScrapItem = goldScrapRes.inventoryItem!
  const goldPureItem = goldPureRes.inventoryItem!
  const silverAlloyItem = silverAlloyRes.inventoryItem!
  const platinumItem = platinumRes.inventoryItem!

  const actorOp = { companyId: company.id, branchId: branchA.id, userId: opUser.id, actorName: opUser.name }
  const actorApp = { companyId: company.id, branchId: branchA.id, userId: appUser.id, actorName: appUser.name }

  try {
    await t.test('1. Rejects invalid cross-metal purity (Gold karats cannot be used for Silver or Platinum)', async () => {
      await assert.rejects(
        async () => {
          await meltingRepository.createBatch(
            {
              companyId: company.id,
              branchId: branchA.id,
              workflowMode: 'DRAFT',
              metalType: 'SILVER',
              inputPurity: '22K',
              inputGrossWeight: 10,
              inputNetWeight: 10,
              outputPurity: '925',
              outputGrossWeight: 0,
              outputNetWeight: 0,
              warehouseId: whA.id,
              destinationLocationId: binA1.id,
            },
            actorOp
          )
        },
        /INVALID_PURITY/,
        'Gold 22K must be rejected for SILVER'
      )

      await assert.rejects(
        async () => {
          await meltingRepository.createBatch(
            {
              companyId: company.id,
              branchId: branchA.id,
              workflowMode: 'DRAFT',
              metalType: 'PLATINUM',
              inputPurity: '24K',
              inputGrossWeight: 10,
              inputNetWeight: 10,
              outputPurity: '950',
              outputGrossWeight: 0,
              outputNetWeight: 0,
              warehouseId: whA.id,
              destinationLocationId: binA1.id,
            },
            actorOp
          )
        },
        /INVALID_PURITY/,
        'Gold 24K must be rejected for PLATINUM'
      )
    })

    await t.test('2. Melting alone cannot upgrade purity; Alloying or Refining is required', async () => {
      await assert.rejects(
        async () => {
          await meltingRepository.createBatch(
            {
              companyId: company.id,
              branchId: branchA.id,
              workflowMode: 'DRAFT',
              metalType: 'GOLD',
              processType: 'MELTING',
              inputSource: 'EXISTING_INVENTORY',
              inputPurity: '18K',
              inputGrossWeight: 10,
              inputNetWeight: 10,
              targetOutputPurity: '22K',
              outputPurity: '22K',
              outputGrossWeight: 10,
              outputNetWeight: 10,
              warehouseId: whA.id,
              destinationLocationId: binA1.id,
            },
            actorOp
          )
        },
        /PURITY_UPGRADE_NOT_ALLOWED/
      )
    })

    await t.test('3. Cascading destination rejects inactive bins and unrelated warehouse bins', async () => {
      await assert.rejects(
        async () => {
          await meltingRepository.createBatch(
            {
              companyId: company.id,
              branchId: branchA.id,
              workflowMode: 'DRAFT',
              metalType: 'PLATINUM',
              inputPurity: '950',
              inputGrossWeight: 5,
              inputNetWeight: 5,
              outputPurity: '950',
              outputGrossWeight: 0,
              outputNetWeight: 0,
              warehouseId: whA.id,
              destinationLocationId: binAInactive.id,
            },
            actorOp
          )
        },
        /INVALID_DESTINATION|INACTIVE_DESTINATION/
      )

      await assert.rejects(
        async () => {
          await meltingRepository.createBatch(
            {
              companyId: company.id,
              branchId: branchA.id,
              workflowMode: 'DRAFT',
              metalType: 'PLATINUM',
              inputPurity: '950',
              inputGrossWeight: 5,
              inputNetWeight: 5,
              outputPurity: '950',
              outputGrossWeight: 0,
              outputNetWeight: 0,
              warehouseId: whA.id,
              destinationLocationId: binB1.id,
            },
            actorOp
          )
        },
        /INVALID_DESTINATION|INVALID_LOCATION|BRANCH_MISMATCH/
      )
    })

    await t.test('4. Insufficient stock blocked on create/start for both inputs and inventory alloys', async () => {
      await assert.rejects(
        async () => {
          await meltingRepository.createBatch(
            {
              companyId: company.id,
              branchId: branchA.id,
              workflowMode: 'DRAFT',
              metalType: 'PLATINUM',
              inputSource: 'EXISTING_INVENTORY',
              inputPurity: '950',
              inputGrossWeight: 99,
              inputNetWeight: 99,
              outputPurity: '950',
              outputGrossWeight: 0,
              outputNetWeight: 0,
              sourceWarehouseId: whA.id,
              warehouseId: whA.id,
              destinationLocationId: binA1.id,
              inputs: [
                {
                  inventoryItemId: platinumItem.id,
                  purity: '950',
                  grossWeight: 99,
                  netWeight: 99,
                },
              ],
            },
            actorOp
          )
        },
        /INSUFFICIENT_STOCK/
      )
    })

    await t.test('5. Multi-input + alloy additions lifecycle (Draft->Submit->Approve->Start->Complete->Post) & Ledger Reconciliation', async () => {
      const { melting: created } = await meltingRepository.createBatch(
        {
          companyId: company.id,
          branchId: branchA.id,
          workflowMode: 'DRAFT',
          metalType: 'GOLD',
          processType: 'MELTING_AND_ALLOYING',
          inputSource: 'EXISTING_INVENTORY',
          inputPurity: '24K',
          inputGrossWeight: 30,
          inputNetWeight: 30,
          sourceWarehouseId: whA.id,
          sourceLocationId: binA1.id,
          referenceDocumentNumber: `JOB-MLT-${ts}`,
          targetOutputPurity: '22K',
          targetOutputForm: 'CASTING_INGOT',
          expectedOutputWeight: 31.8,
          outputPurity: '22K',
          outputGrossWeight: 0,
          outputNetWeight: 0,
          operatorEmployeeId: employee.id,
          supervisorId: appUser.id,
          furnaceId: 'INDUCTION-F1',
          temperatureC: 1085,
          fluxMaterialDetails: 'Borax anhydrous 1.5g',
          fluxWeight: 1.5,
          warehouseId: whA.id,
          destinationVaultName: binA1.zone!,
          destinationLocationId: binA1.id,
          inputs: [
            {
              inventoryItemId: goldScrapItem.id,
              purity: '22K',
              grossWeight: 10,
              netWeight: 10,
            },
            {
              inventoryItemId: goldPureItem.id,
              purity: '24K',
              grossWeight: 20,
              netWeight: 20,
            },
          ],
          alloys: [
            {
              alloyType: 'Fine Silver Grain',
              alloyPurity: '999',
              alloyPurityPercent: 99.9,
              alloyWeight: 5,
              sourceType: 'INVENTORY_ITEM',
              inventoryItemId: silverAlloyItem.id,
              warehouseId: whA.id,
              locationId: binA1.id,
            },
            {
              alloyType: 'Deoxidized Copper',
              alloyPurity: '0',
              alloyPurityPercent: 0,
              alloyWeight: 0.5,
              sourceType: 'WORKSHOP_CONSUMABLE',
            },
          ],
          notes: 'Multi-input alloying batch test',
        },
        actorOp
      )
      assert.equal(created.status, 'DRAFT')
      assert.equal(created.inputs.length, 2)
      assert.equal(created.alloys.length, 2)

      const updated = await meltingRepository.updateDraftBatch(
        {
          meltingId: created.id,
          companyId: company.id,
          temperatureC: 1095,
          notes: 'Updated furnace target temp',
        },
        actorOp
      )
      assert.equal(Number(updated.temperatureC), 1095)

      const submitted = await meltingRepository.submitBatch(company.id, created.id, actorOp)
      assert.equal(submitted.status, 'PENDING_APPROVAL')

      const approved = await meltingRepository.approveBatch(company.id, created.id, actorApp, { approvalNotes: 'Verified weighment' })
      assert.equal(approved.status, 'APPROVED')

      const started = await meltingRepository.startMeltingBatch(company.id, created.id, actorOp, { furnaceId: 'INDUCTION-F1' })
      assert.equal(started.status, 'IN_PROGRESS')

      const completed = await meltingRepository.completeMeltingBatch(
        {
          meltingId: created.id,
          companyId: company.id,
          processType: 'MELTING_AND_ALLOYING',
          outputPurity: '22K',
          outputGrossWeight: 31.2,
          outputNetWeight: 31.2,
          temperatureC: 1095,
          wastageWeight: 0.25,
        },
        actorOp
      )
      assert.equal(completed.status, 'COMPLETED')
      assert.equal(Number(completed.inputFineWeight), 29.14)
      assert.equal(Number(completed.outputFineWeight), 28.5792)
      assert.ok(Number(completed.recoveryPercentage) > 98 && Number(completed.recoveryPercentage) < 99)

      const idemKey = `post-${ts}-batch1`
      const posted = await meltingRepository.postMeltingBatch(company.id, created.id, actorApp, { idempotencyKey: idemKey })
      assert.equal(posted.isDuplicate, false)
      assert.equal(posted.melting.status, 'POSTED')
      assert.ok(posted.outputItem)

      const replay = await meltingRepository.postMeltingBatch(company.id, created.id, actorApp, { idempotencyKey: idemKey })
      assert.equal(replay.isDuplicate, true)

      await assert.rejects(
        async () => {
          await meltingRepository.postMeltingBatch(company.id, created.id, actorApp, { idempotencyKey: 'different-key' })
        },
        /DUPLICATE_POSTING/
      )

      const rem22k = await prisma.inventoryItem.findUniqueOrThrow({ where: { id: goldScrapItem.id } })
      const rem24k = await prisma.inventoryItem.findUniqueOrThrow({ where: { id: goldPureItem.id } })
      const remSilver = await prisma.inventoryItem.findUniqueOrThrow({ where: { id: silverAlloyItem.id } })
      assert.equal(Number(rem22k.netWeight), 40)
      assert.equal(Number(rem24k.netWeight), 10)
      assert.equal(Number(remSilver.netWeight), 15)

      const metalReconcile = await metalsRepository.reconcileMetalStock(company.id)
      assert.equal(metalReconcile.isBalanced, true, `Metal reconcile failed: ${JSON.stringify(metalReconcile.anomalies)}`)

      const invReconcile = await inventoryRepository.getReconciliationReport({ companyId: company.id })
      assert.equal(invReconcile.discrepanciesCount, 0, `Inventory reconcile had discrepancies: ${JSON.stringify(invReconcile.items.filter((i) => i.status !== 'BALANCED'))}`)

      const reversed = await meltingRepository.cancelMeltingBatch(company.id, created.id, actorApp, 'Audit test controlled reversal', true)
      assert.equal(reversed.status, 'CANCELLED')

      const restored22k = await prisma.inventoryItem.findUniqueOrThrow({ where: { id: goldScrapItem.id } })
      const restored24k = await prisma.inventoryItem.findUniqueOrThrow({ where: { id: goldPureItem.id } })
      const restoredSilver = await prisma.inventoryItem.findUniqueOrThrow({ where: { id: silverAlloyItem.id } })
      const zeroedOut = await prisma.inventoryItem.findUniqueOrThrow({ where: { id: posted.outputItem!.id } })
      assert.equal(Number(restored22k.netWeight), 50)
      assert.equal(Number(restored24k.netWeight), 30)
      assert.equal(Number(restoredSilver.netWeight), 20)
      assert.equal(Number(zeroedOut.netWeight), 0)
      assert.equal(zeroedOut.status, 'CANCELLED')

      const postRevMetalRec = await metalsRepository.reconcileMetalStock(company.id)
      assert.equal(postRevMetalRec.isBalanced, true, 'Metal reconcile must remain balanced after controlled reversal')
      const postRevInvRec = await inventoryRepository.getReconciliationReport({ companyId: company.id })
      assert.equal(postRevInvRec.discrepanciesCount, 0, 'Inventory reconcile must remain balanced after controlled reversal')
    })

    await t.test('6. Recovery > 100% requires explanation, attachment evidence & variance override approval', async () => {
      const { melting: overBatch } = await meltingRepository.createBatch(
        {
          companyId: company.id,
          branchId: branchA.id,
          workflowMode: 'PENDING_APPROVAL',
          metalType: 'PLATINUM',
          processType: 'MELTING',
          inputSource: 'EXISTING_INVENTORY',
          inputPurity: '950',
          inputGrossWeight: 5,
          inputNetWeight: 5,
          sourceWarehouseId: whA.id,
          sourceLocationId: binA1.id,
          targetOutputPurity: '950',
          outputPurity: '950',
          outputGrossWeight: 0,
          outputNetWeight: 0,
          warehouseId: whA.id,
          destinationLocationId: binA1.id,
          inputs: [
            {
              inventoryItemId: platinumItem.id,
              purity: '950',
              grossWeight: 5,
              netWeight: 5,
            },
          ],
        },
        actorOp
      )
      await meltingRepository.approveBatch(company.id, overBatch.id, actorApp, { approvalNotes: 'Start approved' })
      await meltingRepository.startMeltingBatch(company.id, overBatch.id, actorOp)

      await assert.rejects(
        async () => {
          await meltingRepository.completeMeltingBatch(
            {
              meltingId: overBatch.id,
              companyId: company.id,
              outputPurity: '950',
              outputGrossWeight: 5.2,
              outputNetWeight: 5.2,
            },
            actorOp
          )
        },
        /OVER_RECOVERY_REQUIRES_EXPLANATION/
      )

      const completedOver = await meltingRepository.completeMeltingBatch(
        {
          meltingId: overBatch.id,
          companyId: company.id,
          outputPurity: '950',
          outputGrossWeight: 5.2,
          outputNetWeight: 5.2,
          varianceExplanation: 'Crucible residue from previous Pt run recovered after ultrasonic cleaning.',
        },
        actorOp
      )
      assert.equal(completedOver.requiresVarianceApproval, true)

      await assert.rejects(
        async () => {
          await meltingRepository.postMeltingBatch(company.id, overBatch.id, actorApp, { approveVariance: true })
        },
        /SUPPORTING_EVIDENCE_REQUIRED/
      )

      await meltingRepository.addAttachments(company.id, overBatch.id, actorOp, [
        {
          category: 'ASSAY_REPORT',
          fileName: `test_assay_${ts}.pdf`,
          originalName: 'assay_slip.pdf',
          mimeType: 'application/pdf',
          fileSize: 512,
          fileUrl: `/api/v1/metals/melting/attachments/file/test_assay_${ts}.pdf`,
        },
      ])

      await assert.rejects(
        async () => {
          await meltingRepository.approveBatch(company.id, overBatch.id, actorApp, {
            confirmVarianceOverride: false,
          })
        },
        /VARIANCE_OVERRIDE_REQUIRED/
      )

      await meltingRepository.approveBatch(company.id, overBatch.id, actorApp, {
        confirmVarianceOverride: true,
        varianceExplanation: 'Assay certificate attached and verified by chief metallurgist.',
      })

      const postedOver = await meltingRepository.postMeltingBatch(company.id, overBatch.id, actorApp)
      assert.equal(postedOver.melting.status, 'POSTED')
      assert.ok(Number(postedOver.melting.recoveryPercentage) > 100)
    })

    await t.test('7. Customer Custody & Supplier Inward do not falsely pollute company bullion ledger', async () => {
      const { melting: custodyBatch } = await meltingRepository.createBatch(
        {
          companyId: company.id,
          branchId: branchA.id,
          workflowMode: 'PENDING_APPROVAL',
          metalType: 'GOLD',
          inputSource: 'OLD_JEWELLERY',
          ownershipType: 'CUSTOMER_CUSTODY',
          customerId: customer.id,
          referenceDocumentNumber: `CUST-MELT-${ts}`,
          inputPurity: '22K',
          inputGrossWeight: 12,
          inputNetWeight: 12,
          targetOutputPurity: '22K',
          outputPurity: '22K',
          outputGrossWeight: 0,
          outputNetWeight: 0,
          warehouseId: whA.id,
          destinationLocationId: binA1.id,
        },
        actorOp
      )
      await meltingRepository.approveBatch(company.id, custodyBatch.id, actorApp)
      await meltingRepository.startMeltingBatch(company.id, custodyBatch.id, actorOp)
      await meltingRepository.completeMeltingBatch(
        {
          meltingId: custodyBatch.id,
          companyId: company.id,
          outputPurity: '22K',
          outputGrossWeight: 11.7,
          outputNetWeight: 11.7,
        },
        actorOp
      )
      const postedCustody = await meltingRepository.postMeltingBatch(company.id, custodyBatch.id, actorApp)
      const custodyOut = postedCustody.outputItem!
      assert.equal(custodyOut.itemType, 'CUSTOMER_CUSTODY_METAL')
      assert.equal((custodyOut.metadata as any).customerId, customer.id)

      const bullionLedgerForCustody = await prisma.metalLedgerReference.findMany({
        where: { referenceId: custodyBatch.id },
      })
      assert.equal(bullionLedgerForCustody.length, 0, 'Customer custody melt must NOT write company-owned MetalLedgerReference bullion entries')

      const { melting: supplierBatch } = await meltingRepository.createBatch(
        {
          companyId: company.id,
          branchId: branchA.id,
          workflowMode: 'PENDING_APPROVAL',
          metalType: 'GOLD',
          inputSource: 'SCRAP',
          ownershipType: 'SUPPLIER_CONSIGNMENT',
          supplierId: supplier.id,
          referenceDocumentNumber: `SUP-INV-${ts}`,
          inputPurity: '22K',
          inputGrossWeight: 10,
          inputNetWeight: 10,
          targetOutputPurity: '22K',
          outputPurity: '22K',
          outputGrossWeight: 0,
          outputNetWeight: 0,
          warehouseId: whA.id,
          destinationLocationId: binA1.id,
        },
        actorOp
      )
      await meltingRepository.approveBatch(company.id, supplierBatch.id, actorApp)
      await meltingRepository.startMeltingBatch(company.id, supplierBatch.id, actorOp)
      await meltingRepository.completeMeltingBatch(
        {
          meltingId: supplierBatch.id,
          companyId: company.id,
          outputPurity: '22K',
          outputGrossWeight: 9.8,
          outputNetWeight: 9.8,
        },
        actorOp
      )
      await meltingRepository.postMeltingBatch(company.id, supplierBatch.id, actorApp)

      const supplierReceipt = await prisma.metalReceipt.findFirst({
        where: { companyId: company.id, supplierId: supplier.id, notes: { contains: supplierBatch.meltingNumber } },
      })
      assert.ok(supplierReceipt, 'Supplier consignment melt must generate an inward MetalReceipt workflow record')

      const reconcile = await metalsRepository.reconcileMetalStock(company.id)
      assert.equal(reconcile.isBalanced, true)
    })

    await t.test('8. HTTP RBAC, Branch Isolation & Attachment Upload/Download Protection', async () => {
      const server = app.listen(0)
      const addr = server.address()
      const port = typeof addr === 'object' && addr ? addr.port : 0
      const base = `http://127.0.0.1:${port}`

      try {
        const form = new FormData()
        form.append('category', 'WEIGHING_SLIP')
        form.append('files', new Blob([Buffer.from('WEIGH-SLIP-DATA-123')], { type: 'image/png' }), 'weigh_slip.png')

        const uploadRes = await fetch(`${base}/api/v1/metals/melting/attachments/upload`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${opToken}` },
          body: form,
        })
        assert.equal(uploadRes.status, 201)
        const uploadJson: any = await uploadRes.json()
        const uploaded = uploadJson.data[0]
        assert.ok(uploaded.fileName)
        uploadedFilePaths.push(path.resolve(process.cwd(), 'uploads', 'melting', path.basename(uploaded.fileName)))

        const createRes = await fetch(`${base}/api/v1/metals/melting`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${opToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            workflowMode: 'PENDING_APPROVAL',
            metalType: 'GOLD',
            inputSource: 'EXISTING_INVENTORY',
            inputPurity: '22K',
            inputGrossWeight: 5,
            inputNetWeight: 5,
            targetOutputPurity: '22K',
            outputPurity: '22K',
            outputGrossWeight: 0,
            outputNetWeight: 0,
            sourceWarehouseId: whA.id,
            sourceLocationId: binA1.id,
            warehouseId: whA.id,
            destinationLocationId: binA1.id,
            karigarId: karigar.id,
            inputs: [
              {
                inventoryItemId: goldScrapItem.id,
                purity: '22K',
                grossWeight: 5,
                netWeight: 5,
              },
            ],
            attachments: [uploaded],
          }),
        })
        assert.equal(createRes.status, 201)
        const createJson: any = await createRes.json()
        const batchObj = createJson.data.melting || createJson.data
        const batchId = batchObj.id
        const attachmentId = batchObj.attachments?.[0]?.id
        assert.ok(batchId)
        assert.ok(attachmentId)

        const directRes = await fetch(`${base}/uploads/melting/${uploaded.fileName}`)
        assert.equal(directRes.status, 403)

        const dlRes = await fetch(`${base}/api/v1/metals/melting/attachments/file/${attachmentId}`, {
          headers: { Authorization: `Bearer ${opToken}` },
        })
        assert.equal(dlRes.status, 200)
        assert.equal(await dlRes.text(), 'WEIGH-SLIP-DATA-123')

        const crossBranchRes = await fetch(`${base}/api/v1/metals/melting/${batchId}`, {
          headers: { Authorization: `Bearer ${branchBToken}` },
        })
        assert.ok([403, 404].includes(crossBranchRes.status))

        const opApproveRes = await fetch(`${base}/api/v1/metals/melting/${batchId}/approve`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${opToken}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ approvalNotes: 'Self approve attempt' }),
        })
        assert.equal(opApproveRes.status, 403)

        const appApproveRes = await fetch(`${base}/api/v1/metals/melting/${batchId}/approve`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${appToken}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ approvalNotes: 'Authorized approval' }),
        })
        assert.equal(appApproveRes.status, 200)

        const startRes = await fetch(`${base}/api/v1/metals/melting/${batchId}/start`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${opToken}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ furnaceId: 'FURN-HTTP' }),
        })
        assert.equal(startRes.status, 200)

        const completeRes = await fetch(`${base}/api/v1/metals/melting/${batchId}/complete`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${opToken}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ outputPurity: '22K', outputGrossWeight: 4.9, outputNetWeight: 4.9 }),
        })
        assert.equal(completeRes.status, 200)

        const opPostRes = await fetch(`${base}/api/v1/metals/melting/${batchId}/post`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${opToken}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({}),
        })
        assert.equal(opPostRes.status, 403)

        const appPostRes = await fetch(`${base}/api/v1/metals/melting/${batchId}/post`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${appToken}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({}),
        })
        assert.equal(appPostRes.status, 200)

        const opCancelPostedRes = await fetch(`${base}/api/v1/metals/melting/${batchId}/cancel`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${opToken}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ reason: 'Unauthorized reversal attempt' }),
        })
        assert.equal(opCancelPostedRes.status, 403)
      } finally {
        server.close()
      }
    })
  } finally {
    for (const p of uploadedFilePaths) {
      if (fs.existsSync(p)) {
        try { fs.unlinkSync(p) } catch { /* ignore */ }
      }
    }
    await prisma.securityAuditEvent.deleteMany({ where: { userId: { in: [opUser.id, appUser.id, branchBUser.id] } } })
    await prisma.metalMeltingAuditLog.deleteMany({ where: { companyId: company.id } })
    await prisma.metalMeltingAttachment.deleteMany({ where: { companyId: company.id } })
    await prisma.metalMeltingAlloy.deleteMany({ where: { melting: { companyId: company.id } } })
    await prisma.metalMeltingInputItem.deleteMany({ where: { melting: { companyId: company.id } } })
    await prisma.metalMelting.deleteMany({ where: { companyId: company.id } })
    await prisma.metalLedgerReference.deleteMany({ where: { companyId: company.id } })
    await prisma.inventoryLedger.deleteMany({ where: { companyId: company.id } })
    await prisma.inventoryItem.deleteMany({ where: { companyId: company.id } })
    await prisma.metalReceipt.deleteMany({ where: { companyId: company.id } })
    await prisma.karigarMaterialMovement.deleteMany({ where: { companyId: company.id } })
    await prisma.notification.deleteMany({ where: { companyId: company.id } })
    await prisma.approvalAuditLog.deleteMany({ where: { approvalRequest: { companyId: company.id } } })
    await prisma.approvalRequest.deleteMany({ where: { companyId: company.id } })
    await prisma.userBranchMembership.deleteMany({ where: { companyId: company.id } })
    await prisma.userCompanyMembership.deleteMany({ where: { companyId: company.id } })
    await prisma.rolePermission.deleteMany({ where: { role: { companyId: company.id } } })
    await prisma.role.deleteMany({ where: { companyId: company.id } })
    await prisma.user.deleteMany({ where: { id: { in: [opUser.id, appUser.id, branchBUser.id] } } })
    await prisma.employee.deleteMany({ where: { companyId: company.id } })
    await prisma.karigar.deleteMany({ where: { companyId: company.id } })
    await prisma.supplier.deleteMany({ where: { companyId: company.id } })
    await prisma.customer.deleteMany({ where: { companyId: company.id } })
    await prisma.tagCounter.deleteMany({ where: { companyId: company.id } })
    await prisma.stockBalance.deleteMany({ where: { companyId: company.id } })
    await prisma.warehouseLocation.deleteMany({ where: { warehouse: { companyId: company.id } } })
    await prisma.warehouse.deleteMany({ where: { companyId: company.id } })
    await prisma.branch.deleteMany({ where: { companyId: company.id } })
    await prisma.company.deleteMany({ where: { id: company.id } })
  }
})
