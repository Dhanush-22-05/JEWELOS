import fs from 'fs'
import path from 'path'

const searchTerms = [
  'employeeCode',
  'employee_code',
  'departmentCode',
  'department_code',
  'designationCode',
  'designation_code',
  'shiftCode',
  'shift_code',
  'customerCode',
  'customer_code',
  'customerNo',
  'customer_no',
  'supplierCode',
  'supplier_code',
  'productCode',
  'product_code',
  'karigarCode',
  'karigar_code',
  'karigarNo',
  'karigar_no',
  'branchCode',
  'branch_code',
  'warehouseCode',
  'warehouse_code',
  'storeCode',
  'store_code',
  'designCode',
  'design_code',
  'Employee Code',
  'Department Code',
  'Designation Code',
  'Shift Code',
  'Customer Code',
  'Customer No',
  'Supplier Code',
  'Product Code',
  'Karigar Code',
  'Karigar No',
  'Branch Code',
  'Warehouse Code',
  'Store Code',
  'Design Code',
]

interface Result {
  term: string
  backendSrc: number
  frontendSrc: number
  prismaSchema: number
  migrations: number
  matches: { file: string; line: number; text: string }[]
}

function scanDir(dir: string, fileList: string[] = []): string[] {
  const files = fs.readdirSync(dir)
  for (const file of files) {
    if (file === 'node_modules' || file === '.git' || file === 'dist' || file === '.next' || file === 'build') continue
    const fullPath = path.join(dir, file)
    const stat = fs.statSync(fullPath)
    if (stat.isDirectory()) {
      scanDir(fullPath, fileList)
    } else if (/\.(ts|tsx|js|jsx|prisma|sql|json|md)$/.test(file)) {
      fileList.push(fullPath)
    }
  }
  return fileList
}

async function main() {
  const backendFiles = scanDir('D:\\JEWELOS\\backend')
  const frontendFiles = scanDir('D:\\JEWELOS\\frontend')
  const allFiles = [...backendFiles, ...frontendFiles]

  console.log(`Total files scanned: ${allFiles.length}`)

  const summary: Record<string, { backendSrc: number; frontendSrc: number; prismaSchema: number; migrations: number; other: number; details: string[] }> = {}

  for (const term of searchTerms) {
    summary[term] = { backendSrc: 0, frontendSrc: 0, prismaSchema: 0, migrations: 0, other: 0, details: [] }
  }

  for (const filePath of allFiles) {
    // skip audit and temp verify scripts
    if (filePath.includes('audit_business_codes.ts')) continue

    const content = fs.readFileSync(filePath, 'utf-8')
    const lines = content.split('\n')

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i]
      if (!line) continue
      for (const term of searchTerms) {
        if (line.includes(term)) {
          const isBackendSrc = filePath.includes('\\backend\\src\\')
          const isFrontendSrc = filePath.includes('\\frontend\\src\\')
          const isPrismaSchema = filePath.endsWith('schema.prisma')
          const isMigration = filePath.includes('\\prisma\\migrations\\')

          const entry = summary[term]
          if (entry) {
            if (isBackendSrc) entry.backendSrc++
            else if (isFrontendSrc) entry.frontendSrc++
            else if (isPrismaSchema) entry.prismaSchema++
            else if (isMigration) entry.migrations++
            else entry.other++

            entry.details.push(`${filePath.replace('D:\\JEWELOS\\', '')}:${i + 1}: ${line.trim().slice(0, 100)}`)
          }
        }
      }
    }
  }

  console.log('\n=== AUDIT RESULTS TABLE ===')
  console.log('| Search Term | Backend src | Frontend src | Prisma Schema | Migrations | Active Dependency? |')
  console.log('|---|---|---|---|---|---|')

  for (const [term, data] of Object.entries(summary)) {
    const active = (data.backendSrc + data.frontendSrc + data.prismaSchema) > 0 ? 'YES (ACTION NEEDED)' : 'No'
    console.log(`| ${term.padEnd(20)} | ${String(data.backendSrc).padEnd(11)} | ${String(data.frontendSrc).padEnd(12)} | ${String(data.prismaSchema).padEnd(13)} | ${String(data.migrations).padEnd(10)} | ${active} |`)
    if (data.backendSrc > 0 || data.frontendSrc > 0 || data.prismaSchema > 0) {
      for (const d of data.details) {
        if (!d.includes('migrations\\') && !d.includes('verify_')) {
          console.log(`   -> Active match: ${d}`)
        }
      }
    }
  }

  // Also check SKU specifically
  console.log('\n=== SKU AUDIT ===')
  let skuBackendSrc = 0
  let skuFrontendSrc = 0
  let skuPrisma = 0
  for (const filePath of allFiles) {
    if (filePath.includes('audit_business_codes.ts') || filePath.includes('node_modules')) continue
    const content = fs.readFileSync(filePath, 'utf-8')
    const lines = content.split('\n')
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i]
      if (line && /\bsku\b/i.test(line)) {
        if (filePath.includes('\\backend\\src\\')) skuBackendSrc++
        else if (filePath.includes('\\frontend\\src\\')) skuFrontendSrc++
        else if (filePath.endsWith('schema.prisma')) skuPrisma++
      }
    }
  }
  console.log(`SKU references: Backend src = ${skuBackendSrc}, Frontend src = ${skuFrontendSrc}, Prisma = ${skuPrisma}`)
}

main().catch(console.error)
