'use client'

import { useEffect, useRef, useState } from 'react'
import { animate, motion, useReducedMotion } from 'framer-motion'
import { Database, Files, Radio } from 'lucide-react'
import { useHubStore } from '@/lib/hub-store'
import { formatBytes } from '@/lib/hub-client'

interface HeroProps {
  fileCount: number
  storageBytes: number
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

export function Hero({ fileCount, storageBytes }: HeroProps) {
  const online = useHubStore((s) => s.online)
  const onlineCount = Math.max(online.length, 0)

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
      {/* soft golden-moonlight wash inside the hero card */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-gradient-to-br from-primary/[0.08] via-transparent to-[#7aa5c4]/[0.06]"
      />

      <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-primary">
            {greeting()}, Team DNKM
          </p>
          <h2 className="gold-text mt-1.5 font-display text-[2.5rem] leading-[1.2] sm:text-[2.9rem]">
            Project DNKM
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Files and chat in one place — open it from anywhere, no pendrive
            chaos.
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5 sm:justify-end">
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
                <p className="text-base font-semibold leading-none tabular-nums">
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
