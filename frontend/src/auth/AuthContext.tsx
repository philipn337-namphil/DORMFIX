import { useQueryClient } from '@tanstack/react-query'
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import * as authApi from '@/api/auth'
import { onSessionExpired, refreshSession } from '@/api/client'
import { tokens } from '@/api/tokens'
import type { Me, Role } from '@/api/types'

interface AuthState {
  user: Me | null
  ready: boolean
  login: (email: string, password: string) => Promise<Me>
  logout: () => Promise<void>
  hasRole: (...roles: Role[]) => boolean
}

const AuthContext = createContext<AuthState | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const [user, setUser] = useState<Me | null>(null)
  const [ready, setReady] = useState(false)

  // Restore the session after a reload: rotate the stored refresh token, then load /me.
  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        if (tokens.getRefresh() && (await refreshSession())) {
          const me = await authApi.fetchMe()
          if (!cancelled) setUser(me)
        }
      } catch {
        tokens.clear()
      } finally {
        if (!cancelled) setReady(true)
      }
    })()
    return () => { cancelled = true }
  }, [])

  useEffect(() => onSessionExpired(() => { setUser(null); queryClient.clear() }), [queryClient])

  const login = useCallback(async (email: string, password: string) => {
    await authApi.login(email, password)
    const me = await authApi.fetchMe()
    setUser(me)
    return me
  }, [])

  const logout = useCallback(async () => {
    await authApi.logout()
    setUser(null)
    queryClient.clear()
  }, [queryClient])

  const hasRole = useCallback((...roles: Role[]) => !!user && roles.some((r) => user.roles.includes(r)), [user])

  const value = useMemo(() => ({ user, ready, login, logout, hasRole }), [user, ready, login, logout, hasRole])
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}

export function homePathFor(user: Me): string {
  if (user.roles.includes('ADMIN') || user.roles.includes('SUPER_ADMIN')) return '/admin'
  if (user.roles.includes('WORKER')) return '/worker'
  return '/resident'
}
