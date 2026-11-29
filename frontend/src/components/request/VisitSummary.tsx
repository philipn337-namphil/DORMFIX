import { CalendarClock } from 'lucide-react'
import type { Visit } from '@/api/types'
import { VISIT_STATUS_LABEL, fmtRange } from '@/lib/format'
import { cn } from '@/lib/cn'

export function VisitList({ visits, children }: { visits: Visit[]; children?: (v: Visit) => React.ReactNode }) {
  if (!visits.length) return <p className="text-sm text-ink-3">아직 잡힌 방문 일정이 없어요.</p>
  return (
    <ul className="space-y-2.5">
      {visits.map((v) => (
        <li key={v.id} className={cn('rounded-2xl px-4 py-3.5', v.status === 'SCHEDULED' ? 'bg-brand-50' : 'bg-slate-50')}>
          <div className="flex items-center gap-3">
            <CalendarClock className={cn('size-5 shrink-0', v.status === 'SCHEDULED' ? 'text-brand-500' : 'text-ink-3')} />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold">{fmtRange(v.scheduledStart, v.scheduledEnd)}</p>
              <p className="text-xs text-ink-3">{VISIT_STATUS_LABEL[v.status]}{v.note ? ` · ${v.note}` : ''}</p>
            </div>
          </div>
          {children?.(v)}
        </li>
      ))}
    </ul>
  )
}
