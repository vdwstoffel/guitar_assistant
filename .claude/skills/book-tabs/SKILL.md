---
name: book-tabs
description: Use when the user wants guitar tabs made from one of their method books in the guitar assistant app - names a book and pages ("Legato Guitar Technique Mastery p. 20-22"), an example or figure ("Example 2g", "fig 106"), a track, lesson video or exercise number without a page ("Progressive Guitar For Beginners 43 and 44"), or pastes a screenshot of tablature to turn into a playable tab on a lesson track or lesson video. Also /book-tabs <book> <pages>.
---

# Book pages → playable tabs

Turn notation in a book's PDF into AlphaTex tabs on the matching lesson tracks
or lesson videos, each one checked against the page before it is saved. A
video holds tabs exactly like an audio track (and its speed can follow them);
"track" below means either unless it says otherwise.

Run every command from the repo root (`$SKILL` is relative to it), and give
every file you create an **absolute path**.
- `$SKILL` = `.claude/skills/book-tabs`
- `$OUT` = `<session scratchpad>/book-tabs`
- `$DIR` = the `DIR` line that step 1 prints (`$OUT/<book-slug>`)

Read `$SKILL/alphatex-reference.md` before writing the first tab of a session.

## 1. Pages → rendered systems + tracks

```bash
python3 $SKILL/scripts/book_pages.py "<book, or part of its name>" <pages> --out $OUT [--printed]
python3 $SKILL/scripts/book_pages.py "<book, or part of its name>" --track "<43,44>" --out $OUT
```

**When the user names tracks, videos or exercise numbers but no page**, use
`--track` and don't ask for the page. It takes comma-separated numbers (the
track/video number in the app's list) or title words (`"Aura Lee"`,
`"Example 2g"`), prints a `FOUND` line for each with the page the app has
assigned it, and renders those pages.
- In a video-only book (Progressive Guitar For Beginners) the exercise number
  printed by the ▶ icon is the video number: "43" → `--track 43`.
- **Check that each page shows the exercise** (its number or label) before
  transcribing. If it doesn't, the assignment is off: render the pages either
  side to find it, and tell the user which page it really is on.
- An audio track may hold several examples over several pages: its page is
  where it starts. Render the following pages until the label appears.
- `NO PAGE assigned` or no match → ask the user for the page. Many audio
  books have no pages assigned at all.
- The user named pages too, and they disagree with `FOUND`? Say so, and go
  with the page that shows the exercise.

`<pages>` (when the user names pages): `21`, `20-22` or `20,24`. Without `--printed` they are **PDF
pages**: what the app's PDF viewer shows, and what `Track.pdfPage` stores.

**Which numbering the user means:**
- They say "book page" / "printed page" → `--printed`. They say "app page" /
  "PDF page" → plain.
- Otherwise use their preference saved in memory. If none is saved, ask once
  and save the answer.
- `--printed` needs the book's offset. If none is saved, the script says how
  to get it: render the page plain, read the printed number on it, re-run
  with `--offset`. The offset is saved, so each book needs this only once.

The script prints the book, `DIR`, the page numbers both ways once the offset
is known, and the tracks and videos already mapped to these pages (with
duration and markers). For each page it writes into `$DIR`:

| File | Use |
|---|---|
| `pNNN-systems.png` | the page with each detected system boxed S1, S2…: **read this first** |
| `pNNN-sK.png` | one system at full resolution, straightened: **transcribe from these** |
| `pNNN-preview.png` | the page without boxes |
| `pNNN.png` | full page at full resolution, for `crop.py` |
| `tracks.tsv` | every track and video: kind (`track`/`video`), id, trackNumber, title, pdfPage, tempo, duration, markers (name@seconds), existing tabs |

Compare the boxes with the page:
- Boxes around chord or fretboard diagrams are not exercises; skip them.
- Each box must hold the whole system: notation staff, TAB staff, and the
  markings above and below them.
- If an exercise has no box, or its box cuts a staff off, cut it yourself:
`python3 $SKILL/scripts/crop.py $DIR/pNNN.png TOP BOTTOM -o $DIR/<name>-crop.png`
(fractions of the page height, read off the preview).

## 2. Example → track → tab name

For every exercise on the pages, take the book's own label and find its
track or video in `tracks.tsv`, in this order:

1. **Title matches the label**: "Example 2g" → track "Example 2g". Range
   titles count too: "Audio Examples 10a 10d" holds 10a–10d.
2. **CD-track icon**: a number by a section heading (Stetina: in a black
   diamond, ◆43) → `trackNumber` 43. Numbers in black circles beside systems
   are figure numbers (the tab names), not tracks.
3. **Page mapping**: the track mapped to this page, or the last one mapped
   before it (the script prints both). A track's markers often name its
   figures ("107@33.5").
4. Still unsure → ask the user. Never guess a track.

In a video-only book (e.g. Progressive Guitar For Beginners), each exercise is
one short video: match it by title and `pdfPage`, the way rule 3 does.

Tab name = the book's label, short:

| Book prints | Tab name |
|---|---|
| Example 2g | `2g` |
| Figure 106 | `106` |
| a song section | `F - New Verse`, `Chorus Pt 1` (title case) |

Skip an exercise whose track already has a tab of that name; list it in the
report.

**Splitting a long example into chunks** (e.g. "split it every 4 bars"):
- One tab per chunk, named `Bars 1-4`, `Bars 5-8`… The track name already
  says which example it is.
- Number the bars yourself, page by page. Systems don't all hold the same
  number of bars (one may hold three).
- A leftover bar or two joins the last chunk (`Bars 21-25`) instead of
  becoming a tab of its own.
- A note tied across a chunk boundary starts the next chunk as a picked note
  (`14.4.8`, not `-.4.8`; a tie with nothing before it silently becomes an
  open string). Mention it in the report.

Render the previous page too when:
- the first system on a page has no label (the exercise began earlier), or
- the shapes show a non-standard tuning that this page doesn't explain.

## 3. Tempo

Use the recording's tempo, so "link speed to tabs" works. In order of
preference:
1. a tempo printed on the page (♩ = 120)
2. the track's `tempo` column in `tracks.tsv` (always empty for videos)
3. `python3 $SKILL/scripts/estimate_tempo.py <track or video id>` (it reads a
   video's sound straight from the file):
   - **A `count-in at` line is the most reliable answer.** Use it over the
     `tempo ~` line, which syncopated riffs can fool. When the two agree
     within 2 BPM, take the `tempo ~` value: it averages over more notes.
   - Two count-ins, the second about twice as fast = a slow pass, then a
     fast pass. **Use the fast pass's tempo** (the user's choice: the slow
     pass is only the run-up), and mention the slow pass in the report. The
     same goes for a figure played slowly and then again faster with no
     count-in: measure the fast pass from its note onsets.
   - On a track that holds several examples, point `--start` a few seconds
     before the example's marker in `tracks.tsv` (the count-in comes before
     the marker) and use `--seconds 15`.
   - No count-in found: choose among the `tempo ~` line and its ½×/2× by
     comparing the validator's `length at 100%` with the track's duration in
     `tracks.tsv` (for a track that holds just this example).

Round to a whole BPM. Keep the book's repeats even when the recording plays a
pass without them.

## 4. Transcribe → validate → compare → save

Do this for each exercise. Files live in `$DIR`.

1. **Write** `$DIR/<name>.tex`, following the house style and reading rules
   in the reference.
   - Transcribe everything the notation prints that alphaTab can show (pick
     strokes, chord names, P.M., accents…).
   - Where the book's prose disagrees with its notation, follow the notation
     and mention it in the report. Instructions that appear only in the prose
     (a fingering, "use a light pick stroke") stay out of the tab.
   - Zoom into dense bars with `crop.py --scale 3`.
2. **Validate**:
   `node $SKILL/scripts/validate_alphatex.mjs $DIR/<name>.tex --dump`
   - It must print `OK`.
   - `play order:` must match the book's repeats and endings.
   - `--dump` lists every beat as alphaTab read it, with its effects. Check
     it bar by bar against the crop, especially every arc: `{h}` starts an
     arc, `{<h}` ends one.
3. **Render and compare**:
   `node $SKILL/scripts/render_tab.mjs $DIR/<name>.tex $DIR/<name>.png`
   - Read the PNG next to the system crop. Check every bar's frets, strings,
     rhythm and markings.
   - The reference's last section lists differences that are expected.
   - Fix, then repeat steps 2–3 until they match.
4. **Save**:
   `python3 $SKILL/scripts/post_tab.py <track or video id> "<name>" $DIR/<name>.tex --set-page <PDF page>`
   - It re-runs the validator, and refuses a failing tab or a duplicate name.
   - `--replace` overwrites a tab on purpose.
   - `--set-page`: give the page where the track's material starts. It only
     fills an empty `pdfPage`, and it prints what it did or would do (also
     with `--dry-run`).
   - `--page N` is the TAB's own page (works with `--replace`); `--set-page`
     is the track's. In a tab book (`Practise from tabs` on) always pass
     `--page` with the PDF page the exercise is printed on: the book lists
     its tabs by it.

If the user pasted a screenshot instead of naming pages: save it to `$OUT`,
ask which book/track it belongs to if they didn't say, crop it with
`crop.py`, then follow steps 3–4.

## 5. Markers on a recording that holds several exercises

Give each recorded exercise a marker named exactly like its tab ("17"), so
the user can jump to it (the user liked this, 2026-12-26). Place it about
0.5 s before the exercise's first note, which is just after its count-in. An
exercise played slow then fast gets one marker, at the first pass.

1. **Find the exercises:**
   `$OUT/venv/bin/python $SKILL/scripts/segments.py <track id>` (it needs
   numpy, and its docstring says how to set that up).
   - It lists each sounding stretch with its opening pitches. E2 A2 D3 G3 B3
     E4 are the open strings, and count-in clicks show as ~0.15 s stretches
     with no pitch.
   - Match the stretches to exercises by their opening notes and by book
     order. Exercises not on the recording are simply missing from it, even
     when the book prints a cassette or CD icon.
   - Tune `--db` / `--gap` if stretches merge or split.
2. **Save the markers:**
   `python3 $SKILL/scripts/marker.py add <track id> "<name>" <seconds>`
   (also `list`, `update … [--rename NEW]`, `rename`).
   - Markers the user made are theirs. Rename one only when its name doesn't
     match the book's label, move it only when it is clearly on the wrong
     exercise, and never delete one. Report every change.

## 6. Report

One line per exercise: label → track → tab name, tempo, bar count. Then:
- markers added, renamed or moved (old → new)
- skipped items and anything you were unsure of (with the bar)
- the pages as `PDF p.21 (printed p.20)`
- a reminder to listen through once: a wrong fret still validates.

## Common mistakes

| Mistake | Instead |
|---|---|
| `{h}` on the note an arc ends on | `{h}` on the start note: `7.6{h} 8.6{h} 9.6`. On the last note it links to the next picked note |
| Building JSON or AlphaTex in zsh (`echo`, `printf`, `curl -d`) | zsh turns `\t`/`\r` into control characters. Write .tex files with the Write tool or Python; save with `post_tab.py` |
| `{t}` for tap | `{t}` is a tie. Tap is `{tt}`, left-hand tap `{lht}` |
| `\ts 3 4`, `\ae 1 2`, `\tuning e4 …` | `\ts (3 4)`, `\ae (1 2)`, `\tuning (e4 …)` |
| `{tu 3}` on the first beat only | on every beat of the triplet |
| Trusting `tempo ~` over the count-in | use the `count-in at` tempo |
| Copying repeated bars out | `\ro` / `\rc N` / `\ae`, then check `play order` |
| Saving before comparing the render | render, compare, then save |
| Reading frets from the preview | previews are for layout; transcribe from `pNNN-sK.png` crops |
