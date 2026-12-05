import 'dotenv/config'
import { PrismaClient } from '@prisma/client'

const rawUrl = process.env.DATABASE_URL?.trim()
const localDefault = 'postgresql://postgres@127.0.0.1:5432/jewelos?schema=public'
const resolvedUrl = (rawUrl && (rawUrl.startsWith('postgresql://') || rawUrl.startsWith('postgres://')))
  ? rawUrl
  : localDefault

export const prisma = new PrismaClient({
  datasources: {
    db: {
      url: resolvedUrl,
    },
  },
})
