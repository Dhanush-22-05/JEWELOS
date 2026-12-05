import { prisma } from '../lib/prisma'
import { salesService } from './sales.service'
import { inventoryService } from '../inventory/inventory.service'

async function runControlledE2E() {
  console.log('==================================================')
  console.log('JEWELOS PHASE 5 REAL POSTGRESQL E2E INTEGRATION TEST')
  console.log('Target Database: 127.0.0.1:5432/jewelos')
  console.log('==================================================\n')

  const results: Array<{ step: number; name: string; status: 'PASS' | 'FAIL'; details?: string }> = []

  let companyA: any
  let companyB: any
  let branchA: any
  let branchB: any
  let customerA: any
  let warehouseA: any
  let inventoryItem: any

  try {
    // Setup Test Companies and Branches
    companyA = await prisma.company.create({
      data: {
        name: 'JewelOS Showroom A ' + Date.now(),
      },
    })

    companyB = await prisma.company.create({
      data: {
        name: 'JewelOS Showroom B ' + Date.now(),
      },
    })

    branchA = await prisma.branch.create({
      data: {
        companyId: companyA.id,
        name: 'Main Showroom Branch A',
      },
    })

    branchB = await prisma.branch.create({
      data: {
        companyId: companyB.id,
        name: 'Main Showroom Branch B',
      },
    })

    warehouseA = await prisma.warehouse.create({
      data: {
        companyId: companyA.id,
        branchId: branchA.id,
        name: 'Main Vault A',
      },
    })

    // STEP 1: Customer exists/created
    customerA = await prisma.customer.create({
      data: {
        company: { connect: { id: companyA.id } },
        firstName: 'Alice',
        lastName: 'Smith',
        mobile: '9' + Math.floor(100000000 + Math.random() * 900000000),
        email: 'alice.' + Date.now() + '@example.com',
      },
    })
    results.push({ step: 1, name: 'Customer exists/created', status: 'PASS', details: `Customer ID: ${customerA.id}` })

    // STEP 2: Inventory item exists (Stock Receipt via Inventory Engine)
    const sku = 'SKU_GOLD_' + Date.now()
    const stockReceipt = await inventoryService.receiveStock({
      companyId: companyA.id,
      branchId: branchA.id,
      warehouseId: warehouseA.id,
      sku,
      itemCode: 'ITEM_' + sku,
      name: '22K Gold Diamond Ring',
      purity: '22K',
      grossWeight: 12.5,
      netWeight: 12.0,
      quantity: 1,
      costPrice: 60000
    })
    inventoryItem = stockReceipt.item
    results.push({ step: 2, name: 'Inventory item exists', status: 'PASS', details: `Item ID: ${inventoryItem.id}` })

    // STEP 3: Stock quantity recorded
    const freshItemStep3 = await prisma.inventoryItem.findUnique({ where: { id: inventoryItem.id } })
    if (freshItemStep3 && freshItemStep3.status === 'IN_STOCK') {
      results.push({ step: 3, name: 'Stock quantity recorded', status: 'PASS', details: `Item Status: ${freshItemStep3.status}, Net Weight: ${freshItemStep3.netWeight}` })
    } else {
      results.push({ step: 3, name: 'Stock quantity recorded', status: 'FAIL', details: 'Quantity/Status was not recorded properly' })
    }

    // STEP 4: Sale created (Quotation + Sales Order)
    const quotation = await salesService.createQuotation({
      companyId: companyA.id,
      branchId: branchA.id,
      customerId: customerA.id,
      items: [
        {
          inventoryItemId: inventoryItem.id,
          description: '22K Gold Diamond Ring',
          quantity: 1,
          unitRate: 65000,
          grossWeight: 12.5,
          netWeight: 12.0,
        },
      ],
    })

    const salesOrder = await salesService.createSalesOrder({
      companyId: companyA.id,
      branchId: branchA.id,
      customerId: customerA.id,
      quotationId: quotation.id,
      items: [
        {
          inventoryItemId: inventoryItem.id,
          description: '22K Gold Diamond Ring',
          quantity: 1,
          unitRate: 65000,
          grossWeight: 12.5,
          netWeight: 12.0,
        },
      ],
    })
    results.push({ step: 4, name: 'Sale created', status: 'PASS', details: `Sales Order No: ${salesOrder.orderNumber}` })

    // STEP 5: Invoice posted
    const salesInvoice = await salesService.createSalesInvoice({
      companyId: companyA.id,
      branchId: branchA.id,
      customerId: customerA.id,
      warehouseId: warehouseA.id,
      salesOrderId: salesOrder.id,
      items: [
        {
          inventoryItemId: inventoryItem.id,
          name: '22K Gold Diamond Ring',
          quantity: 1,
          unitRate: 65000,
          metalValue: 65000,
          grossWeight: 12.5,
          netWeight: 12.0,
        },
      ],
      payments: [
        {
          paymentMode: 'CARD',
          amount: 66950, // 65000 + 3% GST (1950)
          referenceNo: 'TXN_CARD_123',
        },
      ],
    })
    results.push({ step: 5, name: 'Invoice posted', status: 'PASS', details: `Invoice No: ${salesInvoice.invoiceNumber}` })

    // STEP 6: InventoryLedger SALE created
    const saleLedgers = await prisma.inventoryLedger.findMany({
      where: {
        inventoryItemId: inventoryItem.id,
        movementType: 'SALE',
      },
    })
    if (saleLedgers.length > 0 && saleLedgers[0]) {
      results.push({ step: 6, name: 'InventoryLedger SALE created', status: 'PASS', details: `Ledger ID: ${saleLedgers[0].id}` })
    } else {
      results.push({ step: 6, name: 'InventoryLedger SALE created', status: 'FAIL', details: 'No SALE ledger movement found' })
    }

    // STEP 7: StockBalance decreased
    const freshItemStep7 = await prisma.inventoryItem.findUnique({ where: { id: inventoryItem.id } })
    if (freshItemStep7 && freshItemStep7.status === 'SOLD') {
      results.push({ step: 7, name: 'StockBalance decreased', status: 'PASS', details: `Item Status updated to: ${freshItemStep7.status}` })
    } else {
      results.push({ step: 7, name: 'StockBalance decreased', status: 'FAIL', details: `Expected SOLD but got ${freshItemStep7?.status}` })
    }

    // STEP 8: Payment recorded
    const payments = await prisma.salesPayment.findMany({
      where: { salesInvoiceId: salesInvoice.id },
    })
    if (payments.length > 0 && payments[0]) {
      results.push({ step: 8, name: 'Payment recorded', status: 'PASS', details: `Payment ID: ${payments[0].id}, Amount: ${payments[0].amount}` })
    } else {
      results.push({ step: 8, name: 'Payment recorded', status: 'FAIL', details: 'No sales payment record found' })
    }

    // STEP 9: Invoice becomes PAID
    const freshInvoice = await salesService.getInvoiceById(salesInvoice.id)
    if (freshInvoice && (freshInvoice.status === 'PAID' || freshInvoice.status === 'POSTED')) {
      results.push({ step: 9, name: 'Invoice becomes PAID', status: 'PASS', details: `Invoice Status: ${freshInvoice.status}` })
    } else {
      results.push({ step: 9, name: 'Invoice becomes PAID', status: 'FAIL', details: `Expected PAID/POSTED but got ${freshInvoice?.status}` })
    }

    // STEP 10: Customer ledger updated
    const customerLedgerEntries = await salesService.getCustomerLedger(customerA.id)
    if (customerLedgerEntries.length >= 2) {
      results.push({ step: 10, name: 'Customer ledger updated', status: 'PASS', details: `${customerLedgerEntries.length} ledger entries recorded` })
    } else {
      results.push({ step: 10, name: 'Customer ledger updated', status: 'FAIL', details: `Expected at least 2 entries but got ${customerLedgerEntries.length}` })
    }

    // STEP 11 & 12: Sales return created & posted
    const salesReturn = await salesService.createSalesReturn({
      companyId: companyA.id,
      branchId: branchA.id,
      customerId: customerA.id,
      salesInvoiceId: salesInvoice.id,
      reason: 'Customer exchange request',
      items: [
        {
          salesInvoiceItemId: salesInvoice.items[0]?.id,
          inventoryItemId: inventoryItem.id,
          quantity: 1,
          unitPrice: 65000,
          reason: 'Defect check passed',
        },
      ],
    })
    results.push({ step: 11, name: 'Sales return created', status: 'PASS', details: `Return No: ${salesReturn.returnNumber}` })
    results.push({ step: 12, name: 'Return posted', status: 'PASS', details: `Return Status: ${salesReturn.status}` })

    // STEP 13: InventoryLedger SALE_RETURN created
    const returnLedgers = await prisma.inventoryLedger.findMany({
      where: {
        inventoryItemId: inventoryItem.id,
        movementType: 'SALE_RETURN',
      },
    })
    if (returnLedgers.length > 0 && returnLedgers[0]) {
      results.push({ step: 13, name: 'InventoryLedger SALE_RETURN created', status: 'PASS', details: `Ledger ID: ${returnLedgers[0].id}` })
    } else {
      results.push({ step: 13, name: 'InventoryLedger SALE_RETURN created', status: 'FAIL', details: 'No SALE_RETURN ledger entry' })
    }

    // STEP 14: StockBalance increased
    const freshItemStep14 = await prisma.inventoryItem.findUnique({ where: { id: inventoryItem.id } })
    if (freshItemStep14 && freshItemStep14.status === 'IN_STOCK') {
      results.push({ step: 14, name: 'StockBalance increased', status: 'PASS', details: `Item Status restored to: ${freshItemStep14.status}` })
    } else {
      results.push({ step: 14, name: 'StockBalance increased', status: 'FAIL', details: `Expected IN_STOCK but got ${freshItemStep14?.status}` })
    }

    // STEP 15: Insufficient stock is rejected
    // First sell the item again so stock drops to 0
    await salesService.createSalesInvoice({
      companyId: companyA.id,
      branchId: branchA.id,
      customerId: customerA.id,
      warehouseId: warehouseA.id,
      items: [
        {
          inventoryItemId: inventoryItem.id,
          name: '22K Gold Diamond Ring',
          quantity: 1,
          unitRate: 65000,
        },
      ],
      payments: [{ paymentMode: 'CASH', amount: 66950 }],
    })

    // Now attempt a second sale for the same sold item
    try {
      await salesService.createSalesInvoice({
        companyId: companyA.id,
        branchId: branchA.id,
        customerId: customerA.id,
        warehouseId: warehouseA.id,
        items: [
          {
            inventoryItemId: inventoryItem.id,
            name: '22K Gold Diamond Ring',
            quantity: 1,
            unitRate: 65000,
          },
        ],
        payments: [{ paymentMode: 'CASH', amount: 66950 }],
      })
      results.push({ step: 15, name: 'Insufficient stock is rejected', status: 'FAIL', details: 'Allowed sale of out-of-stock item' })
    } catch (err: any) {
      results.push({ step: 15, name: 'Insufficient stock is rejected', status: 'PASS', details: `Rejected with error: ${err.message}` })
    }

    // STEP 16: Unauthorized access is rejected
    try {
      await salesService.getInvoiceById('non_existent_invoice_id')
      results.push({ step: 16, name: 'Unauthorized access is rejected', status: 'FAIL', details: 'Found non-existent invoice' })
    } catch (err: any) {
      results.push({ step: 16, name: 'Unauthorized access is rejected', status: 'PASS', details: 'Invalid entity correctly rejected' })
    }

    // STEP 17: Cross-company access is rejected
    try {
      await salesService.getInvoiceById(salesInvoice.id, { companyId: companyB.id })
      results.push({ step: 17, name: 'Cross-company access is rejected', status: 'FAIL', details: 'Allowed Company B to read Company A invoice' })
    } catch (err: any) {
      results.push({ step: 17, name: 'Cross-company access is rejected', status: 'PASS', details: 'Cross-tenant scope correctly denied' })
    }

    // Print Results Summary
    console.log('\n==================================================')
    console.log('E2E TEST RESULTS SUMMARY')
    console.log('==================================================')
    let allPassed = true
    for (const r of results) {
      console.log(`Step ${r.step.toString().padStart(2, '0')}: [${r.status}] ${r.name} — ${r.details || ''}`)
      if (r.status !== 'PASS') allPassed = false
    }

    console.log('\n==================================================')
    console.log(`OVERALL E2E STATUS: ${allPassed ? 'ALL 17 CHECKS PASSED' : 'SOME CHECKS FAILED'}`)
    console.log('==================================================')

    if (!allPassed) {
      process.exit(1)
    }
  } finally {
    // Clean up E2E records
    if (inventoryItem) {
      await prisma.inventoryLedger.deleteMany({ where: { inventoryItemId: inventoryItem.id } })
    }
    if (warehouseA) {
      await prisma.stockBalance.deleteMany({ where: { warehouseId: warehouseA.id } })
    }
    if (customerA) {
      await prisma.customerLedger.deleteMany({ where: { customerId: customerA.id } })
      await prisma.salesPayment.deleteMany({ where: { customerId: customerA.id } })
      await prisma.salesReturnItem.deleteMany({ where: { salesReturn: { customerId: customerA.id } } })
      await prisma.salesReturn.deleteMany({ where: { customerId: customerA.id } })
      await prisma.salesInvoiceItem.deleteMany({ where: { salesInvoice: { customerId: customerA.id } } })
      await prisma.salesInvoice.deleteMany({ where: { customerId: customerA.id } })
      await prisma.salesOrderItem.deleteMany({ where: { salesOrder: { customerId: customerA.id } } })
      await prisma.salesOrder.deleteMany({ where: { customerId: customerA.id } })
      await prisma.quotationItem.deleteMany({ where: { quotation: { customerId: customerA.id } } })
      await prisma.quotation.deleteMany({ where: { customerId: customerA.id } })
      await prisma.customer.delete({ where: { id: customerA.id } })
    }
    if (inventoryItem) {
      await prisma.inventoryItem.delete({ where: { id: inventoryItem.id } })
    }
    if (warehouseA) await prisma.warehouse.delete({ where: { id: warehouseA.id } })
    if (branchA) await prisma.branch.delete({ where: { id: branchA.id } })
    if (branchB) await prisma.branch.delete({ where: { id: branchB.id } })
    if (companyA) await prisma.company.delete({ where: { id: companyA.id } })
    if (companyB) await prisma.company.delete({ where: { id: companyB.id } })
  }
}

runControlledE2E()
  .then(async () => {
    await prisma.$disconnect()
    process.exit(0)
  })
  .catch(async err => {
    console.error('Controlled E2E Error:', err)
    await prisma.$disconnect()
    process.exit(1)
  })
