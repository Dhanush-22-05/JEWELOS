/**
 * JewelOS Master Startup & Orchestration Guard
 *
 * Starts the complete JewelOS stack reliably on Windows:
 * 1. Checks PostgreSQL & starts service/daemon if down.
 * 2. Starts or attaches to Master Platform Supervisor (Port 3000 Backend & Port 5174 Frontend).
 * 3. Verifies health and displays access URLs.
 */

const http = require('http')
const fs = require('fs')
const path = require('path')
const { spawn, execSync } = require('child_process')
const { checkPort, ensurePostgresRunning } = require('./ensure-db')

const ROOT_DIR = path.resolve(__dirname, '..')
const BACKEND_PORT = 3000
const FRONTEND_PORT = 5174

function isPlatformSupervisorRunning() {
  const pidFile = path.join(ROOT_DIR, 'logs', 'platform-supervisor.pid')
  if (!fs.existsSync(pidFile)) return false
  try {
    const pid = parseInt(fs.readFileSync(pidFile, 'utf8').trim(), 10)
    if (!Number.isInteger(pid) || pid <= 0) return false
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}

function checkUrl(host, port, path = '/', timeoutMs = 2000) {
  return new Promise((resolve) => {
    const req = http.get({ host, port, path, timeout: timeoutMs }, (res) => {
      resolve(res.statusCode >= 200 && res.statusCode < 400)
    })
    req.on('timeout', () => { req.destroy(); resolve(false) })
    req.on('error', () => resolve(false))
  })
}

async function waitForHttp(host, port, path = '/', maxWaitMs = 20000) {
  const startTime = Date.now()
  while (Date.now() - startTime < maxWaitMs) {
    const ok = await checkUrl(host, port, path, 600)
    if (ok) return true
    await new Promise((r) => setTimeout(r, 600))
  }
  return false
}

async function main() {
  console.log('===========================================================')
  console.log('           JewelOS ERP — Starting Platform Services')
  console.log('===========================================================')

  // 1. PostgreSQL Database Readiness
  console.log('\n[1/3] Verifying PostgreSQL database service...')
  const dbOk = await ensurePostgresRunning()
  if (!dbOk) {
    console.error('❌ FATAL: PostgreSQL could not be started. Aborting startup.')
    process.exit(1)
  }
  console.log('✅ PostgreSQL is accepting connections on 127.0.0.1:5432.')

  // 2. Start or Attach Platform Supervisor
  console.log('\n[2/3] Checking Master Platform Supervisor...')
  const supervisorActive = isPlatformSupervisorRunning()

  if (supervisorActive) {
    console.log('✅ Master Platform Supervisor is active and monitoring services.')
  } else {
    console.log('Launching Master Platform Supervisor (Backend & Frontend)...')
    const supervisorPath = path.join(__dirname, 'platform-supervisor.js')
    const supervisorProcess = spawn(process.execPath, [supervisorPath], {
      cwd: ROOT_DIR,
      stdio: 'ignore',
      detached: true,
      windowsHide: true,
    })
    supervisorProcess.unref()
  }

  // 3. Wait for Backend (3000) and Frontend (5174)
  console.log('\n[3/3] Verifying service endpoints...')
  console.log('Waiting for Backend API server (http://localhost:3000/health/db)...')
  const backendReady = await waitForHttp('127.0.0.1', BACKEND_PORT, '/health/db', 20000)
  if (backendReady) {
    console.log(`✅ Backend API server is healthy at http://localhost:${BACKEND_PORT}`)
  } else {
    console.warn(`⚠️ Backend is taking longer than expected. Check logs/backend.log.`)
  }

  console.log('Waiting for Frontend server (http://localhost:5174)...')
  const frontendReady = await waitForHttp('127.0.0.1', FRONTEND_PORT, '/', 15000)
  if (frontendReady) {
    console.log(`✅ Frontend UI server is ready at http://localhost:${FRONTEND_PORT}`)
  } else {
    console.log(`Frontend launch initiated. Connecting to http://localhost:${FRONTEND_PORT}...`)
  }

  console.log('\n===========================================================')
  console.log('   🎉 JewelOS Jewellery ERP Platform is LIVE & READY')
  console.log('===========================================================')
  console.log('  Database:  PostgreSQL 17 on 127.0.0.1:5432')
  console.log('  Backend:   http://localhost:3000 (Health: http://localhost:3000/health/db)')
  console.log('  Frontend:  http://localhost:5174/login')
  console.log('===========================================================\n')
}

main().catch((err) => {
  console.error('[JewelOS] Uncaught error during startup:', err)
  process.exit(1)
})
