import { Check } from 'lucide-react'
import { useHistory } from '@/api/requests'
import type { HistoryEntry } from '@/api/types'
import { LoadingBlock } from '@/components/ui/misc'
import { cn } from '@/lib/cn'
import { EVENT_LABEL, STATUS_LABEL, fmtDateTime } from '@/lib/format'

function describe(e: HistoryEntry, workerName?: (id: number) => string | undefined): string | null {
  const parts: string[] = []
  if (e.eventType === 'REQUEST_ASSIGNED' || e.eventType === 'REQUEST_REASSIGNED') {
    const name = e.workerId ? workerName?.(e.workerId) : undefined
    const prev = e.previousWorkerId ? workerName?.(e.previousWorkerId) : undefined
    if (e.eventType === 'REQUEST_REASSIGNED') parts.push(name && prev ? `${prev} → ${name}` : '담당 작업자가 바뀌었어요.')
    else parts.push(name ? `${name} 작업자가 배정됐어요.` : '담당 작업자가 배정됐어요.')
  } else if (e.previousStatus && e.newStatus && e.previousStatus !== e.newStatus) {
    parts.push(`${STATUS_LABEL[e.previousStatus]} → ${STATUS_LABEL[e.newStatus]}`)
  }
  if (e.eventType === 'REQUEST_MARKED_DUPLICATE' && e.duplicateOfId) parts.push(`원본 신고 DF-${e.duplicateOfId}`)
  if (e.reason) parts.push(`사유: ${e.reason}`)
  return parts.length ? parts.join(' · ') : null
}

export function Timeline({ requestId, workerName }: { requestId: number; workerName?: (id: number) => string | undefined }) {
  const { data, isLoading } = useHistory(requestId)
  if (isLoading) return <LoadingBlock />
  const rows = [...(data?.content ?? [])].reverse()
  if (!rows.length) return <p className="py-4 text-sm text-ink-3">아직 기록이 없어요.</p>
  return (
    <ol className="relative">
      {rows.map((e, i) => {
        const desc = describe(e, workerName)
        return (
          <li key={e.id} className="relative flex gap-3 pb-5 last:pb-0">
            {i < rows.length - 1 && <span className="absolute left-[11px] top-6 h-[calc(100%-18px)] w-px bg-line" />}
            <span className={cn('relative z-10 mt-0.5 grid size-6 shrink-0 place-items-center rounded-full',
              i === 0 ? 'bg-brand-500 text-white' : 'bg-emerald-50 text-emerald-600')}>
              <Check className="size-3.5" strokeWidth={3} />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex items-baseline justify-between gap-2">
                <p className="text-sm font-semibold">{EVENT_LABEL[e.eventType] ?? e.eventType}</p>
                <time className="shrink-0 text-xs text-ink-3">{fmtDateTime(e.createdAt)}</time>
              </div>
              {desc && <p className="mt-0.5 text-[13px] text-ink-2">{desc}</p>}
            </div>
          </li>
        )
      })}
    </ol>
  )
}
