import { execSync } from 'node:child_process'
import net from 'node:net'
import http from 'node:http'

export function isPortInUse(port: number, host = '127.0.0.1', timeoutMs = 800): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = new net.Socket()
    socket.setTimeout(timeoutMs)
    socket.once('connect', () => {
      socket.destroy()
      resolve(true)
    })
    socket.once('timeout', () => {
      socket.destroy()
      resolve(false)
    })
    socket.once('error', () => {
      socket.destroy()
      resolve(false)
    })
    socket.connect(port, host)
  })
}

export function checkBackendHealth(port: number, timeoutMs = 1200): Promise<boolean> {
  return new Promise((resolve) => {
    const req = http.get({ host: '127.0.0.1', port, path: '/health', timeout: timeoutMs }, (res) => {
      resolve(res.statusCode === 200)
    })
    req.on('timeout', () => {
      req.destroy()
      resolve(false)
    })
    req.on('error', () => resolve(false))
  })
}

/**
 * Reclaims the given TCP port on Windows by safely terminating any stale or orphaned process tree
 * listening on that port. Skips the current running process.
 */
export async function freePortIfZombie(port: number): Promise<boolean> {
  if (process.platform !== 'win32') return false
  try {
    const output = execSync(`netstat -ano | findstr :${port}`, {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    })
    const lines = output.trim().split('\n')
    let freed = false

    for (const line of lines) {
      const parts = line.trim().split(/\s+/)
      const addr = parts[1]
      const state = parts[3]
      const last = parts[parts.length - 1]
      if (parts.length >= 5 && addr && addr.endsWith(`:${port}`) && state === 'LISTENING' && last) {
        const pid = parseInt(last, 10)
        if (Number.isInteger(pid) && pid > 0 && pid !== process.pid) {
          console.warn(`[JewelOS PortManager] Port ${port} is occupied by PID ${pid}. Terminating orphaned process tree...`)
          try {
            execSync(`taskkill /F /T /PID ${pid}`, { stdio: 'ignore' })
            freed = true
          } catch {}
        }
      }
    }

    if (freed) {
      // Allow OS socket stack 500ms to recycle the port
      await new Promise((r) => setTimeout(r, 500))
    }
    return freed
  } catch {
    return false
  }
}
