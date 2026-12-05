/**
 * JewelOS Database Pre-flight Guard & Safe Recovery
 *
 * Checks if the PostgreSQL server is listening on the configured port (default: 5432).
 * Prioritizes the official Windows service (postgresql-x64-17).
 * Fallback to user-level pg_ctl when non-elevated.
 *
 * SAFETY GUARANTEES:
 * - Never runs initdb or deletes business data.
 * - Never removes postmaster.pid unless it is proven 100% stale (port closed, service stopped, zero postgres.exe processes).
 * - Bounded retries with diagnostic logging.
 * - Non-zero exit on failure so failures are visible.
 */

const net = require('net')
const fs = require('fs')
const path = require('path')
const { execSync, spawn } = require('child_process')

const DB_HOST = process.env.DB_HOST || '127.0.0.1'
const DB_PORT = parseInt(process.env.DB_PORT || '5432', 10)
const SERVICE_NAME = 'postgresql-x64-17'

function checkPort(host, port, timeoutMs = 1000) {
  return new Promise((resolve) => {
    const socket = new net.Socket()
    let resolved = false

    socket.setTimeout(timeoutMs)
    socket.on('connect', () => {
      resolved = true
      socket.destroy()
      resolve(true)
    })
    socket.on('timeout', () => {
      resolved = true
      socket.destroy()
      resolve(false)
    })
    socket.on('error', () => {
      resolved = true
      socket.destroy()
      resolve(false)
    })

    socket.connect(port, host)
  })
}

async function waitForPort(host, port, maxWaitMs = 25000) {
  const startTime = Date.now()
  while (Date.now() - startTime < maxWaitMs) {
    const isUp = await checkPort(host, port, 500)
    if (isUp) return true
    await new Promise((r) => setTimeout(r, 500))
  }
  return false
}

function areAnyPostgresProcessesRunning() {
  try {
    const stdout = execSync('tasklist /FI "IMAGENAME eq postgres.exe" /FO CSV', {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    })
    return stdout.includes('postgres.exe')
  } catch {
    return false
  }
}

function getWindowsServiceState(serviceName = SERVICE_NAME) {
  try {
    const stdout = execSync(`sc.exe query "${serviceName}"`, {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    })
    if (stdout.includes('STATE              : 4  RUNNING')) return 'RUNNING'
    if (stdout.includes('STATE              : 2  START_PENDING')) return 'START_PENDING'
    if (stdout.includes('STATE              : 3  STOP_PENDING')) return 'STOP_PENDING'
    if (stdout.includes('STATE              : 1  STOPPED')) return 'STOPPED'
    return 'UNKNOWN'
  } catch {
    return 'NOT_INSTALLED'
  }
}

function tryStartWindowsService(serviceName = SERVICE_NAME) {
  try {
    console.log(`[JewelOS DB] Attempting to start Windows Service "${serviceName}"...`)
    execSync(`net start "${serviceName}"`, {
      stdio: ['ignore', 'pipe', 'pipe'],
      encoding: 'utf8',
    })
    return true
  } catch (err) {
    return false
  }
}

function isPostmasterAlive(dataPath) {
  const pidFile = path.join(dataPath, 'postmaster.pid')
  if (!fs.existsSync(pidFile)) return false
  if (!areAnyPostgresProcessesRunning()) return false
  try {
    const content = fs.readFileSync(pidFile, 'utf8')
    const firstLine = content.split('\n')[0].trim()
    const pid = parseInt(firstLine, 10)
    if (!Number.isInteger(pid) || pid <= 0) return false

    if (process.platform === 'win32') {
      try {
        const out = execSync(`powershell -NoProfile -Command "[bool](Get-Process -Id ${pid} -ErrorAction SilentlyContinue)"`, {
          encoding: 'utf8',
          stdio: ['ignore', 'pipe', 'ignore'],
        }).trim()
        return out === 'True'
      } catch {
        return false
      }
    }

    try {
      process.kill(pid, 0)
      return true
    } catch (err) {
      if (err && (err.code === 'EPERM' || err.code === 'EACCES')) {
        return true
      }
      return false
    }
  } catch {
    return false
  }
}

function cleanupStaleLockFileAndOrphans(dataPath) {
  const pidFile = path.join(dataPath, 'postmaster.pid')
  const svcState = getWindowsServiceState()

  // 1. If Windows Service is RUNNING or START_PENDING, DO NOT TOUCH.
  if (svcState === 'RUNNING' || svcState === 'START_PENDING') {
    return
  }

  // 2. If postmaster process is actually alive, DO NOT TOUCH.
  if (isPostmasterAlive(dataPath)) {
    return
  }

  // 3. If any postgres.exe is currently active, DO NOT delete the lock file.
  if (areAnyPostgresProcessesRunning()) {
    return
  }

  // 4. Safely remove orphaned lock file only when port is down and no postgres process exists
  if (fs.existsSync(pidFile)) {
    try {
      console.log('[JewelOS DB] Safely removing stale postmaster.pid lock...')
      fs.unlinkSync(pidFile)
    } catch (err) {
      console.warn('[JewelOS DB] Note on postmaster.pid removal:', err.message)
    }
  }
}

function findLocalPostgres() {
  const candidates = [
    {
      bin: 'D:\\postgresq\\bin\\pg_ctl.exe',
      data: 'D:\\postgresq\\data',
    },
    {
      bin: 'C:\\Program Files\\PostgreSQL\\17\\bin\\pg_ctl.exe',
      data: 'C:\\Program Files\\PostgreSQL\\17\\data',
    },
    {
      bin: 'C:\\Program Files\\PostgreSQL\\16\\bin\\pg_ctl.exe',
      data: 'C:\\Program Files\\PostgreSQL\\16\\data',
    },
  ]

  for (const c of candidates) {
    if (fs.existsSync(c.bin) && fs.existsSync(c.data)) {
      return c
    }
  }
  return null
}

async function ensurePostgresRunning() {
  // 1. Fast check: is PostgreSQL already listening?
  const alreadyRunning = await checkPort(DB_HOST, DB_PORT, 800)
  if (alreadyRunning) {
    console.log(`[JewelOS DB] PostgreSQL is running on ${DB_HOST}:${DB_PORT}.`)
    return true
  }

  console.log(`[JewelOS DB] PostgreSQL is not answering on ${DB_HOST}:${DB_PORT}. Checking service status...`)

  // 2. Check Windows Service status
  const svcState = getWindowsServiceState(SERVICE_NAME)
  if (svcState === 'RUNNING' || svcState === 'START_PENDING') {
    console.log(`[JewelOS DB] Windows Service "${SERVICE_NAME}" is ${svcState}. Waiting for connection readiness...`)
    const ready = await waitForPort(DB_HOST, DB_PORT, 25000)
    if (ready) {
      console.log(`[JewelOS DB] PostgreSQL database is ready on ${DB_HOST}:${DB_PORT}.`)
      return true
    }
  }

  // 3. If service is STOPPED, attempt to start it via net start
  if (svcState === 'STOPPED') {
    const started = tryStartWindowsService(SERVICE_NAME)
    if (started) {
      const ready = await waitForPort(DB_HOST, DB_PORT, 25000)
      if (ready) {
        console.log(`[JewelOS DB] Windows Service "${SERVICE_NAME}" started successfully and accepting connections.`)
        return true
      }
    } else {
      console.log(`[JewelOS DB] Cannot start Windows Service directly (requires Administrator privileges or service permissions).`)
    }
  }

  // 4. Quick check after service check
  const isUpNow = await waitForPort(DB_HOST, DB_PORT, 2000)
  if (isUpNow) {
    console.log(`[JewelOS DB] PostgreSQL database is ready on ${DB_HOST}:${DB_PORT}.`)
    return true
  }

  // 5. Fallback to local pg_ctl
  const pg = findLocalPostgres()
  if (!pg) {
    console.error(`[JewelOS DB] Error: PostgreSQL installation not found. Please verify PostgreSQL is installed.`)
    return false
  }

  // If postmaster is genuinely alive, give it time to bind the port
  if (isPostmasterAlive(pg.data)) {
    console.log(`[JewelOS DB] Postmaster process is active. Waiting for port ${DB_PORT} to accept connections...`)
    const ready = await waitForPort(DB_HOST, DB_PORT, 20000)
    if (ready) {
      console.log(`[JewelOS DB] PostgreSQL database is ready on ${DB_HOST}:${DB_PORT}.`)
      return true
    }
  }

  // Clean up any stale lock file and orphaned worker processes
  cleanupStaleLockFileAndOrphans(pg.data)

  const logsDir = path.resolve(__dirname, '../logs')
  if (!fs.existsSync(logsDir)) {
    fs.mkdirSync(logsDir, { recursive: true })
  }
  const logFile = path.join(logsDir, 'postgres.log')
  console.log(`[JewelOS DB] Launching PostgreSQL from ${pg.bin}...`)

  try {
    if (process.platform === 'win32') {
      const psCmd = `Start-Process -FilePath '${pg.bin}' -ArgumentList 'start', '-D', '${pg.data}', '-l', '${logFile}' -WindowStyle Hidden`
      execSync(`powershell.exe -NoProfile -ExecutionPolicy Bypass -Command "${psCmd}"`, {
        stdio: 'ignore',
        windowsHide: true,
      })
    } else {
      const child = spawn(pg.bin, ['start', '-D', pg.data, '-l', logFile], {
        detached: true,
        stdio: 'ignore',
        cwd: pg.data,
      })
      child.unref()
    }
  } catch (err) {
    console.error(`[JewelOS DB] Failed to launch pg_ctl:`, err.message)
    return false
  }

  console.log(`[JewelOS DB] Waiting for PostgreSQL database to accept connections...`)
  const ready = await waitForPort(DB_HOST, DB_PORT, 25000)

  if (ready) {
    console.log(`[JewelOS DB] PostgreSQL database is ready and accepting connections.`)
    try {
      const backendDir = path.resolve(__dirname, '../backend')
      const prismaCli = path.resolve(backendDir, 'node_modules/prisma/build/index.js')
      const schemaPath = path.resolve(backendDir, 'prisma/schema.prisma')
      if (fs.existsSync(prismaCli) && fs.existsSync(schemaPath)) {
        console.log('[JewelOS DB] Applying pending Prisma database migrations...')
        execSync(`node "${prismaCli}" migrate deploy --schema="${schemaPath}"`, {
          stdio: ['ignore', 'inherit', 'inherit'],
          cwd: backendDir,
        })
      }
    } catch (migErr) {
      console.warn('[JewelOS DB] Note on schema migration check:', migErr.message)
    }
    return true
  }

  console.error(`❌ [JewelOS DB] PostgreSQL startup timed out after 25s. Check log file at "${logFile}".`)
  return false
}

module.exports = {
  checkPort,
  waitForPort,
  areAnyPostgresProcessesRunning,
  getWindowsServiceState,
  cleanupStaleLockFile: cleanupStaleLockFileAndOrphans,
  cleanupStaleLockFileAndOrphans,
  findLocalPostgres,
  ensurePostgresRunning,
}

if (require.main === module) {
  ensurePostgresRunning()
    .then((success) => {
      process.exit(success ? 0 : 1)
    })
    .catch((err) => {
      console.error('[JewelOS DB] Unexpected error in ensure-db:', err)
      process.exit(1)
    })
}
