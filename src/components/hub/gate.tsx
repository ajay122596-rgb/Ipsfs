'use client'

import { useState } from 'react'
import { motion } from 'framer-motion'
import { Loader2, LogIn } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { saveCode } from '@/lib/hub-client'

interface GateProps {
  onUnlocked: () => void
}

/** App-style icon tile — a setting sun over golden waves, like the backdrop. */
export function AppIcon({ size = 64 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      aria-hidden
      className="drop-shadow-[0_8px_20px_rgba(255,120,111,0.25)]"
    >
      <defs>
        <linearGradient id="gate-tile" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#12233A" />
          <stop offset="1" stopColor="#071321" />
        </linearGradient>
        <linearGradient id="gate-sun" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#FFC2A5" />
          <stop offset="0.55" stopColor="#FF9A65" />
          <stop offset="1" stopColor="#FF786F" />
        </linearGradient>
        <linearGradient id="gate-sheen" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffffff" stopOpacity="0.16" />
          <stop offset="1" stopColor="#ffffff" stopOpacity="0" />
        </linearGradient>
        <radialGradient id="gate-sunglow" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#FF9A65" stopOpacity="0.4" />
          <stop offset="1" stopColor="#FF9A65" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect x="2" y="2" width="60" height="60" rx="15" fill="url(#gate-tile)" />
      <rect x="2" y="2" width="60" height="30" rx="15" fill="url(#gate-sheen)" />
      <circle cx="32" cy="25" r="17" fill="url(#gate-sunglow)" />
      <circle cx="32" cy="25" r="10" fill="url(#gate-sun)" />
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

export function Gate({ onUnlocked }: GateProps) {
  const [code, setCode] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [checking, setChecking] = useState(false)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!code.trim() || checking) return
    setChecking(true)
    setError(null)
    try {
      const res = await fetch('/api/files', {
        headers: { 'x-hub-code': code.trim() },
      })
      if (res.status === 401) {
        setError('Wrong passcode — ask your team members.')
        return
      }
      if (res.status === 500) {
        setError(
          'Hub is not configured on the server — ask whoever deployed it to set HUB_CODE, then try again.'
        )
        return
      }
      if (!res.ok) {
        setError('Something went wrong. Try again.')
        return
      }
      saveCode(code.trim())
      onUnlocked()
    } catch {
      setError("Can't reach the hub. Check your connection.")
    } finally {
      setChecking(false)
    }
  }

  return (
    <div className="flex min-h-[calc(100vh-8rem)] items-center justify-center px-4">
      <motion.div
        initial={{ opacity: 0, y: 20, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
        className="w-full max-w-sm"
      >
        <motion.div
          animate={
            error
              ? { x: [0, -7, 7, -4, 4, 0] }
              : { x: 0 }
          }
          transition={{ duration: 0.4 }}
          className="glass-strong relative rounded-3xl p-7 sm:p-8"
        >
          {/* soft tint inside the gate card */}
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 rounded-3xl bg-gradient-to-b from-primary/[0.07] via-transparent to-transparent"
          />

          <div className="relative mb-7 flex flex-col items-center gap-3.5 text-center">
            <motion.div
              initial={{ scale: 0.8, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ delay: 0.1, duration: 0.4, ease: 'easeOut' }}
            >
              <AppIcon size={72} />
            </motion.div>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-primary">
                Team DNK
              </p>
              <h1 className="gold-text mt-2 text-[2.3rem] font-bold leading-[1.2] tracking-[0.08em]">
                DNKM
              </h1>
              <p className="mt-1.5 text-sm text-muted-foreground">
                Your team&apos;s workspace. Enter the passcode to get in.
              </p>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="relative space-y-3">
            <Input
              type="password"
              inputMode="text"
              placeholder="Group passcode"
              value={code}
              onChange={(e) => {
                setCode(e.target.value)
                setError(null)
              }}
              aria-label="Group passcode"
              aria-invalid={error ? true : undefined}
              autoFocus
              className="h-12 rounded-xl bg-white/60 text-center tracking-[0.2em] backdrop-blur-xl dark:bg-white/[0.06]"
            />
            {error && (
              <p
                className="text-center text-sm text-destructive"
                role="alert"
              >
                {error}
              </p>
            )}
            <Button
              type="submit"
              className="btn-shine h-12 w-full gap-2 rounded-xl text-[15px]"
              disabled={checking || !code.trim()}
            >
              {checking ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
              ) : (
                <LogIn className="h-4 w-4" aria-hidden />
              )}
              {checking ? 'Checking…' : 'Unlock'}
            </Button>
          </form>
        </motion.div>
        <p className="mt-5 text-center text-xs text-muted-foreground">
          Your passcode stays on this device — you only enter it once.
        </p>
      </motion.div>
    </div>
  )
}
