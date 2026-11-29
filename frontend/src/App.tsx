import { Bell, ClipboardList, History, Home, ListTodo, PlusCircle } from 'lucide-react'
import type { ReactNode } from 'react'
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import type { Role } from '@/api/types'
import { homePathFor, useAuth } from '@/auth/AuthContext'
import { AdminShell } from '@/layouts/AdminShell'
import { MobileShell, type TabItem } from '@/layouts/MobileShell'
import { AdminDashboard } from '@/pages/admin/AdminDashboard'
import { AdminQueue } from '@/pages/admin/AdminQueue'
import { LoginPage } from '@/pages/LoginPage'
import { NotificationsPage } from '@/pages/NotificationsPage'
import { NewRequest } from '@/pages/resident/NewRequest'
import { RequestDetailPage } from '@/pages/resident/RequestDetailPage'
import { RequestList } from '@/pages/resident/RequestList'
import { ResidentHome } from '@/pages/resident/ResidentHome'
import { WorkerHistory } from '@/pages/worker/WorkerHistory'
import { WorkerHome } from '@/pages/worker/WorkerHome'
import { WorkerTaskDetail } from '@/pages/worker/WorkerTaskDetail'

const RESIDENT_TABS: TabItem[] = [
  { to: '/resident', label: '홈', icon: Home, end: true },
  { to: '/resident/new', label: '신고하기', icon: PlusCircle },
  { to: '/resident/requests', label: '신고 내역', icon: ClipboardList },
  { to: '/resident/notifications', label: '알림', icon: Bell },
]
const WORKER_TABS: TabItem[] = [
  { to: '/worker', label: '배정 작업', icon: ListTodo, end: true },
  { to: '/worker/history', label: '지난 작업', icon: History },
  { to: '/worker/notifications', label: '알림', icon: Bell },
]

function RequireRole({ roles, children }: { roles: Role[]; children: ReactNode }) {
  const { user, ready, hasRole } = useAuth()
  const location = useLocation()
  if (!ready) return <FullScreenLoading />
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />
  if (!hasRole(...roles)) return <Navigate to={homePathFor(user)} replace />
  return <>{children}</>
}

function HomeRedirect() {
  const { user, ready } = useAuth()
  if (!ready) return <FullScreenLoading />
  return <Navigate to={user ? homePathFor(user) : '/login'} replace />
}

function FullScreenLoading() {
  return <div className="grid min-h-full place-items-center text-sm text-ink-3">불러오는 중…</div>
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/resident" element={<RequireRole roles={['RESIDENT']}><MobileShell tabs={RESIDENT_TABS} /></RequireRole>}>
          <Route index element={<ResidentHome />} />
          <Route path="new" element={<NewRequest />} />
          <Route path="requests" element={<RequestList />} />
          <Route path="requests/:id" element={<RequestDetailPage />} />
          <Route path="notifications" element={<NotificationsPage variant="mobile" requestPath={(id) => `/resident/requests/${id}`} />} />
        </Route>
        <Route path="/worker" element={<RequireRole roles={['WORKER']}><MobileShell tabs={WORKER_TABS} /></RequireRole>}>
          <Route index element={<WorkerHome />} />
          <Route path="tasks/:id" element={<WorkerTaskDetail />} />
          <Route path="history" element={<WorkerHistory />} />
          <Route path="notifications" element={<NotificationsPage variant="mobile" requestPath={(id) => `/worker/tasks/${id}`} />} />
        </Route>
        <Route path="/admin" element={<RequireRole roles={['ADMIN', 'SUPER_ADMIN']}><AdminShell /></RequireRole>}>
          <Route index element={<AdminDashboard />} />
          <Route path="requests" element={<AdminQueue />} />
          <Route path="notifications" element={<NotificationsPage variant="admin" requestPath={(id) => `/admin/requests?open=${id}`} />} />
        </Route>
        <Route path="*" element={<HomeRedirect />} />
      </Routes>
    </BrowserRouter>
  )
}
