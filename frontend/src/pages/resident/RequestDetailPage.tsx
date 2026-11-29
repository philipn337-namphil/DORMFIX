import { CheckCircle2, RotateCcw } from 'lucide-react'
import { useState } from 'react'
import { useParams } from 'react-router-dom'
import { errorMessage } from '@/api/client'
import { useRequest, useRequestCommand, useVisits } from '@/api/requests'
import { MobileHeader, SectionCard } from '@/components/MobileHeader'
import { CommentThread } from '@/components/request/CommentThread'
import { InfoRows } from '@/components/request/InfoRows'
import { ReasonDialog } from '@/components/request/ReasonDialog'
import { RequestStatusCard } from '@/components/request/RequestStatusCard'
import { Timeline } from '@/components/request/Timeline'
import { VisitList } from '@/components/request/VisitSummary'
import { ErrorAlert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { EmptyState, LoadingBlock } from '@/components/ui/misc'
import { ENTRY_POLICY_LABEL, TERMINAL_STATUSES, fmtDateTime, fmtRange } from '@/lib/format'

export function RequestDetailPage() {
  const id = Number(useParams().id)
  const { data: request, isLoading, error } = useRequest(id)
  const visits = useVisits(id)
  const command = useRequestCommand(request)
  const [reopenOpen, setReopenOpen] = useState(false)

  if (isLoading) return <LoadingBlock />
  if (!request) return <EmptyState title="신고를 찾을 수 없어요" description={errorMessage(error)} />

  const terminal = TERMINAL_STATUSES.includes(request.status)
  return (
    <div className="space-y-3">
      <MobileHeader title="신고 상세" subtitle={request.requestNumber} back />
      <RequestStatusCard request={request} />

      {request.status === 'RESOLVED' && (
        <section className="rounded-3xl bg-emerald-50 p-5">
          <p className="flex items-center gap-2 font-bold text-emerald-800"><CheckCircle2 className="size-5" />수리가 끝났어요</p>
          <p className="mt-1 text-sm text-emerald-700">문제가 해결됐다면 확인을 눌러 신고를 마무리해 주세요. 아직 그대로라면 다시 요청할 수 있어요.</p>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <Button variant="secondary" size="lg" onClick={() => setReopenOpen(true)}><RotateCcw className="size-4" />다시 요청</Button>
            <Button size="lg" disabled={command.isPending} onClick={() => command.mutate({ command: 'close' })}>수리 확인</Button>
          </div>
          {command.error && <div className="mt-3"><ErrorAlert>{errorMessage(command.error)}</ErrorAlert></div>}
        </section>
      )}

      <SectionCard title="방문 일정">
        <VisitList visits={visits.data ?? []} />
      </SectionCard>

      <SectionCard title="신고 내용">
        <p className="mb-4 whitespace-pre-wrap text-[15px] leading-relaxed text-ink-2">{request.description}</p>
        <InfoRows rows={[
          ['입실', ENTRY_POLICY_LABEL[request.entryPolicy]],
          ['사전 연락', request.contactBeforeEntry ? '방문 전 연락 필요' : '연락 없이 방문 가능'],
          ['희망 시간', request.preferredVisitStart && request.preferredVisitEnd ? fmtRange(request.preferredVisitStart, request.preferredVisitEnd) : '상관없음'],
          ['접수', fmtDateTime(request.createdAt)],
        ]} />
      </SectionCard>

      <SectionCard title="진행 타임라인"><Timeline requestId={request.id} /></SectionCard>

      <SectionCard title="댓글">
        <CommentThread request={request} canWrite={!terminal} allowStaffOnly={false} />
      </SectionCard>

      <ReasonDialog open={reopenOpen} onClose={() => setReopenOpen(false)} title="다시 요청할까요?"
        description="담당 작업자에게 다시 수리를 요청해요. 어떤 점이 남아 있는지 적어 주시면 도움이 돼요."
        confirmLabel="다시 요청" pending={command.isPending}
        onConfirm={(reason) => command.mutate({ command: 'reopen', body: { statusReason: reason } }, { onSuccess: () => setReopenOpen(false) })} />
    </div>
  )
}
