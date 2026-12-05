import fs from 'node:fs'
import path from 'node:path'
import dotenv from 'dotenv'

let envLoaded = false

export interface ValidatedEnv {
  PORT: number
  DATABASE_URL: string
  JWT_SECRET: string
  isProduction: boolean
}

/**
 * Robust Environment Variable Loader and Validator
 * Ensures that .env is resolved regardless of the current working directory,
 * and validates critical secrets and connection strings before any subsystem starts.
 */
export function loadAndValidateEnv(): ValidatedEnv {
  if (!envLoaded) {
    const candidatePaths = [
      path.resolve(__dirname, '../../.env'),       // backend/.env when running from dist
      path.resolve(__dirname, '../.env'),          // backend/.env when running from src
      path.resolve(process.cwd(), 'backend/.env'), // cwd is root
      path.resolve(process.cwd(), '.env'),         // cwd is backend or root
    ]

    for (const envPath of candidatePaths) {
      if (fs.existsSync(envPath)) {
        dotenv.config({ path: envPath })
      }
    }
    envLoaded = true
  }

  const databaseUrl = process.env.DATABASE_URL?.trim()
  if (!databaseUrl) {
    console.error('❌ [JewelOS Config] FATAL: DATABASE_URL is not set.')
    console.error('   Please ensure backend/.env contains a valid PostgreSQL connection string.')
    process.exit(1)
  }

  const jwtSecret = process.env.JWT_SECRET?.trim()
  if (!jwtSecret || Buffer.byteLength(jwtSecret, 'utf8') < 32) {
    console.error('❌ [JewelOS Config] FATAL: JWT_SECRET must be at least 32 bytes.')
    console.error('   Please ensure backend/.env contains a secure JWT_SECRET (minimum 32 bytes).')
    process.exit(1)
  }

  const port = Number(process.env.PORT || 3000)
  if (!Number.isInteger(port) || port <= 0 || port > 65535) {
    console.error(`❌ [JewelOS Config] FATAL: Invalid PORT "${process.env.PORT}". Must be between 1 and 65535.`)
    process.exit(1)
  }

  return {
    PORT: port,
    DATABASE_URL: databaseUrl,
    JWT_SECRET: jwtSecret,
    isProduction: process.env.NODE_ENV === 'production',
  }
}
