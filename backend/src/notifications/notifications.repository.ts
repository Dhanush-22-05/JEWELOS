import { Prisma, PrismaClient } from '@prisma/client'
import { prisma } from '../lib/prisma'
import { NotFoundError } from '../common/errors/app-error'

type DbClient = PrismaClient | Prisma.TransactionClient

export interface CreateNotificationInput {
  companyId: string
  branchId?: string | null | undefined
  userId?: string | null | undefined
  type: 'APPROVAL' | 'STOCK_ALERT' | 'RATE_UPDATE' | 'ORDER' | 'SYSTEM' | 'QUALITY' | 'FINANCE' | string
  priority?: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW' | string | undefined
  title: string
  message: string
  actionLabel?: string | null | undefined
  actionUrl?: string | null | undefined
  link?: string | null | undefined
  metadata?: Prisma.InputJsonValue | undefined
}

export class NotificationsRepository {
  /**
   * Creates a persisted in-app notification row (supports running inside an active DB transaction).
   */
  async create(input: CreateNotificationInput, db: DbClient = prisma) {
    return db.notification.create({
      data: {
        companyId: input.companyId,
        branchId: input.branchId ?? null,
        userId: input.userId ?? null,
        type: input.type,
        priority: input.priority ?? 'HIGH',
        title: input.title,
        message: input.message,
        read: false,
        actionLabel: input.actionLabel ?? null,
        actionUrl: input.actionUrl ?? input.link ?? null,
        link: input.link ?? input.actionUrl ?? null,
        ...(input.metadata !== undefined ? { metadata: input.metadata } : {}),
      },
    })
  }

  /**
   * Lists notifications visible to a specific authenticated user within company & authorized branches.
   */
  async listForUser(params: {
    companyId: string
    userId: string
    allowedBranchIds?: string[] | null | undefined
    unreadOnly?: boolean
    type?: string
    limit?: number
  }) {
    const branchFilter: Prisma.NotificationWhereInput =
      params.allowedBranchIds === null || params.allowedBranchIds === undefined
        ? {}
        : {
            OR: [
              { branchId: null },
              { branchId: { in: params.allowedBranchIds } },
            ],
          }

    const where: Prisma.NotificationWhereInput = {
      companyId: params.companyId,
      AND: [
        {
          OR: [
            { userId: params.userId },
            { userId: null },
          ],
        },
        branchFilter,
        ...(params.unreadOnly ? [{ read: false }] : []),
        ...(params.type ? [{ type: params.type }] : []),
      ],
    }

    const [items, unreadCount] = await Promise.all([
      prisma.notification.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        take: Math.min(Math.max(params.limit ?? 50, 1), 200),
      }),
      prisma.notification.count({
        where: {
          companyId: params.companyId,
          read: false,
          AND: [
            {
              OR: [
                { userId: params.userId },
                { userId: null },
              ],
            },
            branchFilter,
          ],
        },
      }),
    ])

    return { items, unreadCount }
  }

  async markAsRead(id: string, companyId: string, userId: string) {
    const existing = await prisma.notification.findFirst({
      where: {
        id,
        companyId,
        OR: [{ userId }, { userId: null }],
      },
    })
    if (!existing) {
      throw new NotFoundError('Notification not found or you do not have access to it.')
    }
    return prisma.notification.update({
      where: { id: existing.id },
      data: {
        read: true,
        readAt: existing.readAt ?? new Date(),
      },
    })
  }

  async markAllAsRead(companyId: string, userId: string, allowedBranchIds?: string[] | null | undefined) {
    const branchFilter: Prisma.NotificationWhereInput =
      allowedBranchIds === null || allowedBranchIds === undefined
        ? {}
        : {
            OR: [
              { branchId: null },
              { branchId: { in: allowedBranchIds } },
            ],
          }

    return prisma.notification.updateMany({
      where: {
        companyId,
        read: false,
        AND: [
          { OR: [{ userId }, { userId: null }] },
          branchFilter,
        ],
      },
      data: {
        read: true,
        readAt: new Date(),
      },
    })
  }

  async deleteById(id: string, companyId: string, userId: string) {
    const existing = await prisma.notification.findFirst({
      where: {
        id,
        companyId,
        OR: [{ userId }, { userId: null }],
      },
    })
    if (!existing) {
      throw new NotFoundError('Notification not found or you do not have access to it.')
    }
    await prisma.notification.delete({ where: { id: existing.id } })
    return { id: existing.id }
  }
}

export const notificationsRepository = new NotificationsRepository()
