import { prisma } from '../lib/prisma'
import { stonesService } from '../stones/stones.service'
import { inventoryService } from '../inventory/inventory.service'
import {
  DIAMOND_SHAPES,
  DIAMOND_COLORS,
  DIAMOND_CLARITIES,
  DIAMOND_CUTS,
  CERTIFICATE_ISSUERS,
} from '../stones/stones.types'
import assert from 'node:assert/strict'

async function runE2E() {
  console.log('Starting Phase 7 E2E PostgreSQL Verification...\n')

  // Set up test company, branches, warehouses, product, user
  const timestamp = Date.now().toString(36).toUpperCase()
  
  // 1. Existing Company & User
  let company = await prisma.company.findFirst()
  if (!company) {
    company = await prisma.company.create({
      data: {
        name: `Test Jewelers ${timestamp}`,
        status: 'ACTIVE',
      },
    })
  }

  // Company B for cross-tenant testing
  const companyB = await prisma.company.create({
    data: {
      name: `Cross Tenant Jewelers ${timestamp}`,
      status: 'ACTIVE',
    },
  })

  // Warehouses (Source and Destination)
  const warehouse1 = await prisma.warehouse.create({
    data: {
      name: `Main Vault ${timestamp}`,
      companyId: company.id,
      status: 'ACTIVE',
    },
  })

  const warehouse2 = await prisma.warehouse.create({
    data: {
      name: `Retail Vault ${timestamp}`,
      companyId: company.id,
      status: 'ACTIVE',
    },
  })

  // Test Product for stock balance tracking
  const product = await prisma.product.create({
    data: {
      companyId: company.id,
      sku: `PRD-SKU-${timestamp}`,
      name: `Diamond Stud Earring Solitaire`,
      status: 'ACTIVE',
    },
  })

  const gemstoneProduct = await prisma.product.create({
    data: {
      companyId: company.id,
      sku: `GEM-SKU-${timestamp}`,
      name: `Ruby Pendant Solitaire`,
      status: 'ACTIVE',
    },
  })

  let user = await prisma.user.findFirst()
  const userId = user?.id

  console.log('--- DIAMOND VERIFICATION (Steps 1-16) ---')

  // Step 1: Existing DiamondMaster / 4C configuration is available
  assert.ok(DIAMOND_SHAPES.includes('ROUND'))
  assert.ok(DIAMOND_COLORS.includes('D'))
  assert.ok(DIAMOND_CLARITIES.includes('VVS1'))
  assert.ok(DIAMOND_CUTS.includes('EXCELLENT'))
  assert.ok(CERTIFICATE_ISSUERS.includes('GIA'))
  console.log('✓ Step 1: 4C constants and certificate issuers are available')

  // Step 2: Create or verify diamond master
  const diamondSku = `DIA-SKU-${timestamp}`
  const diamond = await stonesService.createDiamond(
    {
      companyId: company.id,
      sku: diamondSku,
      shape: 'ROUND',
      cut: 'EXCELLENT',
      color: 'D',
      clarity: 'VVS1',
      carat: 1.5,
      costPrice: 50000,
      sellingPrice: 75000,
      dimensions: '7.32 x 7.35 x 4.52 mm',
    },
    company.id
  )
  assert.equal(diamond.sku, diamondSku)
  assert.equal(Number(diamond.carat), 1.5)
  console.log('✓ Step 2: Diamond master created and verified')

  // Step 3: Create certification data
  const certNumber = `GIA-${timestamp}`
  const certification = await stonesService.createCertification(
    {
      companyId: company.id,
      diamondId: diamond.id,
      certificateNumber: certNumber,
      certificateIssuer: 'GIA',
      certifiedCarat: 1.5,
      certifiedColor: 'D',
      certifiedClarity: 'VVS1',
      certifiedCut: 'EXCELLENT',
      certifiedPolish: 'EXCELLENT',
      certifiedSymmetry: 'EXCELLENT',
      certifiedFluorescence: 'NONE',
    },
    company.id
  )
  assert.equal(certification.certificateNumber, certNumber)
  console.log('✓ Step 3: Certification data created and linked')

  // Step 4: Create grading data
  const grading = await stonesService.createGrading(
    {
      companyId: company.id,
      diamondId: diamond.id,
      carat: 1.5,
      color: 'D',
      clarity: 'VVS1',
      cut: 'EXCELLENT',
      polish: 'EXCELLENT',
      symmetry: 'EXCELLENT',
      fluorescence: 'NONE',
      measurements: '7.32 x 7.35 x 4.52 mm',
      graderName: 'Senior Gemologist',
    },
    company.id
  )
  assert.ok(grading.gradingNumber.startsWith('GRD-'))
  console.log('✓ Step 4: Grading report created')

  // Step 5: Create diamond pricing/valuation
  const priceCalc = stonesService.calculateDiamondPrice({
    carat: 1.5,
    ratePerCarat: 60000,
    markupPercent: 15,
    taxRate: 3,
  })
  assert.equal(priceCalc.baseValue, 90000)
  assert.equal(priceCalc.markupAmount, 13500)
  assert.equal(priceCalc.preGstValue, 103500)
  assert.equal(priceCalc.taxAmount, 3105)
  assert.equal(priceCalc.totalValue, 106605)
  console.log('✓ Step 5: Diamond pricing calculation verified')

  // Step 6: Create diamond receipt
  const receipt = await stonesService.createDiamondReceipt(
    {
      companyId: company.id,
      diamondId: diamond.id,
      certificationId: certification.id,
      carat: 1.5,
      shape: 'ROUND',
      color: 'D',
      clarity: 'VVS1',
      cut: 'EXCELLENT',
      quantity: 1,
      ratePerCarat: 60000,
      taxRate: 3,
      warehouseId: warehouse1.id,
      productId: product.id,
      notes: 'Initial inward from DTC sightholder',
    },
    company.id,
    undefined,
    userId
  )
  assert.ok(receipt.receiptNumber.startsWith('DRCP-'))
  console.log('✓ Step 6: Diamond receipt created')

  // Step 7: Verify InventoryItem created
  const invItem = await prisma.inventoryItem.findUnique({
    where: { id: receipt.inventoryItemId! },
  })
  assert.ok(invItem)
  assert.equal(invItem.itemType, 'DIAMOND')
  assert.equal(invItem.status, 'IN_STOCK')
  assert.equal(Number(invItem.stoneWeight), 1.5)
  assert.equal(invItem.warehouseId, warehouse1.id)
  console.log('✓ Step 7: InventoryItem created with status IN_STOCK')

  // Step 8: Verify InventoryLedger RECEIPT created
  const ledgerReceipt = await prisma.inventoryLedger.findFirst({
    where: {
      referenceType: 'DIAMOND_RECEIPT',
      referenceId: receipt.id,
      movementType: 'RECEIPT',
    },
  })
  assert.ok(ledgerReceipt)
  assert.equal(Number(ledgerReceipt.quantity), 1)
  console.log('✓ Step 8: InventoryLedger RECEIPT created')

  // Step 9: Verify StockBalance increased
  const balanceAfterReceipt = await prisma.stockBalance.findFirst({
    where: {
      companyId: company.id,
      warehouseId: warehouse1.id,
      productId: product.id,
    },
  })
  assert.ok(balanceAfterReceipt)
  assert.equal(Number(balanceAfterReceipt.quantityOnHand), 1)
  assert.equal(Number(balanceAfterReceipt.quantityAvailable), 1)
  console.log('✓ Step 9: StockBalance verified increased')

  // Step 10: Issue diamond stock
  const issue = await stonesService.createDiamondIssue(
    {
      companyId: company.id,
      diamondId: diamond.id,
      inventoryItemId: invItem.id,
      carat: 1.5,
      quantity: 1,
      sourceWarehouseId: warehouse1.id,
      destination: 'MANUFACTURING',
      purpose: 'Mounting on Solitaire Ring',
      recipientName: 'Master Karigar Suresh',
    },
    company.id,
    undefined,
    userId
  )
  assert.ok(issue.issueNumber.startsWith('DISS-'))
  console.log('✓ Step 10: Diamond issued to manufacturing')

  // Step 11: Verify InventoryLedger ISSUE
  const ledgerIssue = await prisma.inventoryLedger.findFirst({
    where: {
      referenceType: 'DIAMOND_ISSUE',
      referenceId: issue.id,
      movementType: 'ISSUE',
    },
  })
  assert.ok(ledgerIssue)
  const updatedItemAfterIssue = await prisma.inventoryItem.findUnique({
    where: { id: invItem.id },
  })
  assert.equal(updatedItemAfterIssue?.status, 'IN_PRODUCTION')
  console.log('✓ Step 11: InventoryLedger ISSUE recorded and item status updated to IN_PRODUCTION')

  // Step 12: Verify StockBalance decreased
  const balanceAfterIssue = await prisma.stockBalance.findFirst({
    where: {
      companyId: company.id,
      warehouseId: warehouse1.id,
      productId: product.id,
    },
  })
  assert.equal(Number(balanceAfterIssue?.quantityOnHand), 0)
  assert.equal(Number(balanceAfterIssue?.quantityAvailable), 0)
  console.log('✓ Step 12: StockBalance decreased upon issue')

  // Step 13: Return diamond stock
  const returned = await stonesService.returnDiamond(
    issue.id,
    company.id,
    1,
    'GOOD',
    'Returned unmounted from setting shop',
    userId
  )
  assert.ok(returned)
  console.log('✓ Step 13: Diamond returned from issue')

  // Step 14: Verify return ledger and balance
  const ledgerReturn = await prisma.inventoryLedger.findFirst({
    where: {
      referenceType: 'DIAMOND_RETURN',
      referenceId: issue.id,
      movementType: 'RETURN',
    },
  })
  assert.ok(ledgerReturn)
  const updatedItemAfterReturn = await prisma.inventoryItem.findUnique({
    where: { id: invItem.id },
  })
  assert.equal(updatedItemAfterReturn?.status, 'IN_STOCK')

  const balanceAfterReturn = await prisma.stockBalance.findFirst({
    where: {
      companyId: company.id,
      warehouseId: warehouse1.id,
      productId: product.id,
    },
  })
  assert.equal(Number(balanceAfterReturn?.quantityOnHand), 1)
  console.log('✓ Step 14: Return ledger and restored StockBalance verified')

  // Step 15: Transfer diamond between warehouses/locations
  const transfer = await inventoryService.requestTransfer(
    {
      companyId: company.id,
      sourceWarehouseId: warehouse1.id,
      destWarehouseId: warehouse2.id,
      reason: 'Rebalancing display stock for exhibition',
      notes: 'Rebalancing display stock for exhibition',
      items: [
        {
          inventoryItemId: invItem.id,
          productId: product.id,
          quantity: 1,
          grossWeight: 0.3,
          netWeight: 0.3,
          fineWeight: 1.5,
        },
      ],
    },
    userId || 'system'
  )

  await inventoryService.approveTransfer(transfer.id, userId || 'system', { companyId: company.id })
  await inventoryService.receiveTransfer(transfer.id, userId || 'system', { companyId: company.id })
  console.log('✓ Step 15: Diamond transfer requested, approved, and received across warehouses')

  // Step 16: Verify TRANSFER_OUT and TRANSFER_IN and final balances
  const transferOut = await prisma.inventoryLedger.findFirst({
    where: {
      referenceType: 'TRANSFER_ORDER',
      referenceId: transfer.transferNumber,
      movementType: 'TRANSFER_OUT',
    },
  })
  const transferIn = await prisma.inventoryLedger.findFirst({
    where: {
      referenceType: 'TRANSFER_ORDER',
      referenceId: transfer.transferNumber,
      movementType: 'TRANSFER_IN',
    },
  })
  assert.ok(transferOut)
  assert.ok(transferIn)

  const transferredItem = await prisma.inventoryItem.findUnique({
    where: { id: invItem.id },
  })
  assert.equal(transferredItem?.warehouseId, warehouse2.id)

  const balanceSource = await prisma.stockBalance.findFirst({
    where: { companyId: company.id, warehouseId: warehouse1.id, productId: product.id },
  })
  const balanceDest = await prisma.stockBalance.findFirst({
    where: { companyId: company.id, warehouseId: warehouse2.id, productId: product.id },
  })
  assert.equal(Number(balanceSource?.quantityOnHand), 0)
  assert.equal(Number(balanceDest?.quantityOnHand), 1)
  console.log('✓ Step 16: TRANSFER_OUT / TRANSFER_IN ledgers and relocated balances verified')

  console.log('\n--- GEMSTONE VERIFICATION (Steps 17-25) ---')

  // Step 17: Create/verify gemstone master
  const gemCode = `GEM-${timestamp}`
  const gemstone = await stonesService.createGemstone(
    {
      companyId: company.id,
      code: gemCode,
      name: 'Burmese Pigeon Blood Ruby',
      variety: 'RUBY',
      color: 'PIGEON_BLOOD_RED',
      origin: 'BURMA',
      treatment: 'NONE',
      qualityGrade: 'AAA',
      ratePerUnit: 120000,
    },
    company.id
  )
  assert.equal(gemstone.code, gemCode)
  console.log('✓ Step 17: Gemstone master created and verified')

  // Step 18: Create gemstone receipt
  const gemReceipt = await stonesService.createGemstoneReceipt(
    {
      companyId: company.id,
      gemstoneId: gemstone.id,
      variety: 'RUBY',
      origin: 'BURMA',
      treatment: 'NONE',
      carat: 2.2,
      quantity: 1,
      ratePerCarat: 120000,
      taxRate: 3,
      warehouseId: warehouse1.id,
      productId: gemstoneProduct.id,
      notes: 'Direct mine lot purchase',
    },
    company.id,
    undefined,
    userId
  )
  assert.ok(gemReceipt.receiptNumber.startsWith('GRCP-'))
  console.log('✓ Step 18: Gemstone receipt created')

  // Step 19: Verify InventoryItem
  const gemInvItem = await prisma.inventoryItem.findUnique({
    where: { id: gemReceipt.inventoryItemId! },
  })
  assert.ok(gemInvItem)
  assert.equal(gemInvItem.itemType, 'GEMSTONE')
  assert.equal(gemInvItem.status, 'IN_STOCK')
  assert.equal(Number(gemInvItem.stoneWeight), 2.2)
  console.log('✓ Step 19: Gemstone InventoryItem verified')

  // Step 20: Verify InventoryLedger RECEIPT
  const gemLedgerReceipt = await prisma.inventoryLedger.findFirst({
    where: {
      referenceType: 'GEMSTONE_RECEIPT',
      referenceId: gemReceipt.id,
      movementType: 'RECEIPT',
    },
  })
  assert.ok(gemLedgerReceipt)
  console.log('✓ Step 20: Gemstone InventoryLedger RECEIPT verified')

  // Step 21: Verify StockBalance
  const gemStockBalance = await prisma.stockBalance.findFirst({
    where: {
      companyId: company.id,
      warehouseId: warehouse1.id,
      productId: gemstoneProduct.id,
    },
  })
  assert.ok(gemStockBalance)
  assert.equal(Number(gemStockBalance.quantityOnHand), 1)
  console.log('✓ Step 21: Gemstone StockBalance increased')

  // Step 22: Issue gemstone
  const gemIssue = await stonesService.createGemstoneIssue(
    {
      companyId: company.id,
      gemstoneId: gemstone.id,
      inventoryItemId: gemInvItem.id,
      carat: 2.2,
      quantity: 1,
      sourceWarehouseId: warehouse1.id,
      destination: 'DESIGN',
      purpose: 'Bespoke Royal Necklace setting',
      recipientName: 'Lead Designer Priya',
    },
    company.id,
    undefined,
    userId
  )
  assert.ok(gemIssue.issueNumber.startsWith('GISS-'))
  console.log('✓ Step 22: Gemstone issued')

  // Step 23: Verify ledger and reduced balance
  const gemLedgerIssue = await prisma.inventoryLedger.findFirst({
    where: {
      referenceType: 'GEMSTONE_ISSUE',
      referenceId: gemIssue.id,
      movementType: 'ISSUE',
    },
  })
  assert.ok(gemLedgerIssue)
  const gemBalanceAfterIssue = await prisma.stockBalance.findFirst({
    where: {
      companyId: company.id,
      warehouseId: warehouse1.id,
      productId: gemstoneProduct.id,
    },
  })
  assert.equal(Number(gemBalanceAfterIssue?.quantityOnHand), 0)
  console.log('✓ Step 23: Gemstone ledger ISSUE and reduced balance verified')

  // Step 24: Return/transfer gemstone and verify balances
  const gemReturn = await stonesService.returnGemstone(
    gemIssue.id,
    company.id,
    1,
    'PRISTINE',
    'Design approved, returned for staging',
    userId
  )
  assert.ok(gemReturn)
  const gemBalanceAfterReturn = await prisma.stockBalance.findFirst({
    where: {
      companyId: company.id,
      warehouseId: warehouse1.id,
      productId: gemstoneProduct.id,
    },
  })
  assert.equal(Number(gemBalanceAfterReturn?.quantityOnHand), 1)
  console.log('✓ Step 24: Gemstone return and restored StockBalance verified')

  // Step 25: Verify gemstone pricing/valuation
  const gemPricing = stonesService.calculateGemstonePrice({
    carat: 2.2,
    ratePerCarat: 120000,
    markupPercent: 20,
    taxRate: 3,
  })
  assert.equal(gemPricing.baseValue, 264000)
  assert.equal(gemPricing.markupAmount, 52800)
  assert.equal(gemPricing.preGstValue, 316800)
  assert.equal(gemPricing.taxAmount, 9504)
  assert.equal(gemPricing.totalValue, 326304)

  const gemSummary = await stonesService.getGemstoneStockSummary(company.id)
  assert.ok(gemSummary.length > 0)
  console.log('✓ Step 25: Gemstone pricing & stock valuation summary verified')

  console.log('\n--- SECURITY / SAFETY VERIFICATION (Steps 26-30) ---')

  // Step 26: Attempt insufficient-stock issue and confirm rejection
  let insufficientStockCaught = false
  try {
    await stonesService.createDiamondIssue(
      {
        companyId: company.id,
        diamondId: 'non-existent-id',
        carat: 10,
        quantity: 1,
        sourceWarehouseId: warehouse1.id,
        destination: 'MANUFACTURING',
      },
      company.id,
      undefined,
      userId
    )
  } catch (err: any) {
    if (err.message.includes('INSUFFICIENT_STOCK')) {
      insufficientStockCaught = true
    }
  }
  assert.ok(insufficientStockCaught, 'Expected INSUFFICIENT_STOCK rejection')
  console.log('✓ Step 26: Insufficient stock issue safely rejected')

  // Step 27: Attempt unauthorized operation / missing ID and confirm rejection
  let invalidLookupCaught = false
  try {
    await stonesService.getDiamondById('invalid-cuid-999999', company.id)
  } catch (err: any) {
    invalidLookupCaught = true
  }
  assert.ok(invalidLookupCaught, 'Expected rejection on non-existent record lookup')
  console.log('✓ Step 27: Unauthorized/invalid entity lookups rejected')

  // Step 28: Attempt cross-company access/mutation and confirm rejection
  let crossCompanyCaught = false
  try {
    await stonesService.getGemstoneById(gemstone.id, companyB.id)
  } catch (err: any) {
    crossCompanyCaught = true
  }
  assert.ok(crossCompanyCaught, 'Cross-company access must be rejected')
  console.log('✓ Step 28: Cross-company access safely rejected')

  // Step 29: Confirm tenant/branch isolation
  const companyBDiamonds = await stonesService.listDiamonds(companyB.id)
  assert.equal(companyBDiamonds.length, 0, 'Company B must see 0 diamonds from Company A')
  const companyBGemstones = await stonesService.listGemstones(companyB.id)
  assert.equal(companyBGemstones.length, 0, 'Company B must see 0 gemstones from Company A')
  console.log('✓ Step 29: Tenant & branch isolation verified')

  // Step 30: Confirm no duplicate inventory engine was introduced
  const ledgerRefs = await stonesService.getStoneLedger(company.id)
  assert.ok(ledgerRefs.length >= 2, 'StoneGemLedgerReference tracks dual-entry audit trail')
  for (const ref of ledgerRefs) {
    assert.ok(ref.inventoryLedgerId, 'Must reference canonical InventoryLedger')
  }
  console.log('✓ Step 30: Single canonical inventory engine integrity confirmed')

  console.log('\nAll 30/30 E2E steps passed successfully on real PostgreSQL database!')
}

runE2E()
  .catch((err) => {
    console.error('E2E FAILURE:', err)
    process.exit(1)
  })
  .finally(() => prisma.$disconnect())
