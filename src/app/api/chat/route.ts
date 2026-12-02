import { db } from '@/lib/db'
import { checkCode, unauthorized } from '@/lib/hub-auth'
import { chatSnapshot } from '@/lib/chat'

export const dynamic = 'force-dynamic'

/**
 * Polling sync endpoint (fallback transport).
 * Clients that can't hold an SSE stream (proxy, old browser) run this loop;
 * a `since` version lets the server skip the payload when nothing changed.
 * The SSE stream in /api/chat/stream shares the same snapshot logic.
 */
export async function POST(req: Request) {
  if (!checkCode(req)) return unauthorized()

  const body = await req.json().catch(() => null)
  const name = ((body?.name as string) ?? '').trim().slice(0, 40)
  const typing = !!body?.typing
  const since = typeof body?.since === 'string' ? body.since : null

  if (!name) {
    return Response.json({ error: 'Name is required' }, { status: 400 })
  }

  const snap = await chatSnapshot(name, { typing })

  // Nothing the client renders has changed — skip the whole payload.
  if (since !== null && since === snap.v) {
    return Response.json({ v: snap.v, unchanged: true })
  }

  return Response.json(snap)
}

export async function DELETE(req: Request) {
  // clear chat history (handy if they want a fresh start)
  if (!checkCode(req)) return unauthorized()
  await db.chatMessage.deleteMany({})
  await db.chatPresence.deleteMany({})
  return Response.json({ ok: true })
}
