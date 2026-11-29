import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from './client'
import type { Notification, Page, UnreadCount } from './types'

export function useUnreadCount(enabled = true) {
  return useQuery({
    queryKey: ['notifications', 'unread-count'],
    queryFn: () => api<UnreadCount>('/notifications/unread-count'),
    refetchInterval: 30_000,
    enabled,
  })
}

export function useNotifications(unread: boolean, size = 30) {
  return useQuery({
    queryKey: ['notifications', 'list', unread, size],
    queryFn: () => api<Page<Notification>>('/notifications', { query: { unread: unread || undefined, size } }),
    refetchInterval: 30_000,
  })
}

export function useMarkRead() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => api<Notification>(`/notifications/${id}/read`, { method: 'PATCH' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['notifications'] }),
  })
}

export function useMarkAllRead() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: () => api<void>('/notifications/read-all', { method: 'POST' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['notifications'] }),
  })
}
