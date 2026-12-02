/**
 * Passcode gate for the whole hub.
 *
 * The passcode lives ONLY in the HUB_CODE environment variable — there is no
 * hardcoded fallback on purpose: this repository is public, and a default
 * would publish the group's passcode to the world.
 *
 * Setup (one time): Vercel → Project → Settings → Environment Variables →
 * add HUB_CODE = <your passcode> → Redeploy. Locally: put it in .env.
 */

export const HUB_CODE = process.env.HUB_CODE ?? ''

export function hubConfigured(): boolean {
  return HUB_CODE.length > 0
}

function configError() {
  console.error(
    '[hub] HUB_CODE is not set — every request is rejected. ' +
      'Add HUB_CODE in Vercel → Settings → Environment Variables, then redeploy.'
  )
}

/** Length-independent timing-safe compare (no early return per byte). */
function safeEqual(a: string, b: string): boolean {
  const len = Math.max(a.length, b.length)
  let diff = a.length ^ b.length
  for (let i = 0; i < len; i++) {
    diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0)
  }
  return diff === 0
}

/**
 * Best-effort per-instance brute-force brake: IPs that fail too many
 * attempts within a minute get locked out until the window slides on.
 * (Serverless instances share no memory, so this is a speed bump, not a wall.)
 */
const WINDOW_MS = 60_000
const MAX_FAILS = 10
const fails = new Map<string, number[]>()

function ipOf(req: Request): string {
  return (
    req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    req.headers.get('x-real-ip') ||
    'local'
  )
}

function rateLimited(ip: string): boolean {
  const now = Date.now()
  const recent = (fails.get(ip) ?? []).filter((t) => now - t < WINDOW_MS)
  if (recent.length >= MAX_FAILS) return true
  return false
}

function recordResult(ip: string, ok: boolean) {
  if (ok) {
    fails.delete(ip)
  } else {
    const now = Date.now()
    const recent = (fails.get(ip) ?? []).filter((t) => now - t < WINDOW_MS)
    recent.push(now)
    fails.set(ip, recent)
  }
}

/** Gate for requests carrying the passcode in the x-hub-code header. */
export function checkCode(req: Request): boolean {
  if (!hubConfigured()) {
    configError()
    return false
  }
  const ip = ipOf(req)
  if (rateLimited(ip)) return false
  const ok = safeEqual(req.headers.get('x-hub-code') ?? '', HUB_CODE)
  recordResult(ip, ok)
  return ok
}

/**
 * Gate for requests that carry the passcode outside headers — e.g. the SSE
 * stream, where EventSource can only use a query parameter.
 */
export function checkCodeValue(req: Request, code: string): boolean {
  if (!hubConfigured()) {
    configError()
    return false
  }
  const ip = ipOf(req)
  if (rateLimited(ip)) return false
  const ok = safeEqual(code, HUB_CODE)
  recordResult(ip, ok)
  return ok
}

export function unauthorized() {
  if (!hubConfigured()) {
    return Response.json(
      {
        error:
          'Hub is not configured — the admin needs to set HUB_CODE on the server (Vercel → Settings → Environment Variables), then redeploy.',
        code: 'hub_not_configured',
      },
      { status: 500 }
    )
  }
  return Response.json({ error: 'Wrong passcode' }, { status: 401 })
}
