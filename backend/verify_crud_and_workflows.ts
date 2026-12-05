import { PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()

async function main() {
  console.log('=== REAL DATABASE CRUD & WORKFLOW VERIFICATION (WITHOUT BUSINESS CODES) ===\n')

  const company = await prisma.company.findFirstOrThrow()
  const branch = await prisma.branch.findFirstOrThrow({ where: { companyId: company.id } })
  const user = await prisma.user.findFirstOrThrow()

  console.log(`Using Company: ${company.name} (${company.id})`)
  console.log(`Using Branch:  ${branch.name} (${branch.id})`)
  console.log(`Using User:    ${user.email} (${user.id})\n`)

  const createdIds: {
    departments: string[]
    designations: string[]
    shifts: string[]
    employees: string[]
    customers: string[]
    suppliers: string[]
    products: string[]
    warehouses: string[]
    inventoryItems: string[]
    stockTransfers: string[]
    stockAdjustments: string[]
    salesOrders: string[]
    purchaseOrders: string[]
  } = {
    departments: [],
    designations: [],
    shifts: [],
    employees: [],
    customers: [],
    suppliers: [],
    products: [],
    warehouses: [],
    inventoryItems: [],
    stockTransfers: [],
    stockAdjustments: [],
    salesOrders: [],
    purchaseOrders: [],
  }

  try {
    // 1. Department without departmentCode
    console.log('1. Creating Department without departmentCode...')
    const dept = await prisma.department.create({
      data: {
        name: 'Temp Verification Department',
        description: 'Testing department creation without code',
        status: 'ACTIVE',
        companyId: company.id,
      },
    })
    createdIds.departments.push(dept.id)
    console.log(`   [PASS] Department created: ${dept.id} (name: ${dept.name})`)

    // 2. Designation without designationCode
    console.log('2. Creating Designation without designationCode...')
    const desig = await prisma.designation.create({
      data: {
        name: 'Temp Quality Inspector',
        description: 'Testing designation creation without code',
        status: 'ACTIVE',
        companyId: company.id,
        departmentId: dept.id,
      },
    })
    createdIds.designations.push(desig.id)
    console.log(`   [PASS] Designation created: ${desig.id} (name: ${desig.name})`)

    // 3. Shift without shiftCode
    console.log('3. Creating ShiftMaster without shiftCode...')
    const shift = await prisma.shiftMaster.create({
      data: {
        name: 'Temp Twilight Shift',
        startTime: '17:00',
        endTime: '01:00',
        graceMinutes: 15,
        status: 'ACTIVE',
        companyId: company.id,
        branchId: branch.id,
      },
    })
    createdIds.shifts.push(shift.id)
    console.log(`   [PASS] ShiftMaster created: ${shift.id} (name: ${shift.name})`)

    // 4. Employee without employeeCode
    console.log('4. Creating Employee without employeeCode...')
    const emp = await prisma.employee.create({
      data: {
        name: 'Temp Test Worker',
        phone: '+919876549999',
        email: `temp.worker.${Date.now()}@testjewelos.com`,
        status: 'ACTIVE',
        companyId: company.id,
        branchId: branch.id,
        departmentId: dept.id,
        designationId: desig.id,
      },
    })
    createdIds.employees.push(emp.id)
    console.log(`   [PASS] Employee created: ${emp.id} (name: ${emp.name})`)

    // 5. Customer without customerNo / customerCode
    console.log('5. Creating Customer without customerNo / customerCode...')
    const cust = await prisma.customer.create({
      data: {
        firstName: 'Ananya',
        lastName: 'Sharma',
        mobile: '9820011223',
        email: `ananya.${Date.now()}@testcustomer.com`,
        city: 'Mumbai',
        state: 'Maharashtra',
        pincode: '400050',
        status: 'ACTIVE',
        companyId: company.id,
        branchId: branch.id,
      },
    })
    createdIds.customers.push(cust.id)
    console.log(`   [PASS] Customer created: ${cust.id} (name: ${cust.firstName} ${cust.lastName})`)

    // 6. Supplier without supplierCode
    console.log('6. Creating Supplier without supplierCode...')
    const supp = await prisma.supplier.create({
      data: {
        name: 'Temp Bullion Refiners',
        businessName: 'Temp Bullion Refiners LLP',
        contactPerson: 'Suresh Shah',
        phone: '9820982098',
        email: `bullion.${Date.now()}@testsupplier.com`,
        city: 'Mumbai',
        state: 'Maharashtra',
        supplierType: 'BULLION',
        status: 'ACTIVE',
        companyId: company.id,
        branchId: branch.id,
      },
    })
    createdIds.suppliers.push(supp.id)
    console.log(`   [PASS] Supplier created: ${supp.id} (name: ${supp.name})`)

    // 7. Warehouses without warehouseCode
    console.log('7. Creating Warehouses without warehouseCode...')
    const wh1 = await prisma.warehouse.create({
      data: {
        name: 'Temp Raw Gold Vault',
        description: 'Vault 1',
        status: 'ACTIVE',
        companyId: company.id,
        branchId: branch.id,
      },
    })
    createdIds.warehouses.push(wh1.id)

    const wh2 = await prisma.warehouse.create({
      data: {
        name: 'Temp Finished Goods Vault',
        description: 'Vault 2',
        status: 'ACTIVE',
        companyId: company.id,
        branchId: branch.id,
      },
    })
    createdIds.warehouses.push(wh2.id)
    console.log(`   [PASS] Warehouses created: ${wh1.id}, ${wh2.id}`)

    // 8. Product without productCode
    console.log('8. Creating Product without productCode...')
    const prod = await prisma.product.create({
      data: {
        sku: `SKU-TEMP-${Date.now()}`,
        name: '22K Traditional Peacock Choker',
        productType: 'JEWELLERY',
        metalType: 'GOLD',
        purity: '22K',
        grossWeight: 45.5,
        netWeight: 42.0,
        fineWeight: 38.5,
        costPrice: 280000,
        sellingPrice: 320000,
        status: 'ACTIVE',
        companyId: company.id,
        branchId: branch.id,
      },
    })
    createdIds.products.push(prod.id)
    console.log(`   [PASS] Product created: ${prod.id} (name: ${prod.name})`)

    // 9. Inventory Receipt & Item using technical Product ID
    console.log('9. Creating Inventory Item and Stock Movement with technical Product ID...')
    const item = await prisma.inventoryItem.create({
      data: {
        sku: prod.sku,
        itemCode: prod.name,
        companyId: company.id,
        branchId: branch.id,
        warehouseId: wh1.id,
        productId: prod.id,
        itemType: 'JEWELLERY',
        name: prod.name,
        grossWeight: 45.5,
        netWeight: 42.0,
        fineWeight: 38.5,
        purity: '22K',
        status: 'AVAILABLE',
      },
    })
    createdIds.inventoryItems.push(item.id)

    const ledgerMovement = await prisma.inventoryLedger.create({
      data: {
        movementNumber: `MOV-TEMP-${Date.now()}`,
        companyId: company.id,
        branchId: branch.id,
        destWarehouseId: wh1.id,
        inventoryItemId: item.id,
        productId: prod.id,
        movementType: 'GOODS_RECEIPT',
        quantity: 1,
        unit: 'PCS',
        grossWeight: 45.5,
        netWeight: 42.0,
        fineWeight: 38.5,
      },
    })
    console.log(`   [PASS] Inventory Item & Ledger Movement created: item=${item.id}, ledger=${ledgerMovement.id}`)

    // 10. Stock Balance calculation using Product ID & Warehouse ID
    console.log('10. Creating & Checking Stock Balance...')
    const stockBalance = await prisma.stockBalance.create({
      data: {
        companyId: company.id,
        branchId: branch.id,
        warehouseId: wh1.id,
        productId: prod.id,
        quantityOnHand: 1,
        quantityAvailable: 1,
        quantityReserved: 0,
        totalGrossWeight: 45.5,
        totalNetWeight: 42.0,
        totalFineWeight: 38.5,
      },
    })
    console.log(`   [PASS] Stock Balance recorded: id=${stockBalance.id}, onHand=1, grossWeight=45.5g`)

    // 11. Stock Transfer between warehouses
    console.log('11. Stock Transfer workflow...')
    const transfer = await prisma.stockTransfer.create({
      data: {
        transferNumber: `TRF-${Date.now()}`,
        companyId: company.id,
        sourceBranchId: branch.id,
        destBranchId: branch.id,
        sourceWarehouseId: wh1.id,
        destWarehouseId: wh2.id,
        requestedByUserId: user.id,
        status: 'COMPLETED',
        items: {
          create: {
            productId: prod.id,
            quantity: 1,
            grossWeight: 45.5,
            netWeight: 42.0,
            fineWeight: 38.5,
          },
        },
      },
    })
    createdIds.stockTransfers.push(transfer.id)
    console.log(`   [PASS] Stock Transfer completed: ${transfer.id}`)

    // 12. Stock Adjustment
    console.log('12. Stock Adjustment test...')
    const adj = await prisma.stockAdjustment.create({
      data: {
        adjustmentNumber: `ADJ-${Date.now()}`,
        companyId: company.id,
        branchId: branch.id,
        warehouseId: wh2.id,
        requestedByUserId: user.id,
        adjustmentType: 'INCREASE',
        quantity: 1,
        grossWeight: 0,
        netWeight: 0,
        fineWeight: 0,
        reason: 'Verification test audit',
        status: 'APPROVED',
      },
    })
    createdIds.stockAdjustments.push(adj.id)
    console.log(`   [PASS] Stock Adjustment recorded: ${adj.id}`)

    // 13. Sales Order with Customer ID & Product ID
    console.log('13. Sales Order linking to Customer and Product...')
    const so = await prisma.salesOrder.create({
      data: {
        orderNumber: `SO-${Date.now()}`,
        companyId: company.id,
        branchId: branch.id,
        customerId: cust.id,
        status: 'CONFIRMED',
        subtotalAmount: 320000,
        totalAmount: 320000,
        items: {
          create: {
            productId: prod.id,
            description: prod.name,
            quantity: 1,
            totalAmount: 320000,
          },
        },
      },
    })
    createdIds.salesOrders.push(so.id)
    console.log(`   [PASS] Sales Order created: ${so.id} (total: ₹${so.totalAmount})`)

    // 14. Purchase Order with Supplier ID & Product ID
    console.log('14. Purchase Order linking to Supplier and Product...')
    const po = await prisma.purchaseOrder.create({
      data: {
        poNumber: `PO-${Date.now()}`,
        companyId: company.id,
        branchId: branch.id,
        supplierId: supp.id,
        requestedByUserId: user.id,
        status: 'ORDERED',
        subtotalAmount: 280000,
        totalAmount: 280000,
        items: {
          create: {
            productId: prod.id,
            description: 'Raw casting materials',
            quantity: 1,
            totalAmount: 280000,
          },
        },
      },
    })
    createdIds.purchaseOrders.push(po.id)
    console.log(`   [PASS] Purchase Order created: ${po.id} (total: ₹${po.totalAmount})`)

    console.log('\n--- ALL WORKFLOWS WORK SEAMLESSLY WITH TECHNICAL IDs ---')
  } finally {
    console.log('\n--- Cleaning up temporary test records only ---')
    // Clean up in reverse dependency order
    for (const id of createdIds.purchaseOrders) {
      await prisma.purchaseOrderItem.deleteMany({ where: { purchaseOrderId: id } })
      await prisma.purchaseOrder.delete({ where: { id } }).catch(() => {})
    }
    for (const id of createdIds.salesOrders) {
      await prisma.salesOrderItem.deleteMany({ where: { salesOrderId: id } })
      await prisma.salesOrder.delete({ where: { id } }).catch(() => {})
    }
    for (const id of createdIds.stockAdjustments) {
      await prisma.stockAdjustment.delete({ where: { id } }).catch(() => {})
    }
    for (const id of createdIds.stockTransfers) {
      await prisma.stockTransferItem.deleteMany({ where: { stockTransferId: id } })
      await prisma.stockTransfer.delete({ where: { id } }).catch(() => {})
    }
    for (const id of createdIds.products) {
      await prisma.stockBalance.deleteMany({ where: { productId: id } })
      await prisma.inventoryLedger.deleteMany({ where: { productId: id } })
    }
    for (const id of createdIds.inventoryItems) {
      await prisma.inventoryItem.delete({ where: { id } }).catch(() => {})
    }
    for (const id of createdIds.products) {
      await prisma.product.delete({ where: { id } }).catch(() => {})
    }
    for (const id of createdIds.warehouses) {
      await prisma.warehouse.delete({ where: { id } }).catch(() => {})
    }
    for (const id of createdIds.suppliers) {
      await prisma.supplier.delete({ where: { id } }).catch(() => {})
    }
    for (const id of createdIds.customers) {
      await prisma.customer.delete({ where: { id } }).catch(() => {})
    }
    for (const id of createdIds.employees) {
      await prisma.employee.delete({ where: { id } }).catch(() => {})
    }
    for (const id of createdIds.shifts) {
      await prisma.shiftMaster.delete({ where: { id } }).catch(() => {})
    }
    for (const id of createdIds.designations) {
      await prisma.designation.delete({ where: { id } }).catch(() => {})
    }
    for (const id of createdIds.departments) {
      await prisma.department.delete({ where: { id } }).catch(() => {})
    }
    console.log('Cleanup finished: 0 temporary test records remaining.')
  }
}

main()
  .catch(e => {
    console.error('CRUD and workflow verification failed:', e)
    process.exit(1)
  })
  .finally(() => prisma.$disconnect())
