import { Clock, LogOut, PlayCircle, ShieldAlert, Sparkles, Wrench } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { useSpaceLabel } from '@/api/catalog'
import { errorMessage } from '@/api/client'
import { useAssignedToMe, useRequestCommand, useVisits } from '@/api/requests'
import type { RequestSummary } from '@/api/types'
import { useAuth } from '@/auth/AuthContext'
import { CategoryIcon, useCategoryName } from '@/components/CategoryIcon'
import { MobileHeader } from '@/components/MobileHeader'
import { NotificationBell } from '@/components/NotificationBell'
import { PriorityTag, StatusBadge } from '@/components/StatusBadge'
import { Button } from '@/components/ui/button'
import { EmptyState, LoadingBlock } from '@/components/ui/misc'
import { fmtRange } from '@/lib/format'

function greeting() {
  const h = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Seoul', hour: '2-digit', hour12: false }).format(new Date()))
  return h < 11 ? '좋은 아침이에요' : h < 17 ? '좋은 오후예요' : '수고 많으셨어요'
}

function TaskCard({ task }: { task: RequestSummary }) {
  const navigate = useNavigate()
  const place = useSpaceLabel(task.spaceId)
  const category = useCategoryName(task.categoryId)
  const visits = useVisits(task.id)
  const next = visits.data?.find((v) => v.status === 'SCHEDULED')
  const start = useRequestCommand(task)
  const urgent = task.priority === 'EMERGENCY' || task.priority === 'HIGH'

  return (
    <article className="rounded-3xl bg-white p-5">
      <Link to={`/worker/tasks/${task.id}`} className="block">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <StatusBadge status={task.status} />
              {urgent && <PriorityTag priority={task.priority} />}
            </div>
            <p className="mt-2.5 truncate text-[17px] font-bold">{task.title}</p>
            <p className="truncate text-[13px] text-ink-3">{place}</p>
          </div>
          <CategoryIcon categoryId={task.categoryId} />
        </div>
        <div className="mt-4 flex items-center justify-between border-t border-line/70 pt-3.5 text-[13px]">
          <span className="flex items-center gap-1.5 text-ink-2"><Clock className="size-4 text-ink-3" />{next ? fmtRange(next.scheduledStart, next.scheduledEnd) : '방문 일정 미정'}</span>
          {category && <span className="rounded-lg bg-slate-100 px-2 py-0.5 text-xs text-ink-2">{category}</span>}
        </div>
      </Link>
      {task.status === 'ASSIGNED' && (
        <Button size="lg" className="mt-4 w-full" disabled={start.isPending}
          onClick={() => start.mutate({ command: 'start' }, { onSuccess: () => navigate(`/worker/tasks/${task.id}`) })}>
          <PlayCircle className="size-5" />작업 시작
        </Button>
      )}
      {start.error && <p className="mt-2 text-xs text-red-600">{errorMessage(start.error)}</p>}
    </article>
  )
}

export function WorkerHome() {
  const { user, logout } = useAuth()
  const { data, isLoading } = useAssignedToMe(true)
  const tasks = data?.content ?? []
  const counts = {
    waiting: tasks.filter((t) => t.status === 'ASSIGNED').length,
    doing: tasks.filter((t) => t.status === 'IN_PROGRESS' || t.status === 'ON_HOLD').length,
    resolved: tasks.filter((t) => t.status === 'RESOLVED').length,
  }
  return (
    <div>
      <MobileHeader title={`${greeting()}, ${user?.name}님`} subtitle="오늘도 안전하게 작업해요"
        right={<div className="flex gap-2"><NotificationBell to="/worker/notifications" />
          <button onClick={logout} aria-label="로그아웃" className="grid size-11 place-items-center rounded-full bg-white text-ink-3 shadow-sm"><LogOut className="size-4" /></button></div>} />

      <section className="rounded-3xl bg-brand-50 p-4">
        <div className="flex items-center gap-3">
          <span className="grid size-10 place-items-center rounded-2xl bg-white text-brand-500"><Sparkles className="size-5" /></span>
          <div className="flex-1">
            <p className="text-sm font-bold text-brand-700">오늘의 작업 현황</p>
            <p className="text-xs text-brand-600/80">배정된 작업을 확인해 주세요</p>
          </div>
          <p className="text-2xl font-bold text-brand-600">{tasks.length}<span className="ml-0.5 text-sm">건</span></p>
        </div>
        <div className="mt-4 grid grid-cols-3 gap-2 text-center">
          {[['대기', counts.waiting], ['진행·보류', counts.doing], ['확인 대기', counts.resolved]].map(([l, n]) => (
            <div key={l} className="rounded-2xl bg-white py-2.5">
              <p className="text-lg font-bold">{n}</p>
              <p className="text-[11px] text-ink-3">{l}</p>
            </div>
          ))}
        </div>
      </section>

      <div className="mb-3 mt-7 flex items-baseline justify-between">
        <h2 className="text-lg font-bold">배정된 작업</h2>
        <span className="text-sm font-semibold text-brand-500">{tasks.length}건</span>
      </div>
      {isLoading ? <LoadingBlock /> : tasks.length === 0 ? (
        <div className="rounded-3xl bg-white"><EmptyState icon={<Wrench className="size-6" />} title="배정된 작업이 없어요" description="새 작업이 배정되면 알림으로 알려 드려요." /></div>
      ) : (
        <div className="space-y-3">{tasks.map((t) => <TaskCard key={t.id} task={t} />)}</div>
      )}

      <div className="mt-6 flex gap-3 rounded-3xl bg-white p-4">
        <ShieldAlert className="mt-0.5 size-5 shrink-0 text-amber-500" />
        <div>
          <p className="text-sm font-bold">안전 수칙을 확인했나요?</p>
          <p className="text-xs text-ink-3">방문 전 입실 조건과 사전 연락 여부를 꼭 확인해 주세요.</p>
        </div>
      </div>
    </div>
  )
}
