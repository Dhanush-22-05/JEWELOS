import { loadAndValidateEnv } from './lib/env'

// Step 1: Initialize and strictly validate environment variables before any imports
const env = loadAndValidateEnv()
const PORT = env.PORT

import type { Server } from 'node:http'
import { app } from './app'
import { prisma } from './lib/prisma'
import { purgeExpiredOnboardingData } from './jobs/onboarding-retention'
import { startCampaignWorker } from './campaigns/campaigns.delivery'
import { ensureDatabaseConnected } from './lib/ensure-db'
import { isPortInUse, checkBackendHealth, freePortIfZombie } from './lib/port-manager'
import { seedPermissions } from './scripts/seed-permissions'

let server: Server | null = null
let retentionTimer: NodeJS.Timeout | null = null
let stopCampaignWorker: (() => void) | null = null
let isShuttingDown = false

async function purgeExpiredOnboardingRateLimitWindows() {
  try {
    let expired = await prisma.onboardingRateLimitWindow.findMany({
      where: { deleteAfter: { lte: new Date() } },
      select: { scope: true, keyHash: true, windowStart: true },
      orderBy: { deleteAfter: 'asc' },
      take: 1000,
    })
    while (expired.length) {
      await prisma.onboardingRateLimitWindow.deleteMany({
        where: { OR: expired.map(({ scope, keyHash, windowStart }) => ({ scope, keyHash, windowStart })) },
      })
      if (expired.length < 1000) break
      expired = await prisma.onboardingRateLimitWindow.findMany({
        where: { deleteAfter: { lte: new Date() } },
        select: { scope: true, keyHash: true, windowStart: true },
        orderBy: { deleteAfter: 'asc' },
        take: 1000,
      })
    }
  } catch (err: unknown) {
    console.error('Onboarding rate limit cleanup failed:', err instanceof Error ? err.message : err)
  }
}

async function gracefulShutdown(signal: string) {
  if (isShuttingDown) return
  isShuttingDown = true
  console.log(`\n[JewelOS Server] Received ${signal}. Shutting down cleanly...`)

  if (retentionTimer) {
    clearInterval(retentionTimer)
    retentionTimer = null
  }

  if (stopCampaignWorker) {
    try {
      stopCampaignWorker()
    } catch {}
    stopCampaignWorker = null
  }

  if (server) {
    server.close(async () => {
      console.log('[JewelOS Server] HTTP listener closed.')
      try {
        await prisma.$disconnect()
        console.log('[JewelOS Server] PostgreSQL connection cleanly released.')
      } catch (err) {
        console.warn('[JewelOS Server] Warning while disconnecting Prisma:', err)
      }
      process.exit(0)
    })

    // Force exit if hanging beyond 5 seconds
    setTimeout(() => {
      console.error('[JewelOS Server] Shutdown timeout reached. Forcing process exit.')
      process.exit(1)
    }, 5000).unref()
  } else {
    try {
      await prisma.$disconnect()
    } catch {}
    process.exit(0)
  }
}

process.on('SIGINT', () => void gracefulShutdown('SIGINT'))
process.on('SIGTERM', () => void gracefulShutdown('SIGTERM'))

process.on('uncaughtException', (err) => {
  console.error('❌ [JewelOS Server] Uncaught Exception:', err)
})

process.on('unhandledRejection', (reason) => {
  console.error('❌ [JewelOS Server] Unhandled Rejection:', reason)
})

async function startServer() {
  console.log('===========================================================')
  console.log(`  💎 JewelOS ERP Backend Server — Initialization`)
  console.log('===========================================================')

  // Step 2: PostgreSQL Database Connectivity Pre-flight
  console.log('[JewelOS Server] Verifying database connectivity on port 5432...')
  let isDbReady = false
  for (let attempt = 1; attempt <= 10; attempt++) {
    isDbReady = await ensureDatabaseConnected(prisma)
    if (isDbReady) break
    console.warn(`[JewelOS Server] Database not ready yet (attempt ${attempt}/10). Retrying in 1.5s...`)
    await new Promise((r) => setTimeout(r, 1500))
  }

  if (!isDbReady) {
    console.error('❌ [JewelOS Server] FATAL: Could not connect to PostgreSQL database after multiple attempts.')
    console.error('   Please ensure PostgreSQL is running on port 5432 and credentials in backend/.env are valid.')
    process.exit(1)
  }
  console.log('✅ [JewelOS Server] PostgreSQL database is connected and responsive.')

  // Step 2.5: Ensure standard system permissions and roles are registered and up-to-date
  try {
    await seedPermissions(prisma)
  } catch (seedErr) {
    console.warn('[JewelOS Server] Warning while synchronizing permissions and roles:', seedErr)
  }

  // Step 3: Check and reclaim port if occupied by a stale zombie process
  const portInUse = await isPortInUse(PORT, '127.0.0.1', 800)
  if (portInUse) {
    const isHealthy = await checkBackendHealth(PORT)
    if (isHealthy) {
      console.warn(`⚠️ [JewelOS Server] Port ${PORT} already has a responsive JewelOS backend instance running.`)
      console.warn(`   Single-instance preserved. Exiting duplicate process.`)
      process.exit(0)
    } else {
      console.warn(`⚠️ [JewelOS Server] Port ${PORT} is held by an unresponsive or stale process. Reclaiming port...`)
      await freePortIfZombie(PORT)
    }
  }

  // Step 4: Bind HTTP listener explicitly to 0.0.0.0 so both IPv4 and IPv6 work
  server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`🚀 [JewelOS Server] Listening on port ${PORT} (0.0.0.0:${PORT})`)
    console.log(`   Local URL:    http://localhost:${PORT}`)
    console.log(`   Loopback URL: http://127.0.0.1:${PORT}`)
    console.log(`   API Base:     http://localhost:${PORT}/api/v1`)
    console.log(`   Health Check: http://localhost:${PORT}/health`)
    console.log(`   DB Health:    http://localhost:${PORT}/health/db`)
    console.log('===========================================================\n')

    // Start background maintenance routines
    void purgeExpiredOnboardingData(prisma)
    void purgeExpiredOnboardingRateLimitWindows()
    stopCampaignWorker = startCampaignWorker()

    retentionTimer = setInterval(() => {
      void purgeExpiredOnboardingData(prisma)
      void purgeExpiredOnboardingRateLimitWindows()
    }, 60 * 60 * 1000)
    retentionTimer.unref()
  })

  // Step 5: Handle socket / listen errors gracefully without uncaught crash
  server.on('error', async (err: NodeJS.ErrnoException) => {
    if (err.code === 'EADDRINUSE') {
      console.error(`❌ [JewelOS Server] Port ${PORT} is still in use (EADDRINUSE).`)
      console.warn(`   Attempting automatic process cleanup on port ${PORT}...`)
      const freed = await freePortIfZombie(PORT)
      if (freed) {
        console.log(`   Reclaimed port ${PORT}. Please retry startup.`)
      } else {
        console.error(`   Could not free port ${PORT}. Please run: netstat -ano | findstr :${PORT}`)
      }
    } else {
      console.error(`❌ [JewelOS Server] Server listen error:`, err)
    }
    process.exit(1)
  })
}

void startServer()
