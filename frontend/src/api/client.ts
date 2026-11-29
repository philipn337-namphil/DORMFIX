import { tokens } from './tokens'
import type { ErrorBody, FieldError, TokenPair } from './types'

const BASE = '/api/v1'

export class ApiError extends Error {
  readonly status: number
  readonly code: string
  readonly traceId?: string
  readonly fieldErrors: FieldError[]

  constructor(status: number, body: ErrorBody | null) {
    super(body?.message ?? `요청이 실패했습니다 (HTTP ${status})`)
    this.name = 'ApiError'
    this.status = status
    this.code = body?.code ?? (status === 0 ? 'NETWORK_ERROR' : 'UNKNOWN_ERROR')
    this.traceId = body?.traceId
    this.fieldErrors = body?.fieldErrors ?? []
  }
}

type Listener = () => void
const sessionExpiredListeners = new Set<Listener>()
export function onSessionExpired(listener: Listener) {
  sessionExpiredListeners.add(listener)
  return () => { sessionExpiredListeners.delete(listener) }
}

interface RequestOptions {
  method?: string
  body?: unknown
  query?: Record<string, string | number | boolean | Array<string | number> | null | undefined>
  auth?: boolean
  signal?: AbortSignal
}

function buildUrl(path: string, query?: RequestOptions['query']) {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value === undefined || value === null || value === '') continue
    if (Array.isArray(value)) value.forEach((v) => params.append(key, String(v)))
    else params.append(key, String(value))
  }
  const qs = params.toString()
  return `${BASE}${path}${qs ? `?${qs}` : ''}`
}

async function send(path: string, opts: RequestOptions): Promise<Response> {
  const headers: Record<string, string> = { Accept: 'application/json' }
  if (opts.body !== undefined) headers['Content-Type'] = 'application/json'
  const access = tokens.getAccess()
  if (opts.auth !== false && access) headers.Authorization = `Bearer ${access}`
  try {
    return await fetch(buildUrl(path, opts.query), {
      method: opts.method ?? 'GET',
      headers,
      body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
      signal: opts.signal,
    })
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e
    throw new ApiError(0, { message: '서버에 연결할 수 없습니다.' })
  }
}

async function toError(res: Response): Promise<ApiError> {
  let body: ErrorBody | null = null
  try { body = await res.json() } catch { /* non-JSON error body */ }
  return new ApiError(res.status, body)
}

// Single-flight refresh: concurrent 401s share one rotation, since a reused refresh token is rejected.
let refreshing: Promise<boolean> | null = null

export function refreshSession(): Promise<boolean> {
  if (!refreshing) {
    refreshing = (async () => {
      const refresh = tokens.getRefresh()
      if (!refresh) return false
      const res = await send('/auth/refresh', { method: 'POST', body: { refreshToken: refresh }, auth: false })
      if (!res.ok) { tokens.clear(); return false }
      const pair: TokenPair = await res.json()
      tokens.set(pair.accessToken, pair.refreshToken)
      return true
    })().finally(() => { refreshing = null })
  }
  return refreshing
}

export async function api<T>(path: string, opts: RequestOptions = {}): Promise<T> {
  let res = await send(path, opts)
  if (res.status === 401 && opts.auth !== false) {
    if (await refreshSession()) {
      res = await send(path, opts)
    }
    if (res.status === 401) {
      tokens.clear()
      sessionExpiredListeners.forEach((l) => l())
    }
  }
  if (!res.ok) throw await toError(res)
  if (res.status === 204) return undefined as T
  const text = await res.text()
  return (text ? JSON.parse(text) : undefined) as T
}

const ERROR_MESSAGES: Record<string, string> = {
  INVALID_CREDENTIALS: '이메일 또는 비밀번호가 올바르지 않습니다.',
  VERSION_CONFLICT: '다른 사용자가 먼저 변경했습니다. 새로고침 후 다시 시도해 주세요.',
  ACCESS_DENIED: '이 작업을 할 권한이 없습니다.',
  WORKER_NOT_ASSIGNED: '현재 배정된 작업자만 할 수 있습니다.',
  INVALID_REQUEST_STATE: '현재 상태에서는 할 수 없는 작업입니다.',
  REQUEST_ALREADY_ASSIGNED: '이미 해당 작업자에게 배정되어 있습니다.',
  STORAGE_UNAVAILABLE: '첨부파일 저장소가 아직 연결되지 않았습니다.',
  VALIDATION_FAILED: '입력값을 확인해 주세요.',
  NETWORK_ERROR: '서버에 연결할 수 없습니다. 백엔드가 실행 중인지 확인해 주세요.',
}

export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) return ERROR_MESSAGES[error.code] ?? error.message
  return '알 수 없는 오류가 발생했습니다.'
}
