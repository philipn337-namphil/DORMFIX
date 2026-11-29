import { ChevronRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useSpaceLabel } from '@/api/catalog'
import type { RequestSummary } from '@/api/types'
import { CategoryIcon, useCategoryName } from '@/components/CategoryIcon'
import { StatusBadge } from '@/components/StatusBadge'
import { fmtRelative } from '@/lib/format'

export function RequestCard({ request, to }: { request: RequestSummary; to: string }) {
  const place = useSpaceLabel(request.spaceId)
  const category = useCategoryName(request.categoryId)
  return (
    <Link to={to} className="flex items-center gap-3.5 rounded-3xl bg-white p-4 transition active:scale-[0.99]">
      <CategoryIcon categoryId={request.categoryId} />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <StatusBadge status={request.status} />
          <span className="text-[11px] text-ink-3">{request.requestNumber}</span>
        </div>
        <p className="mt-1 truncate font-semibold">{request.title}</p>
        <p className="truncate text-xs text-ink-3">{[place, category, fmtRelative(request.createdAt)].filter(Boolean).join(' · ')}</p>
      </div>
      <ChevronRight className="size-5 shrink-0 text-ink-3" />
    </Link>
  )
}
