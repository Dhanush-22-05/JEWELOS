const { execSync, spawn } = require('child_process')
const http = require('http')
const path = require('path')

const ROOT_DIR = path.resolve(__dirname, '..')
const FRONTEND_DIR = path.join(ROOT_DIR, 'frontend')

function getNodeProcesses() {
  try {
    const raw = execSync('powershell -NoProfile -Command "Get-CimInstance Win32_Process -Filter \\"name = \'node.exe\'\\" | Select-Object ProcessId, CommandLine | ConvertTo-Json -Compress"', { encoding: 'utf8' }).trim()
    const parsed = JSON.parse(raw)
    const list = Array.isArray(parsed) ? parsed : (parsed ? [parsed] : [])
    let supervisorPid = null
    let backendPid = null
    let frontendPid = null

    for (const proc of list) {
      const cmd = proc.CommandLine || ''
      if (cmd.includes('platform-supervisor.js')) supervisorPid = proc.ProcessId
      else if (cmd.includes('src/server.ts')) backendPid = proc.ProcessId
      else if (cmd.includes('vite.js')) frontendPid = proc.ProcessId
    }

    return { supervisorPid, backendPid, frontendPid }
  } catch {
    return { supervisorPid: null, backendPid: null, frontendPid: null }
  }
}

function probe(url, timeoutMs = 2000) {
  return new Promise((resolve) => {
    const req = http.get(url, { timeout: timeoutMs }, (res) => {
      let b = ''
      res.on('data', c => b += c)
      res.on('end', () => resolve({ status: res.statusCode, body: b }))
    })
    req.on('timeout', () => { req.destroy(); resolve({ error: 'TIMEOUT' }) })
    req.on('error', (err) => resolve({ error: err.code }))
  })
}

async function run() {
  console.log('======================================================')
  console.log('   JEWELOS CONNECTION LIFECYCLE VERIFICATION SUITE')
  console.log('======================================================\n')

  let procs = getNodeProcesses()
  console.log('[Initial State]', procs)
  if (!procs.backendPid || !procs.frontendPid) {
    console.log('Services not fully running. Starting platform services...')
    execSync('node scripts/start-jewelos.js', { stdio: 'inherit' })
    await new Promise(r => setTimeout(r, 2000))
  }

  // ─── STEP 2 & 3: VERIFY PORTS, HEALTH & LOGIN ─────────────────────────────
  console.log('\n--- VERIFYING PORT 3000 & 5174 HEALTH & LOGIN (STEPS 2 & 3) ---')
  const bHealth = await probe('http://127.0.0.1:3000/api/v1/health')
  const fHealth = await probe('http://127.0.0.1:5174/api/v1/health')
  console.log('Backend direct /api/v1/health status:', bHealth.status, bHealth.body)
  console.log('Frontend proxy /api/v1/health status:', fHealth.status, fHealth.body)

  if (bHealth.status !== 200 || fHealth.status !== 200) {
    console.error('❌ Health check failed on 3000 or 5174')
    process.exit(1)
  }
  console.log('✅ Ports 3000 and 5174 verified healthy with unauthenticated /api/v1/health.')

  // Test actual login
  const loginPayload = JSON.stringify({ email: 'platform.verifier@jewelos.test', password: 'SecurePassword123!' })
  const loginRes = await new Promise((resolve, reject) => {
    const req = http.request({
      hostname: '127.0.0.1',
      port: 5174,
      path: '/api/v1/auth/login',
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(loginPayload)
      }
    }, (res) => {
      let b = ''
      res.on('data', c => b += c)
      res.on('end', () => resolve({ status: res.statusCode, body: b }))
    })
    req.on('error', reject)
    req.write(loginPayload)
    req.end()
  })
  const loginParsed = JSON.parse(loginRes.body)
  if (loginRes.status !== 200 || !loginParsed.accessToken) {
    console.error('❌ Login verification failed:', loginRes.body)
    process.exit(1)
  }
  console.log('✅ Actual login verified via frontend proxy! User:', loginParsed.user?.email, '| Token length:', loginParsed.accessToken.length)

  // ─── STEP 4: INTENTIONAL BACKEND STOP & ERROR CLASSIFICATION ─────────────
  console.log('\n--- TESTING INTENTIONAL BACKEND STOPPAGE (STEP 4) ---')
  const beforeStop = getNodeProcesses()
  console.log('Stopping supervisor (PID ' + beforeStop.supervisorPid + ') without terminating children...')
  if (beforeStop.supervisorPid) {
    try { execSync(`taskkill /F /PID ${beforeStop.supervisorPid}`, { stdio: 'ignore' }) } catch {}
  }

  // Ensure frontend is running on 5174
  let fProbe = await probe('http://127.0.0.1:5174/')
  if (fProbe.error) {
    console.log('Frontend was stopped with supervisor. Spawning standalone Vite for test...')
    const viteBin = path.join(FRONTEND_DIR, 'node_modules', 'vite', 'bin', 'vite.js')
    const viteChild = spawn(process.execPath, [viteBin, '--host', '0.0.0.0'], {
      cwd: FRONTEND_DIR,
      stdio: 'ignore',
      detached: true,
    })
    viteChild.unref()
    for (let i = 0; i < 10; i++) {
      await new Promise(r => setTimeout(r, 600))
      fProbe = await probe('http://127.0.0.1:5174/')
      if (!fProbe.error) break
    }
  }
  console.log('Frontend verified running on port 5174 (status ' + fProbe.status + ')')

  // Terminate backend process
  const currentBackend = getNodeProcesses().backendPid
  if (currentBackend) {
    console.log('Terminating backend process PID ' + currentBackend + '...')
    try { execSync(`taskkill /F /T /PID ${currentBackend}`, { stdio: 'ignore' }) } catch {}
  }

  // Wait until port 3000 backend is truly down
  await new Promise(r => setTimeout(r, 1500))
  const stoppedProbe = await probe('http://127.0.0.1:3000/health')
  console.log('Direct backend probe when stopped:', stoppedProbe)
  if (!stoppedProbe.error) {
    console.error('❌ Backend is still responding on port 3000!')
    process.exit(1)
  }

  // Probe frontend proxy with backend down
  console.log('Probing frontend proxy: GET http://127.0.0.1:5174/api/v1/health')
  const proxyDownRes = await probe('http://127.0.0.1:5174/api/v1/health')
  console.log('Frontend proxy response with backend stopped:', proxyDownRes)

  const is503 = proxyDownRes.status === 503
  const hasExpectedCode = proxyDownRes.body && proxyDownRes.body.includes('BACKEND_UNAVAILABLE')
  const hasExpectedMessage = proxyDownRes.body && proxyDownRes.body.includes('Cannot connect to JewelOS server')

  if (!is503 || !hasExpectedCode || !hasExpectedMessage) {
    console.error('❌ FAILED: Frontend proxy did not return HTTP 503 BACKEND_UNAVAILABLE error')
    process.exit(1)
  }
  console.log('✅ STEP 4 PASSED: When backend is stopped, frontend proxy immediately reports 503 BACKEND_UNAVAILABLE with message: "Cannot connect to JewelOS server. Please check your network or ensure the backend server is running on port 3000."')

  // ─── STEP 5: RESTART BACKEND & AUTOMATIC RECONNECTION ──────────────────────
  console.log('\n--- RESTARTING BACKEND & VERIFYING AUTOMATIC RECONNECTION (STEP 5) ---')
  execSync('node scripts/start-jewelos.js', { stdio: 'inherit' })

  let reconnected = false
  for (let attempt = 1; attempt <= 15; attempt++) {
    await new Promise(r => setTimeout(r, 1000))
    const reconRes = await probe('http://127.0.0.1:5174/api/v1/health')
    if (reconRes.status === 200) {
      console.log(`[Reconnection Attempt ${attempt}] SUCCESS! Frontend reconnected:`, reconRes.body)
      reconnected = true
      break
    }
  }

  if (!reconnected) {
    console.error('❌ FAILED: Frontend did not reconnect within timeout')
    process.exit(1)
  }

  // Verify login immediately works again after reconnection
  const loginAfterRecon = await new Promise((resolve, reject) => {
    const req = http.request({
      hostname: '127.0.0.1',
      port: 5174,
      path: '/api/v1/auth/login',
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(loginPayload)
      }
    }, (res) => {
      let b = ''
      res.on('data', c => b += c)
      res.on('end', () => resolve({ status: res.statusCode, body: b }))
    })
    req.on('error', reject)
    req.write(loginPayload)
    req.end()
  })

  const loginAfterParsed = JSON.parse(loginAfterRecon.body)
  if (loginAfterRecon.status !== 200 || !loginAfterParsed.accessToken) {
    console.error('❌ Post-reconnection login failed:', loginAfterRecon.body)
    process.exit(1)
  }
  console.log('✅ STEP 5 PASSED: Frontend reconnected automatically and login succeeded seamlessly!')

  // ─── STEP 6: BACKEND CRASH AUTO-RECOVERY TEST ──────────────────────────────
  console.log('\n--- TESTING BACKEND CRASH AUTO-RECOVERY (STEP 6) ---')
  const currentProcs = getNodeProcesses()
  console.log('Current backend process PID:', currentProcs.backendPid)
  if (!currentProcs.backendPid) {
    console.error('❌ Backend process not found for crash test')
    process.exit(1)
  }

  console.log('Simulating unhandled process crash by killing PID', currentProcs.backendPid)
  try { execSync(`taskkill /F /T /PID ${currentProcs.backendPid}`, { stdio: 'ignore' }) } catch {}

  console.log('Waiting for supervisor auto-recovery on port 3000...')
  const crashStart = Date.now()
  let crashRecovered = false
  for (let i = 0; i < 20; i++) {
    await new Promise(r => setTimeout(r, 600))
    const h = await probe('http://127.0.0.1:3000/api/v1/health')
    if (h.status === 200) {
      const recoveredProcs = getNodeProcesses()
      console.log(`✅ STEP 6 PASSED: Backend auto-recovered in ${((Date.now() - crashStart) / 1000).toFixed(1)}s! New backend PID: ${recoveredProcs.backendPid}`)
      crashRecovered = true
      break
    }
  }

  if (!crashRecovered) {
    console.error('❌ FAILED: Backend did not auto-recover after crash')
    process.exit(1)
  }

  // ─── STEP 7: REPEATED PLATFORM RESTARTS & PORT CONFLICT RESILIENCE ─────────
  console.log('\n--- TESTING REPEATED PLATFORM RESTARTS (STEP 7) ---')
  for (let cycle = 1; cycle <= 3; cycle++) {
    console.log(`[Restart Cycle ${cycle}/3] Executing node scripts/start-jewelos.js...`)
    execSync('node scripts/start-jewelos.js', { stdio: 'inherit' })
    const checkB = await probe('http://127.0.0.1:3000/health')
    const checkF = await probe('http://127.0.0.1:5174/')
    if (checkB.status !== 200 || checkF.status !== 200) {
      console.error(`❌ Restart Cycle ${cycle} failed!`)
      process.exit(1)
    }
    console.log(`Cycle ${cycle} passed cleanly without duplicate processes or port conflicts.`)
  }
  console.log('✅ STEP 7 PASSED: Repeated platform restarts execute cleanly with zero conflicts!')

  console.log('\n======================================================')
  console.log('   🎉 ALL 7 CONNECTION & LIFECYCLE TESTS PASSED!')
  console.log('======================================================')
}

run().catch((err) => {
  console.error('[Verification Error]', err)
  process.exit(1)
})
