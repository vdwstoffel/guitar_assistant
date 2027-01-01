# Guitar Assistant

A self-hosted web app for practising guitar from method books, play-along tracks and tabs: audio with waveforms, the book's PDF alongside, markers and loops, a tab editor, and a metronome.

## Features

### Home
- **Daily practice list**: every book in progress gets a **Revise** row (the exercise finished last) and a **Now** row (the current one), each with tab chips and **Mark complete**, which only works once the exercise plays at 100%. Clicking a row loads its recording and opens the book at its page, right there on Home. A chip opens just the tab.
- **What's left today**: the header counts the rows not finished today (the recording and every tab), and **Next** opens the next thing not played. With nothing loaded, the panel lists what's left, each row with its tab chips. Rows and chips you've already played today are struck through, so a skipped tab stands out.
- **Practise from tabs**: for books recorded as one long take, the book's tabs become its exercises, each with its own chapter, page and progress. Turn it on in the book's Edit dialog.

### Lessons
- **Author → Book → Track** library with chapters, built from audio metadata. Upload audio, PDFs and videos in the app.
- **Progress**: mark tracks and videos as in progress or complete. Edit Book Info → Reset Progress clears a book.
- **Lesson videos**: speed and volume are saved per video. A **Book | Video** switch opens the video printed on the current page, and **Extract audio** turns a video into a track.
- **Tabs on tracks and videos**: every row has tab chips, and a tab opens in a docked window beside the PDF.
- **Link audio speed to tabs** (on by default): a track plays at its slowest tab's speed, never above 100%.

### Audio player
- Waveform display with 10–200% speed saved per track, per-track volume with loudness normalisation, and a choice of output device.
- Markers with lead-in, count-in and stop points. A/B loops can be saved by name.
- Keys: `Space` play/pause, `M` add a marker, `A` set the loop, `P` add a page flip, `←` restart, `+`/`-` volume, `?` list all shortcuts.

### PDF viewer
- The book's page shows alongside the audio. The controls float over the page, so it gets the full height.
- **Page-flip automations** (Lessons only): press `P` during playback and the page turns at that point on later plays.

### Jam Tracks
- Standalone play-along songs: upload audio or import from YouTube, with markers on the waveform.
- A song can have a recording, a Guitar Pro score, or both side by side. `Space` controls whichever one you clicked last.

### Guitar Pro import
- Import `.gp`, `.gp3`, `.gp4`, `.gp5` or `.gpx` files, or a tab straight from a Songsterr link.
- A per-track mixer lets you mute your own part. The score shows one instrument at a time, as tab only (drums keep their notation), and slowing it down doesn't time-stretch any audio.
- **Named sections**: drag across bars and name the riff. Each section keeps its own speed and opens on the part it was made on.
- **Pitch**: shift playback by semitones so a song in another tuning sounds in yours; the tab keeps its frets. Resets on reload.
- Also works on lesson tracks, in the same dock as the tab editor.

### Tab editor
- Type tabs straight onto the score beside the book's PDF, or edit the AlphaTex source directly.
- Plays each note as you write it, and flags and fixes bars that don't add up.
- Select, copy, paste and duplicate; a note menu (right-click or `Enter`); techniques, triplets, repeats and alternate endings; time-signature, tempo and tuning changes; guitar and bass.
- For practice:
  - Loop a dragged section with a one-bar breather between passes.
  - Click and count-in.
  - Speed from 10–200%, saved per tab.
  - **🎯 Trainer** drills the tab once a step below its speed, three times at it and twice above (each count adjustable).
- Press `?` for every key.

### Songs (songwriting)
- Pick a key, scale and tuning, then build a chord progression. The fretboard labels every note by its interval to the chord you click.
- Record riffs with tap tempo, click and count-in, then trim them. Each riff keeps the key and chords it was made over.
- A riff has guitar and bass parts, each with takes, a tab, and quick timing-free tab notes. **Play riff** loops all the parts through a mixer.
- Arrange riffs into songs with sections and lyrics. **Play song** plays the song from start to finish.

### Practice tools
- **Metronome**: 20–300 BPM in 4/4, 3/4, 2/4 or 6/8.
- **Fretboard**:
  - Scale and key overlays, a note trainer, and an exercise generator.
  - Focus on a fret range.
  - A backing-track mixer with YouTube songs or book tracks, tagged by key and scale.
- **Circle of Fifths**.
- **PDF concatenation**: append pages to a book's PDF.

### Videos
- YouTube videos download for offline playback. Sort them into categories and drag to reorder.
- Markers, A/B loops, and speed and volume saved per video, plus a choice of output device.

### Recordings
- Record yourself in the browser from any input, with a level meter. Play back, rename and delete takes.
- **Record with the original**: recording while a track plays keeps the song as well. Play both together, mute either one, and nudge the sync.

## Getting started

```bash
docker compose up -d
```

Open [http://localhost:3000](http://localhost:3000). The image includes Ghostscript, ffmpeg and yt-dlp.

Local development needs Node 20+. PDF conversion and YouTube import only work in the Docker image.

```bash
npm install
npx prisma generate
npx prisma db push
npm run dev
```

### Adding content

Upload everything through the app, never by copying files into `music/`.

- **Books**: click **Upload Files** in the sidebar, then **Scan Library**. To add to an existing book, open it and click **Upload**. A video's number and title come from its filename (`012 - Tapping.mp4` becomes 12, "Tapping").
- **Jam tracks**: use **Upload Files** or **YouTube** on the Jam Tracks page. To add a score, use **Import a Guitar Pro file** or **Import from Songsterr**.

## HTTPS on the local network

Caddy serves the app at `https://192.168.129.153` because microphone recording only works on a secure origin. Caddy signs the certificates with its own CA, so trust that CA once per machine to get rid of the "Your connection is not private" warning.

The quickest way is to open **Tools** and copy the command under "Trust this server's certificate". Or run it yourself:

- **Windows**: in an elevated PowerShell, run `powershell -ExecutionPolicy Bypass -File .\scripts\install-ca.ps1`. Add `-CurrentUser` if you don't have admin rights.
- **Linux / macOS**: run `./scripts/install-ca.sh` (`--skip-system` for browsers only). It needs `libnss3-tools`. Re-run it after installing a new browser.
- **Phones**: open `http://192.168.129.153/rootca.crt`. On iOS, also install it under Settings → General → VPN & Device Management, then trust it under Settings → General → About → Certificate Trust Settings.

Afterwards, fully quit and reopen the browser.

Every machine has to trust the CA again in two cases:
- The `caddy_data` volume is destroyed. Restoring the backup in `~/.local/share/guitar-assistant/caddy-ca/` avoids this.
- The host's IP changes. Update `Caddyfile` and both scripts as well.

## Configuration

| Variable | Default |
|----------|---------|
| `DATABASE_URL` | `file:./prisma/guitar_assistant.db` |
| `MUSIC_DIR` | `./music` |

## Tech stack

Next.js 16 (App Router), React 19, Tailwind CSS 4, Prisma with SQLite, WaveSurfer.js, react-pdf, alphaTab, music-metadata, yt-dlp.

Scripts: `npm run dev`, `build`, `start`, `lint`, `test`.

## License

Private project.
