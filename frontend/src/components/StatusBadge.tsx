import { CheckCircle2, Circle, CircleDashed, CircleDot, Copy, Loader, PauseCircle, XCircle } from 'lucide-react'
import type { Priority, RequestStatus } from '@/api/types'
import { PRIORITY_LABEL, STATUS_LABEL } from '@/lib/format'
import { cn } from '@/lib/cn'

const STATUS_STYLE: Record<RequestStatus, { cls: string; icon: typeof Circle }> = {
  REPORTED: { cls: 'bg-slate-50 text-slate-600 ring-slate-200', icon: CircleDashed },
  ASSIGNED: { cls: 'bg-brand-50 text-brand-600 ring-brand-100', icon: CircleDot },
  IN_PROGRESS: { cls: 'bg-brand-50 text-brand-600 ring-brand-100', icon: Loader },
  ON_HOLD: { cls: 'bg-amber-50 text-amber-700 ring-amber-200', icon: PauseCircle },
  RESOLVED: { cls: 'bg-emerald-50 text-emerald-700 ring-emerald-200', icon: CheckCircle2 },
  CLOSED: { cls: 'bg-slate-100 text-slate-500 ring-slate-200', icon: CheckCircle2 },
  REJECTED: { cls: 'bg-red-50 text-red-600 ring-red-200', icon: XCircle },
  DUPLICATE: { cls: 'bg-slate-100 text-slate-500 ring-slate-200', icon: Copy },
}

export function StatusBadge({ status, className }: { status: RequestStatus; className?: string }) {
  const { cls, icon: Icon } = STATUS_STYLE[status]
  return (
    <span className={cn('inline-flex items-center gap-1 whitespace-nowrap rounded-md px-2 py-0.5 text-xs font-medium ring-1 ring-inset', cls, className)}>
      <Icon className="size-3.5" />
      {STATUS_LABEL[status]}
    </span>
  )
}

const PRIORITY_STYLE: Record<Priority, string> = {
  EMERGENCY: 'text-red-600',
  HIGH: 'text-amber-600',
  NORMAL: 'text-slate-500',
  LOW: 'text-slate-400',
}

export function PriorityTag({ priority, showLabel = true }: { priority: Priority; showLabel?: boolean }) {
  const bars = { LOW: 1, NORMAL: 2, HIGH: 3, EMERGENCY: 4 }[priority]
  return (
    <span className={cn('inline-flex items-center gap-1.5 text-xs font-medium', PRIORITY_STYLE[priority])}>
      <span className="flex h-3 items-end gap-px" aria-hidden>
        {[1, 2, 3, 4].map((i) => (
          <span key={i} className={cn('w-[3px] rounded-sm', i <= bars ? 'bg-current' : 'bg-slate-200')}
            style={{ height: `${i * 25}%` }} />
        ))}
      </span>
      {showLabel && PRIORITY_LABEL[priority]}
    </span>
  )
}
