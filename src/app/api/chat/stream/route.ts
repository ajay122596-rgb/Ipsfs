import { checkCodeValue, unauthorized } from '@/lib/hub-auth'
import { chatSnapshot } from '@/lib/chat'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

const TICK_MS = 1000 // one snapshot per second, pushed only when changed
const KEEPALIVE_MS = 14_000 // comment line so proxies keep the pipe open
const LIFETIME_MS = 55_000 // end cleanly before the 60s function limit

/**
 * Live chat over Server-Sent Events — replaces 1s polling.
 *
 * GET /api/chat/stream?code=<passcode>&name=<chat name>
 * EventSource can't send headers, so the passcode travels in the query
 * (checked the same timing-safe way). The open connection IS the presence
 * heartbeat; every tick the server snapshots messages/online/typing and
 * pushes it only when the version changes. After ~55s the stream ends and
 * EventSource reconnects, which also refreshes presence for long sessions.
 */
export async function GET(req: Request) {
  const url = new URL(req.url)
  const name = (url.searchParams.get('name') ?? '').trim().slice(0, 40)
  const code = (url.searchParams.get('code') ?? '').trim()
  if (!checkCodeValue(req, code)) return unauthorized()
  if (!name) {
    return Response.json({ error: 'Name is required' }, { status: 400 })
  }

  const encoder = new TextEncoder()
  let closed = false
  let controller!: ReadableStreamDefaultController
  const finish = () => {
    if (!closed) {
      closed = true
      try {
        controller.close()
      } catch {
        // already closed by the platform — nothing to do
      }
    }
  }

  const stream = new ReadableStream({
    async start(c) {
      controller = c
      req.signal.addEventListener('abort', finish)

      const send = (obj: unknown) =>
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(obj)}\n\n`))
      const keepalive = () => controller.enqueue(encoder.encode(': ka\n\n'))

      const startedAt = Date.now()
      let lastKeepalive = 0
      let firstTick = true
      let lastVersion = ''

      while (!closed) {
        try {
          // `keepTyping`: don't clobber a typing flag set by the ping route
          const snap = await chatSnapshot(name, { keepTyping: true })
          if (closed) break
          if (firstTick || snap.v !== lastVersion) {
            firstTick = false
            lastVersion = snap.v
            send(snap)
          }
        } catch {
          // transient DB hiccup — skip this tick, retry next second
        }

        const now = Date.now()
        if (now - lastKeepalive >= KEEPALIVE_MS) {
          lastKeepalive = now
          try {
            keepalive()
          } catch {
            break
          }
        }
        if (now - startedAt >= LIFETIME_MS) break

        // sleep one tick, waking early if the client disconnects
        await new Promise<void>((resolve) => {
          const timer = setTimeout(resolve, TICK_MS)
          req.signal.addEventListener(
            'abort',
            () => {
              clearTimeout(timer)
              resolve()
            },
            { once: true }
          )
        })
      }
      finish()
    },
    cancel() {
      closed = true
    },
  })

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    },
  })
}
