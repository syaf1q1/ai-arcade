// One fetch wrapper for every page: same-origin /api, one silent refresh on 401, friendly errors.
// Every call says which language the player chose, so the AI characters can answer in it.
import { lang } from '~/utils/i18n'

export interface ApiError { status: number; code: string; message: string; retryAfter?: number }

let refreshing: Promise<boolean> | null = null

async function refreshSession(): Promise<boolean> {
  if (!refreshing) {
    refreshing = $fetch('/api/auth/refresh', { method: 'POST' })
      .then(() => true)
      .catch(() => false)
      .finally(() => setTimeout(() => (refreshing = null), 0))
  }
  return refreshing
}

export function toApiError(e: any): ApiError {
  const status = e?.response?.status ?? e?.status ?? 0
  const data = e?.data ?? {}
  const retry = Number(e?.response?.headers?.get?.('retry-after') || 0) || undefined
  let message = typeof data?.message === 'string' ? data.message : ''
  if (!message) {
    message = status === 0 ? 'Cannot reach the arcade. Check your connection.'
      : status === 429 ? 'Too many requests. Please wait a moment.'
      : status >= 500 ? 'The arcade had a problem. Please try again.' : 'That did not work.'
    // translated where it is shown (retryText)
  }
  return { status, code: data?.code || 'error', message, retryAfter: retry }
}

export async function api<T = any>(path: string, opts: any = {}, retried = false): Promise<T> {
  try {
    return await $fetch<T>(path, { ...opts, headers: { ...(opts.headers || {}), 'x-arcade-lang': lang.value } })
  } catch (e: any) {
    const status = e?.response?.status
    if (status === 401 && !retried && !path.startsWith('/api/auth/')) {
      if (await refreshSession()) return api<T>(path, opts, true)
      useState('me').value = null
      if (import.meta.client && !['/login', '/reset'].includes(useRoute().path)) navigateTo('/login')
    }
    throw toApiError(e)
  }
}

/** POST that streams server-sent events (mystery replies). Calls onToken for each piece. */
export async function apiStream(path: string, body: any, onToken: (t: string) => void, retried = false): Promise<any> {
  const res = await fetch(path, {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'text/event-stream', 'x-arcade-lang': lang.value },
    body: JSON.stringify(body),
  })
  if (res.status === 401 && !retried && (await refreshSession())) return apiStream(path, body, onToken, true)
  if (!res.ok || !res.body) {
    let data: any = {}
    try { data = await res.json() } catch { /* ignore */ }
    throw { status: res.status, code: data.code || 'error', message: data.message || 'The suspect did not answer. Try again.',
      retryAfter: Number(res.headers.get('retry-after') || 0) || undefined } as ApiError
  }
  const reader = res.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  let state: any = null
  let event = 'message'
  for (;;) {
    const { value, done } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })
    let i
    while ((i = buffer.indexOf('\n')) >= 0) {
      const line = buffer.slice(0, i).replace(/\r$/, '')
      buffer = buffer.slice(i + 1)
      if (line.startsWith('event: ')) event = line.slice(7).trim()
      else if (line.startsWith('data: ')) {
        const data = JSON.parse(line.slice(6))
        if (event === 'token') onToken(data)
        else if (event === 'state') state = data
      } else if (line === '') event = 'message'
    }
  }
  if (!state) throw { status: 0, code: 'stream_incomplete', message: 'The reply was cut off. Reloading the case…' } as ApiError
  return state
}

export function retryText(err: ApiError | null) {
  if (!err) return ''
  // Server and network messages are fixed sentences, so they translate like any other text.
  const m = tr(err.message)
  return err.retryAfter && !err.message.includes('seconds') ? tr('{0} (wait {1}s)', [m, err.retryAfter]) : m
}
