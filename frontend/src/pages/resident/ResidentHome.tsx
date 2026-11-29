import { BellRing, ChevronRight, ClipboardList, ClipboardPlus, LogOut, Wrench } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useSpaceLabel } from '@/api/catalog'
import { useNotifications } from '@/api/notifications'
import { useRequestList } from '@/api/requests'
import type { RequestSummary } from '@/api/types'
import { useAuth } from '@/auth/AuthContext'
import { MobileHeader } from '@/components/MobileHeader'
import { NotificationBell } from '@/components/NotificationBell'
import { ProgressSteps } from '@/components/ProgressSteps'
import { LoadingBlock } from '@/components/ui/misc'
import { ACTIVE_STATUSES, STATUS_LABEL, fmtDate, fmtRelative } from '@/lib/format'

function HeroCard({ request, count }: { request: RequestSummary; count: number }) {
  const place = useSpaceLabel(request.spaceId)
  return (
    <Link to={`/resident/requests/${request.id}`} className="block rounded-[28px] bg-brand-500 p-5 text-white shadow-[0_12px_30px_-12px_rgba(49,130,246,0.7)]">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-sm text-white/80">진행 중인 내 신고</p>
          <p className="mt-1 text-[32px] font-bold leading-none">{count}건</p>
        </div>
        <span className="rounded-full bg-white/20 px-2.5 py-1 text-xs font-semibold">{STATUS_LABEL[request.status]}</span>
      </div>
      <div className="mt-6 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-lg font-bold">{request.title}</p>
          <p className="truncate text-[13px] text-white/75">{place} · {fmtDate(request.createdAt)} 접수</p>
        </div>
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-white text-brand-500"><ChevronRight className="size-5" /></span>
      </div>
      <div className="mt-5"><ProgressSteps status={request.status} tone="onBrand" /></div>
    </Link>
  )
}

export function ResidentHome() {
  const { user, logout } = useAuth()
  const active = useRequestList({ status: ACTIVE_STATUSES, size: 20 })
  const notifications = useNotifications(false, 3)
  const list = active.data?.content ?? []
  const toConfirm = list.filter((r) => r.status === 'RESOLVED')

  return (
    <div>
      <MobileHeader title={`안녕하세요, ${user?.name}님`} subtitle="오늘도 편안한 하루 보내세요"
        right={<div className="flex gap-2"><NotificationBell to="/resident/notifications" />
          <button onClick={logout} aria-label="로그아웃" className="grid size-11 place-items-center rounded-full bg-white text-ink-3 shadow-sm"><LogOut className="size-4" /></button></div>} />

      {active.isLoading ? <LoadingBlock /> : list.length > 0 ? (
        <HeroCard request={list[0]} count={list.length} />
      ) : (
        <div className="rounded-[28px] bg-white p-6">
          <span className="grid size-12 place-items-center rounded-2xl bg-brand-50 text-brand-500"><Wrench className="size-6" /></span>
          <p className="mt-4 text-lg font-bold">진행 중인 신고가 없어요</p>
          <p className="mt-1 text-sm text-ink-3">고장 난 곳이 있으면 바로 알려 주세요.</p>
        </div>
      )}

      {toConfirm.length > 0 && (
        <Link to={`/resident/requests/${toConfirm[0].id}`} className="mt-3 flex items-center gap-3 rounded-2xl bg-emerald-50 px-4 py-3.5 text-emerald-800">
          <BellRing className="size-5 shrink-0" />
          <p className="flex-1 text-sm font-semibold">수리가 끝났어요. 확인해 주세요 ({toConfirm.length}건)</p>
          <ChevronRight className="size-4" />
        </Link>
      )}

      <div className="mb-3 mt-8 flex items-baseline justify-between">
        <h2 className="text-lg font-bold">빠른 메뉴</h2>
        <span className="text-xs text-ink-3">필요한 일을 바로 시작해요</span>
      </div>
      <div className="grid grid-cols-2 gap-3">
        {[
          { to: '/resident/new', icon: ClipboardPlus, title: '고장 신고하기', desc: '문제를 알려 주세요' },
          { to: '/resident/requests', icon: ClipboardList, title: '신고 내역', desc: '지난 신고를 확인해요' },
        ].map(({ to, icon: Icon, title, desc }) => (
          <Link key={to} to={to} className="rounded-3xl bg-white p-4 transition active:scale-[0.98]">
            <span className="grid size-11 place-items-center rounded-2xl bg-brand-50 text-brand-500"><Icon className="size-5" /></span>
            <p className="mt-5 font-bold">{title}</p>
            <p className="text-xs text-ink-3">{desc}</p>
          </Link>
        ))}
      </div>

      <div className="mb-3 mt-8 flex items-baseline justify-between">
        <h2 className="text-lg font-bold">최근 알림</h2>
        <Link to="/resident/notifications" className="text-sm font-semibold text-brand-500">전체 보기</Link>
      </div>
      <div className="divide-y divide-line/70 rounded-3xl bg-white">
        {(notifications.data?.content ?? []).length === 0 && <p className="px-5 py-6 text-center text-sm text-ink-3">새 알림이 없어요.</p>}
        {(notifications.data?.content ?? []).map((n) => (
          <Link key={n.id} to={n.requestId ? `/resident/requests/${n.requestId}` : '/resident/notifications'} className="flex items-center gap-3 px-4 py-3.5">
            <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-brand-50 text-brand-500"><BellRing className="size-4" /></span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold">{n.title}</p>
              <p className="truncate text-xs text-ink-3">{n.message}</p>
            </div>
            <span className="shrink-0 text-xs text-ink-3">{fmtRelative(n.createdAt)}</span>
          </Link>
        ))}
      </div>
    </div>
  )
}
