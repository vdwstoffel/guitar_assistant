# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Guitar/Music Assistant - a Next.js 16 web application for managing and practicing guitar exercises, books, and tracks with audio playback, PDF viewing, markers, and a metronome.

**Stack**: Next.js 16 (App Router), React 19, TypeScript 5, Tailwind CSS 4, Prisma ORM with SQLite

## Deployment

**This application runs in Docker.** The Docker setup includes:
- Containerized Next.js application
- Ghostscript for PDF conversion/processing
- Volume mounts for persistent data (database, music files)
- Port mapping: 3000 (host) → 3000 (container)

Use `docker compose up` to start the application. The Docker configuration handles all dependencies and environment setup.

**Always use Docker Compose v2 (`docker compose`), never the v1 `docker-compose` binary.** The v1 binary is broken in this environment and stops the Caddy reverse-proxy container as an "orphan" (which takes HTTPS down). If that happens, restart Caddy with `docker start <caddy-container>`.

**This is a production build with no hot reload.** Whenever a change requires the running app to pick it up, restart the container yourself — no need to ask:
```bash
docker compose restart nextjs-app
```

## Common Commands

```bash
npm run dev          # Start dev server (port 3000)
npm run build        # Production build
npm run lint         # ESLint
npm start            # Production server

# Docker (always v2: `docker compose`, not `docker-compose`)
docker compose up    # Run containerized (includes Ghostscript for PDF conversion)
```

## Architecture

### Terminology (Recent Migration)
The codebase recently migrated naming conventions:
- **Artist → Author** (e.g., book authors, instructors)
- **Album → Book** (e.g., guitar method books, exercise collections)
- **Song → Track** (individual exercises/pieces)

### Key Directories
- `src/app/api/` - API routes for library, books, tracks, markers, videos, streaming
- `src/components/` - React components (BottomPlayer.tsx is the main audio player at ~715 lines)
- `src/lib/prisma.ts` - Prisma client singleton
- `src/types/index.ts` - TypeScript interfaces for Author, Book, Track, Marker, Video, JamTrack, GpSong, TrackTab
- `music/` - Local music files organized by author/book
- `prisma/` - Schema, migrations, and SQLite database

### Data Flow
1. `/api/library/scan` scans `music/` directory and populates database from audio file metadata
2. `/api/library` returns hierarchical data: Authors → Books → Tracks → Markers, plus standalone JamTracks
3. Audio/PDF files are streamed via `/api/audio/[...path]` and `/api/pdf/[...path]`

### Jam Tracks
Standalone play-along tracks (backing tracks, songs) that exist outside the Author → Book hierarchy:
- Stored in `music/JamTracks/` folder, one subfolder per track
- A jam track's notation is a **Guitar Pro file** (`GpSong` with `jamTrackId` set), shown beside the recording. Jam tracks have no PDFs — that was removed in Oct 2026 along with the `JamTrackPdf`/`JamTrackPageFlip` models; page-flip automations are a Lessons feature only (`TrackPageFlip`)
- The recording and the score are both on screen and both bind `Space`; `src/lib/playerFocus.ts` gives the keyboard to whichever was last clicked into, and the other pauses
- API endpoints: `/api/jamtracks/`, `/api/jamtracks/[id]/`, `/api/jamtracks/[id]/markers/`, `/api/jamtracks/[id]/loops/`, `/api/jamtracks/youtube`

### Important: File Uploads
**All content must be uploaded through the application UI.** Do not suggest manually copying files into the music folders. The correct workflow is:
1. Use "Upload Files" button in the sidebar
2. Click "Scan Library" to process uploaded files
3. The application handles file organization automatically

### Client Routing
Single-page app with catch-all route `[[...section]]` supporting sections:
- `library` (default) - main book/track browser
- `videos` - YouTube video playlist
- `metronome` - practice metronome
- `fretboard` - guitar fretboard visualization

URL query params persist library selection state (author/book).

### Database Schema (Prisma)
- **Author** → has many Books
- **Book** → belongs to Author, has PDF path, has many Tracks
- **Track** → has audio file, duration, PDF page reference, completion status, has many Markers
- **Marker** → timestamp annotation on a Track
- **BookVideo** → a lesson video in a Book: markers, playback speed, tabs, and the same "link speed to tabs" switch as Track
- **TrackTab** → a tab scored in the canvas editor, belonging to exactly one lesson Track or one lesson BookVideo (`trackId` / `bookVideoId`; the routes enforce one, see `src/lib/tabOwner.ts`). A GpSong import can hang off a JamTrack, a Track or a BookVideo — at most one
- **Video** → YouTube video with sort order
- **JamTrack** → standalone play-along track with audio, has JamTrackMarkers and JamTrackLoops, and may have a GpSong
- **JamTrackMarker** → timestamp annotation on a JamTrack
- **TrackPageFlip** → maps audio time (seconds) to a PDF page number for automatic page-flipping on a lesson Track

All models use UUID primary keys. Cascade deletes are configured on foreign keys.

## Environment
- `DATABASE_URL` - SQLite path (default: `file:./prisma/guitar_assistant.db`)
- `MUSIC_DIR` - Music directory path (used in Docker)

## Database Safety (IMPORTANT)
**ALWAYS backup the database before running any Prisma migrations.** The user's markers and other data are valuable.

Before running `prisma migrate dev` or any migration command:
```bash
cp prisma/guitar_assistant.db prisma/guitar_assistant.db.backup
```

To restore from backup if something goes wrong:
```bash
cp prisma/guitar_assistant.db.backup prisma/guitar_assistant.db
```

## Documentation
When adding new features, check if they should be documented in [README.md](README.md). Update the Features section or add new sections as appropriate. Keep it short: one bullet per feature, a sentence or two saying what it does. Leave out edge cases, keyboard details and how it works inside; the README was trimmed from ~8,000 words to ~1,200 in Dec 2026 for that reason.

## Task Cleanup
When a feature or task is fully implemented, delete the corresponding file from `tasks/` or `tasks/features/`. Do not leave completed task files around.

## Git Workflow
**Always squash-merge feature branches into `main`.** Do not fast-forward or create merge commits that replay every intermediate commit — it clutters the main history. Collapse the branch into a single commit with a clear summary message:
```bash
git checkout main
git merge --squash <feature-branch>
git commit   # one commit summarizing the whole feature
git branch -D <feature-branch>
```
