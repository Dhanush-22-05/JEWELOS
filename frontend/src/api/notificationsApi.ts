import { apiClient } from './apiClient'

export interface BackendNotificationItem {
  id: string
  companyId: string
  branchId?: string | null
  userId?: string | null
  type: 'APPROVAL' | 'STOCK_ALERT' | 'RATE_UPDATE' | 'ORDER' | 'SYSTEM' | 'QUALITY' | 'FINANCE' | string
  priority: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW' | string
  title: string
  message: string
  read: boolean
  readAt?: string | null
  actionLabel?: string | null
  actionUrl?: string | null
  link?: string | null
  metadata?: Record<string, any> | null
  createdAt: string
}

export const notificationsApi = {
  list: async (params?: { unreadOnly?: boolean; type?: string; limit?: number }): Promise<{
    items: BackendNotificationItem[]
    unreadCount: number
  }> => {
    const qp: Record<string, string> = {}
    if (params?.unreadOnly) qp.unreadOnly = 'true'
    if (params?.type) qp.type = params.type
    if (params?.limit) qp.limit = String(params.limit)
    const res = await apiClient.get<{
      success: boolean
      data: BackendNotificationItem[]
      meta?: { unreadCount?: number }
    }>('/notifications', Object.keys(qp).length > 0 ? qp : undefined)
    const items = Array.isArray(res?.data) ? res.data : []
    return {
      items,
      unreadCount: res?.meta?.unreadCount ?? items.filter((n) => !n.read).length,
    }
  },

  markRead: async (id: string): Promise<BackendNotificationItem> => {
    const res = await apiClient.patch<{ success: boolean; data: BackendNotificationItem }>(
      `/notifications/${encodeURIComponent(id)}/read`,
      {}
    )
    return res.data
  },

  markAllRead: async (): Promise<void> => {
    await apiClient.post('/notifications/mark-all-read', {})
  },

  remove: async (id: string): Promise<void> => {
    await apiClient.delete(`/notifications/${encodeURIComponent(id)}`)
  },
}
