'use client'

import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { upload } from '@vercel/blob/client'
import {
  CheckCircle2,
  CloudUpload,
  Loader2,
  NotebookPen,
  Upload,
  X,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { useToast } from '@/hooks/use-toast'
import { kindMetaFor } from '@/components/hub/file-kind'
import {
  MAX_FILE_MB,
  getExtension,
  formatBytes,
  getUploaderName,
  saveUploaderName,
} from '@/lib/hub-client'
import { BLOB_MAX_FILE_MB } from '@/lib/storage'

interface UploadCardProps {
  onUploaded: () => void
}

export function UploadCard({ onUploaded }: UploadCardProps) {
  const { toast } = useToast()
  const inputRef = useRef<HTMLInputElement>(null)
  const [file, setFile] = useState<File | null>(null)
  const [note, setNote] = useState('')
  const [uploader, setUploader] = useState<string>(() => '')
  const [dragOver, setDragOver] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [progress, setProgress] = useState(0)
  const [blobMode, setBlobMode] = useState(false)
  const [justUploaded, setJustUploaded] = useState(false)

  useEffect(() => {
    setUploader(getUploaderName())
    fetch('/api/blob-status')
      .then((r) => r.json())
      .then((j) => setBlobMode(Boolean(j?.enabled)))
      .catch(() => setBlobMode(false))
  }, [])

  const effectiveMaxMb = blobMode ? BLOB_MAX_FILE_MB : MAX_FILE_MB

  function pickFile(f: File | null) {
    if (!f) return
    if (f.size > effectiveMaxMb * 1024 * 1024) {
      toast({
        title: 'File too large',
        description: `${f.name} is ${formatBytes(f.size)} — the limit is ${effectiveMaxMb} MB.`,
        variant: 'destructive',
      })
      return
    }
    setFile(f)
  }

  function handleDrop(e: React.DragEvent) {
    e.preventDefault()
    setDragOver(false)
    const f = e.dataTransfer.files?.[0]
    if (f) pickFile(f)
  }

  async function handleUpload() {
    if (!file || uploading) return
    setUploading(true)
    setProgress(0)
    try {
      // Big-file path: stream straight to Vercel Blob (no serverless body cap).
      let blobUrl = ''
      if (blobMode) {
        try {
          const blob = await upload(file.name, file, {
            access: 'public',
            handleUploadUrl: '/api/files/blob',
            clientPayload: localStorage.getItem('hubCode') ?? '',
            contentType: file.type || undefined,
            multipart: file.size > 32 * 1024 * 1024,
            onUploadProgress: (p) => setProgress(Math.round(p.percentage)),
          })
          blobUrl = blob.url
        } catch {
          blobUrl = '' // Blob unavailable — fall back to the database path
        }
      }

      const body = new FormData()
      if (blobUrl) {
        body.append('blobUrl', blobUrl)
        body.append('size', String(file.size))
        body.append('name', file.name)
        if (file.type) body.append('mimeType', file.type)
      } else {
        body.append('file', file)
      }
      body.append('note', note)
      body.append('uploader', uploader)

      const res = await fetch('/api/files', {
        method: 'POST',
        headers: { 'x-hub-code': localStorage.getItem('hubCode') ?? '' },
        body,
      })
      const json = await res.json().catch(() => ({}))
      if (res.status === 401) {
        toast({
          title: 'Session expired',
          description: 'Enter the passcode again.',
          variant: 'destructive',
        })
        clearSession()
        return
      }
      if (!res.ok) {
        toast({
          title: 'Upload failed',
          description: json.error ?? 'Something went wrong.',
          variant: 'destructive',
        })
        return
      }
      saveUploaderName(uploader.trim())
      toast({
        title: 'Uploaded',
        description: `${file.name} is in the hub — everyone can grab it.`,
      })
      setFile(null)
      setNote('')
      if (inputRef.current) inputRef.current.value = ''
      // brief success flourish before the list refreshes
      setJustUploaded(true)
      window.setTimeout(() => setJustUploaded(false), 1800)
      onUploaded()
    } catch {
      toast({
        title: 'Upload failed',
        description: "Can't reach the hub. Check your connection.",
        variant: 'destructive',
      })
    } finally {
      setUploading(false)
      setProgress(0)
    }
  }

  function clearSession() {
    localStorage.removeItem('hubCode')
    window.location.reload()
  }

  const meta = file ? kindMetaFor(file.name) : null

  return (
    <section
      aria-label="Upload files"
      className="glass rounded-3xl p-4 sm:p-6"
    >
      <div className="mb-4 flex items-center gap-2">
        <Upload className="h-4 w-4 text-primary" aria-hidden />
        <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
          Upload
        </h2>
        <span className="ml-auto hidden text-[11px] text-muted-foreground sm:block">
          Up to {effectiveMaxMb} MB · any file type
        </span>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <motion.div
          role="button"
          tabIndex={0}
          aria-label="Choose a file to upload"
          onClick={() => inputRef.current?.click()}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') inputRef.current?.click()
          }}
          onDragOver={(e) => {
            e.preventDefault()
            setDragOver(true)
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={handleDrop}
          animate={{ scale: dragOver ? 1.02 : 1 }}
          transition={{ type: 'spring', stiffness: 400, damping: 25 }}
          className={`relative flex min-h-44 cursor-pointer flex-col items-center justify-center gap-2.5 rounded-2xl border-2 border-dashed p-4 text-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
            dragOver
              ? 'border-primary bg-primary/[0.08]'
              : 'border-black/15 bg-white/40 hover:border-primary/50 hover:bg-primary/[0.04] dark:border-white/[0.14] dark:bg-white/[0.03] dark:hover:border-primary/50'
          }`}
        >
          {/* warm halo while a file hovers over the zone */}
          <AnimatePresence>
            {dragOver && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.25 }}
                aria-hidden
                className="pointer-events-none absolute inset-0 rounded-2xl bg-[radial-gradient(60%_60%_at_50%_50%,rgba(255,120,111,0.16),transparent_70%)]"
              />
            )}
          </AnimatePresence>

          <input
            ref={inputRef}
            type="file"
            className="sr-only"
            aria-label="File input"
            onChange={(e) => pickFile(e.target.files?.[0] ?? null)}
          />

          <AnimatePresence mode="wait" initial={false}>
            {file && meta ? (
              <motion.div
                key="picked"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.18 }}
                className="flex w-full items-center gap-3 rounded-xl bg-black/[0.04] p-3 text-left dark:bg-white/[0.06]"
              >
                <span className={`icon-tile h-10 w-10 shrink-0 ${meta.tile}`}>
                  <meta.Icon className="h-5 w-5" aria-hidden />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium" title={file.name}>
                    {file.name}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {formatBytes(file.size)} ·{' '}
                    <span className="uppercase">
                      .{getExtension(file.name) || 'file'}
                    </span>
                  </p>
                </div>
                <Button
                  size="icon"
                  variant="ghost"
                  aria-label="Remove selected file"
                  onClick={(e) => {
                    e.stopPropagation()
                    setFile(null)
                    if (inputRef.current) inputRef.current.value = ''
                  }}
                  className="h-9 w-9 rounded-xl"
                >
                  <X className="h-4 w-4" aria-hidden />
                </Button>
              </motion.div>
            ) : (
              <motion.div
                key="idle"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.18 }}
                className="flex flex-col items-center gap-2.5"
              >
                <span
                  className={`icon-tile h-12 w-12 ${
                    dragOver
                      ? 'bg-primary/15 text-primary'
                      : 'bg-black/[0.04] text-muted-foreground dark:bg-white/[0.06]'
                  }`}
                >
                  <CloudUpload
                    className={`h-6 w-6 ${dragOver ? '' : 'float-soft'}`}
                    aria-hidden
                  />
                </span>
                <div>
                  <p className="text-sm font-medium">
                    {dragOver ? 'Drop it right here' : 'Drop a file or click to browse'}
                  </p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Code, CSVs, notes — anything up to {effectiveMaxMb} MB
                  </p>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>

        <div className="flex flex-col gap-3">
          <div className="grid gap-1.5">
            <Label htmlFor="uploader" className="text-xs text-muted-foreground">
              Your name
            </Label>
            <Input
              id="uploader"
              placeholder="e.g. Dev"
              value={uploader}
              onChange={(e) => setUploader(e.target.value)}
              maxLength={60}
              className="h-10 rounded-xl bg-white/60 backdrop-blur-xl dark:bg-white/[0.05]"
            />
          </div>
          <div className="grid flex-1 gap-1.5">
            <Label
              htmlFor="note"
              className="flex items-center gap-1.5 text-xs text-muted-foreground"
            >
              <NotebookPen className="h-3.5 w-3.5" aria-hidden />
              Note — what&apos;s this file?
            </Label>
            <Textarea
              id="note"
              placeholder="e.g. Final pandas part — filters by section and plots averages"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={500}
              className="min-h-20 resize-none rounded-xl bg-white/60 backdrop-blur-xl dark:bg-white/[0.05]"
            />
          </div>
          <Button
            onClick={handleUpload}
            disabled={!file || uploading}
            className="btn-shine h-11 w-full gap-2 rounded-xl"
          >
            {uploading ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
            ) : justUploaded ? (
              <CheckCircle2 className="h-4 w-4" aria-hidden />
            ) : (
              <Upload className="h-4 w-4" aria-hidden />
            )}
            {uploading
              ? progress > 0
                ? `Uploading… ${progress}%`
                : 'Uploading…'
              : justUploaded
                ? 'Uploaded'
                : 'Upload'}
          </Button>
          {/* slim animated progress bar while uploading */}
          <div
            className={`overflow-hidden transition-all duration-300 ${
              uploading ? 'max-h-2 opacity-100' : 'max-h-0 opacity-0'
            }`}
            aria-hidden
          >
            <div className="h-1.5 overflow-hidden rounded-full bg-black/[0.06] dark:bg-white/[0.08]">
              <motion.div
                className="h-full rounded-full bg-gradient-to-r from-primary via-[#FF9A65] to-[#FFC2A5]"
                animate={{ width: `${Math.max(progress, 6)}%` }}
                transition={{ duration: 0.3 }}
              />
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
