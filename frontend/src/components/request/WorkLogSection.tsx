import { useState, type FormEvent } from 'react'
import { errorMessage } from '@/api/client'
import { useAppendWorkLog, useWorkLogs } from '@/api/requests'
import type { WorkActionType } from '@/api/types'
import { ErrorAlert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/field'
import { LoadingBlock } from '@/components/ui/misc'
import { cn } from '@/lib/cn'
import { WORK_ACTION_LABEL, fmtDateTime } from '@/lib/format'

const ACTIONS = Object.keys(WORK_ACTION_LABEL) as WorkActionType[]

export function WorkLogSection({ requestId, canWrite, workerName }: {
  requestId: number; canWrite: boolean; workerName?: (id: number) => string | undefined
}) {
  const { data, isLoading } = useWorkLogs(requestId)
  const append = useAppendWorkLog(requestId)
  const [actionType, setActionType] = useState<WorkActionType>('INSPECTION')
  const [description, setDescription] = useState('')

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (!description.trim()) return
    await append.mutateAsync({ actionType, description: description.trim() })
    setDescription('')
  }

  const logs = data?.content ?? []
  return (
    <div>
      {isLoading ? <LoadingBlock /> : logs.length === 0 ? <p className="text-sm text-ink-3">아직 작업 기록이 없어요.</p> : (
        <ul className="space-y-2">
          {logs.map((l) => (
            <li key={l.id} className="rounded-2xl bg-slate-50 px-4 py-3">
              <div className="flex items-center justify-between text-xs">
                <span className="rounded-md bg-white px-1.5 py-0.5 font-semibold text-ink-2 ring-1 ring-line">{WORK_ACTION_LABEL[l.actionType]}</span>
                <span className="text-ink-3">{workerName?.(l.workerId) ? `${workerName(l.workerId)} · ` : ''}{fmtDateTime(l.createdAt)}</span>
              </div>
              <p className="mt-1.5 whitespace-pre-wrap text-sm">{l.description}</p>
            </li>
          ))}
        </ul>
      )}
      {canWrite && (
        <form onSubmit={onSubmit} className="mt-4">
          <div className="mb-2 flex flex-wrap gap-1.5">
            {ACTIONS.map((a) => (
              <button key={a} type="button" onClick={() => setActionType(a)}
                className={cn('rounded-full px-3 py-1 text-xs font-medium', actionType === a ? 'bg-ink text-white' : 'bg-slate-100 text-ink-2')}>
                {WORK_ACTION_LABEL[a]}
              </button>
            ))}
          </div>
          <Textarea value={description} onChange={(e) => setDescription(e.target.value)} maxLength={2000}
            placeholder="무엇을 했는지 기록해 주세요 (내부용)" className="min-h-20" />
          {append.error && <div className="mt-2"><ErrorAlert>{errorMessage(append.error)}</ErrorAlert></div>}
          <Button type="submit" variant="soft" className="mt-2 w-full" disabled={!description.trim() || append.isPending}>기록 추가</Button>
        </form>
      )}
    </div>
  )
}
