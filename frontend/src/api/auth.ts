import { api } from './client'
import { tokens } from './tokens'
import type { Me, TokenPair } from './types'

export async function login(email: string, password: string) {
  const pair = await api<TokenPair>('/auth/login', { method: 'POST', body: { email, password }, auth: false })
  tokens.set(pair.accessToken, pair.refreshToken)
}

export async function logout() {
  const refresh = tokens.getRefresh()
  tokens.clear()
  if (refresh) {
    await api<void>('/auth/logout', { method: 'POST', body: { refreshToken: refresh }, auth: false }).catch(() => {})
  }
}

export const fetchMe = () => api<Me>('/me')
