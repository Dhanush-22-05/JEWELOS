import path from 'node:path'
import dotenv from 'dotenv'

// Load backend .env explicitly
dotenv.config({ path: path.resolve(__dirname, '../../.env') })

import nodemailer from 'nodemailer'

const host = (process.env.SMTP_HOST || process.env.MAIL_HOST || 'smtp.gmail.com').trim()
const port = Number(process.env.SMTP_PORT || process.env.MAIL_PORT) || 465
const secure = port === 465 || process.env.SMTP_SECURE === 'true'

const smtpUser = (
  process.env.SMTP_USER ||
  process.env.SMTP_USERNAME ||
  process.env.GMAIL_USER ||
  process.env.GMAIL_USERNAME ||
  process.env.MAIL_USERNAME ||
  process.env.EMAIL_USER ||
  ''
).trim()

const rawPass = (
  process.env.SMTP_PASS ||
  process.env.SMTP_PASSWORD ||
  process.env.GMAIL_APP_PASSWORD ||
  process.env.GMAIL_PASSWORD ||
  process.env.MAIL_PASSWORD ||
  process.env.EMAIL_PASSWORD ||
  ''
).trim()

function maskEmail(email: string): string {
  if (!email || !email.includes('@')) return email ? `${email.slice(0, 2)}***` : 'NOT_SET'
  const parts = email.split('@')
  const u = parts[0] ?? ''
  const d = parts[1] ?? ''
  return `${u.slice(0, 3)}***@${d}`
}

console.log('====================================================')
console.log('       JEWELOS SMTP CONFIGURATION DIAGNOSTIC        ')
console.log('====================================================')
console.log('SMTP Host:            ', host)
console.log('SMTP Port:            ', port)
console.log('SMTP Secure (SSL/TLS):', secure)
console.log('SMTP User:            ', maskEmail(smtpUser))
console.log('Password Configured:  ', Boolean(rawPass))
console.log('Password Length:      ', rawPass.length)
console.log('Password Has Spaces:  ', rawPass.includes(' '))
console.log('====================================================')

async function testConnection(testHost: string, testPort: number, testSecure: boolean, passToUse: string, label: string) {
  console.log(`\nTesting: ${label} [${testHost}:${testPort}, secure=${testSecure}]...`)
  const transporter = nodemailer.createTransport({
    host: testHost,
    port: testPort,
    secure: testSecure,
    auth: {
      user: smtpUser,
      pass: passToUse,
    },
    connectionTimeout: 8000,
    greetingTimeout: 5000,
    socketTimeout: 8000,
  })

  try {
    await transporter.verify()
    console.log(`>>> RESULT for ${label}: SUCCESS (Authenticated with SMTP server)`)
    return { success: true }
  } catch (err: any) {
    const sanitizedError = {
      code: err.code || 'UNKNOWN',
      responseCode: err.responseCode || 'N/A',
      command: err.command || 'N/A',
      message: err.message ? err.message.replace(rawPass, '[REDACTED]') : 'Unknown error',
    }
    console.log(`>>> RESULT for ${label}: FAILED`)
    console.log('    Sanitized Error Code:   ', sanitizedError.code)
    console.log('    Sanitized Response Code:', sanitizedError.responseCode)
    console.log('    Sanitized Command:      ', sanitizedError.command)
    console.log('    Sanitized Message:      ', sanitizedError.message)
    return { success: false, error: sanitizedError }
  }
}

async function run() {
  if (!smtpUser || !rawPass) {
    console.log('\nDIAGNOSTIC STATUS: BLOCKED BY CONFIGURATION (Missing username or password in .env)')
    process.exit(0)
  }

  // Test 1: Configured host and port with raw pass
  const r1 = await testConnection(host, port, secure, rawPass, 'Configured Settings (Raw Password)')
  
  // Test 1b: Test nodemailer service: 'gmail' directly
  console.log('\nTesting service: "gmail" transport...')
  try {
    const gmailTransporter = nodemailer.createTransport({
      service: 'gmail',
      auth: { user: smtpUser, pass: rawPass },
      connectionTimeout: 8000,
      greetingTimeout: 5000,
      socketTimeout: 8000,
    })
    await gmailTransporter.verify()
    console.log('>>> RESULT for service: "gmail": SUCCESS (Authenticated with Gmail service)')
  } catch (err: any) {
    console.log('>>> RESULT for service: "gmail": FAILED - Code:', err.code, err.message)
  }

  if (r1.success) {
    console.log('\nFINAL DIAGNOSTIC STATUS: SUCCESS')
    process.exit(0)
  }

  // Test 2: If raw password contains spaces, test with spaces removed
  if (rawPass.includes(' ')) {
    const cleanPass = rawPass.replace(/\s+/g, '')
    const r2 = await testConnection(host, port, secure, cleanPass, 'Configured Settings (Stripped Whitespace Password)')
    if (r2.success) {
      console.log('\nFINAL DIAGNOSTIC STATUS: SUCCESS (Required stripping whitespace from App Password)')
      process.exit(0)
    }
  }

  // Test 3: If host is smtp.gmail.com and port was 465, test standard STARTTLS (port 587)
  if (host === 'smtp.gmail.com') {
    const r3 = await testConnection('smtp.gmail.com', 587, false, rawPass.replace(/\s+/g, ''), 'Gmail STARTTLS Fallback (Port 587)')
    if (r3.success) {
      console.log('\nFINAL DIAGNOSTIC STATUS: SUCCESS (via Port 587 STARTTLS)')
      process.exit(0)
    }
  }

  console.log('\nFINAL DIAGNOSTIC STATUS: FAILED')
}

run().catch((e) => {
  console.error('Diagnostic execution error:', e.message)
  process.exit(1)
})
