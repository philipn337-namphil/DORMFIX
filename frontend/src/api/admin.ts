import { useQuery } from '@tanstack/react-query'
import { useMemo } from 'react'
import { api } from './client'
import type { DashboardSummary, Page, UserSummary } from './types'

export function useDashboard() {
  return useQuery({
    queryKey: ['admin', 'dashboard'],
    queryFn: () => api<DashboardSummary>('/admin/dashboard/summary'),
    refetchInterval: 60_000,
  })
}

export function useWorkers(enabled = true) {
  const q = useQuery({
    queryKey: ['admin', 'workers'],
    queryFn: () => api<Page<UserSummary>>('/admin/users', { query: { role: 'WORKER', size: 100 } }),
    staleTime: 60_000,
    enabled,
  })
  const byId = useMemo(() => new Map((q.data?.content ?? []).map((u) => [u.id, u])), [q.data])
  return { ...q, byId }
}
