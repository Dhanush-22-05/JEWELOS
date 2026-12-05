import { PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()

async function main() {
  console.log('=== JEWELOS DATABASE SAFETY & COLUMN VERIFICATION ===\n')

  // 1. Record counts
  console.log('--- Table Record Counts ---')
  const counts = {
    Company: await prisma.company.count(),
    User: await prisma.user.count(),
    Branch: await prisma.branch.count(),
    Department: await prisma.department.count(),
    Designation: await prisma.designation.count(),
    Employee: await prisma.employee.count(),
    ShiftMaster: await prisma.shiftMaster.count(),
    Customer: await prisma.customer.count(),
    Supplier: await prisma.supplier.count(),
    Warehouse: await prisma.warehouse.count(),
    ProductCategory: await prisma.productCategory.count(),
    Product: await prisma.product.count(),
    InventoryItem: await prisma.inventoryItem.count(),
    Tag: await prisma.tag.count(),
    AttendanceRecord: await prisma.attendanceRecord.count(),
    LeaveRequest: await prisma.leaveRequest.count(),
    PayrollRecord: await prisma.payrollRecord.count(),
    SalesOrder: await prisma.salesOrder.count(),
    PurchaseOrder: await prisma.purchaseOrder.count(),
  }

  for (const [table, count] of Object.entries(counts)) {
    console.log(`  ${table.padEnd(20)}: ${count} rows`)
  }

  // 2. Physical PostgreSQL column inspection
  console.log('\n--- PostgreSQL Schema Physical Column Inspection ---')
  const columnsToCheck = [
    { table: 'Employee', column: 'employeeCode' },
    { table: 'Department', column: 'code' },
    { table: 'Designation', column: 'code' },
    { table: 'ShiftMaster', column: 'code' },
    { table: 'Customer', column: 'customerNo' },
    { table: 'Supplier', column: 'supplierCode' },
    { table: 'Product', column: 'productCode' },
    { table: 'Warehouse', column: 'code' },
    { table: 'Branch', column: 'code' },
    { table: 'ProductCategory', column: 'code' },
    { table: 'Tag', column: 'sku' },
    { table: 'Tag', column: 'designCode' },
  ]

  let anyUnexpectedFound = false
  for (const check of columnsToCheck) {
    const result: any[] = await prisma.$queryRawUnsafe(`
      SELECT column_name, data_type 
      FROM information_schema.columns 
      WHERE table_name = '${check.table}' AND column_name = '${check.column}'
    `)
    if (result.length > 0) {
      console.log(`  [FOUND IN POSTGRESQL] ${check.table}.${check.column} still exists!`)
      anyUnexpectedFound = true
    } else {
      console.log(`  [CONFIRMED REMOVED]   ${check.table}.${check.column} does NOT exist in PostgreSQL`)
    }
  }

  // Also check existing columns on these tables
  console.log('\n--- Retained Essential Columns on Key Tables in PostgreSQL ---')
  const sampleTables = ['Employee', 'Department', 'Designation', 'Customer', 'Supplier', 'Product', 'Warehouse', 'Branch', 'ShiftMaster']
  for (const table of sampleTables) {
    const cols: any[] = await prisma.$queryRawUnsafe(`
      SELECT column_name 
      FROM information_schema.columns 
      WHERE table_name = '${table}'
      ORDER BY ordinal_position
    `)
    console.log(`  ${table}: [${cols.map(c => c.column_name).join(', ')}]`)
  }

  // 3. Inspect Foreign Key Constraints
  console.log('\n--- Foreign Key Integrity ---')
  const fks: any[] = await prisma.$queryRawUnsafe(`
    SELECT
      tc.table_name, 
      kcu.column_name, 
      ccu.table_name AS foreign_table_name,
      ccu.column_name AS foreign_column_name 
    FROM information_schema.table_constraints AS tc 
    JOIN information_schema.key_column_usage AS kcu
      ON tc.constraint_name = kcu.constraint_name
      AND tc.table_schema = kcu.table_schema
    JOIN information_schema.constraint_column_usage AS ccu
      ON ccu.constraint_name = tc.constraint_name
      AND ccu.table_schema = tc.table_schema
    WHERE tc.constraint_type = 'FOREIGN KEY'
      AND tc.table_name IN ('Employee', 'Customer', 'Supplier', 'Product', 'Warehouse', 'Department')
    ORDER BY tc.table_name, kcu.column_name
  `)
  for (const fk of fks) {
    console.log(`  ${fk.table_name}.${fk.column_name} -> ${fk.foreign_table_name}.${fk.foreign_column_name}`)
  }

  console.log(`\nVerification finished. Unexpected columns found: ${anyUnexpectedFound ? 'YES' : 'NONE'}`)
}

main()
  .catch(e => {
    console.error('Verification failed:', e)
    process.exit(1)
  })
  .finally(() => prisma.$disconnect())

