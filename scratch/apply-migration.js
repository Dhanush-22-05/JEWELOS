const fs = require('fs')
const path = require('path')
const { PrismaClient } = require('../backend/node_modules/@prisma/client')
const prisma = new PrismaClient()

async function main() {
  const sql = fs.readFileSync(path.join(__dirname, '../backend/prisma/migrations/20261104180000_permanent_employee_karigar/migration.sql'), 'utf8')
  const statements = sql
    .split(';')
    .map(s => s.trim())
    .filter(s => s.length > 0 && !s.startsWith('--'))

  for (const stmt of statements) {
    console.log('Executing:', stmt.slice(0, 60), '...')
    await prisma.$executeRawUnsafe(stmt)
  }
  console.log('Migration successfully applied.')

  // Also record migration in _prisma_migrations table
  const migrationName = '20261104180000_permanent_employee_karigar'
  try {
    await prisma.$executeRawUnsafe(`
      INSERT INTO "_prisma_migrations" ("id", "checksum", "finished_at", "migration_name", "logs", "rolled_back_at", "started_at", "applied_steps_count")
      VALUES ('${migrationName}', 'manual-apply', NOW(), '${migrationName}', NULL, NULL, NOW(), 1)
      ON CONFLICT ("id") DO NOTHING;
    `)
  } catch (err) {
    console.log('Migration record notice:', err.message)
  }

  const count = await prisma.employee.count({ where: { isKarigar: true } })
  console.log('Employees with isKarigar = true:', count)
}

main().catch(console.error).finally(() => prisma.$disconnect())
