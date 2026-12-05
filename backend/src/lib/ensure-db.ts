import net from 'node:net'
import fs from 'node:fs'
import path from 'node:path'
import { spawn, execSync } from 'node:child_process'
import type { PrismaClient } from '@prisma/client'

const DB_HOST = process.env.DB_HOST || '127.0.0.1'
const DB_PORT = parseInt(process.env.DB_PORT || '5432', 10)
const SERVICE_NAME = 'postgresql-x64-17'

function checkPort(host: string, port: number, timeoutMs = 1000): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = new net.Socket()
    socket.setTimeout(timeoutMs)
    socket.on('connect', () => {
      socket.destroy()
      resolve(true)
    })
    socket.on('timeout', () => {
      socket.destroy()
      resolve(false)
    })
    socket.on('error', () => {
      socket.destroy()
      resolve(false)
    })
    socket.connect(port, host)
  })
}

function areAnyPostgresProcessesRunning(): boolean {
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

function getWindowsServiceState(serviceName = SERVICE_NAME): string {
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

function isPostmasterAlive(dataPath: string): boolean {
  const pidFile = path.join(dataPath, 'postmaster.pid')
  if (!fs.existsSync(pidFile)) return false
  if (!areAnyPostgresProcessesRunning()) return false
  try {
    const content = fs.readFileSync(pidFile, 'utf8')
    const firstLine = (content.split('\n')[0] ?? '').trim()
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
    } catch (err: any) {
      if (err && (err.code === 'EPERM' || err.code === 'EACCES')) {
        return true
      }
      return false
    }
  } catch {
    return false
  }
}

function cleanupStaleLockFile(dataPath: string) {
  const pidFile = path.join(dataPath, 'postmaster.pid')
  if (!fs.existsSync(pidFile)) return

  // 1. If postmaster process is alive or unverified, DO NOT TOUCH.
  if (isPostmasterAlive(dataPath)) {
    return
  }

  // 2. If any postgres.exe process is running anywhere on the operating system, DO NOT TOUCH.
  if (areAnyPostgresProcessesRunning()) {
    console.log('[JewelOS DB] PostgreSQL processes are active on the system. Preserving postmaster.pid.')
    return
  }

  // 3. If the Windows Service is RUNNING or START_PENDING, DO NOT TOUCH.
  const svcState = getWindowsServiceState()
  if (svcState === 'RUNNING' || svcState === 'START_PENDING') {
    console.log(`[JewelOS DB] PostgreSQL service is ${svcState}. Preserving postmaster.pid.`)
    return
  }

  // Port is closed, zero postgres.exe processes exist, service is stopped, PID proven dead.
  try {
    const content = fs.readFileSync(pidFile, 'utf8')
    const lines = content.split('\n')
    const firstLine = lines.length > 0 && lines[0] ? lines[0].trim() : ''
    console.log(`[JewelOS DB] Verified postmaster.pid (PID ${firstLine}) is completely orphaned. Safely removing stale lock...`)
    fs.unlinkSync(pidFile)
  } catch (err: any) {
    console.warn(`[JewelOS DB] Warning checking postmaster.pid:`, err?.message)
  }
}

function findLocalPostgres(): { bin: string; data: string } | null {
  const candidates = [
    { bin: 'D:\\postgresq\\bin\\pg_ctl.exe', data: 'D:\\postgresq\\data' },
    { bin: 'C:\\Program Files\\PostgreSQL\\17\\bin\\pg_ctl.exe', data: 'C:\\Program Files\\PostgreSQL\\17\\data' },
    { bin: 'C:\\Program Files\\PostgreSQL\\16\\bin\\pg_ctl.exe', data: 'C:\\Program Files\\PostgreSQL\\16\\data' },
  ]
  for (const c of candidates) {
    if (fs.existsSync(c.bin) && fs.existsSync(c.data)) {
      return c
    }
  }
  return null
}

export async function ensureDatabaseConnected(prisma: PrismaClient): Promise<boolean> {
  try {
    await prisma.$queryRaw`SELECT 1;`
    return true
  } catch (initialError: any) {
    const errorCode = initialError?.code || initialError?.errorCode || ''
    const isConnectionError =
      initialError?.name === 'PrismaClientInitializationError' ||
      initialError?.name === 'PrismaClientKnownRequestError' ||
      ['P1000', 'P1001', 'P1002', 'P1008', 'P1010', 'P1011', 'P1017'].includes(errorCode) ||
      String(initialError?.message || initialError).includes('P1001') ||
      String(initialError?.message || initialError).includes("Can't reach database server") ||
      String(initialError?.message || initialError).includes('ECONNREFUSED') ||
      String(initialError?.message || initialError).includes('ETIMEDOUT')

    if (!isConnectionError) {
      console.error('[JewelOS DB] Unexpected database check error:', initialError?.message || initialError)
      return false
    }

    console.warn('[JewelOS DB] Database connection failed. Checking Windows Service and auto-recovery...')

    // If postgres.exe processes are running, PostgreSQL service is already active/recovering.
    if (areAnyPostgresProcessesRunning()) {
      console.log(`[JewelOS DB] PostgreSQL processes detected. Waiting for port ${DB_PORT} to accept connections...`)
      for (let i = 0; i < 60; i++) {
        await new Promise((r) => setTimeout(r, 500))
        const isPortOpen = await checkPort(DB_HOST, DB_PORT, 500)
        if (isPortOpen) {
          try {
            await prisma.$queryRaw`SELECT 1;`
            console.log('✅ [JewelOS DB] PostgreSQL is connected.')
            return true
          } catch {}
        }
      }
    }

    // Check Windows Service
    const svcState = getWindowsServiceState(SERVICE_NAME)
    if (svcState === 'RUNNING' || svcState === 'START_PENDING') {
      console.log(`[JewelOS DB] Windows Service "${SERVICE_NAME}" is ${svcState}. Waiting for connection readiness...`)
    } else if (svcState === 'STOPPED') {
      try {
        console.log(`[JewelOS DB] Attempting to start Windows Service "${SERVICE_NAME}"...`)
        execSync(`net start "${SERVICE_NAME}"`, { stdio: 'ignore' })
      } catch {
        // Fall through to pg_ctl if not elevated
      }
    }

    if (areAnyPostgresProcessesRunning()) {
      console.error('[JewelOS DB] PostgreSQL process is already active. Preserving existing instance.')
      return false
    }

    const pg = findLocalPostgres()
    if (!pg) {
      console.error('[JewelOS DB] Local PostgreSQL path not found. Please ensure PostgreSQL is running.')
      return false
    }

    cleanupStaleLockFile(pg.data)

    try {
      const logFile = path.join(pg.data, 'server.log')
      const child = spawn(pg.bin, ['start', '-D', pg.data, '-l', logFile], {
        detached: true,
        stdio: 'ignore',
        windowsHide: true,
        cwd: pg.data,
      })
      child.unref()
    } catch (spawnErr: any) {
      console.error('[JewelOS DB] Failed to start pg_ctl:', spawnErr.message)
      return false
    }

    // Wait up to 25 seconds for database to accept connections
    const maxRetries = 50
    for (let i = 0; i < maxRetries; i++) {
      await new Promise((r) => setTimeout(r, 500))
      const isPortOpen = await checkPort(DB_HOST, DB_PORT, 500)
      if (isPortOpen) {
        try {
          await prisma.$queryRaw`SELECT 1;`
          console.log('✅ [JewelOS DB] PostgreSQL auto-started successfully and database is connected.')
          return true
        } catch {
          // Keep waiting for recovery/startup to complete
        }
      }
    }

    console.error('❌ [JewelOS DB] Database auto-start timed out after 25s.')
    return false
  }
}
