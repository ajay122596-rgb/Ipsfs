'use client'

import { format, parseISO } from 'date-fns'
import { AnimatePresence, motion } from 'framer-motion'
import {
  ArrowDownWideNarrow,
  CalendarDays,
  Download,
  Eye,
  Inbox,
  LayoutGrid,
  List,
  Loader2,
  NotebookPen,
  SearchX,
  Trash2,
  User,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { useToast } from '@/hooks/use-toast'
import { kindMetaFor } from '@/components/hub/file-kind'
import {
  type HubFile,
  apiFetch,
  downloadFile,
  formatBytes,
  getExtension,
  isPreviewable,
} from '@/lib/hub-client'

interface FileListProps {
  files: HubFile[]
  loading: boolean
  onChanged: () => void
  onPreview: (file: HubFile) => void
  onUnauthorized: () => void
}

type SortKey = 'newest' | 'oldest' | 'largest' | 'name'
type ViewMode = 'grid' | 'list'

const SORT_LABELS: Record<SortKey, string> = {
  newest: 'Newest first',
  oldest: 'Oldest first',
  largest: 'Largest',
  name: 'Name A–Z',
}

function FileSkeletons() {
  return (
    <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {[0, 1, 2].map((i) => (
        <li
          key={i}
          className="flex flex-col gap-3 rounded-2xl border border-black/[0.05] bg-white/45 p-4 dark:border-white/[0.07] dark:bg-white/[0.03]"
        >
          <div className="flex items-center gap-3">
            <div className="shimmer h-10 w-10 shrink-0 rounded-xl" />
            <div className="flex-1 space-y-2">
              <div className="shimmer h-3.5 w-3/4 rounded-md" />
              <div className="shimmer h-2.5 w-1/2 rounded-md" />
            </div>
          </div>
          <div className="shimmer h-2.5 w-2/3 rounded-md" />
          <div className="flex items-center justify-between">
            <div className="shimmer h-2.5 w-24 rounded-md" />
            <div className="shimmer h-2.5 w-16 rounded-md" />
          </div>
        </li>
      ))}
    </ul>
  )
}

export function FileList({
  files,
  loading,
  onChanged,
  onPreview,
  onUnauthorized,
}: FileListProps) {
  const { toast } = useToast()
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState<SortKey>('newest')
  const [typeFilter, setTypeFilter] = useState<string>('all')
  const [view, setView] = useState<ViewMode>('grid')
  const [deleting, setDeleting] = useState<HubFile | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)

  // type chips derived from what the team actually uploaded (top 6 types)
  const typeChips = useMemo(() => {
    const counts = new Map<string, number>()
    for (const f of files) {
      const ext = getExtension(f.name) || 'file'
      counts.set(ext, (counts.get(ext) ?? 0) + 1)
    }
    return [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([ext, count]) => ({ ext, count }))
  }, [files])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    const list = files.filter((f) => {
      if (typeFilter !== 'all') {
        const ext = getExtension(f.name) || 'file'
        if (ext !== typeFilter) return false
      }
      if (!q) return true
      return (
        f.name.toLowerCase().includes(q) ||
        f.note.toLowerCase().includes(q) ||
        f.uploader.toLowerCase().includes(q)
      )
    })
    switch (sort) {
      case 'newest':
        return [...list].sort(
          (a, b) => +parseISO(b.createdAt) - +parseISO(a.createdAt)
        )
      case 'oldest':
        return [...list].sort(
          (a, b) => +parseISO(a.createdAt) - +parseISO(b.createdAt)
        )
      case 'largest':
        return [...list].sort((a, b) => b.size - a.size)
      case 'name':
        return [...list].sort((a, b) =>
          a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })
        )
    }
  }, [files, query, sort, typeFilter])

  async function handleDownload(file: HubFile) {
    setBusyId(file.id)
    try {
      await downloadFile(file)
    } catch {
      toast({
        title: 'Download failed',
        description: "Couldn't fetch the file. Try again.",
        variant: 'destructive',
      })
    } finally {
      setBusyId(null)
    }
  }

  async function handleDelete() {
    if (!deleting) return
    setBusyId(deleting.id)
    try {
      const res = await apiFetch(`/api/files/${deleting.id}`, {
        method: 'DELETE',
      })
      if (res.status === 401) {
        onUnauthorized()
        return
      }
      if (!res.ok) throw new Error()
      toast({ title: 'Deleted', description: `${deleting.name} was removed.` })
      onChanged()
    } catch {
      toast({
        title: 'Delete failed',
        description: "Couldn't delete the file. Try again.",
        variant: 'destructive',
      })
    } finally {
      setBusyId(null)
      setDeleting(null)
    }
  }

  const chipClass = (active: boolean) =>
    `rounded-full border px-3 py-1 text-[11px] font-medium transition-all active:scale-95 ${
      active
        ? 'border-transparent bg-primary text-primary-foreground shadow-[inset_0_1px_0_rgba(255,255,255,0.22)]'
        : 'border-black/[0.08] bg-white/50 text-muted-foreground backdrop-blur-xl hover:bg-white/80 dark:border-white/[0.10] dark:bg-white/[0.05] dark:hover:bg-white/[0.10]'
    }`

  return (
    <section
      aria-label="Shared files"
      className="glass flex flex-col gap-4 rounded-3xl p-4 sm:p-6"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2">
          <Inbox className="h-4 w-4 text-primary" aria-hidden />
          <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
            Shared files
            <span className="ml-2 font-mono text-xs normal-case">
              ({filtered.length}
              {typeFilter !== 'all' || query ? ` of ${files.length}` : ''})
            </span>
          </h2>
        </div>
        <div className="flex items-center gap-2">
          <Input
            placeholder="Search name, note, file…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Search files"
            className="h-9 rounded-xl bg-white/60 backdrop-blur-xl transition-shadow focus-visible:shadow-[0_0_0_3px_rgba(255,120,111,0.12)] sm:max-w-56 dark:bg-white/[0.05]"
          />
          <Select value={sort} onValueChange={(v) => setSort(v as SortKey)}>
            <SelectTrigger
              className="h-9 w-9 shrink-0 gap-0 rounded-xl bg-white/60 px-0 backdrop-blur-xl dark:bg-white/[0.05]"
              aria-label="Sort files"
            >
              <ArrowDownWideNarrow className="h-4 w-4" aria-hidden />
            </SelectTrigger>
            <SelectContent>
              {(Object.keys(SORT_LABELS) as SortKey[]).map((k) => (
                <SelectItem key={k} value={k}>
                  {SORT_LABELS[k]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <div
            role="group"
            aria-label="Toggle layout"
            className="flex items-center rounded-xl border border-black/[0.08] bg-white/60 p-0.5 backdrop-blur-xl dark:border-white/[0.10] dark:bg-white/[0.05]"
          >
            <button
              type="button"
              onClick={() => setView('grid')}
              aria-label="Grid view"
              aria-pressed={view === 'grid'}
              className={`flex h-8 w-8 items-center justify-center rounded-lg transition-all ${
                view === 'grid'
                  ? 'bg-primary/15 text-primary'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <LayoutGrid className="h-4 w-4" aria-hidden />
            </button>
            <button
              type="button"
              onClick={() => setView('list')}
              aria-label="List view"
              aria-pressed={view === 'list'}
              className={`flex h-8 w-8 items-center justify-center rounded-lg transition-all ${
                view === 'list'
                  ? 'bg-primary/15 text-primary'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <List className="h-4 w-4" aria-hidden />
            </button>
          </div>
        </div>
      </div>

      {typeChips.length > 1 && (
        <div
          className="-mt-1 flex flex-wrap gap-1.5"
          role="group"
          aria-label="Filter by file type"
        >
          <button
            type="button"
            onClick={() => setTypeFilter('all')}
            aria-pressed={typeFilter === 'all'}
            className={chipClass(typeFilter === 'all')}
          >
            All
          </button>
          {typeChips.map(({ ext, count }) => (
            <button
              key={ext}
              type="button"
              onClick={() => setTypeFilter(ext)}
              aria-pressed={typeFilter === ext}
              className={chipClass(typeFilter === ext)}
            >
              .{ext}
              <span className="ml-1 opacity-60">{count}</span>
            </button>
          ))}
        </div>
      )}

      {loading ? (
        <FileSkeletons />
      ) : filtered.length === 0 ? (
        <div className="flex flex-col items-center gap-3 py-14 text-center">
          <div className="relative flex h-16 w-16 items-center justify-center">
            <span
              aria-hidden
              className="absolute inset-0 rounded-full bg-[radial-gradient(60%_60%_at_50%_50%,rgba(255,120,111,0.16),transparent_70%)]"
            />
            <span className="icon-tile relative h-12 w-12 rounded-2xl bg-black/[0.04] dark:bg-white/[0.06]">
              {files.length === 0 ? (
                <Inbox className="h-6 w-6 text-muted-foreground" aria-hidden />
              ) : (
                <SearchX className="h-6 w-6 text-muted-foreground" aria-hidden />
              )}
            </span>
          </div>
          <p className="text-sm font-medium">
            {files.length === 0
              ? 'Nothing here yet — add the first file.'
              : 'Nothing found.'}
          </p>
          <p className="text-xs text-muted-foreground">
            {files.length === 0
              ? 'Python files, CSVs, notes — use the box above.'
              : 'Try a different keyword or filter.'}
          </p>
        </div>
      ) : (
        <ul
          className={
            view === 'grid'
              ? 'grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3'
              : 'flex flex-col gap-3'
          }
        >
          <AnimatePresence initial={false} mode="popLayout">
            {filtered.map((file) => {
              const meta = kindMetaFor(file.name)
              return (
                <motion.li
                  key={file.id}
                  layout
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.97 }}
                  transition={{
                    duration: 0.25,
                    ease: 'easeOut',
                    layout: { duration: 0.25 },
                  }}
                  className={`group rounded-2xl border border-black/[0.05] bg-white/45 p-3 backdrop-blur-xl transition-all hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-[0_10px_30px_rgba(7,19,33,0.18)] dark:border-white/[0.07] dark:bg-white/[0.03] sm:dark:hover:shadow-[0_10px_30px_rgba(0,0,0,0.4)] ${
                    view === 'list'
                      ? 'flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-4 sm:p-4'
                      : 'flex flex-col gap-3 sm:flex-col'
                  }`}
                >
                  <div
                    className={`flex items-center gap-3 ${
                      view === 'list' ? 'sm:min-w-0 sm:flex-1' : ''
                    }`}
                  >
                    <span className={`icon-tile h-10 w-10 shrink-0 ${meta.tile}`}>
                      <meta.Icon className="h-5 w-5" aria-hidden />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <p
                          className="max-w-full truncate text-sm font-medium"
                          title={file.name}
                        >
                          {file.name}
                        </p>
                        <Badge
                          variant="secondary"
                          className="rounded-full text-[10px]"
                        >
                          {formatBytes(file.size)}
                        </Badge>
                        <Badge
                          variant="outline"
                          className="rounded-full text-[10px] uppercase"
                        >
                          .{getExtension(file.name) || 'file'}
                        </Badge>
                      </div>
                      {file.note ? (
                        <p className="mt-1 flex items-start gap-1.5 text-xs text-muted-foreground">
                          <NotebookPen
                            className="mt-0.5 h-3 w-3 shrink-0"
                            aria-hidden
                          />
                          <span className="min-w-0 break-words">{file.note}</span>
                        </p>
                      ) : (
                        <p className="mt-1 text-xs italic text-muted-foreground/60">
                          No note
                        </p>
                      )}
                    </div>
                  </div>

                  <div
                    className={`flex items-center gap-x-3 gap-y-0.5 text-[11px] text-muted-foreground ${
                      view === 'list' ? 'sm:py-0' : 'pt-0'
                    }`}
                  >
                    <span className="flex items-center gap-1">
                      <User className="h-3 w-3" aria-hidden />
                      {file.uploader}
                    </span>
                    <span className="flex items-center gap-1">
                      <CalendarDays className="h-3 w-3" aria-hidden />
                      {format(parseISO(file.createdAt), 'd MMM yyyy, h:mm a')}
                    </span>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5 self-end sm:self-center">
                    {isPreviewable(file) && (
                      <Button
                        size="icon"
                        variant="ghost"
                        aria-label={`Preview ${file.name}`}
                        className="h-9 w-9 rounded-xl"
                        onClick={() => onPreview(file)}
                      >
                        <Eye className="h-4 w-4" aria-hidden />
                      </Button>
                    )}
                    <Button
                      size="icon"
                      variant="ghost"
                      aria-label={`Download ${file.name}`}
                      className="h-9 w-9 rounded-xl"
                      disabled={busyId === file.id}
                      onClick={() => handleDownload(file)}
                    >
                      {busyId === file.id ? (
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                      ) : (
                        <Download className="h-4 w-4" aria-hidden />
                      )}
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      aria-label={`Delete ${file.name}`}
                      className="h-9 w-9 rounded-xl text-destructive opacity-100 transition-opacity hover:bg-destructive/10 hover:text-destructive focus-visible:opacity-100 md:opacity-0 md:group-hover:opacity-100 md:focus-visible:opacity-100"
                      disabled={busyId === file.id}
                      onClick={() => setDeleting(file)}
                    >
                      <Trash2 className="h-4 w-4" aria-hidden />
                    </Button>
                  </div>
                </motion.li>
              )
            })}
          </AnimatePresence>
        </ul>
      )}

      <AlertDialog
        open={deleting !== null}
        onOpenChange={(open) => !open && setDeleting(null)}
      >
        <AlertDialogContent className="rounded-3xl">
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this file?</AlertDialogTitle>
            <AlertDialogDescription>
              {deleting && (
                <>
                  <span className="font-medium text-foreground">
                    {deleting.name}
                  </span>{' '}
                  will be removed for everyone. This can&apos;t be undone.
                </>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-xl">Keep it</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault()
                handleDelete()
              }}
              className="rounded-xl bg-destructive text-white hover:bg-destructive/90"
            >
              Yes, delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  )
}
