import { BellOff, CalendarClock, CheckCheck, ClipboardList, ExternalLink, MessageCircle, UserCheck, Wrench } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useMarkAllRead, useMarkRead, useNotifications } from '@/api/notifications'
import type { Notification } from '@/api/types'
import { MobileHeader } from '@/components/MobileHeader'
import { EmptyState, LoadingBlock } from '@/components/ui/misc'
import { cn } from '@/lib/cn'
import { fmtDateTime, fmtRelative } from '@/lib/format'

function iconFor(type: string) {
  if (type.includes('ASSIGN')) return UserCheck
  if (type.startsWith('VISIT')) return CalendarClock
  if (type.startsWith('COMMENT')) return MessageCircle
  if (type === 'REQUEST_SUBMITTED') return ClipboardList
  return Wrench
}

// Server notifications carry fixed Korean templates with only the request number substituted.
export function NotificationsPage({ variant, requestPath }: { variant: 'mobile' | 'admin'; requestPath: (id: number) => string }) {
  const [unreadOnly, setUnreadOnly] = useState(false)
  const { data, isLoading } = useNotifications(unreadOnly, 50)
  const unreadCount = useNotifications(true, 1).data?.totalElements ?? 0
  const allCount = useNotifications(false, 1).data?.totalElements ?? 0
  const markRead = useMarkRead()
  const markAll = useMarkAllRead()
  const navigate = useNavigate()
  const list = data?.content ?? []

  function open(n: Notification) {
    if (!n.read) markRead.mutate(n.id)
    if (n.requestId) navigate(requestPath(n.requestId))
  }

  const tabs = (
    <div className={cn('flex items-center justify-between', variant === 'admin' ? 'border-b border-line px-6' : 'mb-4')}>
      <div className={cn('flex text-sm', variant === 'admin' ? 'gap-6' : 'w-full rounded-2xl bg-slate-200/70 p-1')}>
        {([[false, '전체 알림', allCount], [true, '읽지 않음', unreadCount]] as const).map(([u, label, n]) => (
          <button key={label} onClick={() => setUnreadOnly(u)}
            className={cn('flex items-center justify-center gap-1.5 font-semibold transition',
              variant === 'admin'
                ? cn('-mb-px border-b-2 py-4', unreadOnly === u ? 'border-brand-500 text-ink' : 'border-transparent text-ink-3')
                : cn('flex-1 rounded-xl py-2.5', unreadOnly === u ? 'bg-white text-ink shadow-sm' : 'text-ink-3'))}>
            {label}<span className={cn('rounded px-1.5 text-xs', unreadOnly === u ? 'bg-brand-50 text-brand-600' : 'bg-slate-100 text-ink-3')}>{n}</span>
          </button>
        ))}
      </div>
      {variant === 'admin' && (
        <button onClick={() => markAll.mutate()} disabled={!unreadCount} className="flex items-center gap-1.5 text-[13px] text-ink-2 disabled:opacity-40">
          <CheckCheck className="size-4" />모두 읽음
        </button>
      )}
    </div>
  )

  const items = isLoading ? <LoadingBlock /> : list.length === 0 ? (
    <EmptyState icon={<BellOff className="size-6" />} title={unreadOnly ? '읽지 않은 알림이 없어요' : '아직 알림이 없어요'} description="신고 진행 상황이 바뀌면 여기에 알려 드려요." />
  ) : (
    <ul className={cn(variant === 'admin' ? 'divide-y divide-line' : 'divide-y divide-line/70')}>
      {list.map((n) => {
        const Icon = iconFor(n.type)
        return (
          <li key={n.id}>
            <button onClick={() => open(n)} className={cn('flex w-full items-start gap-4 text-left hover:bg-slate-50', variant === 'admin' ? 'px-6 py-5' : 'px-4 py-4')}>
              <span className={cn('grid size-10 shrink-0 place-items-center rounded-xl', n.read ? 'bg-slate-100 text-ink-3' : 'bg-brand-50 text-brand-500')}><Icon className="size-[18px]" /></span>
              <div className="min-w-0 flex-1">
                <p className={cn('flex items-center gap-1.5 text-sm', n.read ? 'font-medium text-ink-2' : 'font-bold')}>
                  {n.title}{!n.read && <span className="size-1.5 rounded-full bg-brand-500" />}
                </p>
                <p className="mt-0.5 text-[13px] text-ink-3">{n.message}</p>
                <p className="mt-1.5 text-xs text-ink-3">{variant === 'admin' ? fmtDateTime(n.createdAt) : fmtRelative(n.createdAt)}</p>
              </div>
              {variant === 'admin' && (
                <span className="flex shrink-0 items-center gap-3 text-xs text-ink-3">
                  {n.read ? '읽음' : <span className="font-medium text-brand-600">새 알림</span>}<ExternalLink className="size-4" />
                </span>
              )}
            </button>
          </li>
        )
      })}
    </ul>
  )

  if (variant === 'admin') {
    return (
      <div className="mx-auto max-w-5xl">
        <h1 className="text-[28px] font-bold tracking-tight">알림</h1>
        <p className="mt-1 text-sm text-ink-3">신고 접수부터 처리 완료까지, 새로운 소식을 확인하세요.</p>
        <div className="mt-6 rounded-xl border border-line">{tabs}{items}</div>
      </div>
    )
  }
  return (
    <div>
      <MobileHeader title="알림" subtitle="신고 진행 소식을 모아 봤어요"
        right={<button onClick={() => markAll.mutate()} disabled={!unreadCount} className="mt-2 text-sm font-semibold text-brand-500 disabled:opacity-40">모두 읽음</button>} />
      {tabs}
      <div className="overflow-hidden rounded-3xl bg-white">{items}</div>
    </div>
  )
}
