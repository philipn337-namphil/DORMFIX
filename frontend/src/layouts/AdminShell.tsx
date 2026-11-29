import { Bell, Building2, ChevronRight, Inbox, LayoutGrid, LogOut, ShieldCheck } from 'lucide-react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { useDashboard } from '@/api/admin'
import { useUnreadCount } from '@/api/notifications'
import { useAuth } from '@/auth/AuthContext'
import { Logo } from '@/components/Logo'
import { NotificationBell } from '@/components/NotificationBell'
import { cn } from '@/lib/cn'

const TITLES: Record<string, string> = { '/admin': '대시보드', '/admin/requests': '신고 큐', '/admin/notifications': '알림' }

export function AdminShell() {
  const { user, logout } = useAuth()
  const { pathname } = useLocation()
  const { data: dash } = useDashboard()
  const { data: unread } = useUnreadCount()
  const isSuper = user?.roles.includes('SUPER_ADMIN')
  const nav = [
    { to: '/admin', label: '대시보드', icon: LayoutGrid, end: true, count: undefined },
    { to: '/admin/requests', label: '신고 큐', icon: Inbox, count: dash?.statusCounts.REPORTED },
    { to: '/admin/notifications', label: '알림', icon: Bell, count: unread?.count },
  ]
  return (
    <div className="flex min-h-full bg-white">
      <aside className="sticky top-0 hidden h-screen w-[248px] shrink-0 flex-col border-r border-line bg-[#fafbfc] px-4 py-5 lg:flex">
        <Logo className="px-2" />
        <div className="mt-6 flex items-center gap-3 rounded-xl border border-line bg-white px-3 py-3">
          <span className="grid size-9 place-items-center rounded-lg border border-line text-ink-2"><Building2 className="size-4" /></span>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold">{isSuper ? '전체 기숙사' : '생활관 시설관리'}</p>
            <p className="text-xs text-ink-3">{isSuper ? '총괄 관리자' : `관리 기숙사 ${dash?.dormitoryIds.length ?? '-'}곳`}</p>
          </div>
        </div>
        <p className="mb-2 mt-7 px-2 text-xs font-medium text-ink-3">워크스페이스</p>
        <nav className="flex flex-col gap-0.5">
          {nav.map(({ to, label, icon: Icon, end, count }) => (
            <NavLink key={to} to={to} end={end}
              className={({ isActive }) => cn('flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors',
                isActive ? 'bg-brand-50 text-brand-600' : 'text-ink-2 hover:bg-slate-100')}>
              {({ isActive }) => (<>
                <Icon className="size-[18px]" />
                <span className="flex-1">{label}</span>
                {!!count && <span className={cn('rounded-md px-1.5 text-xs', isActive ? 'bg-white text-brand-600' : 'text-ink-3')}>{count}</span>}
              </>)}
            </NavLink>
          ))}
        </nav>
        <div className="mt-auto flex items-center gap-3 border-t border-line px-2 pt-4">
          <span className="grid size-9 place-items-center rounded-full bg-slate-100 text-sm font-semibold text-ink-2">{user?.name.slice(0, 1)}</span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold">{user?.name}</p>
            <p className="flex items-center gap-1 truncate text-xs text-ink-3"><ShieldCheck className="size-3" />{isSuper ? 'SUPER_ADMIN' : 'ADMIN'}</p>
          </div>
          <button onClick={logout} aria-label="로그아웃" className="rounded-lg p-2 text-ink-3 hover:bg-slate-100 hover:text-ink"><LogOut className="size-4" /></button>
        </div>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-line bg-white/90 px-8 backdrop-blur">
          <div className="flex items-center gap-1.5 text-[13px] text-ink-3">
            <span>워크스페이스</span><ChevronRight className="size-3.5" /><span className="font-medium text-ink">{TITLES[pathname] ?? '관리자'}</span>
          </div>
          <div className="flex items-center gap-2">
            <NotificationBell to="/admin/notifications" variant="plain" />
            <span className="rounded-md border border-line px-2 py-1 text-[11px] font-medium text-ink-3">{isSuper ? 'SUPER ADMIN' : 'ADMIN'}</span>
          </div>
        </header>
        <main className="flex-1 px-8 py-8"><Outlet /></main>
      </div>
    </div>
  )
}
