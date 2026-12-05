import assert from 'node:assert/strict'
import { test } from 'node:test'
import { randomUUID } from 'crypto'
import { prisma } from '../lib/prisma'
import { LogisticsService } from './logistics.service'
import { InventoryRepository } from '../inventory/inventory.repository'
import { InventoryService } from '../inventory/inventory.service'
import { LogisticsController } from './logistics.controller'
import {
  createDeliveryNoteSchema,
  createTransitDispatchSchema,
  createCargoConsignmentSchema,
} from './logistics.validator'

test('Logistics - Transit Dispatch validation', () => {
  assert.throws(() => {
    createTransitDispatchSchema.parse({
      securitySealNo: 'SEAL-1234',
      transportMode: 'ARMORED_VAN',
      custodianName: 'Mahesh Patil',
      dispatchedAt: new Date().toISOString(),
    })
  }, /Stock Transfer selection is required/)

  assert.throws(() => {
    createTransitDispatchSchema.parse({
      stockTransferId: 'transfer-1',
      securitySealNo: 'SEAL-1234',
      transportMode: 'ARMORED_VAN',
      custodianName: 'Mahesh Patil',
      dispatchedAt: 'not-a-date',
    })
  }, /Dispatch date and time must be valid/)

  const valid = createTransitDispatchSchema.parse({
    stockTransferId: 'stock-transfer-1',
    securitySealNo: 'SEAL-99881',
    transportMode: 'ARMORED_VAN',
    custodianName: 'Mahesh Patil',
    dispatchedAt: new Date().toISOString(),
  })
  assert.equal(valid.stockTransferId, 'stock-transfer-1')
})

test('Logistics - Cargo Consignment validation', () => {
  assert.throws(() => {
    createCargoConsignmentSchema.parse({
      carrierName: 'Sequel Logistics',
      awbTrackingNumber: 'SQ-9988-1122',
      origin: 'Mumbai',
      destination: 'Delhi',
      cargoType: 'HIGH_JEWELLERY',
      declaredValue: 1000000,
      insuredValue: 1500000,
      insurancePolicyRef: 'POL-123',
      securityBagSeal: 'BAG-123',
      recipientName: 'Harish Chawla',
    })
  }, /Insured value cannot exceed declared value/)

  const valid = createCargoConsignmentSchema.parse({
    carrierName: 'Sequel Logistics',
    awbTrackingNumber: 'SQ-9988-1122',
    origin: 'Mumbai',
    destination: 'Delhi',
    cargoType: 'HIGH_JEWELLERY',
    declaredValue: 2000000,
    insuredValue: 2000000,
    insurancePolicyRef: 'NEW-INDIA-CARGO-2026',
    securityBagSeal: 'BAG-SEAL-8899',
    recipientName: 'Harish Chawla',
  })
  assert.equal(valid.declaredValue, 2000000)
  assert.equal(valid.carrierName, 'Sequel Logistics')
})

test('Logistics - Delivery Note schema validation', () => {
  assert.throws(() => {
    createDeliveryNoteSchema.parse({
      customerId: '',
    })
  }, /Customer ID is required/)

  assert.throws(() => {
    createDeliveryNoteSchema.parse({
      customerId: 'cust-1',
      items: [{ name: 'Gold Ring', quantity: 0 }],
    })
  }, /Item delivery quantity must be greater than zero/)

  const parsed = createDeliveryNoteSchema.parse({
    customerId: 'cust-1',
    salesOrderId: 'so-1',
    salesInvoiceId: 'inv-1',
    deliveryMethod: 'COURIER',
    courierName: 'Sequel Logistics',
    trackingNumber: 'SQ-112233',
    items: [{ name: '22K Bridal Necklace', quantity: 1, grossWeight: 42.5, unitPrice: 320000 }],
  })
  assert.equal(parsed.deliveryMethod, 'COURIER')
  assert.equal(parsed.items?.length, 1)
})

test('LogisticsService - Ready-Made Jewellery Delivery Note (partial delivery, duplicate & excess prevention, unrelated checks)', async () => {
  const service = new LogisticsService()
  const tag = randomUUID().slice(0, 8).toUpperCase()

  // Seed isolated company, branches, warehouse, customers, product, order, invoices
  const company = await prisma.company.create({
    data: { name: `Logistics Test Co ${tag}` },
  })
  const otherCompany = await prisma.company.create({
    data: { name: `Other Tenant Co ${tag}` },
  })

  try {
    const branchA = await prisma.branch.create({
      data: { companyId: company.id, name: `Branch A ${tag}` },
    })
    const branchB = await prisma.branch.create({
      data: { companyId: company.id, name: `Branch B ${tag}` },
    })
    const warehouse = await prisma.warehouse.create({
      data: { companyId: company.id, branchId: branchA.id, name: `Vault ${tag}` },
    })
    const customer1 = await prisma.customer.create({
      data: { companyId: company.id, branchId: branchA.id, firstName: 'Aarav', lastName: 'Sharma', mobile: `98000${tag.slice(0, 5)}` },
    })
    const customer2 = await prisma.customer.create({
      data: { companyId: company.id, branchId: branchA.id, firstName: 'Meera', lastName: 'Nair', mobile: `98111${tag.slice(0, 5)}` },
    })
    const product = await prisma.product.create({
      data: { companyId: company.id, name: `22K Temple Bangle ${tag}`, sku: `SKU-RM-${tag}` },
    })
    const invItem = await prisma.inventoryItem.create({
      data: {
        companyId: company.id,
        branchId: branchA.id,
        warehouseId: warehouse.id,
        productId: product.id,
        sku: `INV-SKU-${tag}`,
        barcode: `BC-RM-${tag}`,
        itemCode: `IC-${tag}`,
        name: product.name,
        purity: '22K',
        quantity: 5,
        grossWeight: 32.5,
        netWeight: 32.0,
        fineWeight: 29.3,
        sellingPrice: 240000,
      },
    })

    const order = await prisma.salesOrder.create({
      data: {
        companyId: company.id,
        branchId: branchA.id,
        customerId: customer1.id,
        orderNumber: `SO-RM-${tag}`,
        status: 'CONFIRMED',
        totalAmount: 720000,
        items: {
          create: [
            {
              productId: product.id,
              inventoryItemId: invItem.id,
              sku: invItem.sku,
              description: '22K Temple Gold Bangle Set',
              purity: '22K',
              quantity: 3,
              grossWeight: 32.5,
              netWeight: 32.0,
              fineWeight: 29.3,
              unitRate: 240000,
              totalAmount: 720000,
            },
          ],
        },
      },
      include: { items: true },
    })
    const orderItem = order.items[0]!

    const linkedInvoice = await prisma.salesInvoice.create({
      data: {
        companyId: company.id,
        branchId: branchA.id,
        customerId: customer1.id,
        salesOrderId: order.id,
        invoiceNumber: `INV-RM-${tag}`,
        status: 'PAID',
        grandTotal: 720000,
        paidAmount: 720000,
        balanceAmount: 0,
      },
    })

    const unrelatedInvoice = await prisma.salesInvoice.create({
      data: {
        companyId: company.id,
        branchId: branchA.id,
        customerId: customer2.id,
        invoiceNumber: `INV-UNREL-${tag}`,
        status: 'PAID',
        grandTotal: 150000,
        paidAmount: 150000,
        balanceAmount: 0,
      },
    })

    // 1. Eligible Orders query returns the order with 3 deliverable units
    const eligible = await service.getEligibleOrders({ companyId: company.id, branchId: branchA.id })
    assert.equal(eligible.length, 1)
    assert.equal(eligible[0]!.orderNumber, order.orderNumber)
    assert.equal(eligible[0]!.totalDeliverableQuantity, 3)
    assert.equal(eligible[0]!.salesInvoices.length, 1)
    assert.equal(eligible[0]!.salesInvoices[0]!.paymentStatus, 'PAID')
    assert.equal(eligible[0]!.items[0]!.barcode, `BC-RM-${tag}`)

    // 2. Reject unrelated invoice (belongs to customer2)
    await assert.rejects(
      () =>
        service.createDeliveryNote({
          companyId: company.id,
          branchId: branchA.id,
          customerId: customer1.id,
          salesOrderId: order.id,
          salesInvoiceId: unrelatedInvoice.id,
          items: [{ salesOrderItemId: orderItem.id, name: orderItem.description, quantity: 1 }],
        }),
      /does not belong to the selected customer/
    )

    // 3. Reject unrelated customer for order
    await assert.rejects(
      () =>
        service.createDeliveryNote({
          companyId: company.id,
          branchId: branchA.id,
          customerId: customer2.id,
          salesOrderId: order.id,
          items: [{ salesOrderItemId: orderItem.id, name: orderItem.description, quantity: 1 }],
        }),
      /does not belong to the selected customer/
    )

    // 4. Reject cross-branch creation
    await assert.rejects(
      () =>
        service.createDeliveryNote({
          companyId: company.id,
          branchId: branchB.id,
          customerId: customer1.id,
          salesOrderId: order.id,
          items: [{ salesOrderItemId: orderItem.id, name: orderItem.description, quantity: 1 }],
        }),
      /another branch/
    )

    // 5. Reject excess quantity (4 > 3)
    await assert.rejects(
      () =>
        service.createDeliveryNote({
          companyId: company.id,
          branchId: branchA.id,
          customerId: customer1.id,
          salesOrderId: order.id,
          salesInvoiceId: linkedInvoice.id,
          items: [{ salesOrderItemId: orderItem.id, name: orderItem.description, quantity: 4 }],
        }),
      /exceeds eligible remaining quantity/
    )

    // 6. Partial Delivery #1: deliver 2 of 3 units
    const dn1 = await service.createDeliveryNote({
      companyId: company.id,
      branchId: branchA.id,
      customerId: customer1.id,
      salesOrderId: order.id,
      salesInvoiceId: linkedInvoice.id,
      status: 'READY_FOR_DISPATCH',
      deliveryMethod: 'SHOWROOM_PICKUP',
      deliveredBy: 'Vikram Joshi',
      receivedByCustomerName: 'Aarav Sharma',
      receivedByPhone: customer1.mobile,
      recipientRelationship: 'SELF',
      recipientIdProofType: 'AADHAAR',
      recipientIdProofNumber: 'XXXX-XXXX-8842',
      packagingType: 'VELVET_BOX',
      securitySealNo: `SEAL-A-${tag}`,
      sealVerified: true,
      warrantyCardNumber: `WC-${tag}`,
      generateGatePass: true,
      items: [
        {
          salesOrderItemId: orderItem.id,
          productId: product.id,
          inventoryItemId: invItem.id,
          sku: invItem.sku,
          name: orderItem.description,
          quantity: 2,
          orderedQuantity: 3,
          grossWeight: 65.0,
          netWeight: 64.0,
          fineWeight: 58.6,
          unitPrice: 240000,
          totalValue: 480000,
        },
      ],
    })

    assert.ok(dn1.deliveryNumber.startsWith('DN-'))
    assert.equal(dn1.items?.length, 1)
    assert.equal(dn1.items?.[0]?.quantity, 2)
    assert.equal(dn1.gatePasses?.length, 1)
    assert.equal(dn1.statusHistory?.length, 1)
    assert.equal(dn1.recipientVerifications?.length, 1)

    // Verify order status became PARTIALLY_FULFILLED and eligible remaining is 1
    const eligibleAfterPartial = await service.getEligibleOrders({ companyId: company.id, branchId: branchA.id })
    assert.equal(eligibleAfterPartial[0]!.status, 'PARTIALLY_FULFILLED')
    assert.equal(eligibleAfterPartial[0]!.items[0]!.previouslyDeliveredQuantity, 2)
    assert.equal(eligibleAfterPartial[0]!.items[0]!.availableToDeliver, 1)

    // 7. Reject cross-company access to dn1
    await assert.rejects(
      () => service.getDeliveryNoteById(dn1.id, { companyId: otherCompany.id }),
      /not authorized/
    )

    // 8. Partial Delivery #2: deliver remaining 1 unit and mark DELIVERED
    const dn2 = await service.createDeliveryNote({
      companyId: company.id,
      branchId: branchA.id,
      customerId: customer1.id,
      salesOrderId: order.id,
      salesInvoiceId: linkedInvoice.id,
      status: 'READY_FOR_DISPATCH',
      deliveredBy: 'Vikram Joshi',
      receivedByCustomerName: 'Aarav Sharma',
      items: [
        {
          salesOrderItemId: orderItem.id,
          name: orderItem.description,
          quantity: 1,
          grossWeight: 32.5,
          netWeight: 32.0,
          fineWeight: 29.3,
          unitPrice: 240000,
          totalValue: 240000,
        },
      ],
    })
    assert.notEqual(dn1.deliveryNumber, dn2.deliveryNumber)

    // Transition dn2 to DELIVERED
    const deliveredDn2 = await service.updateDeliveryNoteStatus(
      dn2.id,
      { status: 'DELIVERED', notes: 'Customer signed handover confirmation.' },
      { companyId: company.id, branchId: branchA.id }
    )
    assert.equal(deliveredDn2.status, 'DELIVERED')
    assert.equal(deliveredDn2.statusHistory?.length, 2)
    assert.equal(deliveredDn2.gatePasses?.[0]?.status, 'DISPATCHED')

    // 9. Prevent Duplicate Delivery now that all 3 units are delivered
    await assert.rejects(
      () =>
        service.createDeliveryNote({
          companyId: company.id,
          branchId: branchA.id,
          customerId: customer1.id,
          salesOrderId: order.id,
          salesInvoiceId: linkedInvoice.id,
          items: [{ salesOrderItemId: orderItem.id, name: orderItem.description, quantity: 1 }],
        }),
      /already been fully delivered/
    )

    // 10. Summary reflects live PostgreSQL counts
    const summary = await service.getSummary({ companyId: company.id, branchId: branchA.id })
    assert.equal(summary.deliveryNotes.total, 2)
    assert.equal(summary.deliveryNotes.delivered, 1)
    assert.equal(summary.deliveryNotes.readyForDispatch, 1)
  } finally {
    await prisma.deliveryNote.deleteMany({ where: { companyId: company.id } })
    await prisma.gatePass.deleteMany({ where: { companyId: company.id } })
    await prisma.salesInvoice.deleteMany({ where: { companyId: company.id } })
    await prisma.salesOrder.deleteMany({ where: { companyId: company.id } })
    await prisma.inventoryItem.deleteMany({ where: { companyId: company.id } })
    await prisma.product.deleteMany({ where: { companyId: company.id } })
    await prisma.customer.deleteMany({ where: { companyId: company.id } })
    await prisma.warehouse.deleteMany({ where: { companyId: company.id } })
    await prisma.branch.deleteMany({ where: { companyId: company.id } })
    await prisma.company.deleteMany({ where: { id: { in: [company.id, otherCompany.id] } } })
  }
})

test('LogisticsService - Custom Manufactured Jewellery (QC restriction, Draft -> Dispatch -> Handover -> Cancel reversal)', async () => {
  const service = new LogisticsService()
  const tag = randomUUID().slice(0, 8).toUpperCase()

  const company = await prisma.company.create({
    data: { name: `Custom Mfg Logistics Co ${tag}` },
  })

  try {
    const branch = await prisma.branch.create({
      data: { companyId: company.id, name: `Flagship ${tag}` },
    })
    const warehouse = await prisma.warehouse.create({
      data: { companyId: company.id, branchId: branch.id, name: `Mfg Vault ${tag}` },
    })
    const customer = await prisma.customer.create({
      data: { companyId: company.id, branchId: branch.id, firstName: 'Neha', lastName: 'Kapoor', mobile: `98222${tag.slice(0, 5)}` },
    })
    const product = await prisma.product.create({
      data: { companyId: company.id, name: `Custom Solitaire Necklace ${tag}`, sku: `SKU-CM-${tag}` },
    })
    const karigar = await prisma.karigar.create({
      data: {
        companyId: company.id,
        branchId: branch.id,
        code: `KAR-${tag}`,
        name: 'Master Artisan Ramesh',
        artisanType: 'CONTRACT_WORKER',
        phone: `97000${tag.slice(0, 5)}`,
        specialization: 'Diamond Setting',
      },
    })
    const bom = await prisma.billOfMaterial.create({
      data: {
        companyId: company.id,
        bomNumber: `BOM-${tag}`,
        name: `BOM Custom Necklace ${tag}`,
        productId: product.id,
      },
    })

    const order = await prisma.salesOrder.create({
      data: {
        companyId: company.id,
        branchId: branch.id,
        customerId: customer.id,
        orderNumber: `SO-CM-${tag}`,
        status: 'CONFIRMED',
        totalAmount: 950000,
        items: {
          create: [
            {
              productId: product.id,
              sku: product.sku,
              description: 'Bespoke 18K Solitaire Bridal Necklace',
              purity: '18K',
              quantity: 2,
              grossWeight: 28.4,
              netWeight: 26.2,
              fineWeight: 19.65,
              unitRate: 475000,
              totalAmount: 950000,
            },
          ],
        },
      },
      include: { items: true },
    })
    const orderItem = order.items[0]!

    const mo = await prisma.manufacturingOrder.create({
      data: {
        companyId: company.id,
        branchId: branch.id,
        orderNumber: `MO-${tag}`,
        orderType: 'CUSTOMER_ORDER',
        customerId: customer.id,
        salesOrderId: order.id,
        salesOrderItemId: orderItem.id,
        bomId: bom.id,
        productId: product.id,
        quantity: 2,
        status: 'IN_PROGRESS',
      },
    })

    const jc = await prisma.jobCard.create({
      data: {
        companyId: company.id,
        branchId: branch.id,
        jobCardNumber: `JC-${tag}`,
        manufacturingOrderId: mo.id,
        salesOrderId: order.id,
        productId: product.id,
        karigarId: karigar.id,
        operation: 'SETTING',
        status: 'IN_PROGRESS',
      },
    })

    // 1. Unfinished custom item (0 production outputs) MUST be blocked from delivery!
    const eligibleBeforeOutput = await service.getEligibleOrders({ companyId: company.id, branchId: branch.id })
    assert.equal(eligibleBeforeOutput[0]!.items[0]!.isCustomManufacturing, true)
    assert.equal(eligibleBeforeOutput[0]!.items[0]!.availableToDeliver, 0)
    assert.match(eligibleBeforeOutput[0]!.items[0]!.deliveryBlockReason || '', /unfinished/i)

    await assert.rejects(
      () =>
        service.createDeliveryNote({
          companyId: company.id,
          branchId: branch.id,
          customerId: customer.id,
          salesOrderId: order.id,
          items: [{ salesOrderItemId: orderItem.id, name: orderItem.description, quantity: 1 }],
        }),
      /unfinished or QC-unapproved/
    )

    // 2. QC-REJECTED production output MUST ALSO be blocked from delivery!
    const rejectedOutput = await prisma.manufacturingProductionOutput.create({
      data: {
        companyId: company.id,
        branchId: branch.id,
        outputNumber: `MOUT-REJ-${tag}`,
        manufacturingOrderId: mo.id,
        jobCardId: jc.id,
        productId: product.id,
        warehouseId: warehouse.id,
        quantity: 1,
        grossWeight: 28.4,
        netWeight: 26.2,
        fineWeight: 19.65,
        qcStatus: 'REJECTED',
      },
    })

    await assert.rejects(
      () =>
        service.createDeliveryNote({
          companyId: company.id,
          branchId: branch.id,
          customerId: customer.id,
          salesOrderId: order.id,
          items: [
            {
              salesOrderItemId: orderItem.id,
              productionOutputId: rejectedOutput.id,
              name: orderItem.description,
              quantity: 1,
            },
          ],
        }),
      /QC-rejected/
    )

    // 3. Record 1 QC-APPROVED production output -> now 1 of 2 units is deliverable!
    const approvedOutput = await prisma.manufacturingProductionOutput.create({
      data: {
        companyId: company.id,
        branchId: branch.id,
        outputNumber: `MOUT-APR-${tag}`,
        manufacturingOrderId: mo.id,
        jobCardId: jc.id,
        productId: product.id,
        warehouseId: warehouse.id,
        quantity: 1,
        grossWeight: 28.5,
        netWeight: 26.3,
        fineWeight: 19.72,
        qcStatus: 'APPROVED',
        barcode: `HUID-${tag}`,
        certificateNumber: `GIA-${tag}`,
      },
    })

    const eligibleAfterQc = await service.getEligibleOrders({ companyId: company.id, branchId: branch.id })
    const traceItem = eligibleAfterQc[0]!.items[0]!
    assert.equal(traceItem.qcApprovedQuantity, 1)
    assert.equal(traceItem.availableToDeliver, 1)
    assert.equal(traceItem.manufacturingTrace?.productionOrderNumber, mo.orderNumber)
    assert.equal(traceItem.manufacturingTrace?.bomNumber, bom.bomNumber)
    assert.equal(traceItem.manufacturingTrace?.jobCardNumber, jc.jobCardNumber)
    assert.equal(traceItem.manufacturingTrace?.karigarName, karigar.name)
    assert.equal(traceItem.manufacturingTrace?.productionOutputNumber, approvedOutput.outputNumber)
    assert.equal(traceItem.manufacturingTrace?.qcStatus, 'APPROVED')

    // Trying to deliver 2 when only 1 is QC-approved MUST fail!
    await assert.rejects(
      () =>
        service.createDeliveryNote({
          companyId: company.id,
          branchId: branch.id,
          customerId: customer.id,
          salesOrderId: order.id,
          items: [{ salesOrderItemId: orderItem.id, name: orderItem.description, quantity: 2 }],
        }),
      /exceeds eligible remaining quantity \(1\)/
    )

    // 4. Create as DRAFT first -> should NOT consume fulfillment or issue Gate Pass yet
    const draftDn = await service.createDeliveryNote({
      companyId: company.id,
      branchId: branch.id,
      customerId: customer.id,
      salesOrderId: order.id,
      status: 'DRAFT',
      deliveryMethod: 'COURIER',
      courierName: 'Sequel Armored',
      trackingNumber: `AWB-${tag}`,
      isInsured: true,
      insuredValue: 475000,
      insurancePolicyRef: `POL-${tag}`,
      certificateDetails: `GIA-${tag}`,
      items: [
        {
          salesOrderItemId: orderItem.id,
          productionOrderId: mo.id,
          jobCardId: jc.id,
          productionOutputId: approvedOutput.id,
          productId: product.id,
          sku: product.sku,
          name: orderItem.description,
          quantity: 1,
          orderedQuantity: 2,
          producedQuantity: 2,
          qcApprovedQuantity: 1,
          grossWeight: 28.5,
          netWeight: 26.3,
          fineWeight: 19.72,
          unitPrice: 475000,
          totalValue: 475000,
        },
      ],
    })
    assert.equal(draftDn.status, 'DRAFT')
    assert.equal(draftDn.gatePasses?.length, 0)

    const oiWhileDraft = await prisma.salesOrderItem.findUniqueOrThrow({ where: { id: orderItem.id } })
    assert.equal(Number(oiWhileDraft.fulfilledQuantity), 0)

    // 5. Promote DRAFT -> READY_FOR_DISPATCH -> consumes fulfillment & issues Gate Pass
    const readyDn = await service.updateDeliveryNoteStatus(
      draftDn.id,
      { status: 'READY_FOR_DISPATCH', notes: 'Sealed & ready for courier pickup' },
      { companyId: company.id, branchId: branch.id }
    )
    assert.equal(readyDn.status, 'READY_FOR_DISPATCH')
    assert.equal(readyDn.gatePasses?.length, 1)

    const oiAfterReady = await prisma.salesOrderItem.findUniqueOrThrow({ where: { id: orderItem.id } })
    assert.equal(Number(oiAfterReady.fulfilledQuantity), 1)

    // 6. Cancel delivery note -> safely reverses fulfillment & cancels Gate Pass
    const cancelledDn = await service.updateDeliveryNoteStatus(
      readyDn.id,
      { status: 'CANCELLED', notes: 'Customer requested showroom pickup instead' },
      { companyId: company.id, branchId: branch.id }
    )
    assert.equal(cancelledDn.status, 'CANCELLED')
    assert.equal(cancelledDn.gatePasses?.[0]?.status, 'CANCELLED')

    const oiAfterCancel = await prisma.salesOrderItem.findUniqueOrThrow({ where: { id: orderItem.id } })
    assert.equal(Number(oiAfterCancel.fulfilledQuantity), 0)
  } finally {
    await prisma.deliveryNote.deleteMany({ where: { companyId: company.id } })
    await prisma.gatePass.deleteMany({ where: { companyId: company.id } })
    await prisma.manufacturingProductionOutput.deleteMany({ where: { companyId: company.id } })
    await prisma.jobCard.deleteMany({ where: { companyId: company.id } })
    await prisma.manufacturingOrder.deleteMany({ where: { companyId: company.id } })
    await prisma.billOfMaterial.deleteMany({ where: { companyId: company.id } })
    await prisma.karigar.deleteMany({ where: { companyId: company.id } })
    await prisma.salesOrder.deleteMany({ where: { companyId: company.id } })
    await prisma.product.deleteMany({ where: { companyId: company.id } })
    await prisma.customer.deleteMany({ where: { companyId: company.id } })
    await prisma.warehouse.deleteMany({ where: { companyId: company.id } })
    await prisma.branch.deleteMany({ where: { companyId: company.id } })
    await prisma.company.deleteMany({ where: { id: company.id } })
  }
})

test('LogisticsService - Comprehensive Delivery Note Lifecycle (Order without invoice, Vehicle #, Out for Delivery, Failed, Partially Delivered, Return reversal, Invariant checks)', async () => {
  const service = new LogisticsService()
  const tag = randomUUID().slice(0, 8).toUpperCase()

  const company = await prisma.company.create({
    data: { name: `Lifecycle Co ${tag}` },
  })

  try {
    const branch = await prisma.branch.create({
      data: { companyId: company.id, name: `Central Branch ${tag}` },
    })
    const warehouse = await prisma.warehouse.create({
      data: { companyId: company.id, branchId: branch.id, name: `Main Vault ${tag}` },
    })
    const customer = await prisma.customer.create({
      data: {
        companyId: company.id,
        branchId: branch.id,
        firstName: 'Ananya',
        lastName: 'Deshmukh',
        mobile: `98333${tag.slice(0, 5)}`,
        city: 'Mumbai',
        state: 'Maharashtra',
        pincode: '400001',
      },
    })
    const product = await prisma.product.create({
      data: { companyId: company.id, name: `22K Floral Ring ${tag}`, sku: `SKU-RING-${tag}` },
    })
    const invItem = await prisma.inventoryItem.create({
      data: {
        companyId: company.id,
        branchId: branch.id,
        warehouseId: warehouse.id,
        productId: product.id,
        sku: `INV-RING-${tag}`,
        barcode: `BC-RING-${tag}`,
        itemCode: `IC-RING-${tag}`,
        name: product.name,
        purity: '22K',
        quantity: 10,
        grossWeight: 8.5,
        netWeight: 8.0,
        fineWeight: 7.33,
        stoneWeight: 0.5,
        sellingPrice: 65000,
      },
    })
    // Attach Tag with BIS HUID
    await prisma.tag.create({
      data: {
        companyId: company.id,
        branchId: branch.id,
        inventoryItemId: invItem.id,
        tagNumber: `TAG-RING-${tag}`,
        huid: `HUID-${tag}`,
        category: 'Rings',
        metal: 'Gold',
        purity: '22K',
        grossWeight: 8.5,
        netWeight: 8.0,
        fineWeight: 7.33,
        branch: branch.name,
        price: 65000,
      },
    })

    // 1. Customer Order WITHOUT any Sales Invoice
    const order = await prisma.salesOrder.create({
      data: {
        companyId: company.id,
        branchId: branch.id,
        customerId: customer.id,
        orderNumber: `SO-NOINV-${tag}`,
        status: 'CONFIRMED',
        totalAmount: 130000,
        items: {
          create: [
            {
              productId: product.id,
              inventoryItemId: invItem.id,
              sku: invItem.sku,
              description: '22K Floral Gold Ring (Set of 2)',
              purity: '22K',
              quantity: 2,
              grossWeight: 8.5,
              netWeight: 8.0,
              fineWeight: 7.33,
              stoneWeight: 0.5,
              unitRate: 65000,
              totalAmount: 130000,
            },
          ],
        },
      },
      include: { items: true },
    })
    const orderItem = order.items[0]!

    // Verify eligible orders query loads order without invoice, with stoneWeight, tagNumber, and HUID
    const eligibleOrders = await service.getEligibleOrders({ companyId: company.id, branchId: branch.id })
    assert.equal(eligibleOrders.length, 1)
    assert.equal(eligibleOrders[0]!.orderNumber, order.orderNumber)
    assert.equal(eligibleOrders[0]!.salesInvoices.length, 0)
    assert.equal(eligibleOrders[0]!.items[0]!.tagNumber, `TAG-RING-${tag}`)
    assert.equal(eligibleOrders[0]!.items[0]!.huid, `HUID-${tag}`)
    assert.equal(eligibleOrders[0]!.items[0]!.stoneWeight, 0.5)

    // 2. Create Delivery Note with Vehicle # and Security Seal
    const createdDn = await service.createDeliveryNote({
      companyId: company.id,
      branchId: branch.id,
      customerId: customer.id,
      salesOrderId: order.id,
      status: 'READY_FOR_DISPATCH',
      deliveryMethod: 'COMPANY_DELIVERY',
      deliveredBy: 'Rajesh Security Custodian',
      receivedByCustomerName: 'Ananya Deshmukh',
      receivedByPhone: customer.mobile,
      recipientRelationship: 'SELF',
      recipientIdProofType: 'PAN',
      recipientIdProofNumber: 'ABCDE1234F',
      securitySealNo: `SEAL-VEH-${tag}`,
      vehicleNumber: 'MH-01-AB-9988',
      packagingType: 'ARMORED_POUCH',
      generateGatePass: true,
      items: [
        {
          salesOrderItemId: orderItem.id,
          productId: product.id,
          inventoryItemId: invItem.id,
          sku: invItem.sku,
          name: orderItem.description,
          quantity: 2,
          grossWeight: 17.0,
          netWeight: 16.0,
          fineWeight: 14.66,
          stoneWeight: 1.0,
          unitPrice: 65000,
          totalValue: 130000,
        },
      ],
    })

    assert.equal(createdDn.status, 'READY_FOR_DISPATCH')
    assert.equal(createdDn.gatePasses?.length, 1)
    assert.equal(createdDn.gatePasses?.[0]?.vehicleNumber, 'MH-01-AB-9988')
    assert.equal(createdDn.gatePasses?.[0]?.sealNumber, `SEAL-VEH-${tag}`)

    // 3. Status transition: READY_FOR_DISPATCH -> OUT_FOR_DELIVERY
    const outForDeliveryDn = await service.updateDeliveryNoteStatus(
      createdDn.id,
      { status: 'OUT_FOR_DELIVERY', notes: 'Vehicle dispatched from Central Vault' },
      { companyId: company.id, branchId: branch.id }
    )
    assert.equal(outForDeliveryDn.status, 'OUT_FOR_DELIVERY')

    // 4. Status transition: OUT_FOR_DELIVERY -> DELIVERY_FAILED (Customer unavailable)
    const failedDn = await service.updateDeliveryNoteStatus(
      outForDeliveryDn.id,
      { status: 'DELIVERY_FAILED', notes: 'Customer residence locked; unable to reach recipient on phone' },
      { companyId: company.id, branchId: branch.id }
    )
    assert.equal(failedDn.status, 'DELIVERY_FAILED')
    const historyEntries = await prisma.deliveryStatusHistory.findMany({
      where: { deliveryNoteId: createdDn.id },
      orderBy: { timestamp: 'asc' },
    })
    assert.ok(historyEntries.some((h) => h.newStatus === 'DELIVERY_FAILED'))

    // 5. Status transition: Re-attempt -> OUT_FOR_DELIVERY
    const reAttemptDn = await service.updateDeliveryNoteStatus(
      failedDn.id,
      { status: 'OUT_FOR_DELIVERY', notes: 'Re-dispatched with updated escort vehicle', vehicleNumber: 'MH-01-CD-4422' },
      { companyId: company.id, branchId: branch.id }
    )
    assert.equal(reAttemptDn.status, 'OUT_FOR_DELIVERY')

    // 6. Status transition: OUT_FOR_DELIVERY -> PARTIALLY_DELIVERED
    const partialDn = await service.updateDeliveryNoteStatus(
      reAttemptDn.id,
      { status: 'PARTIALLY_DELIVERED', notes: 'Customer received 1 piece; 2nd piece kept on hold' },
      { companyId: company.id, branchId: branch.id }
    )
    assert.equal(partialDn.status, 'PARTIALLY_DELIVERED')

    // 7. Status transition: Confirm Full Handover -> DELIVERED
    const deliveredDn = await service.updateDeliveryNoteStatus(
      partialDn.id,
      { status: 'DELIVERED', notes: 'Customer signed final receipt for all items' },
      { companyId: company.id, branchId: branch.id }
    )
    assert.equal(deliveredDn.status, 'DELIVERED')
    const updatedGatePass = await prisma.gatePass.findUniqueOrThrow({
      where: { id: createdDn.gatePasses![0]!.id },
    })
    assert.equal(updatedGatePass.status, 'DISPATCHED')
    assert.ok(updatedGatePass.outTime !== null)

    // Verify order item fulfilledQuantity is 2 and order is FULFILLED
    const fulfilledOrderItem = await prisma.salesOrderItem.findUniqueOrThrow({ where: { id: orderItem.id } })
    assert.equal(Number(fulfilledOrderItem.fulfilledQuantity), 2)
    assert.equal(fulfilledOrderItem.status, 'FULFILLED')

    const fulfilledOrder = await prisma.salesOrder.findUniqueOrThrow({ where: { id: order.id } })
    assert.equal(fulfilledOrder.status, 'FULFILLED')

    // 8. Customer Return Reversal: DELIVERED -> RETURNED
    const returnedDn = await service.updateDeliveryNoteStatus(
      deliveredDn.id,
      { status: 'RETURNED', notes: 'Customer initiated return within 48h; items returned to vault' },
      { companyId: company.id, branchId: branch.id }
    )
    assert.equal(returnedDn.status, 'RETURNED')

    // Fulfillment on SalesOrderItem MUST be safely reversed to 0!
    const reversedOrderItem = await prisma.salesOrderItem.findUniqueOrThrow({ where: { id: orderItem.id } })
    assert.equal(Number(reversedOrderItem.fulfilledQuantity), 0)
    assert.equal(reversedOrderItem.status, 'PENDING')

    // Gate Pass status must be updated to RETURNED
    const returnedGatePass = await prisma.gatePass.findUniqueOrThrow({
      where: { id: createdDn.gatePasses![0]!.id },
    })
    assert.equal(returnedGatePass.status, 'RETURNED')

    // 9. Financial & Inventory Invariants Check
    // Verify NO General Ledger journal entry was posted for the Delivery Note
    const journalEntries = await prisma.journalEntry.findMany({
      where: { companyId: company.id },
    })
    assert.equal(journalEntries.length, 0, 'DeliveryNote MUST NOT post General Ledger sales revenue')

    // Verify NO redundant InventoryLedger entry was posted by DeliveryNote
    const invLedgers = await prisma.inventoryLedger.findMany({
      where: { companyId: company.id },
    })
    assert.equal(invLedgers.length, 0, 'DeliveryNote MUST NOT create duplicate inventory ledger movement')
  } finally {
    await prisma.deliveryStatusHistory.deleteMany({})
    await prisma.gatePass.deleteMany({ where: { companyId: company.id } })
    await prisma.tag.deleteMany({ where: { companyId: company.id } })
    await prisma.deliveryNote.deleteMany({ where: { companyId: company.id } })
    await prisma.salesOrder.deleteMany({ where: { companyId: company.id } })
    await prisma.inventoryItem.deleteMany({ where: { companyId: company.id } })
    await prisma.product.deleteMany({ where: { companyId: company.id } })
    await prisma.customer.deleteMany({ where: { companyId: company.id } })
    await prisma.warehouse.deleteMany({ where: { companyId: company.id } })
    await prisma.branch.deleteMany({ where: { companyId: company.id } })
    await prisma.company.deleteMany({ where: { id: company.id } })
  }
})

test('LogisticsService - Valuables Cargo Transport Tracking, Security Seals & Lifecycle E2E', async () => {
  const service = new LogisticsService()
  const tag = randomUUID().slice(0, 8).toUpperCase()

  const company = await prisma.company.create({
    data: { name: `Cargo Logistics Co ${tag}` },
  })

  try {
    const originBranch = await prisma.branch.create({
      data: { companyId: company.id, name: `Mumbai Flagship ${tag}` },
    })
    const destBranch = await prisma.branch.create({
      data: { companyId: company.id, name: `Delhi Vault ${tag}` },
    })
    const originWarehouse = await prisma.warehouse.create({
      data: { companyId: company.id, branchId: originBranch.id, name: `Main Vault ${tag}` },
    })
    const destWarehouse = await prisma.warehouse.create({
      data: { companyId: company.id, branchId: destBranch.id, name: `Retail Safe ${tag}` },
    })
    const customer = await prisma.customer.create({
      data: {
        companyId: company.id,
        branchId: originBranch.id,
        firstName: 'Vikramaditya',
        lastName: 'Singhania',
        mobile: `99222${tag.slice(0, 5)}`,
      },
    })
    const product = await prisma.product.create({
      data: { companyId: company.id, name: `Diamond Solitaire Set ${tag}`, sku: `SOL-${tag}` },
    })

    // 1. Create a Customer Delivery Note
    const dn = await service.createDeliveryNote({
      companyId: company.id,
      branchId: originBranch.id,
      customerId: customer.id,
      deliveryMethod: 'COURIER',
      status: 'READY_FOR_DISPATCH',
      items: [
        {
          productId: product.id,
          sku: product.sku,
          name: product.name,
          quantity: 1,
          grossWeight: 45.2,
          unitPrice: 500000,
          totalValue: 500000,
        },
      ],
    })
    assert.equal(dn.status, 'READY_FOR_DISPATCH')

    // 2. Create an Inter-Branch Stock Transfer & Transit Dispatch
    const st = await prisma.stockTransfer.create({
      data: {
        companyId: company.id,
        transferNumber: `ST-${tag}`,
        transferType: 'INTER_BRANCH',
        sourceWarehouseId: originWarehouse.id,
        destWarehouseId: destWarehouse.id,
        status: 'READY_FOR_DISPATCH',
        requestedByUserId: 'usr-logistics-test',
      },
    })
    const td = await prisma.transitDispatch.create({
      data: {
        companyId: company.id,
        dispatchNumber: `TD-${tag}`,
        stockTransferId: st.id,
        transferNumber: st.transferNumber,
        sourceBranchId: originBranch.id,
        destBranchId: destBranch.id,
        sourceWarehouseId: originWarehouse.id,
        destWarehouseId: destWarehouse.id,
        securitySealNo: `SEAL-TD-${tag}`,
        transportMode: 'ARMORED_VAN',
        custodianName: 'Inspector Patil',
        gatePassNo: `GP-TD-${tag}`,
        status: 'READY_FOR_DISPATCH',
      },
    })
    assert.equal(td.status, 'READY_FOR_DISPATCH')

    // 3. Test findEligibleCargoSources - both unbooked sources should appear
    const eligibleSources = await service.getEligibleCargoSources({
      companyId: company.id,
      branchId: originBranch.id,
    })
    assert.ok(eligibleSources.deliveryNotes.some((d) => d.id === dn.id))
    assert.ok(eligibleSources.transitDispatches.some((t) => t.id === td.id))

    // 4. Create Cargo Consignment for Customer Delivery
    const cargo1 = await service.createCargoConsignment({
      companyId: company.id,
      branchId: originBranch.id,
      sourceType: 'CUSTOMER_DELIVERY',
      deliveryNoteId: dn.id,
      carrierName: 'Sequel Logistics',
      awbTrackingNumber: `SQ-${tag}-001`,
      origin: 'Mumbai Flagship',
      destination: 'Worli, Mumbai',
      cargoType: 'HIGH_JEWELLERY',
      declaredValue: 500000,
      insuredValue: 500000,
      insurancePolicyRef: `POLICY-${tag}`,
      packageCount: 1,
      securityBagSeal: `BAG-SEAL-${tag}-1`,
      sealVerifiedAtDispatch: true,
      recipientName: 'Vikramaditya Singhania',
      status: 'BOOKED',
    })
    assert.ok(cargo1.consignmentNumber.startsWith('CARGO-'))
    assert.equal(cargo1.sourceType, 'CUSTOMER_DELIVERY')
    assert.equal(cargo1.deliveryNoteId, dn.id)
    assert.equal(cargo1.status, 'BOOKED')
    assert.equal(cargo1.statusHistory?.length, 1)

    const cargoGatePasses = await prisma.gatePass.findMany({ where: { valuableCargoId: cargo1.id } })
    assert.equal(cargoGatePasses.length, 1)

    // Delivery note courier details synced
    const dnAfterCargo = await prisma.deliveryNote.findUniqueOrThrow({ where: { id: dn.id } })
    assert.equal(dnAfterCargo.courierName, 'Sequel Logistics')
    assert.equal(dnAfterCargo.trackingNumber, `SQ-${tag}-001`)

    // 5. Duplicate Prevention: Attempt to book another active cargo for the same DN must fail
    await assert.rejects(
      () =>
        service.createCargoConsignment({
          companyId: company.id,
          branchId: originBranch.id,
          sourceType: 'CUSTOMER_DELIVERY',
          deliveryNoteId: dn.id,
          carrierName: 'BVC Logistics',
          awbTrackingNumber: `BVC-${tag}-999`,
          origin: 'Mumbai Flagship',
          destination: 'Worli, Mumbai',
          cargoType: 'HIGH_JEWELLERY',
          declaredValue: 500000,
          insuredValue: 500000,
          insurancePolicyRef: `POLICY-${tag}-2`,
          packageCount: 1,
          securityBagSeal: `BAG-SEAL-${tag}-2`,
          sealVerifiedAtDispatch: true,
          recipientName: 'Vikramaditya Singhania',
        }),
      /already has an active cargo consignment/
    )

    // 6. Test Lifecycle Status Synchronization
    // BOOKED -> DISPATCHED: syncs DN to OUT_FOR_DELIVERY
    const cargoDispatched = await service.updateCargoStatus(
      cargo1.id,
      { status: 'DISPATCHED', notes: 'Armed escort departed vault' }
    )
    assert.equal(cargoDispatched.status, 'DISPATCHED')
    const dnDispatched = await prisma.deliveryNote.findUniqueOrThrow({ where: { id: dn.id } })
    assert.equal(dnDispatched.status, 'OUT_FOR_DELIVERY')

    // DISPATCHED -> IN_TRANSIT
    const cargoTransit = await service.updateCargoStatus(
      cargo1.id,
      { status: 'IN_TRANSIT', notes: 'Armored transit checkpoint cleared' }
    )
    assert.equal(cargoTransit.status, 'IN_TRANSIT')

    // IN_TRANSIT -> DELIVERED: syncs DN to DELIVERED
    const cargoDelivered = await service.updateCargoStatus(
      cargo1.id,
      { status: 'DELIVERED', notes: 'Consignee received package' }
    )
    assert.equal(cargoDelivered.status, 'DELIVERED')
    const dnDelivered = await prisma.deliveryNote.findUniqueOrThrow({ where: { id: dn.id } })
    assert.equal(dnDelivered.status, 'DELIVERED')

    // DELIVERED -> COMPLETED: requires verified seals and condition recorded
    const cargoCompleted = await service.updateCargoStatus(
      cargo1.id,
      {
        status: 'COMPLETED',
        sealVerifiedAtReceipt: true,
        packageConditionAtReceipt: 'INTACT',
        receivedPackageCount: 1,
        recipientName: 'Showroom Manager',
        notes: 'Security seals inspected and verified intact',
      }
    )
    assert.equal(cargoCompleted.status, 'COMPLETED')
    assert.equal(cargoCompleted.sealVerifiedAtReceipt, true)
    assert.equal(cargoCompleted.packageConditionAtReceipt, 'INTACT')

    // 7. Cargo Consignment for Inter-Branch Transit Dispatch
    const cargo2 = await service.createCargoConsignment({
      companyId: company.id,
      branchId: originBranch.id,
      sourceType: 'INTER_BRANCH_TRANSFER',
      transitDispatchId: td.id,
      carrierName: 'BVC Logistics',
      transportMode: 'AIR_CARGO',
      awbTrackingNumber: `BVC-${tag}-002`,
      origin: 'Mumbai Flagship',
      destination: 'Delhi Vault',
      cargoType: 'GOLD_BULLION',
      declaredValue: 1200000,
      insuredValue: 1200000,
      insurancePolicyRef: `POLICY-BVC-${tag}`,
      packageCount: 2,
      securityBagSeal: `SEAL-BVC-${tag}`,
      sealVerifiedAtDispatch: true,
      recipientName: 'Delhi Vault Custodian',
      status: 'BOOKED',
    })
    assert.equal(cargo2.sourceType, 'INTER_BRANCH_TRANSFER')
    assert.equal(cargo2.transitDispatchId, td.id)

    // Updating TD cargo to DELIVERED syncs TransitDispatch to DELIVERED
    await service.updateCargoStatus(
      cargo2.id,
      { status: 'DELIVERED', notes: 'Arrived at Delhi airport secure vault' }
    )
    const tdDelivered = await prisma.transitDispatch.findUniqueOrThrow({ where: { id: td.id } })
    assert.equal(tdDelivered.status, 'DELIVERED')

    // 8. Test getSummary metrics - completed and delivered are counted
    const summary = await service.getSummary({ companyId: company.id, branchId: originBranch.id })
    assert.equal(summary.cargoConsignments.completedCount, 1)
    assert.equal(summary.cargoConsignments.deliveredCount, 1)
  } finally {
    await prisma.deliveryStatusHistory.deleteMany({})
    await prisma.gatePass.deleteMany({ where: { companyId: company.id } })
    await prisma.valuableCargo.deleteMany({ where: { companyId: company.id } })
    await prisma.transitDispatch.deleteMany({ where: { companyId: company.id } })
    await prisma.stockTransfer.deleteMany({ where: { companyId: company.id } })
    await prisma.deliveryNote.deleteMany({ where: { companyId: company.id } })
    await prisma.insurancePolicy.deleteMany({ where: { companyId: company.id } })
    await prisma.product.deleteMany({ where: { companyId: company.id } })
    await prisma.customer.deleteMany({ where: { companyId: company.id } })
    await prisma.warehouse.deleteMany({ where: { companyId: company.id } })
    await prisma.branch.deleteMany({ where: { companyId: company.id } })
    await prisma.company.deleteMany({ where: { id: company.id } })
  }
})

test('Logistics & Inventory - Inter-Branch Transit Dispatch Eligible Stock Transfer Selection & Generation 12-Case E2E', async () => {
  const inventoryRepo = new InventoryRepository()
  const inventoryService = new InventoryService(inventoryRepo)
  const logisticsService = new LogisticsService()
  const logisticsController = new LogisticsController(logisticsService, inventoryService)
  const tag = randomUUID().slice(0, 8).toUpperCase()

  const company = await prisma.company.create({
    data: { name: `Dispatch Test Jewelry Org ${tag}` },
  })

  try {
    const branchSource = await prisma.branch.create({
      data: { companyId: company.id, name: `Source Branch ${tag}` },
    })
    const branchDest = await prisma.branch.create({
      data: { companyId: company.id, name: `Destination Branch ${tag}` },
    })
    const branchOther = await prisma.branch.create({
      data: { companyId: company.id, name: `Third Branch ${tag}` },
    })

    const sourceWh = await prisma.warehouse.create({
      data: { companyId: company.id, branchId: branchSource.id, name: `Source Vault ${tag}` },
    })
    const destWh = await prisma.warehouse.create({
      data: { companyId: company.id, branchId: branchDest.id, name: `Dest Vault ${tag}` },
    })

    const userRequester = await prisma.user.create({
      data: {
        email: `requester-${tag}@jewelos.test`,
        name: `Rajesh Requester ${tag}`,
        password: 'dummy-password',
      },
    })
    const userApprover = await prisma.user.create({
      data: {
        email: `approver-${tag}@jewelos.test`,
        name: `Vikram Approver ${tag}`,
        password: 'dummy-password',
      },
    })

    const product = await prisma.product.create({
      data: {
        companyId: company.id,
        name: '22K Traditional Antique Choker',
        sku: `CHOKER-${tag}`,
        purity: '22K',
        grossWeight: 45.5,
        netWeight: 43.2,
        fineWeight: 39.5712,
        costPrice: 320000,
        sellingPrice: 360000,
      },
    })

    const invItem = await prisma.inventoryItem.create({
      data: {
        companyId: company.id,
        branchId: branchSource.id,
        warehouseId: sourceWh.id,
        productId: product.id,
        sku: `ITEM-${tag}-01`,
        itemCode: `ITEM-${tag}-01`,
        barcode: `BC-${tag}-01`,
        name: '22K Traditional Antique Choker Piece',
        purity: '22K',
        grossWeight: 45.5,
        netWeight: 43.2,
        fineWeight: 39.5712,
        quantity: 1,
        status: 'RESERVED',
      },
    })

    await prisma.stockBalance.create({
      data: {
        companyId: company.id,
        branchId: branchSource.id,
        warehouseId: sourceWh.id,
        productId: product.id,
        quantityOnHand: 1,
        quantityAvailable: 0,
        quantityReserved: 1,
        totalGrossWeight: 45.5,
        totalNetWeight: 43.2,
        totalFineWeight: 39.5712,
      },
    })

    // Case 1: Draft / Requested transfer is not selectable (Only receiving branch accepted)
    const transferDraft = await prisma.stockTransfer.create({
      data: {
        companyId: company.id,
        transferNumber: `ST-DRAFT-${tag}`,
        transferType: 'INTER_BRANCH',
        sourceBranchId: branchSource.id,
        destBranchId: branchDest.id,
        sourceWarehouseId: sourceWh.id,
        destWarehouseId: destWh.id,
        status: 'REQUESTED',
        requestedByUserId: userRequester.id,
        items: {
          create: [{
            quantity: 1,
            grossWeight: 45.5,
            netWeight: 43.2,
            fineWeight: 39.5712,
            productId: product.id,
            requestedSku: product.sku,
            status: 'PENDING',
          }],
        },
      },
    })

    const eligibleAtDraft = await inventoryService.listEligibleTransitTransfers(company.id, branchSource.id)
    assert.equal(eligibleAtDraft.some((t) => t.id === transferDraft.id), false, 'Case 1 & 3: Draft / Requested transfer must not be selectable')

    // Case 2 & 4: Rejected or unaccepted transfer must not be selectable
    const transferRejected = await prisma.stockTransfer.create({
      data: {
        companyId: company.id,
        transferNumber: `ST-REJECTED-${tag}`,
        transferType: 'INTER_BRANCH',
        sourceBranchId: branchSource.id,
        destBranchId: branchDest.id,
        sourceWarehouseId: sourceWh.id,
        destWarehouseId: destWh.id,
        status: 'REJECTED',
        requestedByUserId: userRequester.id,
        approvedByUserId: null,
        items: {
          create: [{
            quantity: 1,
            grossWeight: 45.5,
            netWeight: 43.2,
            fineWeight: 39.5712,
            productId: product.id,
            requestedSku: product.sku,
            status: 'PENDING',
          }],
        },
      },
    })

    const eligibleAtRejected = await inventoryService.listEligibleTransitTransfers(company.id, branchSource.id)
    assert.equal(eligibleAtRejected.some((t: any) => t.id === transferRejected.id), false, 'Case 4: Rejected / unaccepted transfer must not be selectable')

    // Case 5: Both branches accepted and ready for dispatch: SELECTABLE!
    const transferReady = await prisma.stockTransfer.create({
      data: {
        companyId: company.id,
        transferNumber: `ST-READY-${tag}`,
        transferType: 'INTER_BRANCH',
        sourceBranchId: branchSource.id,
        destBranchId: branchDest.id,
        sourceWarehouseId: sourceWh.id,
        destWarehouseId: destWh.id,
        status: 'READY_FOR_DISPATCH',
        requestedByUserId: userRequester.id,
        approvedByUserId: userApprover.id,
        approvedAt: new Date(),
        reason: 'Restocking high-value bridal display',
        items: {
          create: [{
            quantity: 1,
            grossWeight: 45.5,
            netWeight: 43.2,
            fineWeight: 39.5712,
            productId: product.id,
            inventoryItemId: invItem.id,
            requestedSku: product.sku,
            status: 'RESERVED',
          }],
        },
      },
    })

    const eligibleReady = await inventoryService.listEligibleTransitTransfers(company.id, branchSource.id)
    const foundReady = eligibleReady.find((t) => t.id === transferReady.id)
    assert.ok(foundReady, 'Case 5: Both branches accepted & ready for dispatch must be selectable')

    // Case 6: Selecting transfer automatically loads correct items, branches, purity, and weights
    assert.equal(foundReady.transferNumber, `ST-READY-${tag}`)
    assert.equal(foundReady.sourceBranch?.name, `Source Branch ${tag}`)
    assert.equal(foundReady.destBranch?.name, `Destination Branch ${tag}`)
    assert.equal(foundReady.requestedByUser?.name, `Rajesh Requester ${tag}`)
    assert.equal(foundReady.approvedByUser?.name, `Vikram Approver ${tag}`)
    assert.equal(foundReady.items?.[0]?.inventoryItem?.purity, '22K')
    assert.equal(Number(foundReady.items?.[0]?.grossWeight), 45.5)
    assert.equal(Number(foundReady.items?.[0]?.fineWeight), 39.5712)

    // Case 10: Unauthorized branch transfer cannot be selected or dispatched
    const eligibleFromOtherBranch = await inventoryService.listEligibleTransitTransfers(company.id, branchOther.id)
    assert.equal(eligibleFromOtherBranch.some((t) => t.id === transferReady.id), false, 'Case 10: Transfer must not be selectable from unauthorized branch')

    // Case 7: Successful dispatch creates one linked Transit Dispatch
    const dispatchedTransfer = await inventoryService.dispatchTransfer(
      transferReady.id,
      userApprover.id,
      { companyId: company.id },
      {
        securitySealNo: `SEAL-TEST-${tag}`,
        transportMode: 'ARMORED_VAN',
        transportReference: `AWB-${tag}-001`,
        custodianName: 'Mahesh Patil (Escort)',
        vehicleNumber: 'MH-01-AB-9988',
        dispatchedAt: new Date().toISOString(),
        notes: 'Dual biometric seal verified before departure',
      },
    )

    assert.equal(dispatchedTransfer.status, 'IN_TRANSIT')
    assert.ok(dispatchedTransfer.transferredAt)
    assert.equal(dispatchedTransfer.transferredByUserId, userApprover.id)

    const createdTd = await prisma.transitDispatch.findUniqueOrThrow({
      where: { stockTransferId: transferReady.id },
      include: { items: true, gatePasses: true },
    })
    assert.equal(createdTd.securitySealNo, `SEAL-TEST-${tag}`)
    assert.equal(createdTd.custodianName, 'Mahesh Patil (Escort)')
    assert.equal(createdTd.transportMode, 'ARMORED_VAN')
    assert.equal(createdTd.items.length, 1)
    assert.equal(createdTd.gatePasses.length, 1)
    assert.equal(createdTd.status, 'IN_TRANSIT')

    // Case 8: Already dispatched transfer cannot be dispatched again and is no longer selectable
    const eligibleAfterDispatch = await inventoryService.listEligibleTransitTransfers(company.id, branchSource.id)
    assert.equal(eligibleAfterDispatch.some((t) => t.id === transferReady.id), false, 'Case 8: Dispatched transfer must no longer be selectable')

    await assert.rejects(
      () => inventoryService.dispatchTransfer(
        transferReady.id,
        userApprover.id,
        { companyId: company.id },
        {
          securitySealNo: `SEAL-DUPE-${tag}`,
          transportMode: 'ARMORED_VAN',
          custodianName: 'Second Escort',
          dispatchedAt: new Date().toISOString(),
        },
      ),
      /TRANSFER_INVALID_STATUS|TRANSIT_DISPATCH_EXISTS/,
      'Case 8: Already dispatched transfer must reject duplicate dispatch',
    )

    // Case 9: Cancelled transfer cannot be dispatched
    const transferCancelled = await prisma.stockTransfer.create({
      data: {
        companyId: company.id,
        transferNumber: `ST-CANCEL-${tag}`,
        transferType: 'INTER_BRANCH',
        sourceBranchId: branchSource.id,
        destBranchId: branchDest.id,
        sourceWarehouseId: sourceWh.id,
        destWarehouseId: destWh.id,
        status: 'CANCELLED',
        requestedByUserId: userRequester.id,
        approvedByUserId: userApprover.id,
        items: {
          create: [{
            quantity: 1,
            grossWeight: 10,
            netWeight: 9.5,
            fineWeight: 8.7,
            productId: product.id,
            status: 'CANCELLED',
          }],
        },
      },
    })
    const eligibleCancelled = await inventoryService.listEligibleTransitTransfers(company.id, branchSource.id)
    assert.equal(eligibleCancelled.some((t) => t.id === transferCancelled.id), false, 'Case 9: Cancelled transfer must not be selectable')

    // Case 11: Generating dispatch does not create duplicate stock movements
    const movements = await prisma.inventoryLedger.findMany({
      where: {
        companyId: company.id,
        referenceId: transferReady.transferNumber,
        movementType: 'TRANSFER_OUT',
      },
    })
    assert.equal(movements.length, 1, 'Case 11: Generating dispatch must create exactly one movement without duplicate postings')

    // Case 12: Destination branch stock is updated only through the existing receipt workflow
    const destStockBeforeReceive = await prisma.stockBalance.findFirst({
      where: { companyId: company.id, warehouseId: destWh.id, productId: product.id },
    })
    assert.equal(destStockBeforeReceive, null, 'Case 12: Destination stock balance must remain 0 until receiving branch confirms receipt')
  } finally {
    await prisma.deliveryStatusHistory.deleteMany({})
    await prisma.gatePass.deleteMany({ where: { companyId: company.id } })
    await prisma.transitDispatchItem.deleteMany({ where: { companyId: company.id } })
    await prisma.transitDispatch.deleteMany({ where: { companyId: company.id } })
    await prisma.inventoryLedger.deleteMany({ where: { companyId: company.id } })
    await prisma.stockTransferItem.deleteMany({})
    await prisma.stockTransfer.deleteMany({ where: { companyId: company.id } })
    await prisma.stockBalance.deleteMany({ where: { companyId: company.id } })
    await prisma.inventoryItem.deleteMany({ where: { companyId: company.id } })
    await prisma.product.deleteMany({ where: { companyId: company.id } })
    await prisma.warehouse.deleteMany({ where: { companyId: company.id } })
    await prisma.branch.deleteMany({ where: { companyId: company.id } })
    await prisma.securityAuditEvent.deleteMany({ where: { user: { email: { contains: tag } } } })
    await prisma.user.deleteMany({ where: { email: { contains: tag } } })
    await prisma.company.deleteMany({ where: { id: company.id } })
  }
})
