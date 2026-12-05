import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { PrismaClient } from '@prisma/client'
import { purgeExpiredOnboardingData } from './onboarding-retention'

test('retention removes only expired onboarding records and writes one minimal audit per deletion', async () => {
  const now = new Date('2026-10-04T00:00:00.000Z')
  const staleInviteCutoff = new Date(now.getTime() - 31 * 24 * 60 * 60 * 1000)
  const recentInviteExpiry = new Date(now.getTime() - 29 * 24 * 60 * 60 * 1000)
  const applications = [
    { id: 'expired-application', inviteId: 'expired-invite', deleteAfter: new Date(now.getTime() - 1) },
    { id: 'active-application', inviteId: 'active-invite', deleteAfter: new Date(now.getTime() + 1) },
  ]
  const invites = [
    { id: 'expired-invite', expiresAt: staleInviteCutoff },
    { id: 'active-invite', expiresAt: staleInviteCutoff },
    { id: 'recent-invite', expiresAt: recentInviteExpiry },
  ]
  const audit: Array<{ targetType: string; targetId: string; action: string; details?: unknown }> = [
    { targetType: 'ONBOARDING_APPLICATION', targetId: 'expired-application', action: 'old' },
    { targetType: 'ONBOARDING_INVITE', targetId: 'expired-invite', action: 'old' },
  ]

  const db: any = {
    onboardingApplication: {
      findMany: async (args: any) => applications
        .filter(row => row.deleteAfter <= args.where.deleteAfter.lte)
        .slice(0, args.take)
        .map(({ id }) => ({ id })),
      deleteMany: async (args: any) => {
        const index = applications.findIndex(row => row.id === args.where.id && row.deleteAfter <= args.where.deleteAfter.lte)
        if (index < 0) return { count: 0 }
        applications.splice(index, 1)
        return { count: 1 }
      },
    },
    onboardingInvite: {
      findMany: async (args: any) => invites
        .filter(row => row.expiresAt <= args.where.expiresAt.lte)
        .filter(row => args.where.applications.none && !applications.some(app => app.inviteId === row.id))
        .slice(0, args.take)
        .map(({ id }) => ({ id })),
      deleteMany: async (args: any) => {
        const index = invites.findIndex(row => row.id === args.where.id
          && row.expiresAt <= args.where.expiresAt.lte
          && !applications.some(app => app.inviteId === row.id))
        if (index < 0) return { count: 0 }
        invites.splice(index, 1)
        return { count: 1 }
      },
    },
    securityAuditEvent: {
      deleteMany: async (args: any) => {
        const before = audit.length
        for (let i = audit.length - 1; i >= 0; i -= 1) {
          const row = audit[i]!
          if (row.targetType === args.where.targetType && row.targetId === args.where.targetId) audit.splice(i, 1)
        }
        return { count: before - audit.length }
      },
      create: async (args: any) => { audit.push(args.data); return args.data },
    },
    $transaction: async (callback: (tx: unknown) => Promise<unknown>) => callback(db),
  } as unknown as PrismaClient

  await purgeExpiredOnboardingData(db, now)
  assert.deepEqual(applications.map(row => row.id), ['active-application'])
  assert.deepEqual(invites.map(row => row.id), ['active-invite', 'recent-invite'])
  assert.deepEqual(audit.map(row => row.action), ['ONBOARDING_RETENTION_PURGED', 'ONBOARDING_INVITE_RETENTION_PURGED'])
  assert.deepEqual(audit.map(row => row.details), [{ retentionDays: 30 }, { expiredForDays: 30 }])

  await purgeExpiredOnboardingData(db, now)
  assert.equal(audit.length, 2)
})
