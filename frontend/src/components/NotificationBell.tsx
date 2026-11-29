import { Bell } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useUnreadCount } from '@/api/notifications'
import { cn } from '@/lib/cn'

export function NotificationBell({ to, variant = 'round' }: { to: string; variant?: 'round' | 'plain' }) {
  const { data } = useUnreadCount()
  const count = data?.count ?? 0
  return (
    <Link to={to} aria-label={`알림 ${count}개`}
      className={cn('relative grid place-items-center text-ink-2',
        variant === 'round' ? 'size-11 rounded-full bg-white shadow-sm' : 'size-9 rounded-lg hover:bg-slate-100')}>
      <Bell className="size-5" />
      {count > 0 && <span className={cn('absolute size-2 rounded-full bg-brand-500 ring-2 ring-white', variant === 'round' ? 'right-2.5 top-2.5' : 'right-2 top-1.5')} />}
    </Link>
  )
}
