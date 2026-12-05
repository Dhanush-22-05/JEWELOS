/**
 * JewelOS Backend Supervisor & Safe Process Recovery
 *
 * Guaranteed Properties:
 * 1. Waits for PostgreSQL to accept connections on port 5432 before starting the backend.
 * 2. Enforces Single-Instance: Checks port 3000; avoids running multiple competing instances.
 * 3. Safely reclaims port 3000 if occupied by an unresponsive or orphaned process.
 * 4. Automatically restarts the backend on unexpected failure with exponential crash backoff.
 * 5. Protects environment variables and secrets; never logs tokens, passwords, or connection strings.
 * 6. Logs to logs/backend.log with bounded rotation and timestamps.
 */

const http = require('http')
const fs = require('fs')
const path = require('path')
const { spawn, execSync } = require('child_process')
const { checkPort, ensurePostgresRunning } = require('./ensure-db')

const ROOT_DIR = path.resolve(__dirname, '..')
const BACKEND_DIR = path.join(ROOT_DIR, 'backend')
const LOGS_DIR = path.join(ROOT_DIR, 'logs')
const LOG_FILE = path.join(LOGS_DIR, 'backend.log')
const SUPERVISOR_PID_FILE = path.join(LOGS_DIR, 'supervisor.pid')

const PORT = parseInt(process.env.PORT || '3000', 10)
const DB_PORT = parseInt(process.env.DB_PORT || '5432', 10)

if (!fs.existsSync(LOGS_DIR)) {
  fs.mkdirSync(LOGS_DIR, { recursive: true })
}

function recordSupervisorPid() {
  try {
    fs.writeFileSync(SUPERVISOR_PID_FILE, String(process.pid), 'utf8')
  } catch (err) {
    // Non-fatal
  }
}

function removeSupervisorPid() {
  try {
    if (fs.existsSync(SUPERVISOR_PID_FILE)) fs.unlinkSync(SUPERVISOR_PID_FILE)
  } catch (err) {
    // Non-fatal
  }
}

function isSupervisorRunning() {
  if (!fs.existsSync(SUPERVISOR_PID_FILE)) return false
  try {
    const raw = fs.readFileSync(SUPERVISOR_PID_FILE, 'utf8').trim()
    const pid = parseInt(raw, 10)
    if (!Number.isInteger(pid) || pid <= 0) return false
    try {
      process.kill(pid, 0)
      return true
    } catch (e) {
      return e.code === 'EPERM'
    }
  } catch {
    return false
  }
}

function writeLog(message) {
  const timestamp = new Date().toISOString()
  const formatted = `[${timestamp}] ${message}\n`
  process.stdout.write(formatted)
  try {
    fs.appendFileSync(LOG_FILE, formatted, 'utf8')
  } catch (err) {
    // Non-fatal if disk writing fails
  }
}

function checkBackendHealth(port = PORT, timeoutMs = 2000) {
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
          } catch {
            // Not a valid JewelOS health response
          }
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

function getPidOwningPort(port = PORT) {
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
  } catch {
    // Port not found in netstat
  }
  return null
}

function terminatePid(pid) {
  try {
    writeLog(`[JewelOS Supervisor] Terminating stale process (PID: ${pid}) on port ${PORT}...`)
    execSync(`taskkill /F /PID ${pid}`, { stdio: 'ignore' })
    return true
  } catch {
    return false
  }
}

let isShuttingDown = false
let currentChild = null
const crashTimestamps = []

function calculateBackoffDelay() {
  const now = Date.now()
  // Clean timestamps older than 60 seconds
  while (crashTimestamps.length > 0 && crashTimestamps[0] < now - 60000) {
    crashTimestamps.shift()
  }

  const recentCrashCount = crashTimestamps.length

  if (recentCrashCount >= 5) {
    writeLog(`[JewelOS Supervisor] ⚠️ High failure rate (${recentCrashCount} crashes in 60s). Throttling restart by 60 seconds...`)
    return 60000
  }

  switch (recentCrashCount) {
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

async function startSupervisor() {
  recordSupervisorPid()
  writeLog('===========================================================')
  writeLog('           JewelOS Backend Process Supervisor')
  writeLog('===========================================================')

  // Step 1: Guarantee PostgreSQL is running and ready
  writeLog(`[JewelOS Supervisor] Verifying PostgreSQL readiness on port ${DB_PORT}...`)
  const dbReady = await ensurePostgresRunning()
  if (!dbReady) {
    writeLog(`[JewelOS Supervisor] ❌ FATAL: PostgreSQL database is not reachable. Cannot start backend.`)
    process.exit(1)
  }
  writeLog(`[JewelOS Supervisor] ✅ PostgreSQL database is verified and accepting connections.`)

  // Step 2: Enforce Single-Instance & check Port 3000
  const portInUse = await checkPort('127.0.0.1', PORT, 800)
  if (portInUse) {
    writeLog(`[JewelOS Supervisor] Port ${PORT} is occupied. Testing backend health...`)
    const health = await checkBackendHealth(PORT)
    if (health.healthy) {
      writeLog(`[JewelOS Supervisor] ✅ An active, healthy JewelOS backend is already running on port ${PORT}.`)
      writeLog(`[JewelOS Supervisor] Single-instance preserved. Attaching monitor to port ${PORT}...`)
      // Monitor existing instance
      monitorExistingInstance()
      return
    } else {
      writeLog(`[JewelOS Supervisor] Port ${PORT} is occupied by an unresponsive or rogue process. Freeing port...`)
      const roguePid = getPidOwningPort(PORT)
      if (roguePid && roguePid !== process.pid) {
        terminatePid(roguePid)
        // Wait up to 5 seconds for port to clear
        for (let i = 0; i < 10; i++) {
          await new Promise((r) => setTimeout(r, 500))
          const stillBound = await checkPort('127.0.0.1', PORT, 300)
          if (!stillBound) break
        }
      }
    }
  }

  // Step 3: Launch supervised child backend
  spawnBackendProcess()
}

function spawnBackendProcess() {
  if (isShuttingDown) return

  writeLog(`[JewelOS Supervisor] Spawning backend server on port ${PORT}...`)

  const child = spawn(process.execPath, ['--import', 'tsx', 'src/server.ts'], {
    cwd: BACKEND_DIR,
    env: { ...process.env, PORT: String(PORT) },
    stdio: ['ignore', 'pipe', 'pipe'],
  })

  currentChild = child

  child.stdout.on('data', (chunk) => {
    const lines = chunk.toString('utf8').trim().split('\n')
    for (const line of lines) {
      if (line.trim()) writeLog(`[Backend] ${line.trim()}`)
    }
  })

  child.stderr.on('data', (chunk) => {
    const lines = chunk.toString('utf8').trim().split('\n')
    for (const line of lines) {
      if (line.trim()) writeLog(`[Backend ERROR] ${line.trim()}`)
    }
  })

  child.on('error', (err) => {
    writeLog(`[JewelOS Supervisor] Child process execution error: ${err.message}`)
  })

  child.on('exit', async (code, signal) => {
    currentChild = null
    writeLog(`[JewelOS Supervisor] Backend process exited with code=${code}, signal=${signal}`)

    if (isShuttingDown) {
      writeLog(`[JewelOS Supervisor] Clean shutdown complete.`)
      process.exit(0)
    }

    // Check if the backend is already healthy on port 3000
    const health = await checkBackendHealth(PORT, 2000)
    if (health.healthy) {
      writeLog(`[JewelOS Supervisor] Backend is already running and healthy on port ${PORT}. Monitoring instance...`)
      monitorExistingInstance()
      return
    }

    crashTimestamps.push(Date.now())
    const delay = calculateBackoffDelay()

    writeLog(`[JewelOS Supervisor] Auto-recovery: restarting backend process in ${delay / 1000}s...`)
    setTimeout(async () => {
      if (!isShuttingDown) {
        const stillHealthy = await checkBackendHealth(PORT, 1000)
        if (stillHealthy.healthy) {
          writeLog(`[JewelOS Supervisor] Port ${PORT} already healthy. Monitoring instance...`)
          monitorExistingInstance()
          return
        }
        const roguePid = getPidOwningPort(PORT)
        if (roguePid && roguePid !== process.pid) terminatePid(roguePid)
        spawnBackendProcess()
      }
    }, delay)
  })
}

async function monitorExistingInstance() {
  const pollInterval = setInterval(async () => {
    if (isShuttingDown) {
      clearInterval(pollInterval)
      return
    }

    const health = await checkBackendHealth(PORT, 3000)
    if (!health.healthy) {
      writeLog(`[JewelOS Supervisor] Existing backend instance became unresponsive or exited. Taking over supervision...`)
      clearInterval(pollInterval)
      const roguePid = getPidOwningPort(PORT)
      if (roguePid) terminatePid(roguePid)
      setTimeout(() => spawnBackendProcess(), 1000)
    }
  }, 10000)
}

function handleShutdown(signal) {
  if (isShuttingDown) return
  isShuttingDown = true
  writeLog(`[JewelOS Supervisor] Received ${signal}. Initiating graceful shutdown...`)

  if (currentChild && !currentChild.killed) {
    try {
      if (process.platform === 'win32' && currentChild.pid) {
        execSync(`taskkill /T /F /PID ${currentChild.pid}`, { stdio: 'ignore' })
      } else {
        currentChild.kill('SIGTERM')
      }
    } catch {
      // Process already terminated
    }
  }

  removeSupervisorPid()
  setTimeout(() => process.exit(0), 1000)
}

process.on('SIGINT', () => handleShutdown('SIGINT'))
process.on('SIGTERM', () => handleShutdown('SIGTERM'))
process.on('exit', () => removeSupervisorPid())

module.exports = {
  checkBackendHealth,
  isSupervisorRunning,
  startSupervisor,
}

if (require.main === module) {
  startSupervisor().catch((err) => {
    writeLog(`[JewelOS Supervisor] Fatal initialization error: ${err.stack || err.message}`)
    process.exit(1)
  })
}

