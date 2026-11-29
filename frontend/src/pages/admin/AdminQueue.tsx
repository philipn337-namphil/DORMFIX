import { ChevronLeft, ChevronRight, Inbox } from 'lucide-react'
import { useSearchParams } from 'react-router-dom'
import { useWorkers } from '@/api/admin'
import { useCategories, useSpaceLabel } from '@/api/catalog'
import { useRequestList } from '@/api/requests'
import type { Priority, RequestStatus, RequestSummary } from '@/api/types'
import { PriorityTag, StatusBadge } from '@/components/StatusBadge'
import { Select } from '@/components/ui/field'
import { EmptyState, LoadingBlock } from '@/components/ui/misc'
import { cn } from '@/lib/cn'
import { PRIORITY_LABEL, PRIORITY_ORDER, STATUS_LABEL, STATUS_ORDER, fmtShort } from '@/lib/format'
import { AdminRequestPanel } from './AdminRequestPanel'

const PAGE_SIZE = 20

function Row({ r, onOpen, active, workerName, categoryName }: {
  r: RequestSummary; onOpen: () => void; active: boolean; workerName?: string; categoryName?: string
}) {
  const place = useSpaceLabel(r.spaceId)
  return (
    <tr onClick={onOpen} className={cn('cursor-pointer border-b border-line text-sm last:border-0 hover:bg-slate-50', active && 'bg-brand-50/50')}>
      <td className="whitespace-nowrap py-3.5 pl-6 pr-3 font-mono text-xs text-ink-3">{r.requestNumber}</td>
      <td className="max-w-0 px-3 py-3.5"><p className="truncate font-medium">{r.title}</p></td>
      <td className="whitespace-nowrap px-3 py-3.5 text-ink-2">{place}</td>
      <td className="whitespace-nowrap px-3 py-3.5 text-ink-2">{categoryName}</td>
      <td className="whitespace-nowrap px-3 py-3.5"><PriorityTag priority={r.priority} /></td>
      <td className="whitespace-nowrap px-3 py-3.5">
        {r.assigneeId ? (
          <span className="flex items-center gap-1.5">
            <span className="grid size-6 place-items-center rounded-full bg-slate-100 text-[11px] font-semibold text-ink-2">{workerName?.slice(0, 1) ?? '?'}</span>
            {workerName ?? `#${r.assigneeId}`}
          </span>
        ) : <span className="text-ink-3">미배정</span>}
      </td>
      <td className="whitespace-nowrap px-3 py-3.5"><StatusBadge status={r.status} /></td>
      <td className="whitespace-nowrap py-3.5 pl-3 pr-6 text-ink-2">{fmtShort(r.createdAt)}</td>
    </tr>
  )
}

export function AdminQueue() {
  const [params, setParams] = useSearchParams()
  const status = params.get('status') as RequestStatus | null
  const priority = params.get('priority') as Priority | null
  const categoryId = params.get('categoryId')
  const page = Number(params.get('page') ?? 0)
  const openId = params.get('open')
  const tab = status === 'REPORTED' ? 'unassigned' : 'all'

  const { data, isLoading, isFetching } = useRequestList({
    status: status ? [status] : undefined,
    priority: priority ?? undefined,
    categoryId: categoryId ? Number(categoryId) : undefined,
    page,
    size: PAGE_SIZE,
  })
  const unassigned = useRequestList({ status: ['REPORTED'], size: 1 })
  const workers = useWorkers()
  const categories = useCategories()

  function update(patch: Record<string, string | null>) {
    const next = new URLSearchParams(params)
    for (const [k, v] of Object.entries(patch)) { if (v === null || v === '') next.delete(k); else next.set(k, v) }
    if (!('page' in patch) && !('open' in patch)) next.delete('page')
    setParams(next, { replace: 'open' in patch })
  }

  const rows = data?.content ?? []
  return (
    <div className="mx-auto max-w-7xl">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[28px] font-bold tracking-tight">신고 큐</h1>
          <p className="mt-1 text-sm text-ink-3">접수된 신고를 확인하고 적합한 작업자에게 배정하세요.</p>
        </div>
        <span className="rounded-lg border border-line px-3 py-2 text-[13px] text-ink-3">검색 결과 <b className="text-ink">{data?.totalElements ?? 0}</b>건</span>
      </div>

      <div className="mt-6 rounded-xl border border-line">
        <div className="flex items-center justify-between border-b border-line px-6">
          <div className="flex gap-6 text-sm">
            {([['all', '전체 신고', null], ['unassigned', '미배정', unassigned.data?.totalElements]] as const).map(([key, label, count]) => (
              <button key={key} onClick={() => update({ status: key === 'unassigned' ? 'REPORTED' : null })}
                className={cn('-mb-px flex items-center gap-1.5 border-b-2 py-4 font-medium', tab === key ? 'border-brand-500 text-ink' : 'border-transparent text-ink-3')}>
                {label}{count != null && <span className={cn('rounded px-1.5 text-xs', tab === key ? 'bg-brand-50 text-brand-600' : 'bg-slate-100')}>{count}</span>}
              </button>
            ))}
          </div>
          <span className="hidden text-xs text-ink-3 md:block">행을 클릭해 상세 내용을 확인하세요</span>
        </div>

        <div className="flex flex-wrap items-center gap-2 border-b border-line px-6 py-3.5">
          <Select value={status ?? ''} onChange={(e) => update({ status: e.target.value })} className="w-36">
            <option value="">모든 상태</option>
            {STATUS_ORDER.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
          </Select>
          <Select value={priority ?? ''} onChange={(e) => update({ priority: e.target.value })} className="w-36">
            <option value="">모든 우선순위</option>
            {PRIORITY_ORDER.map((p) => <option key={p} value={p}>{PRIORITY_LABEL[p]}</option>)}
          </Select>
          <Select value={categoryId ?? ''} onChange={(e) => update({ categoryId: e.target.value })} className="w-40">
            <option value="">모든 카테고리</option>
            {(categories.data ?? []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
          {(status || priority || categoryId) && (
            <button onClick={() => update({ status: null, priority: null, categoryId: null })} className="px-2 text-[13px] text-ink-3 hover:text-ink">필터 초기화</button>
          )}
          {isFetching && !isLoading && <span className="ml-auto text-xs text-ink-3">불러오는 중…</span>}
        </div>

        {isLoading ? <LoadingBlock /> : rows.length === 0 ? (
          <EmptyState icon={<Inbox className="size-6" />} title="조건에 맞는 신고가 없어요" description="필터를 바꿔 보세요." />
        ) : (
          <table className="w-full table-fixed">
            <colgroup><col className="w-28" /><col /><col className="w-44" /><col className="w-28" /><col className="w-28" /><col className="w-32" /><col className="w-28" /><col className="w-24" /></colgroup>
            <thead>
              <tr className="border-b border-line text-left text-xs font-medium text-ink-3">
                <th className="py-3 pl-6 pr-3 font-medium">번호</th><th className="px-3 font-medium">제목</th><th className="px-3 font-medium">위치</th>
                <th className="px-3 font-medium">카테고리</th><th className="px-3 font-medium">우선순위</th><th className="px-3 font-medium">담당자</th>
                <th className="px-3 font-medium">상태</th><th className="py-3 pl-3 pr-6 font-medium">생성일 ↓</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <Row key={r.id} r={r} active={String(r.id) === openId} onOpen={() => update({ open: String(r.id) })}
                  workerName={r.assigneeId ? workers.byId.get(r.assigneeId)?.name : undefined}
                  categoryName={categories.byId.get(r.categoryId)?.name} />
              ))}
            </tbody>
          </table>
        )}

        {data && data.totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-line px-6 py-3 text-[13px] text-ink-3">
            <span>{page + 1} / {data.totalPages} 페이지</span>
            <div className="flex gap-1">
              <button disabled={page === 0} onClick={() => update({ page: String(page - 1) })} className="rounded-lg border border-line p-1.5 disabled:opacity-40"><ChevronLeft className="size-4" /></button>
              <button disabled={page + 1 >= data.totalPages} onClick={() => update({ page: String(page + 1) })} className="rounded-lg border border-line p-1.5 disabled:opacity-40"><ChevronRight className="size-4" /></button>
            </div>
          </div>
        )}
      </div>

      {openId && <AdminRequestPanel requestId={Number(openId)} onClose={() => update({ open: null })} />}
    </div>
  )
}
