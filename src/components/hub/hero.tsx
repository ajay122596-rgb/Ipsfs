'use client'

import { useEffect, useRef, useState } from 'react'
import { animate, motion, useReducedMotion } from 'framer-motion'
import { Clock3, Database, Files, Radio } from 'lucide-react'
import { format, parseISO } from 'date-fns'
import { useHubStore } from '@/lib/hub-store'
import { formatBytes } from '@/lib/hub-client'

interface HeroProps {
  fileCount: number
  storageBytes: number
  latestUploadAt: string | null
}

function greeting(): string {
  const h = new Date().getHours()
  if (h < 5) return 'Late night grind'
  if (h < 12) return 'Good morning'
  if (h < 17) return 'Good afternoon'
  if (h < 21) return 'Good evening'
  return 'Good night'
}

/** Number that springs from its previous value when the prop changes. */
function SpringNumber({ value }: { value: number }) {
  const reduced = useReducedMotion()
  const [display, setDisplay] = useState(value)
  const prev = useRef(value)

  useEffect(() => {
    const controls = animate(prev.current, value, {
      duration: reduced ? 0 : 0.6,
      ease: 'easeOut',
      onUpdate: (v) => setDisplay(Math.round(v)),
    })
    prev.current = value
    return () => controls.stop()
  }, [value, reduced])

  return <>{display}</>
}

export function Hero({ fileCount, storageBytes, latestUploadAt }: HeroProps) {
  const online = useHubStore((s) => s.online)
  const onlineCount = Math.max(online.length, 0)

  const latestLabel = latestUploadAt
    ? format(parseISO(latestUploadAt), 'd MMM, h:mm a')
    : '—'

  const stats = [
    {
      label: 'Files shared',
      icon: Files,
      value: <SpringNumber value={fileCount} />,
    },
    {
      label: 'Storage used',
      icon: Database,
      value: <span>{formatBytes(storageBytes)}</span>,
    },
    {
      label: 'Latest upload',
      icon: Clock3,
      value: <span className="tabular-nums">{latestLabel}</span>,
    },
    {
      label: 'Online now',
      icon: Radio,
      value: (
        <span className="flex items-center gap-1.5">
          <SpringNumber value={onlineCount} />
          {onlineCount > 0 && (
            <span
              className="relative flex h-1.5 w-1.5"
              aria-hidden
            >
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-500 opacity-60" />
              <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-emerald-500" />
            </span>
          )}
        </span>
      ),
    },
  ]

  return (
    <motion.section
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, delay: 0.05, ease: 'easeOut' }}
      aria-label="Hub overview"
      className="glass relative overflow-hidden rounded-3xl p-5 sm:p-6"
    >
      {/* soft sunset wash inside the hero card */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-gradient-to-br from-primary/[0.09] via-transparent to-[#26394C]/[0.10]"
      />

      <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-primary">
            {greeting()}, Team DNK
          </p>
          <h2 className="gold-text mt-1.5 text-[2.4rem] font-bold leading-[1.2] tracking-[0.06em] sm:text-[2.75rem]">
            DNKM
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Your team&apos;s workspace. Every file, organized and accessible.
          </p>
        </div>

        <div className="grid w-full grid-cols-2 gap-2.5 sm:w-auto sm:flex sm:flex-wrap sm:justify-end">
          {stats.map((s, i) => (
            <motion.div
              key={s.label}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, delay: 0.15 + i * 0.08, ease: 'easeOut' }}
              className="flex min-w-28 items-center gap-2.5 rounded-2xl border border-black/[0.06] bg-white/55 px-3.5 py-2.5 backdrop-blur-xl dark:border-white/[0.08] dark:bg-white/[0.06]"
            >
              <span className="icon-tile h-8 w-8 bg-primary/10 text-primary">
                <s.icon className="h-4 w-4" aria-hidden />
              </span>
              <div className="min-w-0">
                <p className="max-w-32 truncate text-sm font-semibold leading-none tabular-nums sm:text-base">
                  {s.value}
                </p>
                <p className="mt-1 truncate text-[11px] text-muted-foreground">
                  {s.label}
                </p>
              </div>
            </motion.div>
          ))}
        </div>
      </div>
    </motion.section>
  )
}
