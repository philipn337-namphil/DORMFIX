import { History } from 'lucide-react'
import { useAssignedToMe } from '@/api/requests'
import { MobileHeader } from '@/components/MobileHeader'
import { RequestCard } from '@/components/request/RequestCard'
import { EmptyState, LoadingBlock } from '@/components/ui/misc'

export function WorkerHistory() {
  const { data, isLoading } = useAssignedToMe(false)
  const list = data?.content ?? []
  return (
    <div>
      <MobileHeader title="지난 작업" subtitle="배정이 끝난 작업이에요 (읽기 전용)" />
      {isLoading ? <LoadingBlock /> : list.length === 0 ? (
        <div className="rounded-3xl bg-white"><EmptyState icon={<History className="size-6" />} title="지난 작업이 없어요" /></div>
      ) : (
        <div className="space-y-2.5">{list.map((r) => <RequestCard key={r.id} request={r} to={`/worker/tasks/${r.id}`} />)}</div>
      )}
    </div>
  )
}
