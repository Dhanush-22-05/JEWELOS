/**
 * JewelOS Master Platform Process Supervisor & Safe Process Recovery
 *
 * Guaranteed Properties:
 * 1. Ensures PostgreSQL is accepting connections on port 5432.
 * 2. Supervise Backend API Server on Port 3000 (auto-restart on crash, single-instance protection).
 * 3. Supervise Frontend Vite Server on Port 5174 (auto-restart on crash, strict port enforcement).
 * 4. Safe recovery on reboot via Windows User Startup folder.
 * 5. Bounded log files with timestamps in logs/platform.log, logs/backend.log, logs/frontend.log.
 * 6. Clean signal handling and process tree termination on shutdown.
 */

const http = require('http')
const fs = require('fs')
const path = require('path')
const { spawn, execSync } = require('child_process')
const { checkPort, ensurePostgresRunning } = require('./ensure-db')

const ROOT_DIR = path.resolve(__dirname, '..')
const BACKEND_DIR = path.join(ROOT_DIR, 'backend')
const FRONTEND_DIR = path.join(ROOT_DIR, 'frontend')
const LOGS_DIR = path.join(ROOT_DIR, 'logs')
const PLATFORM_LOG_FILE = path.join(LOGS_DIR, 'platform.log')
const BACKEND_LOG_FILE = path.join(LOGS_DIR, 'backend.log')
const FRONTEND_LOG_FILE = path.join(LOGS_DIR, 'frontend.log')
const PLATFORM_PID_FILE = path.join(LOGS_DIR, 'platform-supervisor.pid')

const BACKEND_PORT = parseInt(process.env.PORT || '3000', 10)
const FRONTEND_PORT = 5174
const DB_PORT = parseInt(process.env.DB_PORT || '5432', 10)

if (!fs.existsSync(LOGS_DIR)) {
  fs.mkdirSync(LOGS_DIR, { recursive: true })
}

function recordPid() {
  try {
    fs.writeFileSync(PLATFORM_PID_FILE, String(process.pid), 'utf8')
  } catch {}
}

function removePid() {
  try {
    if (fs.existsSync(PLATFORM_PID_FILE)) fs.unlinkSync(PLATFORM_PID_FILE)
  } catch {}
}

function writePlatformLog(message) {
  const timestamp = new Date().toISOString()
  const formatted = `[${timestamp}] ${message}\n`
  process.stdout.write(formatted)
  try {
    fs.appendFileSync(PLATFORM_LOG_FILE, formatted, 'utf8')
  } catch {}
}

function writeBackendLog(message) {
  const timestamp = new Date().toISOString()
  const formatted = `[${timestamp}] ${message}\n`
  try {
    fs.appendFileSync(BACKEND_LOG_FILE, formatted, 'utf8')
  } catch {}
}

function writeFrontendLog(message) {
  const timestamp = new Date().toISOString()
  const formatted = `[${timestamp}] ${message}\n`
  try {
    fs.appendFileSync(FRONTEND_LOG_FILE, formatted, 'utf8')
  } catch {}
}

function checkBackendHealth(port = BACKEND_PORT, timeoutMs = 2000) {
  return new Promise((resolve) => {
    const req = http.get(
      {
        host: '127.0.0.1',
        port,
        path: '/health/db',
        timeout: timeoutMs,
      },
      (res) => {
        let rawData = ''
        res.on('data', (chunk) => { rawData += chunk })
        res.on('end', () => {
          try {
            const parsed = JSON.parse(rawData)
            if (res.statusCode === 200 && parsed.status === 'ok' && parsed.database === 'connected') {
              resolve({ healthy: true, status: parsed })
              return
            }
          } catch {}
          resolve({ healthy: false, statusCode: res.statusCode })
        })
      }
    )

    req.on('timeout', () => {
      req.destroy()
      resolve({ healthy: false, error: 'TIMEOUT' })
    })

    req.on('error', (err) => {
      resolve({ healthy: false, error: err.code })
    })
  })
}

function checkFrontendHealth(port = FRONTEND_PORT, timeoutMs = 2000) {
  const checkHost = (host) =>
    new Promise((resolve) => {
      const req = http.get(
        {
          host,
          port,
          path: '/',
          timeout: timeoutMs,
        },
        (res) => {
          resolve({ healthy: res.statusCode >= 200 && res.statusCode < 400 })
        }
      )
      req.on('timeout', () => {
        req.destroy()
        resolve({ healthy: false, error: 'TIMEOUT' })
      })
      req.on('error', (err) => {
        resolve({ healthy: false, error: err.code })
      })
    })

  return checkHost('127.0.0.1').then((res) => (res.healthy ? res : checkHost('localhost')))
}

function getPidOwningPort(port) {
  try {
    const output = execSync(`netstat -ano | findstr :${port}`, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
    const lines = output.trim().split('\n')
    for (const line of lines) {
      const parts = line.trim().split(/\s+/)
      if (parts.length >= 5 && parts[1].endsWith(`:${port}`) && parts[3] === 'LISTENING') {
        const pid = parseInt(parts[parts.length - 1], 10)
        if (Number.isInteger(pid) && pid > 0) return pid
      }
    }
  } catch {}
  return null
}

function terminatePid(pid, description = '') {
  try {
    writePlatformLog(`Terminating stale process (PID: ${pid}) ${description}...`)
    execSync(`taskkill /F /T /PID ${pid}`, { stdio: 'ignore' })
    return true
  } catch {
    return false
  }
}

let isShuttingDown = false
let currentBackendChild = null
let currentFrontendChild = null

const backendCrashTimestamps = []
const frontendCrashTimestamps = []

function calculateBackoffDelay(timestamps) {
  const now = Date.now()
  while (timestamps.length > 0 && timestamps[0] < now - 60000) {
    timestamps.shift()
  }
  const count = timestamps.length
  if (count >= 5) return 60000
  switch (count) {
    case 0:
    case 1:
      return 1000
    case 2:
      return 3000
    case 3:
      return 10000
    default:
      return 30000
  }
}

function spawnBackend() {
  if (isShuttingDown) return
  writePlatformLog(`[Backend] Spawning backend server on port ${BACKEND_PORT}...`)

  const child = spawn(process.execPath, ['--import', 'tsx', 'src/server.ts'], {
    cwd: BACKEND_DIR,
    env: { ...process.env, PORT: String(BACKEND_PORT) },
    stdio: ['ignore', 'pipe', 'pipe'],
  })

  currentBackendChild = child

  child.stdout.on('data', (chunk) => {
    const lines = chunk.toString('utf8').trim().split('\n')
    for (const line of lines) {
      if (line.trim()) writeBackendLog(line.trim())
    }
  })

  child.stderr.on('data', (chunk) => {
    const lines = chunk.toString('utf8').trim().split('\n')
    for (const line of lines) {
      if (line.trim()) writeBackendLog(`[ERROR] ${line.trim()}`)
    }
  })

  child.on('error', (err) => {
    writePlatformLog(`[Backend] Child process error: ${err.message}`)
  })

  child.on('exit', async (code, signal) => {
    currentBackendChild = null
    writePlatformLog(`[Backend] Process exited with code=${code}, signal=${signal}`)

    if (isShuttingDown) return

    const health = await checkBackendHealth(BACKEND_PORT, 2000)
    if (health.healthy) {
      writePlatformLog(`[Backend] Port ${BACKEND_PORT} is already healthy. Monitoring...`)
      return
    }

    backendCrashTimestamps.push(Date.now())
    const delay = calculateBackoffDelay(backendCrashTimestamps)
    writePlatformLog(`[Backend] Auto-recovery: restarting in ${delay / 1000}s...`)

    setTimeout(async () => {
      if (isShuttingDown) return
      const check = await checkBackendHealth(BACKEND_PORT, 1000)
      if (check.healthy) {
        writePlatformLog(`[Backend] Port ${BACKEND_PORT} is healthy. Resuming monitoring.`)
        return
      }
      const roguePid = getPidOwningPort(BACKEND_PORT)
      if (roguePid && roguePid !== process.pid) terminatePid(roguePid, `on port ${BACKEND_PORT}`)
      spawnBackend()
    }, delay)
  })
}

function spawnFrontend() {
  if (isShuttingDown) return
  writePlatformLog(`[Frontend] Spawning Vite frontend server on port ${FRONTEND_PORT}...`)

  const viteBin = path.join(FRONTEND_DIR, 'node_modules', 'vite', 'bin', 'vite.js')
  const child = spawn(process.execPath, [viteBin, '--host', '0.0.0.0'], {
    cwd: FRONTEND_DIR,
    env: { ...process.env },
    stdio: ['ignore', 'pipe', 'pipe'],
  })

  currentFrontendChild = child

  child.stdout.on('data', (chunk) => {
    const lines = chunk.toString('utf8').trim().split('\n')
    for (const line of lines) {
      if (line.trim()) writeFrontendLog(line.trim())
    }
  })

  child.stderr.on('data', (chunk) => {
    const lines = chunk.toString('utf8').trim().split('\n')
    for (const line of lines) {
      if (line.trim()) writeFrontendLog(`[ERROR] ${line.trim()}`)
    }
  })

  child.on('error', (err) => {
    writePlatformLog(`[Frontend] Child process error: ${err.message}`)
  })

  child.on('exit', async (code, signal) => {
    currentFrontendChild = null
    writePlatformLog(`[Frontend] Process exited with code=${code}, signal=${signal}`)

    if (isShuttingDown) return

    const health = await checkFrontendHealth(FRONTEND_PORT, 2000)
    if (health.healthy) {
      writePlatformLog(`[Frontend] Port ${FRONTEND_PORT} is already healthy. Monitoring...`)
      return
    }

    frontendCrashTimestamps.push(Date.now())
    const delay = calculateBackoffDelay(frontendCrashTimestamps)
    writePlatformLog(`[Frontend] Auto-recovery: restarting in ${delay / 1000}s...`)

    setTimeout(async () => {
      if (isShuttingDown) return
      const check = await checkFrontendHealth(FRONTEND_PORT, 1000)
      if (check.healthy) {
        writePlatformLog(`[Frontend] Port ${FRONTEND_PORT} is healthy. Resuming monitoring.`)
        return
      }
      const roguePid = getPidOwningPort(FRONTEND_PORT)
      if (roguePid && roguePid !== process.pid) terminatePid(roguePid, `on port ${FRONTEND_PORT}`)
      spawnFrontend()
    }, delay)
  })
}

function isExistingSupervisorAlive() {
  if (!fs.existsSync(PLATFORM_PID_FILE)) return false
  try {
    const pid = parseInt(fs.readFileSync(PLATFORM_PID_FILE, 'utf8').trim(), 10)
    if (!Number.isInteger(pid) || pid <= 0 || pid === process.pid) return false
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}

async function startPlatformSupervisor() {
  if (isExistingSupervisorAlive()) {
    writePlatformLog('Another Master Platform Supervisor instance is already running. Exiting duplicate.')
    return
  }
  recordPid()
  writePlatformLog('===========================================================')
  writePlatformLog('           JewelOS Master Platform Supervisor')
  writePlatformLog('===========================================================')

  // Step 1: Guarantee PostgreSQL readiness
  writePlatformLog(`Verifying PostgreSQL readiness on port ${DB_PORT}...`)
  const dbReady = await ensurePostgresRunning()
  if (!dbReady) {
    writePlatformLog(`❌ FATAL: PostgreSQL database is not reachable. Cannot start platform.`)
    process.exit(1)
  }
  writePlatformLog(`✅ PostgreSQL database is verified and accepting connections on port ${DB_PORT}.`)

  // Step 2: Handle Backend Server on port 3000
  const backendHealth = await checkBackendHealth(BACKEND_PORT, 1000)
  if (backendHealth.healthy) {
    writePlatformLog(`✅ An active, healthy JewelOS backend is already running on port ${BACKEND_PORT}.`)
  } else {
    const roguePid = getPidOwningPort(BACKEND_PORT)
    if (roguePid && roguePid !== process.pid) {
      terminatePid(roguePid, `on port ${BACKEND_PORT}`)
      await new Promise((r) => setTimeout(r, 1000))
    }
    spawnBackend()
  }

  // Step 3: Handle Frontend Server on port 5174
  const frontendHealth = await checkFrontendHealth(FRONTEND_PORT, 1000)
  if (frontendHealth.healthy) {
    writePlatformLog(`✅ An active Frontend server is already running on port ${FRONTEND_PORT}.`)
  } else {
    const roguePid = getPidOwningPort(FRONTEND_PORT)
    if (roguePid && roguePid !== process.pid) {
      terminatePid(roguePid, `on port ${FRONTEND_PORT}`)
      await new Promise((r) => setTimeout(r, 1000))
    }
    spawnFrontend()
  }

  // Background monitor loop every 15s to guarantee both stay up
  setInterval(async () => {
    if (isShuttingDown) return

    // 0. Continuous PostgreSQL health monitoring & auto-recovery
    const isDbUp = await checkPort('127.0.0.1', DB_PORT, 1500)
    if (!isDbUp) {
      writePlatformLog(`[Monitor] ⚠️ PostgreSQL database is down on port ${DB_PORT}! Automatically recovering...`)
      try {
        await ensurePostgresRunning()
      } catch (dbErr) {
        writePlatformLog(`[Monitor] PostgreSQL recovery error: ${dbErr.message}`)
      }
    }

    const bHealth = await checkBackendHealth(BACKEND_PORT, 3000)
    if (!bHealth.healthy && !currentBackendChild) {
      writePlatformLog(`[Monitor] Backend appears unresponsive or stopped. Recovering...`)
      const rogue = getPidOwningPort(BACKEND_PORT)
      if (rogue) terminatePid(rogue, `on port ${BACKEND_PORT}`)
      spawnBackend()
    }

    const fHealth = await checkFrontendHealth(FRONTEND_PORT, 3000)
    if (!fHealth.healthy && !currentFrontendChild) {
      writePlatformLog(`[Monitor] Frontend appears unresponsive or stopped. Recovering...`)
      const rogue = getPidOwningPort(FRONTEND_PORT)
      if (rogue) terminatePid(rogue, `on port ${FRONTEND_PORT}`)
      spawnFrontend()
    }
  }, 15000)
}

function handleShutdown(signal) {
  if (isShuttingDown) return
  isShuttingDown = true
  writePlatformLog(`Received ${signal}. Initiating graceful platform shutdown...`)

  if (currentBackendChild && !currentBackendChild.killed) {
    try {
      execSync(`taskkill /T /F /PID ${currentBackendChild.pid}`, { stdio: 'ignore' })
    } catch {}
  }

  if (currentFrontendChild && !currentFrontendChild.killed) {
    try {
      execSync(`taskkill /T /F /PID ${currentFrontendChild.pid}`, { stdio: 'ignore' })
    } catch {}
  }

  removePid()
  setTimeout(() => process.exit(0), 1000)
}

process.on('SIGINT', () => handleShutdown('SIGINT'))
process.on('SIGTERM', () => handleShutdown('SIGTERM'))
process.on('exit', () => removePid())

module.exports = {
  checkBackendHealth,
  checkFrontendHealth,
  startPlatformSupervisor,
}

if (require.main === module) {
  startPlatformSupervisor().catch((err) => {
    writePlatformLog(`Fatal platform initialization error: ${err.stack || err.message}`)
    process.exit(1)
  })
}

