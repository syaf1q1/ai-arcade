import type { H3Event } from 'h3'

const ID = '[A-Za-z0-9_-]{6,64}'
const ROUTES: Array<[string, RegExp]> = [
  ['GET', /^\/api\/health$/],
  ['POST', /^\/api\/auth\/(register|login|refresh|logout|logout-everywhere|forgot|reset)$/],
  ['GET', /^\/api\/me$/],
  ['PATCH', /^\/api\/account\/(username|password)$/],
  ['DELETE', /^\/api\/account$/],
  ['POST', /^\/api\/games\/mystery\/games$/],
  ['GET', new RegExp(`^/api/games/mystery/games/${ID}$`)],
  ['POST', new RegExp(`^/api/games/mystery/games/${ID}/(ask|ask/stream|search|examine|files|accuse|confirm)$`)],
  ['POST', /^\/api\/games\/kitchen\/orders$/],
  ['GET', new RegExp(`^/api/games/kitchen/orders/(active|${ID})$`)],
  ['POST', new RegExp(`^/api/games/kitchen/orders/${ID}/start$`)],
  ['GET', /^\/api\/games\/quiz\/topics$/],
  ['POST', /^\/api\/games\/quiz\/games$/],
  ['GET', new RegExp(`^/api/games/quiz/games/${ID}$`)],
  ['POST', new RegExp(`^/api/games/quiz/games/${ID}/(answer|next)$`)],
  ['GET', /^\/api\/leaderboard\/(mystery|kitchen|quiz)$/],
]
const MAX_BODY = 16 * 1024

export function allowed(method: string, path: string) {
  return ROUTES.some(([m, re]) => m === method && re.test(path))
}

function sameOrigin(event: H3Event) {
  const origin = getHeader(event, 'origin')
  if (!origin) return true
  try {
    return new URL(origin).host === getRequestHost(event, { xForwardedHost: true })
  } catch {
    return false
  }
}

export async function forward(event: H3Event) {
  const method = event.method.toUpperCase()
  const path = getRequestURL(event).pathname
  if (!allowed(method, path)) {
    throw createError({ statusCode: 404, data: { code: 'not_found', message: 'Not found.' } })
  }
  if (method !== 'GET' && !sameOrigin(event)) {
    throw createError({ statusCode: 403, data: { code: 'bad_origin', message: 'Request blocked.' } })
  }
  let body: string | undefined
  if (method !== 'GET') {
    body = (await readRawBody(event, 'utf8')) || '{}'
    if (body.length > MAX_BODY) throw createError({ statusCode: 413, data: { code: 'too_large', message: 'Request too large.' } })
  }
  const headers: Record<string, string> = { 'content-type': 'application/json', accept: getHeader(event, 'accept') || 'application/json' }
  const cookie = getHeader(event, 'cookie')
  if (cookie) headers.cookie = cookie
  const origin = getHeader(event, 'origin')
  if (origin) headers.origin = origin
  headers['x-forwarded-for'] = getRequestIP(event) || 'unknown'
  // inbound internal headers (x-internal-secret, x-player-id, x-run-id from the browser) are never forwarded
  const { gatewayUrl } = useRuntimeConfig(event)
  let res: Response
  try {
    res = await fetch(gatewayUrl + path, { method, headers, body, redirect: 'manual' })
  } catch {
    throw createError({ statusCode: 503, data: { code: 'gateway_down', message: 'The arcade server is not running.' } })
  }
  setResponseStatus(event, res.status)
  for (const c of res.headers.getSetCookie()) appendResponseHeader(event, 'set-cookie', c)
  for (const h of ['retry-after', 'x-request-id']) {
    const v = res.headers.get(h)
    if (v) setResponseHeader(event, h, v)
  }
  setResponseHeader(event, 'cache-control', 'no-store')
  const type = res.headers.get('content-type') || 'application/json'
  setResponseHeader(event, 'content-type', type)
  if (type.includes('text/event-stream') && res.body) {
    return sendStream(event, res.body)
  }
  return send(event, await res.text(), type)
}
