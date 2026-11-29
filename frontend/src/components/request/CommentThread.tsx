import { Lock, Send, Trash2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { errorMessage } from '@/api/client'
import { useAddComment, useComments, useDeleteComment, useHistory } from '@/api/requests'
import type { CommentVisibility, RequestDetail } from '@/api/types'
import { useAuth } from '@/auth/AuthContext'
import { ErrorAlert } from '@/components/ui/alert'
import { LoadingBlock } from '@/components/ui/misc'
import { cn } from '@/lib/cn'
import { fmtRelative } from '@/lib/format'

interface Props {
  request: RequestDetail
  canWrite: boolean
  allowStaffOnly: boolean
  authorName?: (id: number) => string | undefined
}

// Authors are shown by their relationship to the request: the API returns author ids only.
export function CommentThread({ request, canWrite, allowStaffOnly, authorName }: Props) {
  const { user } = useAuth()
  const { data, isLoading } = useComments(request.id)
  const add = useAddComment(request.id)
  const del = useDeleteComment(request.id)
  const history = useHistory(request.id)
  // Assignment history outlives the active assignment, so former workers are still recognised.
  const workerIds = new Set((history.data?.content ?? []).flatMap((h) => [h.workerId, h.previousWorkerId]).filter((x): x is number => x != null))
  const [content, setContent] = useState('')
  const [visibility, setVisibility] = useState<CommentVisibility>('PUBLIC')

  function label(authorId: number) {
    if (authorId === user?.id) return '나'
    const named = authorName?.(authorId)
    if (named) return named
    if (authorId === request.reporterId) return '거주자'
    if (authorId === request.assigneeId) return '담당 작업자'
    if (workerIds.has(authorId)) return '작업자'
    return '관리실'
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (!content.trim()) return
    await add.mutateAsync({ content: content.trim(), visibility: allowStaffOnly ? visibility : 'PUBLIC' })
    setContent('')
  }

  const comments = data?.content ?? []
  return (
    <div>
      {isLoading ? <LoadingBlock /> : comments.length === 0 ? (
        <p className="py-3 text-sm text-ink-3">아직 댓글이 없어요.</p>
      ) : (
        <ul className="space-y-3">
          {comments.map((c) => {
            const mine = c.authorId === user?.id
            return (
              <li key={c.id} className={cn('flex flex-col', mine ? 'items-end' : 'items-start')}>
                <span className="mb-1 flex items-center gap-1 text-xs text-ink-3">
                  {label(c.authorId)}
                  {c.visibility === 'STAFF_ONLY' && <span className="inline-flex items-center gap-0.5 rounded bg-amber-50 px-1 text-amber-700"><Lock className="size-3" />내부</span>}
                </span>
                <div className="group flex max-w-[85%] items-end gap-1.5">
                  {mine && (
                    <button onClick={() => del.mutate(c.id)} aria-label="댓글 삭제"
                      className="mb-1 hidden rounded p-1 text-ink-3 hover:text-red-500 group-hover:block">
                      <Trash2 className="size-3.5" />
                    </button>
                  )}
                  <p className={cn('whitespace-pre-wrap rounded-2xl px-3.5 py-2.5 text-sm',
                    mine ? 'rounded-br-md bg-brand-500 text-white'
                      : c.visibility === 'STAFF_ONLY' ? 'rounded-bl-md bg-amber-50 text-ink' : 'rounded-bl-md bg-slate-100 text-ink')}>
                    {c.content}
                  </p>
                </div>
                <time className="mt-1 text-[11px] text-ink-3">{fmtRelative(c.createdAt)}</time>
              </li>
            )
          })}
        </ul>
      )}
      {canWrite && (
        <form onSubmit={onSubmit} className="mt-4">
          {allowStaffOnly && (
            <div className="mb-2 flex gap-1.5 text-xs">
              {(['PUBLIC', 'STAFF_ONLY'] as const).map((v) => (
                <button key={v} type="button" onClick={() => setVisibility(v)}
                  className={cn('rounded-full px-2.5 py-1 font-medium',
                    visibility === v ? (v === 'PUBLIC' ? 'bg-brand-50 text-brand-600' : 'bg-amber-50 text-amber-700') : 'text-ink-3 hover:bg-slate-100')}>
                  {v === 'PUBLIC' ? '거주자에게 공개' : '내부 메모'}
                </button>
              ))}
            </div>
          )}
          <div className="flex items-end gap-2 rounded-2xl border border-line bg-white p-1.5 pl-3.5 focus-within:border-brand-500">
            <textarea value={content} onChange={(e) => setContent(e.target.value)} rows={1} maxLength={2000}
              placeholder="댓글을 남겨 주세요" className="max-h-32 min-h-9 flex-1 resize-none bg-transparent py-2 text-sm outline-none placeholder:text-ink-3" />
            <button type="submit" disabled={!content.trim() || add.isPending} aria-label="댓글 보내기"
              className="grid size-9 shrink-0 place-items-center rounded-xl bg-brand-500 text-white disabled:opacity-30">
              <Send className="size-4" />
            </button>
          </div>
          {add.error && <div className="mt-2"><ErrorAlert>{errorMessage(add.error)}</ErrorAlert></div>}
        </form>
      )}
    </div>
  )
}
