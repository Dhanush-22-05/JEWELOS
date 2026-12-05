const path = require('path')
require('dotenv').config({ path: path.resolve(__dirname, '../../.env') })
const { execSync } = require('child_process')

console.log('[Migration Deploy] DATABASE_URL loaded:', Boolean(process.env.DATABASE_URL))
console.log('[Migration Deploy] DIRECT_URL loaded:', Boolean(process.env.DIRECT_URL))

const backendDir = path.resolve(__dirname, '../../')
const prismaCli = path.resolve(backendDir, 'node_modules/prisma/build/index.js')

try {
  console.log('[Migration Deploy] Running prisma migrate deploy using local CLI:', prismaCli)
  execSync(`node "${prismaCli}" migrate deploy --schema="${path.resolve(backendDir, 'prisma/schema.prisma')}"`, {
    env: process.env,
    stdio: 'inherit',
    cwd: backendDir,
  })
  console.log('[Migration Deploy] Migrations deployed successfully.')
} catch (err) {
  console.error('[Migration Deploy] Migration deploy failed:', err.message)
  process.exit(1)
}
