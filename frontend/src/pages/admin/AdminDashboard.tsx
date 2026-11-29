import { ArrowRight, CalendarDays, ChevronRight, Info, TrendingDown, TrendingUp, Zap } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useDashboard } from '@/api/admin'
import { errorMessage } from '@/api/client'
import type { Priority, RequestStatus } from '@/api/types'
import { PriorityTag } from '@/components/StatusBadge'
import { ErrorAlert } from '@/components/ui/alert'
import { LoadingBlock } from '@/components/ui/misc'
import { cn } from '@/lib/cn'
import { PRIORITY_ORDER, STATUS_LABEL, STATUS_ORDER, fmtDateTime, seoulToday } from '@/lib/format'

const STATUS_DOT: Record<RequestStatus, string> = {
  REPORTED: 'bg-slate-400', ASSIGNED: 'bg-brand-400', IN_PROGRESS: 'bg-brand-500', ON_HOLD: 'bg-amber-400',
  RESOLVED: 'bg-emerald-500', CLOSED: 'bg-slate-300', REJECTED: 'bg-red-400', DUPLICATE: 'bg-slate-300',
}
const PRIORITY_BAR: Record<Priority, string> = { EMERGENCY: 'bg-red-500', HIGH: 'bg-amber-400', NORMAL: 'bg-brand-500', LOW: 'bg-slate-300' }

export function AdminDashboard() {
  const { data, isLoading, error } = useDashboard()
  if (isLoading) return <LoadingBlock />
  if (!data) return <ErrorAlert>{errorMessage(error)}</ErrorAlert>

  const total = STATUS_ORDER.reduce((s, k) => s + (data.statusCounts[k] ?? 0), 0)
  const activeTotal = PRIORITY_ORDER.reduce((s, k) => s + (data.activePriorityCounts[k] ?? 0), 0)
  const emergency = data.activePriorityCounts.EMERGENCY ?? 0
  const from = seoulToday(-6).replaceAll('-', '.')
  const to = seoulToday().replaceAll('-', '.')

  return (
    <div className="mx-auto max-w-6xl">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[28px] font-bold tracking-tight">대시보드</h1>
          <p className="mt-1 text-sm text-ink-3">기숙사의 모든 수리 현황을 한눈에 확인하세요.</p>
        </div>
        <div className="flex items-center gap-2">
          <span className="flex h-10 items-center gap-2 rounded-lg border border-line px-3 text-[13px] text-ink-2"><CalendarDays className="size-4 text-ink-3" />{from} – {to}</span>
          <Link to="/admin/requests" className="flex h-10 items-center gap-1.5 rounded-lg bg-brand-500 px-4 text-sm font-semibold text-white hover:bg-brand-600">신고 큐 보기<ArrowRight className="size-4" /></Link>
        </div>
      </div>

      {emergency > 0 && (
        <Link to="/admin/requests?priority=EMERGENCY" className="mt-6 flex items-center gap-3 rounded-xl border border-brand-100 bg-brand-50/70 px-4 py-3 text-sm">
          <Info className="size-4 text-brand-500" />
          <p className="flex-1"><span className="font-semibold text-brand-600">긴급 신고 {emergency}건</span><span className="text-ink-2">이 아직 처리 중입니다. 우선 확인해 주세요.</span></p>
          <span className="flex items-center gap-1 text-[13px] font-medium text-brand-600">신고 확인<ArrowRight className="size-3.5" /></span>
        </Link>
      )}

      <div className="mb-3 mt-8 flex items-baseline justify-between">
        <h2 className="font-semibold">전체 신고 현황</h2>
        <span className="text-[13px] text-ink-3">전체 <b className="text-ink">{total}</b>건</span>
      </div>
      <div className="grid grid-cols-2 overflow-hidden rounded-xl border border-line md:grid-cols-4 xl:grid-cols-8">
        {STATUS_ORDER.map((s) => (
          <Link key={s} to={`/admin/requests?status=${s}`}
            className="group flex flex-col gap-3 border-b border-r border-line px-4 py-4 last:border-r-0 hover:bg-slate-50 xl:border-b-0">
            <span className="flex items-center gap-1.5 text-[13px] text-ink-2"><span className={cn('size-2 rounded-full', STATUS_DOT[s])} />{STATUS_LABEL[s]}</span>
            <span className="flex items-end justify-between">
              <span className="text-[26px] font-bold leading-none">{data.statusCounts[s] ?? 0}<span className="ml-0.5 text-xs font-normal text-ink-3">건</span></span>
              <ChevronRight className="size-4 text-ink-3 opacity-0 transition group-hover:opacity-100" />
            </span>
          </Link>
        ))}
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <section className="rounded-xl border border-line p-6">
          <h2 className="font-semibold">최근 7일 처리 현황</h2>
          <p className="text-xs text-ink-3">{from} – {to} · 7×24시간 기준</p>
          <div className="mt-6 grid grid-cols-3 divide-x divide-line">
            <div className="pr-4">
              <p className="flex items-center gap-1 text-[13px] text-ink-3"><TrendingUp className="size-4 text-brand-500" />신규 접수</p>
              <p className="mt-2 text-4xl font-bold text-brand-500">{data.createdLast7Days}<span className="ml-1 text-sm font-normal text-ink-3">건</span></p>
            </div>
            <div className="px-4">
              <p className="flex items-center gap-1 text-[13px] text-ink-3"><TrendingDown className="size-4 text-emerald-500" />처리 종료</p>
              <p className="mt-2 text-4xl font-bold">{data.closedLast7Days}<span className="ml-1 text-sm font-normal text-ink-3">건</span></p>
            </div>
            <div className="pl-4">
              <p className="text-[13px] text-ink-3">현재 처리 중</p>
              <p className="mt-2 text-4xl font-bold">{activeTotal}<span className="ml-1 text-sm font-normal text-ink-3">건</span></p>
            </div>
          </div>
          <div className="mt-8">
            <div className="flex h-2.5 overflow-hidden rounded-full bg-slate-100">
              {(['REPORTED', 'ASSIGNED', 'IN_PROGRESS', 'ON_HOLD', 'RESOLVED'] as RequestStatus[]).map((s) => (
                <div key={s} className={STATUS_DOT[s]} style={{ width: `${activeTotal ? ((data.statusCounts[s] ?? 0) / activeTotal) * 100 : 0}%` }} />
              ))}
            </div>
            <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-3">
              {(['REPORTED', 'ASSIGNED', 'IN_PROGRESS', 'ON_HOLD', 'RESOLVED'] as RequestStatus[]).map((s) => (
                <span key={s} className="flex items-center gap-1.5"><span className={cn('size-2 rounded-full', STATUS_DOT[s])} />{STATUS_LABEL[s]} {data.statusCounts[s] ?? 0}</span>
              ))}
            </div>
          </div>
          <p className="mt-6 text-[11px] text-ink-3">집계 시각 {fmtDateTime(data.generatedAt)}</p>
        </section>

        <section className="rounded-xl border border-line p-6">
          <div className="flex items-baseline justify-between">
            <h2 className="font-semibold">우선순위별 신고</h2>
            <span className="text-xs text-ink-3">처리 중 {activeTotal}건</span>
          </div>
          <div className="mt-5 space-y-5">
            {PRIORITY_ORDER.map((p) => {
              const n = data.activePriorityCounts[p] ?? 0
              const pct = activeTotal ? Math.round((n / activeTotal) * 100) : 0
              return (
                <Link key={p} to={`/admin/requests?priority=${p}`} className="block">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="flex items-center gap-2">{p === 'EMERGENCY' ? <Zap className="size-4 text-red-500" /> : null}<PriorityTag priority={p} /></span>
                    <span className="text-sm"><b>{n}</b><span className="text-ink-3">건</span><span className="ml-2 inline-block w-9 text-right text-xs text-ink-3">{pct}%</span></span>
                  </div>
                  <div className="h-1.5 rounded-full bg-slate-100"><div className={cn('h-1.5 rounded-full', PRIORITY_BAR[p])} style={{ width: `${Math.max(pct, n ? 3 : 0)}%` }} /></div>
                </Link>
              )
            })}
          </div>
        </section>
      </div>
    </div>
  )
}
