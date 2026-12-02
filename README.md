# DNKM — Team File Hub & Live Chat

DNKM is Team DNK's private workspace: share files with notes, chat live,
open everything from anywhere — no more pendrive chaos. Built with Next.js,
Tailwind, and Prisma; deployed on Vercel with a cinematic sunset glass UI
over the team's landscape artwork.

## Setup (one time, required)

The hub is protected by a group passcode that lives **only** in an
environment variable — there is no default in the code on purpose (this
repo is public, a default would leak the passcode).

1. Vercel → your project → **Settings → Environment Variables**
2. Add `HUB_CODE` = your group passcode (e.g. the one your team already uses)
3. **Redeploy** (Deployments → latest → Redeploy)

Without `HUB_CODE` every request is rejected and the gate shows
"Hub is not configured on the server".

For big files (up to 500 MB), also connect a Blob store: Vercel →
**Storage → Create Store → Blob** and link it to the project. It adds
`BLOB_READ_WRITE_TOKEN` automatically. Files then upload straight from
the browser to Blob; Postgres keeps only the metadata.

## Local development

```bash
bun install
bun run db:local   # generates + pushes the SQLite schema (prisma/dev.db)
bun run dev
```

`.env` needs `HUB_CODE` (see `.env.example`). The committed
`prisma/schema.prisma` uses PostgreSQL for Vercel; local dev uses
`prisma/schema.local.prisma` via `db:local`.

## How it works

- **Passcode gate** — one shared passcode, stored on your device after the
  first unlock; every API call checks it (timing-safe) and IPs that fail
  too many attempts get paused for a minute.
- **Files** — upload with a note, stream large files straight to Vercel
  Blob, preview code/text files, download with one click.
- **Chat** — live over Server-Sent Events (instant push, no polling lag);
  falls back to adaptive polling if the network can't hold a stream. Edit
  or delete your own messages (delete is two-tap, so no accidents).
- **Presence** — an open chat connection means online; typing indicators
  expire on their own.
