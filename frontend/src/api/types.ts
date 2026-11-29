export type Role = 'RESIDENT' | 'WORKER' | 'ADMIN' | 'SUPER_ADMIN'

export type RequestStatus =
  | 'REPORTED' | 'ASSIGNED' | 'IN_PROGRESS' | 'ON_HOLD'
  | 'RESOLVED' | 'CLOSED' | 'REJECTED' | 'DUPLICATE'

export type Priority = 'LOW' | 'NORMAL' | 'HIGH' | 'EMERGENCY'

export interface TokenPair {
  accessToken: string
  tokenType: string
  expiresAt: string
  refreshToken: string
  refreshTokenExpiresAt: string
}

export interface Me {
  id: number
  email: string
  name: string
  phone: string | null
  studentNumber: string | null
  status: string
  roles: Role[]
  lastLoginAt: string | null
  createdAt: string
  updatedAt: string
}

export interface Page<T> {
  content: T[]
  page: number
  size: number
  totalElements: number
  totalPages: number
}

export interface FieldError { field: string; message: string }

export interface ErrorBody {
  timestamp?: string
  status?: number
  code?: string
  message?: string
  path?: string
  traceId?: string
  fieldErrors?: FieldError[]
}

export interface UnreadCount { count: number }

export type EntryPolicy = 'RESIDENT_PRESENT_REQUIRED' | 'ABSENT_ENTRY_ALLOWED'
export type CommentVisibility = 'PUBLIC' | 'STAFF_ONLY'
export type VisitStatus = 'SCHEDULED' | 'COMPLETED' | 'CANCELED' | 'NO_ACCESS'
export type WorkActionType = 'INSPECTION' | 'REPAIR' | 'REPLACEMENT' | 'TEST' | 'NOTE'

export interface RequestSummary {
  id: number
  requestNumber: string
  status: RequestStatus
  priority: Priority
  categoryId: number
  spaceId: number
  facilityId: number | null
  title: string
  assigneeId: number | null
  createdAt: string
  updatedAt: string
  version: number
}

export interface RequestDetail extends RequestSummary {
  reporterId: number
  description: string
  entryPolicy: EntryPolicy
  contactBeforeEntry: boolean
  preferredVisitStart: string | null
  preferredVisitEnd: string | null
  duplicateOfId: number | null
  statusReason?: string | null
  resolvedAt?: string | null
  closedAt?: string | null
}

export interface CreateRequestBody {
  spaceId: number
  facilityId?: number | null
  categoryId: number
  title: string
  description: string
  entryPolicy: EntryPolicy
  contactBeforeEntry: boolean
  preferredVisitStart?: string | null
  preferredVisitEnd?: string | null
}

export interface Category {
  id: number
  parentId: number | null
  code: string
  name: string
  defaultPriority: Priority
  active: boolean
  sortOrder: number
}

export interface Dormitory { id: number; name: string; address: string; timezone: string; active: boolean }
export interface Building { id: number; dormitoryId: number; code: string; name: string; active: boolean }
export interface Space { id: number; buildingId: number; code: string; name: string; type: string; floor: number; active: boolean }
export interface Facility { id: number; spaceId: number; name: string; facilityType: string; status: string }
export interface Residence { id: number; residentId: number; roomSpaceId: number; startDate: string; endDate: string | null }

export interface Visit {
  id: number
  requestId: number
  workerId: number
  createdById: number
  scheduledStart: string
  scheduledEnd: string
  actualStartedAt: string | null
  actualEndedAt: string | null
  status: VisitStatus
  entryPolicySnapshot: EntryPolicy
  contactBeforeEntry: boolean
  note?: string | null
  createdAt: string
}

export interface WorkLog {
  id: number
  requestId: number
  visitId: number | null
  workerId: number
  actionType: WorkActionType
  description: string
  createdAt: string
}

export interface Comment {
  id: number
  requestId: number
  authorId: number
  content: string
  visibility: CommentVisibility
  createdAt: string
}

export interface HistoryEntry {
  id: number
  eventType: string
  actorId: number | null
  previousStatus: RequestStatus | null
  newStatus: RequestStatus | null
  reason: string | null
  workerId: number | null
  previousWorkerId: number | null
  visitId: number | null
  duplicateOfId: number | null
  changedFields: string[] | null
  commentId: number | null
  createdAt: string
}

export interface Notification {
  id: number
  type: string
  requestId: number | null
  title: string
  message: string
  read: boolean
  readAt: string | null
  createdAt: string
}

export interface UserSummary { id: number; name: string; email: string; roles: Role[]; status: string }

export interface DashboardSummary {
  dormitoryIds: number[]
  statusCounts: Record<RequestStatus, number>
  activePriorityCounts: Record<Priority, number>
  createdLast7Days: number
  closedLast7Days: number
  generatedAt: string
}
