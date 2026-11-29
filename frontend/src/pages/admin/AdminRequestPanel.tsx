import { CheckCircle2, ClipboardList, Copy, RotateCcw, UserPlus, X, XCircle } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useWorkers } from '@/api/admin'
import { useSpaceLabel } from '@/api/catalog'
import { errorMessage } from '@/api/client'
import { useHistory, useRequest, useRequestCommand, useVisits } from '@/api/requests'
import { useCategoryName } from '@/components/CategoryIcon'
import { CommentThread } from '@/components/request/CommentThread'
import { ReasonDialog } from '@/components/request/ReasonDialog'
import { Timeline } from '@/components/request/Timeline'
import { VisitList } from '@/components/request/VisitSummary'
import { WorkLogSection } from '@/components/request/WorkLogSection'
import { PriorityTag, StatusBadge } from '@/components/StatusBadge'
import { ErrorAlert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { Select } from '@/components/ui/field'
import { Input, Label } from '@/components/ui/input'
import { LoadingBlock } from '@/components/ui/misc'
import { cn } from '@/lib/cn'
import { ENTRY_POLICY_LABEL, TERMINAL_STATUSES, fmtDateTime, fmtRange } from '@/lib/format'

const TABS = ['상세', '방문·작업', '댓글', '이력'] as const

export function AdminRequestPanel({ requestId, onClose }: { requestId: number; onClose: () => void }) {
  const { data: r, isLoading, error } = useRequest(requestId)
  const workers = useWorkers()
  const visits = useVisits(requestId)
  const history = useHistory(requestId)
  const everAssigned = (history.data?.content ?? []).some((h) => h.eventType === 'REQUEST_ASSIGNED')
  const command = useRequestCommand(r)
  const place = useSpaceLabel(r?.spaceId)
  const category = useCategoryName(r?.categoryId)
  const [tab, setTab] = useState<(typeof TABS)[number]>('상세')
  const [workerId, setWorkerId] = useState('')
  const [dialog, setDialog] = useState<null | 'reject' | 'reopen' | 'duplicate'>(null)
  const [dupNumber, setDupNumber] = useState('')

  useEffect(() => { setTab('상세'); setWorkerId(''); command.reset() }, [requestId]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !dialog) onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose, dialog])

  const workerName = (id: number) => workers.byId.get(id)?.name
  const assignable = r && ['REPORTED', 'ASSIGNED', 'IN_PROGRESS', 'ON_HOLD'].includes(r.status)
  const terminal = r ? TERMINAL_STATUSES.includes(r.status) : false
  const activeWorkers = (workers.data?.content ?? []).filter((w) => w.status === 'ACTIVE' && w.id !== r?.assigneeId)

  return (
    <>
      <div className="fixed inset-0 z-30 bg-slate-900/20" onClick={onClose} />
      <aside className="fixed inset-y-0 right-0 z-40 flex w-full max-w-[520px] flex-col bg-white shadow-2xl">
        <header className="flex h-14 shrink-0 items-center justify-between border-b border-line px-6">
          <div className="flex items-center gap-3 text-[13px] text-ink-3">
            <ClipboardList className="size-4" />{r?.requestNumber}
            {r && <><span className="h-3 w-px bg-line" /><PriorityTag priority={r.priority} /></>}
          </div>
          <button onClick={onClose} aria-label="닫기" className="rounded-lg p-1.5 text-ink-3 hover:bg-slate-100"><X className="size-5" /></button>
        </header>

        {isLoading ? <LoadingBlock /> : !r ? <div className="p-6"><ErrorAlert>{errorMessage(error)}</ErrorAlert></div> : (
          <>
            <div className="flex-1 overflow-y-auto">
              <div className="px-6 pt-6">
                {category && <span className="rounded-md border border-line px-2 py-0.5 text-xs text-ink-2">{category}</span>}
                <h2 className="mt-3 text-xl font-bold leading-snug">{r.title}</h2>
                <div className="mt-5 space-y-3 rounded-xl border border-line bg-[#fafbfc] p-4 text-sm">
                  {([
                    ['상태', <StatusBadge key="s" status={r.status} />],
                    ['위치', place],
                    ['신고자', `거주자 #${r.reporterId}`],
                    ['생성일', fmtDateTime(r.createdAt)],
                    ['담당자', r.assigneeId ? (workerName(r.assigneeId) ?? `작업자 #${r.assigneeId}`) : <span key="u" className="text-ink-3">{terminal ? (everAssigned ? '배정 종료' : '배정 없음') : '아직 배정되지 않았습니다'}</span>],
                  ] as const).map(([k, v]) => (
                    <div key={k} className="flex items-center gap-4"><span className="w-14 shrink-0 text-ink-3">{k}</span><span className="font-medium">{v}</span></div>
                  ))}
                  {r.duplicateOfId && <div className="flex gap-4"><span className="w-14 shrink-0 text-ink-3">원본</span><span className="font-medium">DF-{r.duplicateOfId}</span></div>}
                  {r.statusReason && <div className="flex gap-4"><span className="w-14 shrink-0 text-ink-3">사유</span><span className="font-medium">{r.statusReason}</span></div>}
                </div>
                <div className="mt-6 flex gap-5 border-b border-line text-sm">
                  {TABS.map((t) => (
                    <button key={t} onClick={() => setTab(t)}
                      className={cn('-mb-px border-b-2 pb-2.5 font-medium', tab === t ? 'border-brand-500 text-ink' : 'border-transparent text-ink-3 hover:text-ink-2')}>{t}</button>
                  ))}
                </div>
              </div>
              <div className="px-6 py-5">
                {tab === '상세' && (
                  <div className="space-y-6">
                    <div>
                      <h3 className="mb-2 text-sm font-semibold">신고 내용</h3>
                      <p className="whitespace-pre-wrap text-[15px] leading-relaxed text-ink-2">{r.description}</p>
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-[13px]">
                      <div className="rounded-lg bg-slate-50 px-3 py-2.5"><p className="text-ink-3">입실</p><p className="font-medium">{ENTRY_POLICY_LABEL[r.entryPolicy]}</p></div>
                      <div className="rounded-lg bg-slate-50 px-3 py-2.5"><p className="text-ink-3">사전 연락</p><p className="font-medium">{r.contactBeforeEntry ? '필요' : '불필요'}</p></div>
                      <div className="col-span-2 rounded-lg bg-slate-50 px-3 py-2.5"><p className="text-ink-3">방문 희망</p><p className="font-medium">{r.preferredVisitStart && r.preferredVisitEnd ? fmtRange(r.preferredVisitStart, r.preferredVisitEnd) : '상관없음'}</p></div>
                    </div>
                    {assignable && (
                      <div>
                        <div className="mb-2 flex items-baseline justify-between">
                          <h3 className="text-sm font-semibold">{r.assigneeId ? '작업자 재배정' : '작업자 배정'}</h3>
                          <span className="text-xs text-ink-3">{activeWorkers.length}명 배정 가능</span>
                        </div>
                        <Select value={workerId} onChange={(e) => setWorkerId(e.target.value)} className="h-11">
                          <option value="">담당 작업자를 선택하세요</option>
                          {activeWorkers.map((w) => <option key={w.id} value={w.id}>{w.name} · {w.email}</option>)}
                        </Select>
                        {r.assigneeId && <p className="mt-1.5 text-xs text-ink-3">재배정하면 상태가 ‘배정’으로 돌아가고 새 작업자가 다시 시작해요.</p>}
                      </div>
                    )}
                  </div>
                )}
                {tab === '방문·작업' && (
                  <div className="space-y-6">
                    <div><h3 className="mb-2 text-sm font-semibold">방문 일정</h3><VisitList visits={visits.data ?? []} /></div>
                    <div><h3 className="mb-2 text-sm font-semibold">작업 기록</h3><WorkLogSection requestId={r.id} canWrite={false} workerName={workerName} /></div>
                  </div>
                )}
                {tab === '댓글' && <CommentThread request={r} canWrite={!terminal} allowStaffOnly authorName={workerName} />}
                {tab === '이력' && <Timeline requestId={r.id} workerName={workerName} />}
              </div>
            </div>

            <footer className="shrink-0 border-t border-line px-6 py-4">
              {command.error && <div className="mb-3"><ErrorAlert>{errorMessage(command.error)}</ErrorAlert></div>}
              {r.status === 'REPORTED' && (
                <div className="grid grid-cols-[auto_auto_1fr] gap-2">
                  <Button variant="secondary" size="lg" className="rounded-xl" onClick={() => setDialog('reject')}><XCircle className="size-4" />반려</Button>
                  <Button variant="secondary" size="lg" className="rounded-xl" onClick={() => setDialog('duplicate')}><Copy className="size-4" />중복</Button>
                  <Button size="lg" className="rounded-xl" disabled={!workerId || command.isPending}
                    onClick={() => command.mutate({ command: 'assignments', body: { workerId: Number(workerId) } }, { onSuccess: () => setWorkerId('') })}><UserPlus className="size-4" />배정하기</Button>
                </div>
              )}
              {r.status !== 'REPORTED' && assignable && (
                <Button size="lg" className="w-full rounded-xl" disabled={!workerId || command.isPending}
                  onClick={() => command.mutate({ command: 'assignments', body: { workerId: Number(workerId) } }, { onSuccess: () => setWorkerId('') })}><UserPlus className="size-4" />재배정하기</Button>
              )}
              {r.status === 'RESOLVED' && (
                <div className="grid grid-cols-2 gap-2">
                  <Button variant="secondary" size="lg" className="rounded-xl" onClick={() => setDialog('reopen')}><RotateCcw className="size-4" />재요청</Button>
                  <Button size="lg" className="rounded-xl" disabled={command.isPending} onClick={() => command.mutate({ command: 'close' })}><CheckCircle2 className="size-4" />종료 처리</Button>
                </div>
              )}
              {terminal && <p className="text-center text-sm text-ink-3">종료된 신고예요. 더 바꿀 수 없어요.</p>}
            </footer>
          </>
        )}
      </aside>

      <ReasonDialog open={dialog === 'reject'} onClose={() => setDialog(null)} title="신고를 반려할까요?" required danger
        description="반려 사유는 거주자에게 보여요. 반려하면 되돌릴 수 없어요." confirmLabel="반려" pending={command.isPending}
        onConfirm={(reason) => command.mutate({ command: 'reject', body: { statusReason: reason } }, { onSuccess: () => setDialog(null) })} />
      <ReasonDialog open={dialog === 'reopen'} onClose={() => setDialog(null)} title="다시 진행할까요?"
        description="현재 담당 작업자에게 수리 중 상태로 되돌려요." confirmLabel="재요청" pending={command.isPending}
        onConfirm={(reason) => command.mutate({ command: 'reopen', body: { statusReason: reason } }, { onSuccess: () => setDialog(null) })} />
      <Dialog open={dialog === 'duplicate'} onClose={() => setDialog(null)} title="중복 신고로 처리">
        <p className="mb-3 text-sm text-ink-2">같은 문제를 담은 원본 신고 번호를 입력하세요. 중복 처리는 되돌릴 수 없어요.</p>
        <Label>원본 신고 번호</Label>
        <Input value={dupNumber} onChange={(e) => setDupNumber(e.target.value)} placeholder="DF-12" />
        <Button size="lg" className="mt-4 w-full rounded-xl" disabled={!/\d+/.test(dupNumber) || command.isPending}
          onClick={() => command.mutate({ command: 'mark-duplicate', body: { duplicateOfId: Number(dupNumber.match(/\d+/)![0]) } },
            { onSuccess: () => { setDialog(null); setDupNumber('') } })}>중복 처리</Button>
        {command.error && <div className="mt-3"><ErrorAlert>{errorMessage(command.error)}</ErrorAlert></div>}
      </Dialog>
    </>
  )
}
