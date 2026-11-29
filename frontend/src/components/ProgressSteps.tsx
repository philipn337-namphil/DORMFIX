import type { RequestStatus } from '@/api/types'
import { cn } from '@/lib/cn'

const STEPS = ['접수', '배정', '수리 중', '해결', '확인']
const INDEX: Partial<Record<RequestStatus, number>> = {
  REPORTED: 0, ASSIGNED: 1, IN_PROGRESS: 2, ON_HOLD: 2, RESOLVED: 3, CLOSED: 4,
}

export function progressIndex(status: RequestStatus) {
  return INDEX[status] ?? -1
}

export function ProgressSteps({ status, tone = 'light' }: { status: RequestStatus; tone?: 'light' | 'onBrand' }) {
  const idx = progressIndex(status)
  if (idx < 0) return null
  const pct = (idx / (STEPS.length - 1)) * 100
  const onBrand = tone === 'onBrand'
  return (
    <div>
      <div className={cn('h-1.5 rounded-full', onBrand ? 'bg-white/25' : 'bg-slate-100')}>
        <div className={cn('h-1.5 rounded-full transition-all', onBrand ? 'bg-white' : status === 'ON_HOLD' ? 'bg-amber-400' : 'bg-brand-500')}
          style={{ width: `${Math.max(pct, 4)}%` }} />
      </div>
      <div className="mt-2 flex justify-between text-[11px] font-medium">
        {STEPS.map((s, i) => (
          <span key={s} className={cn(
            onBrand ? (i <= idx ? 'text-white' : 'text-white/55') : (i <= idx ? 'text-brand-600' : 'text-ink-3'),
            i === idx && 'font-bold',
          )}>
            {i === 2 && status === 'ON_HOLD' ? '보류' : s}
          </span>
        ))}
      </div>
    </div>
  )
}
