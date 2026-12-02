'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { format, isSameDay, isToday, isYesterday } from 'date-fns'
import { AnimatePresence, motion } from 'framer-motion'
import {
  ArrowDown,
  Check,
  CheckCircle2,
  Clock3,
  Copy,
  Loader2,
  MessageCircle,
  MessagesSquare,
  Pencil,
  Send,
  Smile,
  Trash2,
  X,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import {
  avatarClassFor,
  getClientId,
  getCode,
  getUploaderName,
  initialsFor,
  saveUploaderName,
} from '@/lib/hub-client'
import { useHubStore } from '@/lib/hub-store'

interface ChatMessage {
  id: string
  name: string
  senderId: string
  text: string
  createdAt: string
  /** set when the message was edited by its sender */
  editedAt?: string | null
  /** locally appended, waiting for the server to confirm */
  pending?: boolean
}

interface SyncResponse {
  /** cheap version string — when it repeats, nothing changed at all */
  v?: string
  /** true -> server skipped the payload because v matched `since` */
  unchanged?: boolean
  messages?: ChatMessage[]
  online: string[]
  typingNames: string[]
}

interface SystemMessage {
  id: string
  text: string
  createdAt: number
  system: true
}

type AnyMessage = ChatMessage | SystemMessage

interface ChatPanelProps {
  /** Called when a message from someone else arrives (for unread badges). */
  onActivity?: () => void
  /** false = panel hidden (e.g. mobile drawer closed) -> slow down polling */
  active?: boolean
}

const FAST_MS = 1000
const SLOW_MS = 4000

const QUICK_EMOJI = [
  '👍', '🔥', '🎉', '😂', '😅', '😮', '❤️', '✨',
  '🙏', '👀', '🤝', '💪', '✅', '⚡', '🚀', '🌙',
  '⭐', '☕',
]

function msgTime(m: AnyMessage): Date {
  return new Date(m.createdAt)
}

function dayLabel(d: Date): string {
  if (isToday(d)) return 'Today'
  if (isYesterday(d)) return 'Yesterday'
  return format(d, 'd MMM')
}

function sameList(a: string[], b: string[]): boolean {
  return a.length === b.length && a.join('\u0000') === b.join('\u0000')
}

function isOwnMessage(m: AnyMessage, myId: string, myName: string): boolean {
  if ('system' in m) return false
  // newer messages carry a device id; old ones fall back to the name
  return m.senderId ? m.senderId === myId : m.name === myName
}

/** Colored initials avatar (deterministic color per name). */
function Avatar({ name, size = 26 }: { name: string; size?: number }) {
  return (
    <span
      aria-hidden
      className={`flex shrink-0 select-none items-center justify-center rounded-full text-[10px] font-bold text-white ${avatarClassFor(name)}`}
      style={{ width: size, height: size }}
    >
      {initialsFor(name)}
    </span>
  )
}

export function ChatPanel({ onActivity, active = true }: ChatPanelProps) {
  const setOnline = useHubStore((s) => s.setOnline)
  const [myId] = useState(() => getClientId())
  const [myName, setMyName] = useState(() => getUploaderName())
  const [nameInput, setNameInput] = useState(() => getUploaderName())
  const [needsName, setNeedsName] = useState(() => !getUploaderName())
  // if a name was saved before, skip the join screen and go straight to chat
  const [joined, setJoined] = useState(() => !!getUploaderName())
  const [joining, setJoining] = useState(false)
  const [editingName, setEditingName] = useState(false)
  const [nameDraft, setNameDraft] = useState('')
  const [live, setLive] = useState(false)
  /** 'sse' = live stream (preferred) · 'poll' = fallback after stream errors */
  const [transport, setTransport] = useState<'sse' | 'poll'>('sse')
  const [messages, setMessages] = useState<AnyMessage[]>([])
  const [online, setOnlineLocal] = useState<string[]>([])
  const [typingNames, setTypingNames] = useState<string[]>([])
  const [input, setInput] = useState('')
  const [sending, setSending] = useState(false)
  const [chatError, setChatError] = useState<string | null>(null)
  const [showJump, setShowJump] = useState(false)
  // inline message editing
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editDraft, setEditDraft] = useState('')
  const [savingEdit, setSavingEdit] = useState(false)
  // emoji quick-picker
  const [emojiOpen, setEmojiOpen] = useState(false)
  // transient "copied" feedback per message id
  const [copiedId, setCopiedId] = useState<string | null>(null)

  const scrollRef = useRef<HTMLDivElement>(null)
  const composerRef = useRef<HTMLTextAreaElement>(null)
  const atBottomRef = useRef(true)
  const myNameRef = useRef(myName)
  const typingRef = useRef(false)
  const typingClearRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const syncInFlightRef = useRef(false)
  const sendBusyRef = useRef(false)
  const lastSyncAtRef = useRef(0)
  const sinceRef = useRef<string | null>(null)
  const activeRef = useRef(active)
  const onActivityRef = useRef(onActivity)
  const lastTypingPingRef = useRef(0)
  // delete is a two-tap action: first tap arms, second tap confirms
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)
  const confirmClearRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    onActivityRef.current = onActivity
  }, [onActivity])

  useEffect(() => {
    activeRef.current = active
  }, [active])

  // keep the ref used inside the sync loop in sync
  useEffect(() => {
    myNameRef.current = myName
  }, [myName])

  // clear timers on unmount
  useEffect(
    () => () => {
      if (typingClearRef.current) clearTimeout(typingClearRef.current)
      if (confirmClearRef.current) clearTimeout(confirmClearRef.current)
    },
    []
  )

  /** Apply one snapshot (from the SSE stream or a poll) to local state. */
  const applySync = useCallback(
    (data: SyncResponse) => {
      // cheap version check — skip everything when nothing changed
      if (typeof data.v === 'string') {
        if (data.unchanged || data.v === sinceRef.current) {
          sinceRef.current = data.v
          return
        }
        sinceRef.current = data.v
      }

      const nextOnline = data.online ?? []
      setOnline(nextOnline)
      setOnlineLocal((prev) =>
        sameList(prev, nextOnline) ? prev : nextOnline
      )
      const nextTyping = (data.typingNames ?? []).filter(
        (n) => n !== myNameRef.current
      )
      setTypingNames((prev) =>
        sameList(prev, nextTyping) ? prev : nextTyping
      )

      const incoming = data.messages
      if (!incoming) return
      let shouldNotify = false
      setMessages((prev) => {
        const serverIds = new Set(incoming.map((m) => m.id))
        // reconcile: drop local copies the server no longer has (deleted
        // by their sender on another device) — keep system + pending rows
        const kept = prev.filter(
          (m) => 'system' in m || m.pending || serverIds.has(m.id)
        )
        if (incoming.length === 0 && kept.length === prev.length) return prev
        const known = new Set(prev.map((m) => m.id))
        const fresh = incoming.filter((m) => !known.has(m.id))
        if (fresh.length === 0) {
          // same ids — copy over edits (text / editedAt) from the server
          const byId = new Map(incoming.map((m) => [m.id, m]))
          const next = prev.map((m) =>
            'system' in m || m.pending || !byId.has(m.id)
              ? m
              : { ...m, ...byId.get(m.id)! }
          )
          return kept.length === prev.length ? next : kept
        }
        // no setState of other components inside this updater — React may
        // run it during render; flag it and notify after it completes
        if (fresh.some((m) => m.senderId !== myId)) shouldNotify = true
        const updated = [...kept, ...fresh].slice(-400)
        return updated
      })
      if (shouldNotify) onActivityRef.current?.()
    },
    [myId, setOnline]
  )

  /** One polling heartbeat (also used to raise the typing flag). */
  const sync = useCallback(async () => {
    if (!joined || syncInFlightRef.current) return
    syncInFlightRef.current = true
    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-hub-code': getCode(),
        },
        body: JSON.stringify({
          name: myNameRef.current,
          typing: typingRef.current,
          since: sinceRef.current ?? undefined,
        }),
      })
      if (res.status === 401) {
        setLive(false)
        return
      }
      if (!res.ok) throw new Error('sync failed')
      const data: SyncResponse = await res.json()
      setLive(true)
      applySync(data)
    } catch {
      setLive(false)
    } finally {
      syncInFlightRef.current = false
    }
  }, [joined, applySync])

  // Live updates — SSE stream first: the server pushes the moment anything
  // changes (no 1s lag, no idle traffic). If the stream can't be held
  // (proxy/serverless limit), we fall back to adaptive polling for the
  // rest of the session.
  useEffect(() => {
    if (!joined) return
    let stopped = false
    let es: EventSource | null = null
    let retryTimer: ReturnType<typeof setTimeout> | null = null
    let failCount = 0

    const closeStream = () => {
      es?.close()
      es = null
    }

    const openStream = () => {
      if (stopped || transport !== 'sse' || !myNameRef.current) return
      const params = new URLSearchParams({
        code: getCode(),
        name: myNameRef.current,
      })
      es = new EventSource(`/api/chat/stream?${params.toString()}`)
      es.onmessage = (ev) => {
        failCount = 0
        setLive(true)
        try {
          applySync(JSON.parse(ev.data) as SyncResponse)
        } catch {
          // malformed frame — the next tick resyncs us
        }
      }
      es.onerror = () => {
        closeStream()
        if (stopped) return
        failCount += 1
        if (failCount >= 2) {
          // stream keeps failing — this network probably can't hold SSE
          setTransport('poll')
          return
        }
        retryTimer = setTimeout(openStream, 1500)
      }
    }

    const wakePoll = () => {
      if (document.hidden) return
      if (Date.now() - lastSyncAtRef.current < 400) return
      lastSyncAtRef.current = Date.now()
      void sync()
    }

    if (transport === 'sse') {
      openStream()
      // a hidden tab doesn't need the stream — drop it, reopen on focus
      const onVisibility = () => {
        if (document.hidden) {
          closeStream()
        } else {
          failCount = 0
          openStream()
        }
      }
      document.addEventListener('visibilitychange', onVisibility)
      window.addEventListener('focus', onVisibility)
      return () => {
        stopped = true
        document.removeEventListener('visibilitychange', onVisibility)
        window.removeEventListener('focus', onVisibility)
        closeStream()
        if (retryTimer) clearTimeout(retryTimer)
      }
    }

    // ---- polling fallback: ~1s while visible & panel open, 4s when the
    // panel is hidden, paused while the tab itself is hidden ----
    void sync()
    lastSyncAtRef.current = Date.now()
    const timer = setInterval(() => {
      if (document.hidden) return // paused — visibilitychange wakes us up
      const slowed = !activeRef.current
      if (slowed && Date.now() - lastSyncAtRef.current < SLOW_MS) return
      lastSyncAtRef.current = Date.now()
      void sync()
    }, FAST_MS)
    document.addEventListener('visibilitychange', wakePoll)
    window.addEventListener('focus', wakePoll)
    return () => {
      stopped = true
      clearInterval(timer)
      document.removeEventListener('visibilitychange', wakePoll)
      window.removeEventListener('focus', wakePoll)
    }
  }, [joined, transport, sync, applySync])

  // auto-scroll only while the user is already near the bottom
  useEffect(() => {
    const el = scrollRef.current
    if (el && atBottomRef.current) {
      el.scrollTo({ top: el.scrollHeight })
    }
  }, [messages, typingNames])

  // auto-expanding composer: grow with content, cap at ~5 lines
  useEffect(() => {
    const el = composerRef.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, 120)}px`
  }, [input])

  function handleScroll() {
    const el = scrollRef.current
    if (!el) return
    const near = el.scrollHeight - el.scrollTop - el.clientHeight < 120
    atBottomRef.current = near
    setShowJump(!near)
  }

  function jumpToLatest() {
    const el = scrollRef.current
    if (el) {
      atBottomRef.current = true
      setShowJump(false)
      el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' })
    }
  }

  function handleJoin() {
    const name = nameInput.trim().slice(0, 40)
    if (!name || joining) return
    setJoining(true)
    setChatError(null)
    // verify the name against the server with a presence ping
    fetch('/api/chat', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-hub-code': getCode(),
      },
      body: JSON.stringify({ name, typing: false }),
    })
      .then(async (res) => {
        if (res.status === 401) {
          setChatError('Wrong passcode — unlock the hub again.')
          return
        }
        if (!res.ok) throw new Error()
        setMyName(name)
        myNameRef.current = name
        saveUploaderName(name)
        setNeedsName(false)
        setJoined(true)
      })
      .catch(() => setChatError("Can't reach the chat. Try again."))
      .finally(() => setJoining(false))
  }

  function startEditName() {
    setNameDraft(myName)
    setEditingName(true)
  }

  function saveName() {
    const name = nameDraft.trim().slice(0, 40)
    setEditingName(false)
    if (!name || name === myName) return
    saveUploaderName(name)
    setMyName(name)
    myNameRef.current = name
    setMessages((prev) => [
      ...prev,
      {
        id: `sys-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        text: `Name changed — you're now "${name}"`,
        createdAt: Date.now(),
        system: true,
      },
    ])
    void sync() // heartbeat with the new name right away
  }

  function markTyping() {
    typingRef.current = true
    if (typingClearRef.current) clearTimeout(typingClearRef.current)
    typingClearRef.current = setTimeout(() => {
      typingRef.current = false
    }, 3500)
    // SSE mode has no poll to piggyback on — send a light ping so the
    // server raises our typing flag (it expires on its own after ~5s).
    if (transport === 'sse') {
      const now = Date.now()
      if (now - lastTypingPingRef.current > 2000) {
        lastTypingPingRef.current = now
        void fetch('/api/chat', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-hub-code': getCode(),
          },
          body: JSON.stringify({ name: myNameRef.current, typing: true }),
        }).catch(() => {})
      }
    }
  }

  async function handleSend() {
    const text = input.trim().slice(0, 1000)
    if (!text || !joined || sendBusyRef.current) return
    sendBusyRef.current = true
    // optimistic: show it instantly, confirm in the background
    const tmpId = `tmp-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
    const tmp: ChatMessage = {
      id: tmpId,
      name: myNameRef.current,
      senderId: myId,
      text,
      createdAt: new Date().toISOString(),
      pending: true,
    }
    setInput('')
    setEmojiOpen(false)
    setMessages((prev) => [...prev, tmp].slice(-400))
    setSending(true)
    try {
      const res = await fetch('/api/chat/send', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-hub-code': getCode(),
        },
        body: JSON.stringify({
          name: myNameRef.current,
          senderId: myId,
          text,
        }),
      })
      if (res.status === 201) {
        const { message } = await res.json()
        setMessages((prev) =>
          prev.map((m) => (m.id === tmpId ? (message as ChatMessage) : m))
        )
        typingRef.current = false
        void sync() // refresh presence/typing state immediately
      } else {
        setMessages((prev) => prev.filter((m) => m.id !== tmpId))
        setChatError('Message failed to send. Try again.')
      }
    } catch {
      setMessages((prev) => prev.filter((m) => m.id !== tmpId))
      setChatError('Message failed to send. Try again.')
    } finally {
      setSending(false)
      sendBusyRef.current = false
    }
  }

  /** Two-tap delete: first tap arms the button, second tap confirms. */
  function requestDelete(id: string) {
    if (confirmDeleteId !== id) {
      setConfirmDeleteId(id)
      if (confirmClearRef.current) clearTimeout(confirmClearRef.current)
      confirmClearRef.current = setTimeout(
        () => setConfirmDeleteId(null),
        2600
      )
      return
    }
    if (confirmClearRef.current) clearTimeout(confirmClearRef.current)
    setConfirmDeleteId(null)
    void handleDelete(id)
  }

  async function handleDelete(id: string) {
    // optimistic removal; if the server refuses, the next sync brings it back
    setMessages((prev) => prev.filter((m) => m.id !== id))
    try {
      const res = await fetch(
        `/api/chat/${id}?sender=${encodeURIComponent(myId)}`,
        { method: 'DELETE', headers: { 'x-hub-code': getCode() } }
      )
      if (!res.ok) throw new Error()
    } catch {
      // silent — reconcile on the next poll keeps everyone consistent
    }
  }

  // ---- inline editing of your own messages ----

  function startEditMessage(m: ChatMessage) {
    setEditingId(m.id)
    setEditDraft(m.text)
    setChatError(null)
  }

  async function saveEdit() {
    const id = editingId
    const text = editDraft.trim().slice(0, 1000)
    if (!id || savingEdit) return
    if (!text) {
      setChatError("Message can't be empty — delete it instead.")
      return
    }
    setSavingEdit(true)
    try {
      const res = await fetch(`/api/chat/${id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'x-hub-code': getCode(),
        },
        body: JSON.stringify({ senderId: myId, text }),
      })
      if (res.status === 401) {
        setChatError('Wrong passcode — unlock the hub again.')
        return
      }
      if (!res.ok) throw new Error()
      const { message } = await res.json()
      setMessages((prev) =>
        prev.map((m) => (m.id === id ? (message as ChatMessage) : m))
      )
      setEditingId(null)
      setEditDraft('')
      sinceRef.current = null // force a fresh sync so everyone sees the edit
    } catch {
      setChatError("Couldn't save the edit. Try again.")
    } finally {
      setSavingEdit(false)
    }
  }

  function cancelEdit() {
    setEditingId(null)
    setEditDraft('')
  }

  async function copyMessage(m: ChatMessage) {
    try {
      await navigator.clipboard.writeText(m.text)
      setCopiedId(m.id)
      window.setTimeout(() => setCopiedId((c) => (c === m.id ? null : c)), 1200)
    } catch {
      setChatError("Couldn't copy — select the text instead.")
    }
  }

  function insertEmoji(emoji: string) {
    setInput((prev) => (prev + emoji).slice(0, 1000))
    markTyping()
    composerRef.current?.focus()
  }

  return (
    <div className="glass relative flex h-full min-h-0 flex-col rounded-3xl">
      <div className="flex items-center justify-between gap-2 border-b border-black/[0.06] px-4 py-3 dark:border-white/[0.07]">
        <div className="flex min-w-0 items-center gap-2">
          <MessagesSquare className="h-4 w-4 shrink-0 text-primary" aria-hidden />
          <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
            DNKM Chat
          </h2>
          {joined && online.length > 0 && (
            <span
              className="hidden items-center -space-x-1.5 sm:flex"
              title={`Online: ${online.join(', ')}`}
            >
              {online.slice(0, 3).map((name) => (
                <span
                  key={name}
                  className={`flex items-center justify-center rounded-full text-[8px] font-bold text-white ring-2 ring-background ${avatarClassFor(name)}`}
                  style={{ width: 18, height: 18 }}
                  aria-label={name}
                >
                  {initialsFor(name)}
                </span>
              ))}
            </span>
          )}
        </div>
        <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
          {editingName ? (
            <Input
              value={nameDraft}
              onChange={(e) => setNameDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') saveName()
                if (e.key === 'Escape') setEditingName(false)
              }}
              onBlur={saveName}
              maxLength={40}
              autoFocus
              aria-label="Edit your chat name"
              className="h-7 w-28 rounded-lg text-xs"
            />
          ) : (
            <button
              type="button"
              onClick={startEditName}
              aria-label="Change your chat name"
              title="Change your name"
              className="flex max-w-28 items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-accent-foreground transition-all hover:bg-primary/20 active:scale-95"
            >
              <span className="truncate text-[11px] font-medium">
                {myName || 'Name?'}
              </span>
              <Pencil className="h-3 w-3 shrink-0" aria-hidden />
            </button>
          )}
          <span className="flex items-center gap-1">
            <span
              className={`h-1.5 w-1.5 rounded-full transition-colors ${
                live ? 'animate-pulse bg-emerald-500' : 'bg-red-400'
              }`}
              aria-hidden
            />
            {live ? 'Live' : 'Off'}
          </span>
        </div>
      </div>

      {needsName && !joined ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
          <div className="icon-tile h-12 w-12 bg-primary/10">
            <MessageCircle className="h-6 w-6 text-primary" aria-hidden />
          </div>
          <div>
            <p className="text-sm font-medium">Pick a chat name</p>
            <p className="mt-1 text-xs text-muted-foreground">
              That&apos;s what everyone will see in the chat.
            </p>
          </div>
          <div className="flex w-full max-w-60 flex-col gap-2">
            <Input
              placeholder="e.g. Dev"
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleJoin()}
              maxLength={40}
              aria-label="Chat display name"
              className="h-10 rounded-xl bg-white/60 backdrop-blur-xl dark:bg-white/[0.05]"
            />
            <Button onClick={handleJoin} disabled={!nameInput.trim() || joining} className="btn-shine h-10 rounded-xl">
              {joining && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
              Start chatting
            </Button>
            {chatError && (
              <p className="text-xs text-destructive" role="alert">
                {chatError}
              </p>
            )}
          </div>
        </div>
      ) : (
        <>
          <div
            ref={scrollRef}
            onScroll={handleScroll}
            className="relative flex-1 space-y-2.5 overflow-y-auto p-4 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-border [&::-webkit-scrollbar]:w-1.5"
            aria-label="Chat messages"
          >
            {!live && joined && (
              <p className="py-2 text-center text-xs text-muted-foreground">
                Reconnecting to chat…
              </p>
            )}
            {joined && live && messages.length === 0 && (
              <div className="flex h-full flex-col items-center justify-center gap-2 text-center">
                <MessagesSquare
                  className="h-8 w-8 text-muted-foreground/50"
                  aria-hidden
                />
                <p className="text-sm font-medium">No messages yet</p>
                <p className="text-xs text-muted-foreground">
                  Say hi — plan who&apos;s doing which part.
                </p>
              </div>
            )}
            {messages.map((msg, i) => {
              const showDivider =
                i === 0 ||
                !isSameDay(msgTime(messages[i - 1]), msgTime(msg))
              const own = isOwnMessage(msg, myId, myName)
              return (
                <div key={msg.id} className="space-y-2.5">
                  {showDivider && (
                    <div className="flex items-center gap-2 py-1">
                      <span className="h-px flex-1 bg-border" aria-hidden />
                      <span className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground/60">
                        {dayLabel(msgTime(msg))}
                      </span>
                      <span className="h-px flex-1 bg-border" aria-hidden />
                    </div>
                  )}
                  {'system' in msg ? (
                    <p className="py-0.5 text-center text-[11px] italic text-muted-foreground/70">
                      {msg.text}
                    </p>
                  ) : editingId === msg.id ? (
                    // inline edit mode
                    <div className={`flex flex-col gap-1.5 ${own ? 'items-end' : 'items-start'}`}>
                      <div className="flex w-full max-w-[90%] items-center gap-1.5">
                        <Input
                          value={editDraft}
                          onChange={(e) => setEditDraft(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' && !e.shiftKey) {
                              e.preventDefault()
                              void saveEdit()
                            }
                            if (e.key === 'Escape') cancelEdit()
                          }}
                          autoFocus
                          maxLength={1000}
                          aria-label="Edit message"
                          className="h-9 rounded-xl bg-white/70 text-sm dark:bg-white/[0.08]"
                        />
                        <Button
                          size="icon"
                          aria-label="Save edit"
                          disabled={savingEdit || !editDraft.trim()}
                          onClick={() => void saveEdit()}
                          className="h-9 w-9 rounded-xl"
                        >
                          {savingEdit ? (
                            <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                          ) : (
                            <Check className="h-4 w-4" aria-hidden />
                          )}
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          aria-label="Cancel edit"
                          onClick={cancelEdit}
                          className="h-9 w-9 rounded-xl"
                        >
                          <X className="h-4 w-4" aria-hidden />
                        </Button>
                      </div>
                      <p className="px-1 text-[10px] text-muted-foreground/70">
                        Enter to save · Esc to cancel
                      </p>
                    </div>
                  ) : (
                    <div
                      className={`group flex flex-col ${
                        own ? 'items-end' : 'items-start'
                      }`}
                    >
                      <div className="flex items-baseline gap-2 px-1">
                        {!own && (
                          <span className="text-[11px] font-medium text-muted-foreground">
                            {msg.name}
                          </span>
                        )}
                        <span className="flex items-center gap-1 text-[10px] text-muted-foreground/60">
                          {format(msgTime(msg), 'h:mm a')}
                          {msg.editedAt && (
                            <span className="italic">· edited</span>
                          )}
                          {own && (
                            <span
                              title={msg.pending ? 'Sending…' : 'Sent'}
                              aria-hidden
                            >
                              {msg.pending ? (
                                <Clock3 className="h-3 w-3 animate-pulse" />
                              ) : (
                                <Check className="h-3 w-3 text-primary/70" />
                              )}
                            </span>
                          )}
                        </span>
                      </div>
                      <div className="flex min-w-0 max-w-[85%] items-center gap-1.5">
                        {!own && <Avatar name={msg.name} />}
                        {own && !msg.pending && (
                          <>
                            <button
                              type="button"
                              onClick={() => void copyMessage(msg)}
                              aria-label="Copy message text"
                              title="Copy"
                              className="shrink-0 text-muted-foreground/50 transition hover:text-primary max-md:opacity-60 md:opacity-0 md:focus-visible:opacity-100 md:group-hover:opacity-100"
                            >
                              {copiedId === msg.id ? (
                                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" aria-hidden />
                              ) : (
                                <Copy className="h-3.5 w-3.5" aria-hidden />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => startEditMessage(msg)}
                              aria-label="Edit this message"
                              title="Edit"
                              className="shrink-0 text-muted-foreground/50 transition hover:text-primary max-md:opacity-60 md:opacity-0 md:focus-visible:opacity-100 md:group-hover:opacity-100"
                            >
                              <Pencil className="h-3.5 w-3.5" aria-hidden />
                            </button>
                            <button
                              type="button"
                              onClick={() => requestDelete(msg.id)}
                              aria-label={
                                confirmDeleteId === msg.id
                                  ? 'Tap again to delete'
                                  : 'Delete this message'
                              }
                              title={
                                confirmDeleteId === msg.id
                                  ? 'Tap again to delete'
                                  : 'Delete'
                              }
                              className={`shrink-0 transition ${
                                confirmDeleteId === msg.id
                                  ? 'rounded-md bg-destructive/15 p-0.5 text-destructive'
                                  : 'text-muted-foreground/50 hover:text-destructive max-md:opacity-60 md:opacity-0 md:focus-visible:opacity-100 md:group-hover:opacity-100'
                              }`}
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden />
                            </button>
                          </>
                        )}
                        <div
                          title={msg.pending ? 'Sending…' : undefined}
                          onDoubleClick={
                            own && !msg.pending
                              ? () => startEditMessage(msg)
                              : undefined
                          }
                          className={`min-w-0 whitespace-pre-wrap break-words rounded-2xl px-3 py-1.5 text-sm transition-shadow ${
                            own
                              ? 'bubble-own rounded-br-md'
                              : 'rounded-bl-md border border-black/[0.05] bg-white/70 text-foreground dark:border-white/[0.08] dark:bg-white/[0.08]'
                          } ${msg.pending ? 'opacity-70' : ''}`}
                        >
                          {msg.text}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )
            })}
            <AnimatePresence>
              {typingNames.length > 0 && (
                <motion.div
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  className="flex items-center gap-2 px-1"
                >
                  <span className="flex items-center gap-1 rounded-2xl border border-black/[0.05] bg-white/70 px-3 py-2 dark:border-white/[0.08] dark:bg-white/[0.08]">
                    <span className="typing-dot h-1.5 w-1.5 rounded-full bg-muted-foreground" />
                    <span className="typing-dot h-1.5 w-1.5 rounded-full bg-muted-foreground" />
                    <span className="typing-dot h-1.5 w-1.5 rounded-full bg-muted-foreground" />
                  </span>
                  <span className="text-[11px] italic text-muted-foreground">
                    {typingNames.join(', ')} typing…
                  </span>
                </motion.div>
              )}
            </AnimatePresence>
            {chatError && (
              <p className="text-center text-[11px] text-destructive" role="alert">
                {chatError}
              </p>
            )}
          </div>

          {showJump && (
            <Button
              size="icon"
              variant="secondary"
              aria-label="Jump to latest messages"
              onClick={jumpToLatest}
              className="absolute bottom-24 right-6 z-10 h-9 w-9 rounded-full shadow-md"
            >
              <ArrowDown className="h-4 w-4" aria-hidden />
            </Button>
          )}

          <div className="relative border-t border-black/[0.06] p-3 dark:border-white/[0.07]">
            <AnimatePresence>
              {emojiOpen && (
                <motion.div
                  initial={{ opacity: 0, y: 6, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 6, scale: 0.98 }}
                  transition={{ duration: 0.16 }}
                  role="group"
                  aria-label="Quick emoji"
                  className="glass-strong absolute bottom-[calc(100%+0.5rem)] left-3 z-10 grid w-56 grid-cols-6 gap-1 rounded-2xl p-2"
                >
                  {QUICK_EMOJI.map((emoji) => (
                    <button
                      key={emoji}
                      type="button"
                      onClick={() => insertEmoji(emoji)}
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-lg transition-transform hover:scale-110 active:scale-95"
                      aria-label={`Insert ${emoji}`}
                    >
                      {emoji}
                    </button>
                  ))}
                </motion.div>
              )}
            </AnimatePresence>

            <div className="flex items-end gap-2">
              <Button
                size="icon"
                variant="ghost"
                aria-label={emojiOpen ? 'Close emoji picker' : 'Open emoji picker'}
                aria-pressed={emojiOpen}
                disabled={!joined}
                onClick={() => setEmojiOpen((o) => !o)}
                className={`h-10 w-10 shrink-0 rounded-xl ${
                  emojiOpen ? 'bg-primary/15 text-primary' : 'text-muted-foreground'
                }`}
              >
                <Smile className="h-4 w-4" aria-hidden />
              </Button>
              <Textarea
                ref={composerRef}
                rows={1}
                placeholder={joined ? 'Message your team…' : 'Connecting…'}
                value={input}
                onChange={(e) => {
                  setInput(e.target.value)
                  if (joined) markTyping()
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault()
                    handleSend()
                  }
                }}
                maxLength={1000}
                disabled={!joined}
                aria-label="Chat message input"
                className="max-h-30 min-h-10 flex-1 resize-none rounded-xl bg-white/60 px-3 py-2.5 text-sm backdrop-blur-xl dark:bg-white/[0.05]"
              />
              <Button
                size="icon"
                aria-label="Send message"
                disabled={!joined || !input.trim()}
                onClick={handleSend}
                className="btn-shine h-10 w-10 shrink-0 rounded-xl"
              >
                {sending ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                ) : (
                  <Send className="h-4 w-4" aria-hidden />
                )}
              </Button>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
