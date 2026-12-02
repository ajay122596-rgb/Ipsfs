'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import { Loader2, MessageCircle, X } from 'lucide-react'
import { ChatPanel } from '@/components/hub/chat-panel'
import { FileList } from '@/components/hub/file-list'
import { Gate } from '@/components/hub/gate'
import { Hero } from '@/components/hub/hero'
import { PreviewDialog } from '@/components/hub/preview-dialog'
import { UploadCard } from '@/components/hub/upload-card'
import { ThemeToggle } from '@/components/theme-toggle'
import { Button } from '@/components/ui/button'
import { useToast } from '@/hooks/use-toast'
import { useIsMobile } from '@/hooks/use-mobile'
import {
  type HubFile,
  apiFetch,
  avatarClassFor,
  clearCode,
  getCode,
  initialsFor,
} from '@/lib/hub-client'
import { useHubStore } from '@/lib/hub-store'

type GateStatus = 'checking' | 'locked' | 'unlocked'

const sectionAnim = (delay: number) => ({
  initial: { opacity: 0, y: 14 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.4, delay, ease: 'easeOut' as const },
})

/** The DNKM brand mark — a setting sun over mountain waves. */
function BrandMark({ size = 40 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden>
      <defs>
        <linearGradient id="bm-tile" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#12233A" />
          <stop offset="1" stopColor="#071321" />
        </linearGradient>
        <linearGradient id="bm-sun" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#FFC2A5" />
          <stop offset="0.55" stopColor="#FF9A65" />
          <stop offset="1" stopColor="#FF786F" />
        </linearGradient>
        <radialGradient id="bm-glow" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#FF9A65" stopOpacity="0.4" />
          <stop offset="1" stopColor="#FF9A65" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect x="2" y="2" width="60" height="60" rx="15" fill="url(#bm-tile)" />
      <circle cx="32" cy="25" r="17" fill="url(#bm-glow)" />
      <circle cx="32" cy="25" r="10" fill="url(#bm-sun)" />
      <path
        d="M12 46c4.2-3.1 8.4-3.1 12.6 0s8.4 3.1 12.6 0 8.4-3.1 12.6 0"
        fill="none"
        stroke="#E9CB91"
        strokeOpacity="0.85"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <path
        d="M18 54c3.4-2.5 6.8-2.5 10.2 0s6.8 2.5 10.2 0 6.8-2.5 10.2 0"
        fill="none"
        stroke="#8885A5"
        strokeOpacity="0.6"
        strokeWidth="3"
        strokeLinecap="round"
      />
    </svg>
  )
}

export default function Home() {
  const { toast } = useToast()
  const isMobile = useIsMobile()
  const online = useHubStore((s) => s.online)
  const [status, setStatus] = useState<GateStatus>('checking')
  const [files, setFiles] = useState<HubFile[]>([])
  const [loadingFiles, setLoadingFiles] = useState(false)
  const [previewFile, setPreviewFile] = useState<HubFile | null>(null)
  const [previewOpen, setPreviewOpen] = useState(false)
  const [chatOpen, setChatOpen] = useState(false)
  const [hasUnread, setHasUnread] = useState(false)
  const chatOpenRef = useRef(false)

  const storageBytes = useMemo(
    () => files.reduce((sum, f) => sum + (f.size || 0), 0),
    [files]
  )

  const latestUploadAt = useMemo(() => {
    let latest: string | null = null
    for (const f of files) {
      if (!latest || +parseISOish(f.createdAt) > +parseISOish(latest)) {
        latest = f.createdAt
      }
    }
    return latest
  }, [files])

  const handleUnauthorized = useCallback(() => {
    clearCode()
    setFiles([])
    setStatus('locked')
    toast({
      title: 'Passcode needed',
      description: 'Enter the group passcode to get back in.',
      variant: 'destructive',
    })
  }, [toast])

  const loadFiles = useCallback(async () => {
    setLoadingFiles(true)
    try {
      const res = await apiFetch('/api/files')
      if (res.status === 401) {
        handleUnauthorized()
        return
      }
      if (!res.ok) throw new Error()
      const json = await res.json()
      setFiles(json.files ?? [])
    } catch {
      toast({
        title: "Couldn't load files",
        description: 'Check your connection and try again.',
        variant: 'destructive',
      })
    } finally {
      setLoadingFiles(false)
    }
  }, [handleUnauthorized, toast])

  useEffect(() => {
    async function init() {
      const saved = getCode()
      if (!saved) {
        setStatus('locked')
        return
      }
      // validate saved code against the server
      const res = await fetch('/api/files', {
        headers: { 'x-hub-code': saved },
      }).catch(() => null)
      if (res && res.ok) {
        setStatus('unlocked')
        await loadFiles()
      } else if (res && res.status === 401) {
        clearCode()
        setStatus('locked')
      } else {
        // server unreachable — still let them in with the saved code
        setStatus('unlocked')
        await loadFiles()
      }
    }
    init()
  }, [loadFiles])

  function handleChatActivity() {
    if (!chatOpenRef.current) setHasUnread(true)
  }

  function openMobileChat() {
    setChatOpen(true)
    chatOpenRef.current = true
    setHasUnread(false)
  }

  function closeMobileChat() {
    setChatOpen(false)
    chatOpenRef.current = false
  }

  async function handleUnlocked() {
    setStatus('unlocked')
    await loadFiles()
  }

  if (status === 'checking') {
    return (
      <div className="flex min-h-[calc(100vh-8rem)] items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" aria-hidden />
      </div>
    )
  }

  if (status === 'locked') {
    return (
      <main className="container mx-auto flex w-full max-w-6xl flex-1 flex-col px-4">
        <Gate onUnlocked={handleUnlocked} />
      </main>
    )
  }

  return (
    <>
      <main className="container mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-4 py-6 sm:py-8">
        <motion.header
          {...sectionAnim(0)}
          className="flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 shrink-0">
              <BrandMark size={40} />
            </div>
            <div>
              <h1 className="flex items-baseline gap-2.5">
                <span className="gold-text text-[1.55rem] font-bold leading-[1.25] tracking-[0.08em]">
                  DNKM
                </span>
                <span className="rounded-full border border-primary/25 bg-primary/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-widest text-accent-foreground">
                  Team DNK
                </span>
              </h1>
              <p className="mt-1 text-xs text-muted-foreground">
                Your team&apos;s workspace. Every file, organized and accessible.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <div
              className="hidden items-center gap-2 rounded-full border border-black/[0.06] bg-white/55 py-1.5 pl-1.5 pr-3 text-xs text-muted-foreground backdrop-blur-xl dark:border-white/[0.08] dark:bg-white/[0.06] md:flex"
              title={`Online: ${online.join(', ') || 'nobody yet'}`}
            >
              <span className="flex -space-x-1.5">
                {online.slice(0, 4).map((name) => (
                  <span
                    key={name}
                    className={`flex items-center justify-center rounded-full text-[8px] font-bold text-white ring-2 ring-background ${avatarClassFor(name)}`}
                    style={{ width: 22, height: 22 }}
                    aria-label={name}
                  >
                    {initialsFor(name)}
                  </span>
                ))}
                {online.length === 0 && (
                  <span className="flex h-[22px] w-[22px] items-center justify-center rounded-full bg-muted text-[8px] font-medium text-muted-foreground ring-2 ring-background">
                    ···
                  </span>
                )}
              </span>
              {online.length > 0 ? (
                <span>
                  {online.length} online
                </span>
              ) : (
                <span>chat offline</span>
              )}
            </div>
            <ThemeToggle />
          </div>
        </motion.header>

        <Hero
          fileCount={files.length}
          storageBytes={storageBytes}
          latestUploadAt={latestUploadAt}
        />

        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
          <div className="flex min-w-0 flex-col gap-6">
            <motion.div {...sectionAnim(0.1)}>
              <UploadCard onUploaded={loadFiles} />
            </motion.div>

            <motion.div {...sectionAnim(0.15)}>
              <FileList
                files={files}
                loading={loadingFiles}
                onChanged={loadFiles}
                onPreview={(f) => {
                  setPreviewFile(f)
                  setPreviewOpen(true)
                }}
                onUnauthorized={handleUnauthorized}
              />
            </motion.div>
          </div>

          {!isMobile && (
            <motion.aside
              {...sectionAnim(0.2)}
              className="sticky top-6 hidden h-[calc(100dvh-8rem)] min-h-96 lg:block"
              aria-label="Group chat"
            >
              <ChatPanel />
            </motion.aside>
          )}
        </div>
      </main>

      <footer className="mt-auto border-t border-black/[0.06] bg-white/35 backdrop-blur-xl dark:border-white/[0.06] dark:bg-white/[0.02]">
        <div className="container mx-auto flex w-full max-w-6xl flex-col items-center justify-between gap-1 px-4 py-4 text-center text-xs text-muted-foreground sm:flex-row sm:text-left">
          <p>DNKM — your team&apos;s file space and chat.</p>
          <p>Built for Team DNK.</p>
        </div>
      </footer>

      {/* Mobile chat: floating button + slide-in drawer (chat stays connected) */}
      {isMobile && (
        <>
          <Button
            size="icon"
            aria-label="Open group chat"
            onClick={openMobileChat}
            className="btn-shine fixed bottom-5 right-5 z-40 h-14 w-14 rounded-full shadow-[0_10px_30px_rgba(255,120,111,0.45)]"
          >
            <MessageCircle className="h-6 w-6" aria-hidden />
            {hasUnread && (
              <span
                className="absolute -right-0.5 -top-0.5 h-3.5 w-3.5 rounded-full border-2 border-background bg-destructive"
                aria-hidden
              />
            )}
          </Button>

          <div
            className={`fixed inset-0 z-50 bg-black/40 backdrop-blur-sm transition-opacity ${
              chatOpen ? 'opacity-100' : 'pointer-events-none opacity-0'
            }`}
            onClick={closeMobileChat}
            aria-hidden
          />
          <div
            role="dialog"
            aria-label="Group chat"
            className={`fixed inset-y-0 right-0 z-50 flex w-[88vw] max-w-sm flex-col bg-background/80 p-3 shadow-2xl backdrop-blur-2xl transition-transform duration-300 ${
              chatOpen ? 'translate-x-0' : 'translate-x-full'
            }`}
          >
            <Button
              size="icon"
              variant="ghost"
              aria-label="Close chat"
              onClick={closeMobileChat}
              className="absolute -left-1 top-1 z-10 h-9 w-9 rounded-full bg-white/70 shadow-md dark:bg-white/[0.12]"
            >
              <X className="h-4 w-4" aria-hidden />
            </Button>
            <ChatPanel onActivity={handleChatActivity} active={chatOpen} />
          </div>
        </>
      )}

      <PreviewDialog
        file={previewFile}
        open={previewOpen}
        onOpenChange={setPreviewOpen}
        onUnauthorized={handleUnauthorized}
      />
    </>
  )
}

/** Tolerant ISO-ish date parse (no date-fns import needed at page level). */
function parseISOish(v: string): number {
  const t = Date.parse(v)
  return Number.isNaN(t) ? 0 : t
}
