import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from './client'
import type {
  Comment, CommentVisibility, CreateRequestBody, HistoryEntry, Page, Priority, RequestDetail,
  RequestStatus, RequestSummary, Visit, WorkActionType, WorkLog,
} from './types'

export interface RequestFilters {
  status?: RequestStatus[]
  priority?: Priority
  categoryId?: number
  page?: number
  size?: number
}

export const requestKeys = {
  all: ['requests'] as const,
  list: (f: RequestFilters) => ['requests', 'list', f] as const,
  assigned: (active: boolean, page: number) => ['requests', 'assigned', active, page] as const,
  detail: (id: number) => ['requests', 'detail', id] as const,
  visits: (id: number) => ['requests', 'detail', id, 'visits'] as const,
  comments: (id: number) => ['requests', 'detail', id, 'comments'] as const,
  history: (id: number) => ['requests', 'detail', id, 'history'] as const,
  workLogs: (id: number) => ['requests', 'detail', id, 'work-logs'] as const,
}

export function useRequestList(filters: RequestFilters) {
  return useQuery({
    queryKey: requestKeys.list(filters),
    queryFn: () => api<Page<RequestSummary>>('/maintenance-requests', { query: { ...filters } }),
    placeholderData: (prev) => prev,
  })
}

export function useAssignedToMe(active = true, page = 0) {
  return useQuery({
    queryKey: requestKeys.assigned(active, page),
    queryFn: () => api<Page<RequestSummary>>('/maintenance-requests/assigned-to-me', { query: { active, page, size: 50 } }),
  })
}

export function useRequest(id: number | undefined) {
  return useQuery({
    queryKey: requestKeys.detail(id ?? 0),
    queryFn: () => api<RequestDetail>(`/maintenance-requests/${id}`),
    enabled: !!id,
  })
}

export function useVisits(id: number | undefined) {
  return useQuery({
    queryKey: requestKeys.visits(id ?? 0),
    queryFn: () => api<{ content: Visit[] }>(`/maintenance-requests/${id}/visits`).then((r) => r.content),
    enabled: !!id,
  })
}

export function useComments(id: number | undefined) {
  return useQuery({
    queryKey: requestKeys.comments(id ?? 0),
    queryFn: () => api<Page<Comment>>(`/maintenance-requests/${id}/comments`, { query: { size: 100 } }),
    enabled: !!id,
  })
}

export function useHistory(id: number | undefined) {
  return useQuery({
    queryKey: requestKeys.history(id ?? 0),
    queryFn: () => api<Page<HistoryEntry>>(`/maintenance-requests/${id}/history`, { query: { size: 100 } }),
    enabled: !!id,
  })
}

export function useWorkLogs(id: number | undefined, enabled = true) {
  return useQuery({
    queryKey: requestKeys.workLogs(id ?? 0),
    queryFn: () => api<Page<WorkLog>>(`/maintenance-requests/${id}/work-logs`, { query: { size: 100 } }),
    enabled: !!id && enabled,
  })
}

export function useCreateRequest() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (body: CreateRequestBody) =>
      api<{ id: number; requestNumber: string }>('/maintenance-requests', { method: 'POST', body }),
    onSuccess: () => qc.invalidateQueries({ queryKey: requestKeys.all }),
  })
}

export type LifecycleCommand = 'start' | 'hold' | 'resume' | 'resolve' | 'close' | 'reopen' | 'reject'

export interface CommandInput {
  command: LifecycleCommand | 'mark-duplicate' | 'assignments'
  body?: Record<string, unknown>
}

// Every state-changing command sends the version the screen last read; a stale version is 409.
export function useRequestCommand(request: Pick<RequestDetail, 'id' | 'version'> | undefined) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ command, body }: CommandInput) =>
      api<RequestDetail>(`/maintenance-requests/${request!.id}/${command}`, {
        method: 'POST',
        body: { ...body, version: request!.version },
      }),
    onSettled: () => qc.invalidateQueries({ queryKey: requestKeys.all }),
  })
}

export function useAddComment(requestId: number) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (body: { content: string; visibility: CommentVisibility }) =>
      api<Comment>(`/maintenance-requests/${requestId}/comments`, { method: 'POST', body }),
    onSuccess: () => qc.invalidateQueries({ queryKey: requestKeys.comments(requestId) }),
  })
}

export function useDeleteComment(requestId: number) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (commentId: number) => api<void>(`/comments/${commentId}`, { method: 'DELETE' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: requestKeys.detail(requestId) }),
  })
}

export function useScheduleVisit(requestId: number) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (body: { scheduledStart: string; scheduledEnd: string; note?: string }) =>
      api<Visit>(`/maintenance-requests/${requestId}/visits`, { method: 'POST', body }),
    onSuccess: () => qc.invalidateQueries({ queryKey: requestKeys.all }),
  })
}

export function useVisitOutcome(requestId: number) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ visitId, outcome, body }: {
      visitId: number
      outcome: 'complete' | 'no-access' | 'cancel'
      body: Record<string, unknown>
    }) => api<Visit>(`/visits/${visitId}/${outcome}`, { method: 'POST', body }),
    onSuccess: () => qc.invalidateQueries({ queryKey: requestKeys.detail(requestId) }),
  })
}

export function useAppendWorkLog(requestId: number) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (body: { actionType: WorkActionType; description: string; visitId?: number | null }) =>
      api<WorkLog>(`/maintenance-requests/${requestId}/work-logs`, { method: 'POST', body }),
    onSuccess: () => qc.invalidateQueries({ queryKey: requestKeys.workLogs(requestId) }),
  })
}
