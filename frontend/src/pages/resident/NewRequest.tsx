import { Home, Info, Loader2, MapPin } from 'lucide-react'
import { useState, type FormEvent, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { useCategories, useFacilities, useMyCurrentResidence, useSpaceLabel } from '@/api/catalog'
import { ApiError, errorMessage } from '@/api/client'
import { useCreateRequest } from '@/api/requests'
import { iconForCategory } from '@/components/CategoryIcon'
import { MobileHeader } from '@/components/MobileHeader'
import { ErrorAlert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/field'
import { EmptyState, LoadingBlock, Toggle } from '@/components/ui/misc'
import { cn } from '@/lib/cn'
import { seoulInstant, seoulToday } from '@/lib/format'

const DAYS = [{ label: '오늘', offset: 0 }, { label: '내일', offset: 1 }, { label: '모레', offset: 2 }]
const SLOTS = [
  { label: '오전 9시 ~ 12시', start: '09:00', end: '12:00' },
  { label: '오후 2시 ~ 5시', start: '14:00', end: '17:00' },
  { label: '저녁 6시 ~ 9시', start: '18:00', end: '21:00' },
]

function Step({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <section className="mb-7">
      <h2 className="mb-3 flex items-center gap-2 font-bold"><span className="text-sm text-brand-500">{String(n).padStart(2, '0')}</span>{title}</h2>
      {children}
    </section>
  )
}

function Chip({ active, onClick, children, className }: { active: boolean; onClick: () => void; children: ReactNode; className?: string }) {
  return (
    <button type="button" onClick={onClick}
      className={cn('rounded-2xl border px-3.5 py-3 text-sm font-medium transition',
        active ? 'border-brand-500 bg-brand-50 text-brand-600' : 'border-transparent bg-white text-ink-2', className)}>
      {children}
    </button>
  )
}

export function NewRequest() {
  const navigate = useNavigate()
  const residence = useMyCurrentResidence()
  const categories = useCategories()
  const spaceId = residence.data?.roomSpaceId
  const place = useSpaceLabel(spaceId)
  const facilities = useFacilities(spaceId)
  const create = useCreateRequest()

  const [categoryId, setCategoryId] = useState<number>()
  const [facilityId, setFacilityId] = useState<number | null>(null)
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [absentEntry, setAbsentEntry] = useState(false)
  const [contactFirst, setContactFirst] = useState(true)
  const [day, setDay] = useState(1)
  const [slot, setSlot] = useState<number | null>(null)

  if (residence.isLoading) return <LoadingBlock />
  if (!residence.data) {
    return (
      <div>
        <MobileHeader title="고장 신고" back="/resident" />
        <div className="rounded-3xl bg-white">
          <EmptyState icon={<Home className="size-6" />} title="등록된 거주 정보가 없어요"
            description="신고는 현재 거주 중인 방에서만 할 수 있어요. 관리실에 거주 등록을 요청해 주세요." />
        </div>
      </div>
    )
  }

  const activeCategories = (categories.data ?? []).filter((c) => c.active).sort((a, b) => a.sortOrder - b.sortOrder)
  const usableFacilities = (facilities.data ?? []).filter((f) => f.status !== 'RETIRED')
  const valid = !!categoryId && title.trim() && description.trim()

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (!valid || !spaceId) return
    const date = seoulToday(DAYS[day].offset)
    const s = slot === null ? null : SLOTS[slot]
    const created = await create.mutateAsync({
      spaceId,
      facilityId,
      categoryId: categoryId!,
      title: title.trim(),
      description: description.trim(),
      entryPolicy: absentEntry ? 'ABSENT_ENTRY_ALLOWED' : 'RESIDENT_PRESENT_REQUIRED',
      contactBeforeEntry: contactFirst,
      preferredVisitStart: s ? seoulInstant(date, s.start) : null,
      preferredVisitEnd: s ? seoulInstant(date, s.end) : null,
    })
    navigate(`/resident/requests/${created.id}`, { replace: true })
  }

  return (
    <form onSubmit={onSubmit}>
      <MobileHeader title="고장 신고" subtitle="문제를 자세히 알려 주시면 더 빨라요" back="/resident" />

      <Step n={1} title="어떤 문제인가요?">
        <div className="grid grid-cols-2 gap-2">
          {activeCategories.map((c) => {
            const Icon = iconForCategory(c.code)
            return (
              <Chip key={c.id} active={categoryId === c.id} onClick={() => setCategoryId(c.id)} className="flex items-center gap-2 text-left">
                <Icon className="size-4 shrink-0" />{c.name}
              </Chip>
            )
          })}
        </div>
      </Step>

      <Step n={2} title="어디가 고장났나요?">
        <div className="flex items-center gap-3 rounded-2xl bg-white px-4 py-3.5">
          <MapPin className="size-5 text-brand-500" />
          <span className="flex-1 font-semibold">{place || '내 방'}</span>
          <span className="text-xs text-ink-3">내 방으로 자동 입력됨</span>
        </div>
        {usableFacilities.length > 0 && (
          <>
            <p className="mb-2 mt-4 text-[13px] text-ink-3">고장 난 시설을 골라 주세요 (선택)</p>
            <div className="flex flex-wrap gap-2">
              {usableFacilities.map((f) => (
                <Chip key={f.id} active={facilityId === f.id} onClick={() => setFacilityId(facilityId === f.id ? null : f.id)} className="py-2">
                  {f.name}
                </Chip>
              ))}
            </div>
          </>
        )}
      </Step>

      <Step n={3} title="문제를 설명해 주세요">
        <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={150} placeholder="예) 세면대 물이 새요"
          className="mb-2 h-12 w-full rounded-2xl bg-white px-4 text-[15px] font-medium outline-none placeholder:font-normal placeholder:text-ink-3 focus:ring-2 focus:ring-brand-500/30" />
        <Textarea value={description} onChange={(e) => setDescription(e.target.value)} maxLength={2000}
          placeholder="언제부터, 어떻게 고장 났는지 알려 주세요" className="min-h-32 rounded-2xl border-0 px-4 py-3.5" />
      </Step>

      <Step n={4} title="방문 정보를 알려 주세요">
        <div className="divide-y divide-line/70 rounded-2xl bg-white">
          <label className="flex items-center gap-3 px-4 py-4">
            <div className="flex-1">
              <p className="text-sm font-semibold">부재 시 입실을 허용할까요?</p>
              <p className="text-xs text-ink-3">허용하지 않으면 계실 때만 방문해요</p>
            </div>
            <Toggle checked={absentEntry} onChange={setAbsentEntry} label="부재 시 입실 허용" />
          </label>
          <label className="flex items-center gap-3 px-4 py-4">
            <div className="flex-1">
              <p className="text-sm font-semibold">방문 전에 연락받을게요</p>
              <p className="text-xs text-ink-3">작업자가 입실 전에 먼저 연락해요</p>
            </div>
            <Toggle checked={contactFirst} onChange={setContactFirst} label="방문 전 연락" />
          </label>
        </div>
        <p className="mb-2 mt-5 text-sm font-semibold">방문 희망 시간</p>
        <div className="mb-2 flex gap-2">
          {DAYS.map((d, i) => (
            <Chip key={d.label} active={day === i} onClick={() => setDay(i)} className="flex-1 py-2">{d.label}</Chip>
          ))}
        </div>
        <div className="grid gap-2">
          {SLOTS.map((s, i) => (
            <Chip key={s.label} active={slot === i} onClick={() => setSlot(i)} className="text-left">{s.label}</Chip>
          ))}
          <Chip active={slot === null} onClick={() => setSlot(null)} className="text-left">상관없음</Chip>
        </div>
      </Step>

      <div className="mb-4 flex gap-2 rounded-2xl bg-slate-200/60 px-4 py-3 text-xs text-ink-2">
        <Info className="mt-px size-4 shrink-0" />
        긴급한 상황이면 관리실로 먼저 연락해 주세요. 접수 후 담당자가 배정되면 알림을 보내 드려요.
      </div>
      {create.error && (
        <div className="mb-3"><ErrorAlert traceId={create.error instanceof ApiError ? create.error.traceId : undefined}>
          {errorMessage(create.error)}
        </ErrorAlert></div>
      )}
      <Button type="submit" size="lg" className="w-full" disabled={!valid || create.isPending}>
        {create.isPending && <Loader2 className="size-4 animate-spin" />}신고 접수하기
      </Button>
    </form>
  )
}
