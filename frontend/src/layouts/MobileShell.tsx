import type { LucideIcon } from 'lucide-react'
import { NavLink, Outlet } from 'react-router-dom'
import { cn } from '@/lib/cn'

export interface TabItem { to: string; label: string; icon: LucideIcon; end?: boolean }

// Mobile-first shell for RESIDENT and WORKER: a phone-width column with bottom tabs.
// Each page renders its own header (greeting or back button).
export function MobileShell({ tabs }: { tabs: TabItem[] }) {
  return (
    <div className="min-h-full bg-slate-200/60">
      <div className="mx-auto flex min-h-screen max-w-md flex-col bg-canvas sm:shadow-[0_0_40px_rgba(0,0,0,0.06)]">
        <main className="flex-1 px-5 pb-28 pt-6">
          <Outlet />
        </main>
        <nav className="fixed inset-x-0 bottom-0 z-20 mx-auto max-w-md border-t border-line/70 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur">
          <div className="flex">
            {tabs.map(({ to, label, icon: Icon, end }) => (
              <NavLink key={to} to={to} end={end}
                className={({ isActive }) => cn('flex flex-1 flex-col items-center gap-1 pb-2.5 pt-3 text-[11px] font-medium',
                  isActive ? 'text-ink' : 'text-ink-3')}>
                {({ isActive }) => (<><Icon className={cn('size-6', isActive && 'text-brand-500')} strokeWidth={isActive ? 2.2 : 1.8} />{label}</>)}
              </NavLink>
            ))}
          </div>
        </nav>
      </div>
    </div>
  )
}
