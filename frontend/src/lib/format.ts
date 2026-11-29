import type { EntryPolicy, Priority, RequestStatus, VisitStatus, WorkActionType } from '@/api/types'

export const STATUS_LABEL: Record<RequestStatus, string> = {
  REPORTED: '접수', ASSIGNED: '배정', IN_PROGRESS: '수리 중', ON_HOLD: '보류',
  RESOLVED: '해결', CLOSED: '종료', REJECTED: '반려', DUPLICATE: '중복',
}
export const STATUS_ORDER: RequestStatus[] = [
  'REPORTED', 'ASSIGNED', 'IN_PROGRESS', 'ON_HOLD', 'RESOLVED', 'CLOSED', 'REJECTED', 'DUPLICATE',
]
export const ACTIVE_STATUSES: RequestStatus[] = ['REPORTED', 'ASSIGNED', 'IN_PROGRESS', 'ON_HOLD', 'RESOLVED']
export const TERMINAL_STATUSES: RequestStatus[] = ['CLOSED', 'REJECTED', 'DUPLICATE']

export const PRIORITY_LABEL: Record<Priority, string> = { LOW: '낮음', NORMAL: '보통', HIGH: '높음', EMERGENCY: '긴급' }
export const PRIORITY_ORDER: Priority[] = ['EMERGENCY', 'HIGH', 'NORMAL', 'LOW']

export const VISIT_STATUS_LABEL: Record<VisitStatus, string> = {
  SCHEDULED: '방문 예정', COMPLETED: '방문 완료', CANCELED: '취소됨', NO_ACCESS: '출입 불가',
}
export const ENTRY_POLICY_LABEL: Record<EntryPolicy, string> = {
  RESIDENT_PRESENT_REQUIRED: '거주자 있을 때만 입실',
  ABSENT_ENTRY_ALLOWED: '부재 시 입실 허용',
}
export const WORK_ACTION_LABEL: Record<WorkActionType, string> = {
  INSPECTION: '점검', REPAIR: '수리', REPLACEMENT: '교체', TEST: '동작 확인', NOTE: '메모',
}

export const EVENT_LABEL: Record<string, string> = {
  REQUEST_CREATED: '신고 접수',
  REQUEST_ASSIGNED: '담당자 배정',
  REQUEST_REASSIGNED: '담당자 변경',
  REQUEST_STARTED: '수리 시작',
  REQUEST_HELD: '수리 보류',
  REQUEST_RESUMED: '수리 재개',
  REQUEST_RESOLVED: '수리 완료',
  REQUEST_CLOSED: '확인 및 종료',
  REQUEST_REOPENED: '재요청',
  REQUEST_REJECTED: '신고 반려',
  REQUEST_MARKED_DUPLICATE: '중복 신고 처리',
  VISIT_SCHEDULED: '방문 일정 등록',
  VISIT_RESCHEDULED: '방문 일정 변경',
  VISIT_COMPLETED: '방문 완료',
  VISIT_CANCELED: '방문 취소',
  VISIT_NO_ACCESS: '출입 불가',
  CATEGORY_CHANGED: '카테고리 변경',
  PRIORITY_CHANGED: '우선순위 변경',
  REQUEST_METADATA_UPDATED: '신고 내용 수정',
  COMMENT_DELETED: '댓글 삭제',
}

const TZ = 'Asia/Seoul'
const dateFmt = new Intl.DateTimeFormat('ko-KR', { timeZone: TZ, month: 'long', day: 'numeric' })
const timeFmt = new Intl.DateTimeFormat('ko-KR', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hour12: false })
const shortFmt = new Intl.DateTimeFormat('ko-KR', { timeZone: TZ, month: '2-digit', day: '2-digit' })

export const fmtDate = (iso: string) => dateFmt.format(new Date(iso))
export const fmtTime = (iso: string) => timeFmt.format(new Date(iso))
export const fmtDateTime = (iso: string) => `${fmtDate(iso)} ${fmtTime(iso)}`
export const fmtShort = (iso: string) => shortFmt.format(new Date(iso)).replace(/\s/g, '').replace(/\.$/, '')
export const fmtRange = (start: string, end: string) => `${fmtDate(start)} ${fmtTime(start)} – ${fmtTime(end)}`

export function fmtRelative(iso: string) {
  const diff = (Date.now() - new Date(iso).getTime()) / 1000
  if (diff < 60) return '방금'
  if (diff < 3600) return `${Math.floor(diff / 60)}분 전`
  if (diff < 86400) return `${Math.floor(diff / 3600)}시간 전`
  if (diff < 86400 * 7) return `${Math.floor(diff / 86400)}일 전`
  return fmtDate(iso)
}

// Convert a local date (YYYY-MM-DD) and time (HH:mm) in Asia/Seoul to an ISO instant.
export function seoulInstant(date: string, time: string) {
  return new Date(`${date}T${time}:00+09:00`).toISOString()
}

export function seoulToday(offsetDays = 0) {
  const d = new Date(Date.now() + offsetDays * 86400_000)
  return new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(d)
}

export function seoulTimeOf(iso: string) {
  return new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(iso))
}
export function seoulDateOf(iso: string) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date(iso))
}
