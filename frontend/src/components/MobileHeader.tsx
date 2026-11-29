import { ChevronLeft } from 'lucide-react'
import type { ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'

export function MobileHeader({ title, subtitle, back, right }: {
  title: string; subtitle?: string; back?: boolean | string; right?: ReactNode
}) {
  const navigate = useNavigate()
  return (
    <header className="mb-5 flex items-start justify-between gap-3">
      <div className="flex items-start gap-2">
        {back && (
          <button onClick={() => (typeof back === 'string' ? navigate(back) : navigate(-1))} aria-label="뒤로"
            className="-ml-1 mt-0.5 grid size-9 place-items-center rounded-full bg-white text-ink shadow-sm">
            <ChevronLeft className="size-5" />
          </button>
        )}
        <div>
          <p className="text-[11px] font-bold tracking-[0.18em] text-brand-500">DORMFIX</p>
          <h1 className="text-[22px] font-bold leading-tight tracking-tight">{title}</h1>
          {subtitle && <p className="mt-0.5 text-[13px] text-ink-3">{subtitle}</p>}
        </div>
      </div>
      {right}
    </header>
  )
}

export function SectionCard({ title, right, children, className = '' }: {
  title?: string; right?: ReactNode; children: ReactNode; className?: string
}) {
  return (
    <section className={`rounded-3xl bg-white p-5 ${className}`}>
      {title && (
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-bold">{title}</h2>
          {right}
        </div>
      )}
      {children}
    </section>
  )
}
