import { ClipboardList } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useRequestList } from '@/api/requests'
import { MobileHeader } from '@/components/MobileHeader'
import { RequestCard } from '@/components/request/RequestCard'
import { Button } from '@/components/ui/button'
import { EmptyState, LoadingBlock } from '@/components/ui/misc'
import { cn } from '@/lib/cn'
import { ACTIVE_STATUSES, TERMINAL_STATUSES } from '@/lib/format'

export function RequestList() {
  const [tab, setTab] = useState<'active' | 'done'>('active')
  const { data, isLoading } = useRequestList({ status: tab === 'active' ? ACTIVE_STATUSES : TERMINAL_STATUSES, size: 50 })
  const list = data?.content ?? []
  return (
    <div>
      <MobileHeader title="신고 내역" subtitle="내가 접수한 신고를 모아 봤어요" />
      <div className="mb-4 flex rounded-2xl bg-slate-200/70 p-1">
        {(['active', 'done'] as const).map((t) => (
          <button key={t} onClick={() => setTab(t)}
            className={cn('flex-1 rounded-xl py-2.5 text-sm font-semibold transition', tab === t ? 'bg-white text-ink shadow-sm' : 'text-ink-3')}>
            {t === 'active' ? '진행 중' : '완료'}
          </button>
        ))}
      </div>
      {isLoading ? <LoadingBlock /> : list.length === 0 ? (
        <div className="rounded-3xl bg-white">
          <EmptyState icon={<ClipboardList className="size-6" />} title={tab === 'active' ? '진행 중인 신고가 없어요' : '완료된 신고가 없어요'}
            action={tab === 'active' ? <Link to="/resident/new"><Button>고장 신고하기</Button></Link> : undefined} />
        </div>
      ) : (
        <div className="space-y-2.5">{list.map((r) => <RequestCard key={r.id} request={r} to={`/resident/requests/${r.id}`} />)}</div>
      )}
    </div>
  )
}
