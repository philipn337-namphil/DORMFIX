import { useEffect, useState } from 'react'
import { errorMessage } from '@/api/client'
import { useScheduleVisit, useVisitOutcome } from '@/api/requests'
import type { Visit } from '@/api/types'
import { ErrorAlert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { Textarea } from '@/components/ui/field'
import { Input, Label } from '@/components/ui/input'
import { seoulDateOf, seoulInstant, seoulTimeOf, seoulToday } from '@/lib/format'

function DateTimeRange({ date, start, end, onChange }: {
  date: string; start: string; end: string; onChange: (v: { date?: string; start?: string; end?: string }) => void
}) {
  return (
    <div className="space-y-3">
      <div><Label>날짜</Label><Input type="date" value={date} onChange={(e) => onChange({ date: e.target.value })} /></div>
      <div className="grid grid-cols-2 gap-2">
        <div><Label>시작</Label><Input type="time" value={start} onChange={(e) => onChange({ start: e.target.value })} /></div>
        <div><Label>종료</Label><Input type="time" value={end} onChange={(e) => onChange({ end: e.target.value })} /></div>
      </div>
    </div>
  )
}

export function ScheduleVisitDialog({ open, onClose, requestId, preferred }: {
  open: boolean; onClose: () => void; requestId: number; preferred?: { start: string | null; end: string | null }
}) {
  const schedule = useScheduleVisit(requestId)
  const [v, setV] = useState({ date: seoulToday(), start: '14:00', end: '15:00' })
  const [note, setNote] = useState('')
  useEffect(() => {
    if (!open) return
    schedule.reset()
    setNote('')
    if (preferred?.start && preferred.end) {
      setV({ date: seoulDateOf(preferred.start), start: seoulTimeOf(preferred.start), end: seoulTimeOf(preferred.end) })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])
  const invalid = !v.date || !v.start || !v.end || v.start >= v.end
  return (
    <Dialog open={open} onClose={onClose} title="방문 일정 잡기">
      {preferred?.start && <p className="mb-3 rounded-xl bg-brand-50 px-3 py-2 text-xs text-brand-700">거주자가 남긴 희망 시간으로 채워 뒀어요.</p>}
      <DateTimeRange {...v} onChange={(p) => setV({ ...v, ...p })} />
      <Label className="mt-3">메모 (선택)</Label>
      <Textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} className="min-h-16" />
      {schedule.error && <div className="mt-3"><ErrorAlert>{errorMessage(schedule.error)}</ErrorAlert></div>}
      <Button size="lg" className="mt-4 w-full" disabled={invalid || schedule.isPending}
        onClick={() => schedule.mutate({
          scheduledStart: seoulInstant(v.date, v.start), scheduledEnd: seoulInstant(v.date, v.end), note: note.trim() || undefined,
        }, { onSuccess: onClose })}>
        일정 등록
      </Button>
    </Dialog>
  )
}

export function CompleteVisitDialog({ visit, onClose, requestId }: { visit: Visit | null; onClose: () => void; requestId: number }) {
  const outcome = useVisitOutcome(requestId)
  const [v, setV] = useState({ date: '', start: '', end: '' })
  const [note, setNote] = useState('')
  useEffect(() => {
    if (!visit) return
    outcome.reset()
    setNote('')
    setV({ date: seoulDateOf(visit.scheduledStart), start: seoulTimeOf(visit.scheduledStart), end: seoulTimeOf(visit.scheduledEnd) })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visit])
  const invalid = !v.date || !v.start || !v.end || v.start >= v.end
  return (
    <Dialog open={!!visit} onClose={onClose} title="방문 완료 기록">
      <p className="mb-3 text-sm text-ink-2">실제로 도착하고 떠난 시간을 적어 주세요. 방문 완료는 수리 완료와 별개예요.</p>
      <DateTimeRange {...v} onChange={(p) => setV({ ...v, ...p })} />
      <Label className="mt-3">메모 (선택, 거주자에게 보이지 않아요)</Label>
      <Textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} className="min-h-16" />
      {outcome.error && <div className="mt-3"><ErrorAlert>{errorMessage(outcome.error)}</ErrorAlert></div>}
      <Button size="lg" className="mt-4 w-full" disabled={invalid || outcome.isPending}
        onClick={() => visit && outcome.mutate({
          visitId: visit.id, outcome: 'complete',
          body: { actualStartedAt: seoulInstant(v.date, v.start), actualEndedAt: seoulInstant(v.date, v.end), note: note.trim() || undefined },
        }, { onSuccess: onClose })}>
        방문 완료
      </Button>
    </Dialog>
  )
}
