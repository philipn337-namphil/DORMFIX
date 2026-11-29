import { AlertTriangle } from 'lucide-react'
import { useSpaceLabel } from '@/api/catalog'
import type { RequestDetail } from '@/api/types'
import { CategoryIcon, useCategoryName } from '@/components/CategoryIcon'
import { ProgressSteps } from '@/components/ProgressSteps'
import { PriorityTag, StatusBadge } from '@/components/StatusBadge'

const REASON_TITLE: Partial<Record<RequestDetail['status'], string>> = {
  ON_HOLD: '보류 사유', REJECTED: '반려 사유', DUPLICATE: '중복 처리', IN_PROGRESS: '메모', REPORTED: '메모',
}

export function RequestStatusCard({ request, showPriority }: { request: RequestDetail; showPriority?: boolean }) {
  const place = useSpaceLabel(request.spaceId)
  const category = useCategoryName(request.categoryId)
  const reasonTone = request.status === 'REJECTED' ? 'bg-red-50 text-red-700' : 'bg-amber-50 text-amber-800'
  return (
    <section className="rounded-3xl bg-white p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <StatusBadge status={request.status} />
            {showPriority && <PriorityTag priority={request.priority} />}
          </div>
          <h2 className="mt-2.5 text-xl font-bold leading-snug">{request.title}</h2>
          <p className="mt-1 text-[13px] text-ink-3">{[place, category].filter(Boolean).join(' · ')}</p>
        </div>
        <CategoryIcon categoryId={request.categoryId} className="size-12" />
      </div>
      {request.status === 'DUPLICATE' && (
        <p className="mt-4 rounded-2xl bg-slate-100 px-4 py-3 text-sm text-ink-2">같은 문제가 이미 접수돼 있어 중복 신고로 처리됐어요{request.duplicateOfId ? ` (원본 DF-${request.duplicateOfId})` : ''}.</p>
      )}
      {request.statusReason && ['ON_HOLD', 'REJECTED', 'DUPLICATE'].includes(request.status) && (
        <div className={`mt-4 flex gap-2 rounded-2xl px-4 py-3 text-sm ${reasonTone}`}>
          <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          <p><span className="font-semibold">{REASON_TITLE[request.status]}</span> · {request.statusReason}</p>
        </div>
      )}
      <div className="mt-5"><ProgressSteps status={request.status} /></div>
    </section>
  )
}
