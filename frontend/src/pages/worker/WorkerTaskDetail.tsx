import { CalendarPlus, CheckCircle2, DoorOpen, Pause, Phone, Play } from 'lucide-react'
import { useState } from 'react'
import { useParams } from 'react-router-dom'
import { errorMessage } from '@/api/client'
import { useRequest, useRequestCommand, useVisitOutcome, useVisits } from '@/api/requests'
import type { Visit } from '@/api/types'
import { useAuth } from '@/auth/AuthContext'
import { MobileHeader, SectionCard } from '@/components/MobileHeader'
import { CommentThread } from '@/components/request/CommentThread'
import { InfoRows } from '@/components/request/InfoRows'
import { ReasonDialog } from '@/components/request/ReasonDialog'
import { RequestStatusCard } from '@/components/request/RequestStatusCard'
import { Timeline } from '@/components/request/Timeline'
import { CompleteVisitDialog, ScheduleVisitDialog } from '@/components/request/VisitDialogs'
import { VisitList } from '@/components/request/VisitSummary'
import { WorkLogSection } from '@/components/request/WorkLogSection'
import { ErrorAlert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { EmptyState, LoadingBlock } from '@/components/ui/misc'
import { ENTRY_POLICY_LABEL, TERMINAL_STATUSES, fmtRange } from '@/lib/format'

export function WorkerTaskDetail() {
  const id = Number(useParams().id)
  const { user } = useAuth()
  const { data: request, isLoading, error } = useRequest(id)
  const visits = useVisits(id)
  const command = useRequestCommand(request)
  const outcome = useVisitOutcome(id)
  const [holdOpen, setHoldOpen] = useState(false)
  const [scheduleOpen, setScheduleOpen] = useState(false)
  const [completing, setCompleting] = useState<Visit | null>(null)
  const [noteFor, setNoteFor] = useState<{ visit: Visit; kind: 'no-access' | 'cancel' } | null>(null)

  if (isLoading) return <LoadingBlock />
  if (!request) return <EmptyState title="작업을 찾을 수 없어요" description={errorMessage(error)} />

  const mine = request.assigneeId === user?.id
  const terminal = TERMINAL_STATUSES.includes(request.status)
  const canWork = mine && !terminal
  const openVisit = visits.data?.find((v) => v.status === 'SCHEDULED')
  const canSchedule = mine && ['ASSIGNED', 'IN_PROGRESS', 'ON_HOLD'].includes(request.status) && !openVisit
  const run = (c: 'start' | 'resume' | 'resolve') => command.mutate({ command: c })

  return (
    <div className="space-y-3 pb-24">
      <MobileHeader title="작업 상세" subtitle={request.requestNumber} back />
      {!mine && <p className="rounded-2xl bg-slate-200/70 px-4 py-3 text-sm text-ink-2">배정이 끝난 작업이에요. 기록만 볼 수 있어요.</p>}
      <RequestStatusCard request={request} showPriority />

      <SectionCard title="방문 전 확인">
        <div className="mb-4 grid grid-cols-2 gap-2">
          <div className={`rounded-2xl px-3 py-3 ${request.entryPolicy === 'ABSENT_ENTRY_ALLOWED' ? 'bg-emerald-50 text-emerald-800' : 'bg-amber-50 text-amber-800'}`}>
            <DoorOpen className="mb-1 size-5" /><p className="text-sm font-bold">{ENTRY_POLICY_LABEL[request.entryPolicy]}</p>
          </div>
          <div className={`rounded-2xl px-3 py-3 ${request.contactBeforeEntry ? 'bg-amber-50 text-amber-800' : 'bg-slate-50 text-ink-2'}`}>
            <Phone className="mb-1 size-5" /><p className="text-sm font-bold">{request.contactBeforeEntry ? '방문 전 연락 필요' : '연락 없이 방문 가능'}</p>
          </div>
        </div>
        <p className="mb-4 whitespace-pre-wrap text-[15px] leading-relaxed text-ink-2">{request.description}</p>
        <InfoRows rows={[
          ['희망 시간', request.preferredVisitStart && request.preferredVisitEnd ? fmtRange(request.preferredVisitStart, request.preferredVisitEnd) : '상관없음'],
        ]} />
      </SectionCard>

      <SectionCard title="방문 일정" right={canSchedule && (
        <Button size="sm" variant="soft" onClick={() => setScheduleOpen(true)}><CalendarPlus className="size-4" />일정 잡기</Button>
      )}>
        <VisitList visits={visits.data ?? []}>
          {(v) => mine && v.status === 'SCHEDULED' && (
            <div className="mt-3 grid grid-cols-3 gap-1.5">
              {!terminal && <Button size="sm" onClick={() => setCompleting(v)}>완료</Button>}
              {!terminal && <Button size="sm" variant="secondary" onClick={() => setNoteFor({ visit: v, kind: 'no-access' })}>출입 불가</Button>}
              <Button size="sm" variant="ghost" onClick={() => setNoteFor({ visit: v, kind: 'cancel' })}>취소</Button>
            </div>
          )}
        </VisitList>
      </SectionCard>

      <SectionCard title="작업 기록"><WorkLogSection requestId={request.id} canWrite={canWork} /></SectionCard>
      <SectionCard title="댓글"><CommentThread request={request} canWrite={canWork} allowStaffOnly /></SectionCard>
      <SectionCard title="진행 타임라인"><Timeline requestId={request.id} /></SectionCard>

      {canWork && ['ASSIGNED', 'IN_PROGRESS', 'ON_HOLD', 'RESOLVED'].includes(request.status) && (
        <div className="fixed inset-x-0 bottom-[68px] z-10 mx-auto max-w-md px-5 pb-3">
          <div className="rounded-3xl bg-white/95 p-3 shadow-[0_-4px_30px_rgba(0,0,0,0.08)] backdrop-blur">
            {command.error && <div className="mb-2"><ErrorAlert>{errorMessage(command.error)}</ErrorAlert></div>}
            {request.status === 'ASSIGNED' && <Button size="lg" className="w-full" disabled={command.isPending} onClick={() => run('start')}><Play className="size-5" />작업 시작</Button>}
            {request.status === 'IN_PROGRESS' && (
              <div className="grid grid-cols-[1fr_2fr] gap-2">
                <Button size="lg" variant="secondary" onClick={() => setHoldOpen(true)}><Pause className="size-4" />보류</Button>
                <Button size="lg" disabled={command.isPending} onClick={() => run('resolve')}><CheckCircle2 className="size-5" />수리 완료</Button>
              </div>
            )}
            {request.status === 'ON_HOLD' && <Button size="lg" className="w-full" disabled={command.isPending} onClick={() => run('resume')}><Play className="size-5" />작업 재개</Button>}
            {request.status === 'RESOLVED' && <p className="py-2 text-center text-sm text-ink-2">수리 완료 처리됨 · 거주자 확인을 기다리고 있어요</p>}
          </div>
        </div>
      )}

      <ReasonDialog open={holdOpen} onClose={() => setHoldOpen(false)} title="작업을 보류할까요?" required
        description="보류 사유는 거주자에게도 보여요. 예) 부품 주문 대기" confirmLabel="보류" pending={command.isPending}
        onConfirm={(reason) => command.mutate({ command: 'hold', body: { statusReason: reason } }, { onSuccess: () => setHoldOpen(false) })} />
      <ReasonDialog open={!!noteFor} onClose={() => setNoteFor(null)} required pending={outcome.isPending}
        title={noteFor?.kind === 'cancel' ? '방문을 취소할까요?' : '출입하지 못했나요?'}
        description="메모는 거주자에게 보이지 않아요." confirmLabel={noteFor?.kind === 'cancel' ? '방문 취소' : '출입 불가 기록'}
        onConfirm={(note) => noteFor && outcome.mutate({ visitId: noteFor.visit.id, outcome: noteFor.kind, body: { note } }, { onSuccess: () => setNoteFor(null) })} />
      <ScheduleVisitDialog open={scheduleOpen} onClose={() => setScheduleOpen(false)} requestId={request.id}
        preferred={{ start: request.preferredVisitStart, end: request.preferredVisitEnd }} />
      <CompleteVisitDialog visit={completing} onClose={() => setCompleting(null)} requestId={request.id} />
    </div>
  )
}
