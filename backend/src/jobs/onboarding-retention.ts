import type { PrismaClient } from '@prisma/client'

const RETENTION_DAYS = 30
const DAY_MS = 24 * 60 * 60 * 1000

export async function purgeExpiredOnboardingData(prisma: PrismaClient, now = new Date()) {
  try {
    let expiredApplications = await prisma.onboardingApplication.findMany({
      where: { deleteAfter: { lte: now } }, select: { id: true }, orderBy: { id: 'asc' }, take: 500,
    })
    while (expiredApplications.length) {
      const ids = expiredApplications.map(application => application.id)
      await prisma.$transaction(async tx => {
        for (const id of ids) {
          const deleted = await tx.onboardingApplication.deleteMany({ where: { id, deleteAfter: { lte: now } } })
          if (deleted.count === 1) {
            await tx.securityAuditEvent.deleteMany({ where: { targetType: 'ONBOARDING_APPLICATION', targetId: id } })
            await tx.securityAuditEvent.create({ data: {
              userId: null, actor: 'retention-job', action: 'ONBOARDING_RETENTION_PURGED',
              targetType: 'ONBOARDING_APPLICATION', targetId: id, details: { retentionDays: RETENTION_DAYS },
            } })
          }
        }
      })
      if (expiredApplications.length < 500) break
      expiredApplications = await prisma.onboardingApplication.findMany({
        where: { deleteAfter: { lte: now } }, select: { id: true }, orderBy: { id: 'asc' }, take: 500,
      })
    }
    const inviteCutoff = new Date(now.getTime() - RETENTION_DAYS * DAY_MS)
    let expiredInvites = await prisma.onboardingInvite.findMany({
      where: { expiresAt: { lte: inviteCutoff }, applications: { none: {} } }, select: { id: true }, orderBy: { id: 'asc' }, take: 500,
    })
    while (expiredInvites.length) {
      const ids = expiredInvites.map(invite => invite.id)
      await prisma.$transaction(async tx => {
        for (const id of ids) {
          const deleted = await tx.onboardingInvite.deleteMany({ where: { id, expiresAt: { lte: inviteCutoff }, applications: { none: {} } } })
          if (deleted.count === 1) {
            await tx.securityAuditEvent.deleteMany({ where: { targetType: 'ONBOARDING_INVITE', targetId: id } })
            await tx.securityAuditEvent.create({ data: {
              userId: null, actor: 'retention-job', action: 'ONBOARDING_INVITE_RETENTION_PURGED',
              targetType: 'ONBOARDING_INVITE', targetId: id, details: { expiredForDays: RETENTION_DAYS },
            } })
          }
        }
      })
      if (expiredInvites.length < 500) break
      expiredInvites = await prisma.onboardingInvite.findMany({
        where: { expiresAt: { lte: inviteCutoff }, applications: { none: {} } }, select: { id: true }, orderBy: { id: 'asc' }, take: 500,
      })
    }
  } catch {
    console.error('Onboarding retention purge failed.')
  }
}
