import { Loader2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { ApiError, errorMessage } from '@/api/client'
import { homePathFor, useAuth } from '@/auth/AuthContext'
import { LogoMark } from '@/components/Logo'
import { ErrorAlert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Input, Label } from '@/components/ui/input'

// Local seed accounts (frontend/dev/seed.sh). Shown only in the dev build.
const DEV_ACCOUNTS = [
  { label: '거주자', email: 'resident@dormfix.local' },
  { label: '작업자', email: 'worker@dormfix.local' },
  { label: '관리자', email: 'admin@dormfix.local' },
  { label: '총괄', email: 'super@dormfix.local' },
]

export function LoginPage() {
  const { user, login } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<unknown>(null)
  const [pending, setPending] = useState(false)

  if (user) return <Navigate to={homePathFor(user)} replace />

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setPending(true)
    setError(null)
    try {
      const me = await login(email.trim(), password)
      const from = (location.state as { from?: string } | null)?.from
      navigate(from ?? homePathFor(me), { replace: true })
    } catch (err) {
      setError(err)
    } finally {
      setPending(false)
    }
  }

  return (
    <div className="flex min-h-full items-center justify-center bg-canvas px-5 py-12">
      <div className="w-full max-w-sm">
        <div className="mb-8">
          <LogoMark className="size-12" />
          <h1 className="mt-6 text-[26px] font-bold leading-snug tracking-tight">기숙사 고장,<br />신고부터 수리 확인까지</h1>
          <p className="mt-2 text-sm text-ink-3">DormFix 계정으로 로그인해 주세요.</p>
        </div>
        <form onSubmit={onSubmit} className="space-y-4 rounded-3xl bg-white p-6">
          <div>
            <Label htmlFor="email">이메일</Label>
            <Input id="email" type="email" autoComplete="username" required value={email}
              onChange={(e) => setEmail(e.target.value)} placeholder="name@school.ac.kr" />
          </div>
          <div>
            <Label htmlFor="password">비밀번호</Label>
            <Input id="password" type="password" autoComplete="current-password" required value={password}
              onChange={(e) => setPassword(e.target.value)} />
          </div>
          {error != null && (
            <ErrorAlert traceId={error instanceof ApiError && error.status >= 500 ? error.traceId : undefined}>
              {errorMessage(error)}
            </ErrorAlert>
          )}
          <Button type="submit" size="lg" className="w-full" disabled={pending}>
            {pending && <Loader2 className="size-4 animate-spin" />} 로그인
          </Button>
        </form>
        {import.meta.env.DEV && (
          <div className="mt-5 rounded-3xl border border-dashed border-slate-300 p-4">
            <p className="mb-2 text-xs font-medium text-ink-3">로컬 seed 계정 (개발 모드에서만 표시)</p>
            <div className="grid grid-cols-2 gap-2">
              {DEV_ACCOUNTS.map((a) => (
                <button key={a.email} type="button" onClick={() => setEmail(a.email)}
                  className="rounded-xl bg-white px-3 py-2 text-left text-xs hover:bg-slate-50">
                  <span className="font-semibold">{a.label}</span>
                  <span className="block truncate text-ink-3">{a.email}</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
