import { db } from '@/lib/db'

/**
 * Shared chat-sync logic used by BOTH the polling endpoint (POST /api/chat)
 * and the SSE stream (GET /api/chat/stream) so they always agree.
 */

export const ONLINE_WINDOW_MS = 15_000 // seen within 15s = online
export const TYPING_WINDOW_MS = 5_000 // typing flag valid for 5s
export const HISTORY_LIMIT = 200

/**
 * Cheap version string covering everything the client renders.
 * Hashes EVERY message id + edit time, so an edit or delete in the middle
 * of the history bumps the version too (not just changes to the last row).
 */
export function versionOf(
  messages: { id: string; editedAt: Date | null }[],
  online: string[],
  typingNames: string[]
): string {
  let h1 = 5381
  let h2 = 52711
  for (const m of messages) {
    const s = `${m.id}:${m.editedAt?.getTime() ?? 0}`
    for (let i = 0; i < s.length; i++) {
      const c = s.charCodeAt(i)
      h1 = (h1 * 33 + c) | 0
      h2 = (h2 * 31 + c) | 0
    }
  }
  return [
    messages.length,
    h1,
    h2,
    online.join(','),
    typingNames.join(','),
  ].join('|')
}

export interface ChatSnapshot {
  v: string
  messages: {
    id: string
    name: string
    senderId: string
    text: string
    editedAt: Date | null
    createdAt: Date
  }[]
  online: string[]
  typingNames: string[]
}

/**
 * One heartbeat + snapshot: upsert presence for `name`, then read messages,
 * who's online and who's typing. `keepTyping` is used by the SSE loop, which
 * must NOT clear the typing flag set moments ago by the typing ping.
 */
export async function chatSnapshot(
  name: string,
  opts?: { typing?: boolean; keepTyping?: boolean }
): Promise<ChatSnapshot> {
  const now = new Date()
  const typing = opts?.typing === true
  const typingUntil = typing
    ? new Date(now.getTime() + TYPING_WINDOW_MS)
    : null

  // heartbeat: upsert presence
  await db.chatPresence.upsert({
    where: { name },
    create: { name, lastSeen: now, typingUntil },
    update: opts?.keepTyping
      ? { lastSeen: now } // preserve typingUntil set by the ping endpoint
      : { lastSeen: now, typingUntil },
  })

  const cutoff = new Date(now.getTime() - ONLINE_WINDOW_MS)

  const [messages, presences] = await Promise.all([
    db.chatMessage.findMany({
      orderBy: { createdAt: 'asc' },
      take: -HISTORY_LIMIT,
      select: {
        id: true,
        name: true,
        senderId: true,
        text: true,
        editedAt: true,
        createdAt: true,
      },
    }),
    db.chatPresence.findMany({
      where: { lastSeen: { gt: cutoff } },
      select: { name: true, typingUntil: true },
    }),
  ])

  const online = presences.map((p) => p.name)
  const nowMs = now.getTime()
  const typingNames = presences
    .filter((p) => p.typingUntil !== null && p.typingUntil.getTime() > nowMs)
    .map((p) => p.name)

  return {
    v: versionOf(messages, online, typingNames),
    messages,
    online,
    typingNames,
  }
}
