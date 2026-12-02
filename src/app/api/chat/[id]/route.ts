import { db } from '@/lib/db'
import { checkCode, unauthorized } from '@/lib/hub-auth'

export const dynamic = 'force-dynamic'

type Params = { params: Promise<{ id: string }> }

/** Delete a chat message — only the device that sent it may delete it. */
export async function DELETE(req: Request, { params }: Params) {
  if (!checkCode(req)) return unauthorized()

  const { id } = await params
  const senderId = new URL(req.url).searchParams.get('sender') ?? ''
  if (!senderId) {
    return Response.json({ error: 'Missing sender id' }, { status: 400 })
  }

  const existing = await db.chatMessage.findUnique({
    where: { id },
    select: { senderId: true },
  })
  if (!existing) {
    // already gone — treat as success so the UI stays consistent
    return Response.json({ ok: true })
  }
  if (existing.senderId !== senderId) {
    return Response.json(
      { error: 'You can only delete your own messages' },
      { status: 403 }
    )
  }

  await db.chatMessage.delete({ where: { id } })
  return Response.json({ ok: true })
}

/** Edit a chat message — only the device that sent it may edit it. */
export async function PATCH(req: Request, { params }: Params) {
  if (!checkCode(req)) return unauthorized()

  const { id } = await params
  const body = await req.json().catch(() => null)
  const senderId = ((body?.senderId as string) ?? '').trim().slice(0, 64)
  const text = ((body?.text as string) ?? '').trim().slice(0, 1000)

  if (!senderId) {
    return Response.json({ error: 'Missing sender id' }, { status: 400 })
  }
  if (!text) {
    return Response.json({ error: 'Message is empty' }, { status: 400 })
  }

  const existing = await db.chatMessage.findUnique({
    where: { id },
    select: { senderId: true },
  })
  if (!existing) {
    return Response.json({ error: 'Message not found' }, { status: 404 })
  }
  if (existing.senderId !== senderId) {
    return Response.json(
      { error: 'You can only edit your own messages' },
      { status: 403 }
    )
  }

  const updated = await db.chatMessage.update({
    where: { id },
    data: { text, editedAt: new Date() },
    select: { id: true, name: true, senderId: true, text: true, editedAt: true, createdAt: true },
  })

  return Response.json({ message: updated })
}
