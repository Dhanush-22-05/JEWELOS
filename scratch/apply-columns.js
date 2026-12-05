const { PrismaClient } = require('../backend/node_modules/@prisma/client')
const prisma = new PrismaClient()

async function main() {
  const cols = await prisma.$queryRawUnsafe(`
    SELECT column_name, data_type 
    FROM information_schema.columns 
    WHERE table_name = 'Employee'
  `)
  console.log('Columns in Employee table:', cols.map(c => c.column_name))

  console.log('Adding isKarigar and specialization...')
  await prisma.$executeRawUnsafe(`ALTER TABLE "Employee" ADD COLUMN IF NOT EXISTS "isKarigar" BOOLEAN NOT NULL DEFAULT false;`)
  await prisma.$executeRawUnsafe(`ALTER TABLE "Employee" ADD COLUMN IF NOT EXISTS "specialization" TEXT;`)
  await prisma.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS "Employee_companyId_isKarigar_idx" ON "Employee"("companyId", "isKarigar");`)
  await prisma.$executeRawUnsafe(`
    UPDATE "Employee"
    SET "isKarigar" = true,
        "specialization" = COALESCE("specialization", 'Goldsmith / Master Artisan')
    WHERE "id" IN (
        SELECT DISTINCT "employeeId" FROM "JobCard" WHERE "employeeId" IS NOT NULL
    );
  `)
  console.log('Done adding columns and backfilling.')
  const count = await prisma.employee.count({ where: { isKarigar: true } })
  console.log('Employees with isKarigar = true:', count)
}

main().catch(console.error).finally(() => prisma.$disconnect())

