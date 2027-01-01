# AlphaTex for book transcriptions (alphaTab 1.8.1)

Everything below was verified with `scripts/validate_alphatex.mjs` against the
app's own alphaTab. An unknown effect name is a hard parse error, so the
validator catches typos. Effects in the wrong place, and wrong frets, are
not caught: use `--dump` and the render for those.

## Skeleton (house style)

```
\instrument 30
\tempo 96
\tuning (e4 b3 g3 d3 a2 d2)
.
\section ("A" "Intro") (0.6{pm} 0.5{pm} 0.4{pm}).8{sd ch "D5"} (0.6{pm} 0.5{pm} 0.4{pm}).8{sd} ... |
(2.6 4.5).4{d sd ch "F#5"} ...
```

- `\instrument 30` (distortion guitar) when the book prints "dist." over the
  music. Otherwise leave it out.
- `\tempo N`, then a line with `.`.
- `\tuning (…)` only for a non-standard tuning. Write it high string first,
  **in parentheses**. Drop D is `(e4 b3 g3 d3 a2 d2)`; E♭ standard is
  `(eb4 bb3 gb3 db3 ab2 eb2)`. Named tunings like `dropD` are rejected.
- Write a duration on every beat (`.8`, `.16`). A bare beat inherits the
  previous duration, which silently goes wrong after an edit.
- One bar per line, ending in `|`.

**Transcribe everything the book prints that alphaTab can show:** pick
strokes, chord names, P.M., accents, vibrato, slides, bends, sections,
repeats and endings. A right-hand letter with no token (hybrid-picking "P",
"m", "a") goes in as text: `{txt "P"}`.

## Notes, chords, rests

| Write | Means |
|---|---|
| `5.3.8` | fret 5, string 3, eighth note. Strings: 1 = high e … 6 = low E |
| `(2.6 4.5 4.4).4` | chord (power chords are written this way) |
| `r.8` | rest |
| `-.6.4` | tie: the fret comes from the previous note on string 6. A tie with no earlier note on that string silently becomes an open string |
| `(-.6 -.5 -.4).8` | tied chord |
| `0.5{x}.16`, `(0.5{x} 0.4{x} 0.3{x}).16` | dead/muted strum ("x" in the tab) |

## Durations

| Write | Means |
|---|---|
| `.1 .2 .4 .8 .16 .32` | whole … 32nd |
| `.4{d}` | dotted. Goes on every dotted beat, never inherited |
| `.8{tu 3}` | triplet. `{tu 3}` goes on EVERY beat of the group (sextuplet `{tu 6}`) |
| `.8{tu (5 2)}`, `.16{tu (13 8)}` | custom tuplets take parentheses (`{tu 13}` is rejected). `{tu 7}` and `{tu (13 8)}` don't divide alphaTab's ticks evenly, so the bar comes out a few ticks short: put `\ac` on it or the validator fails it |
| `5.3.16{gr}` | grace note before the beat (keep it short: `.16`/`.32`) |
| `7.3{sl}.32{gr ob}` | on-beat grace. Use it for a grace on the FIRST beat of a bar: a plain `{gr}` there borrows its time from the previous bar, and the validator fails both bars |

## Hammer-ons, pull-offs, slides: on the note the arc STARTS from

```
7.6{h}.16 8.6{h}.16 9.6{h}.16 10.6.16     7→8→9→10: three arcs, last note bare
10.2{h}.16 9.2{h}.16 8.2{h}.16 7.2.16     pull-offs, same rule
5.3{sl}.8 7.3.8                           legato slide 5→7
```

alphaTab links a `{h}`/`{sl}` note to the NEXT note on that string, up to
3 bars ahead. A `{h}` on the last note of a legato group therefore joins it
to the next picked note on that string, which turns that note into a
pull-off. Check every arc in `--dump`: `{h}` = arc starts, `{<h}` = arc ends.

## Note effects (inside the note's braces: `5.3{h pm}.8`)

| Effect | Write |
|---|---|
| hammer-on AND pull-off (same token) | `{h}` on the arc's start note |
| slide (legato / shift) | `{sl}` / `{ss}` on the start note |
| slide in from below / above | `{sib}` / `{sia}` |
| slide out down / up | `{sod}` / `{sou}` |
| palm mute | `{pm}` on every muted note (P.M. - - - covers several) |
| staccato (dot BELOW the number) | `{st}` |
| let ring | `{lr}` |
| vibrato / wide vibrato | `{v}` / `{vw}` |
| bend, in quarter tones | `{b (0 2)}` ½, `{b (0 4)}` full, `{b (0 4 0)}` bend-release |
| quick bend (a grace-note bend: the target sounds on the beat) | `{b (fast 0 4)}`. The style goes INSIDE the parentheses; `{b fast (0 4)}` is rejected. A plain bend glides across the whole note |
| pre-bend (grace in parentheses + straight arrow) / pre-bend and release | `{b (prebend 4 4)}` / `{b (prebendrelease 4 0)}` |
| ghost note "(5)" | `{g}` |
| dead note on a held note | write it untied (`5.3{x}`): a tie `-.3{x}` drops the x |
| natural / artificial / pinch harmonic | `{nh}` / `{ah 12}` / `{ph}` |
| tapped harmonic (T.H.) | `7.4{th 12}`: N = frets ABOVE the held note, renders "7 <19>". `{nh}` above fret 24 renders wrongly |
| tap (right hand) / left-hand tap | `{tt}` / `{lht}` |
| accent / heavy accent | `{ac}` / `{hac}` |
| trill to fret 7 | `{tr (7 16)}` |
| fingering (left / right hand) | `{lf 2}` / `{rf 1}`. alphaTab counts the thumb as 1, so the book's finger N (1 = index … 4 = pinky) is `{lf N+1}`: `{lf 1}` renders "t". Leave open strings (0) bare |

**Never write `{t}` for tap.** `{t}` and `{-}` make a TIE.

## Beat effects (after the duration: `5.3.8{sd}`)

| Effect | Write |
|---|---|
| pick stroke down ⊓ / up V | `{sd}` / `{su}` |
| strummed chord, down / up | `{bd}` / `{bu}` on the chord beat: draws the strum arrow and plays it as a strum. The arrows follow Guitar Pro: a down strum points UP the tab (toward string 1), an up strum points down. `--dump` lists neither; check the render |
| chord name above | `{ch "F#5"}` (on the first beat under the name; ♭ → `b`: `"Ab5"`) |
| text above | `{txt "P"}`, `{txt "accel."}` (there is no accelerando; write it as text) |
| crescendo / decrescendo hairpin | `{cre}` / `{dec}` on every beat under it |
| dynamics | `{dy ff}` |
| fermata | `{fermata (medium 1)}` |
| tremolo picking | `{tp 16}` |

Several at once: `{sd ch "A5"}`.

## Bends and releases (Stetina-style)

```
10.2{b (0 2)}.4{d} -.2{b (2 0) h}.16 8.2.16   bend ½, release by tie (unpicked), pull-off to 8
22.1{b (2 4)}.8                                already bent, picked, pushed further
17.1.8 -.1{b (0 4)}.4                          bend on the tied continuation
```

## Whammy bar (beat effect `tb`; verified in Metal Guitar Tricks, Dec 2026)

```
5.3.8{tb (0 -4 0)}        dip: down 1 step and back (values in QUARTER tones)
0.6.2{tb (0 -24)}         dive: down 6 steps (the render labels whole tones)
7.3.8{tb (0 8 0)}         "backwards" dip: pull up and back
5.3.4{tb (dip 0 -4 0)}    type word goes INSIDE the parentheses; `{tb dip (…)}` warns
5.3{nh t}.4               tie a harmonic this way; a plain `-.3` drops the harmonic
```

- `--dump` does not list `tb`, so check a whammy tab's render.
- alphaTab ignores a dip or dive on a note that also holds a bend. It draws
  it but doesn't play it.
- "Shake" or "flicker the bar" has no sign: wide vibrato plus `{txt}`.

## Bars: time, repeats, endings, sections (at the START of the bar)

| Write | Means |
|---|---|
| `\ts (3 4)` | time signature. Always use parentheses: `\ts 3 4` gives a warning and is read wrongly. `\tempo` is always in quarter notes: 6/8 at dotted-quarter 60 is `\tempo 90`, cut time at half-note 90 is `\tempo 180` |
| `\ks G` | key signature as the book prints it (`G` = one sharp, `F` = one flat); notation staff only |
| `\tf triplet8th` | "Shuffle" / swung 8ths: draws the ♫ = ♩♪³ sign and swings playback. Write the 8ths straight; also add `{txt "Shuffle"}` when the book prints the word. "Sixteenth Shuffle" is `\tf triplet16th` |
| `\ro` | repeat open (put it on bar 1 when the book only implies "from the top") |
| `\rc 2` | repeat close, play twice in total (`\rc 4` = four times) |
| `\ae (1 2)` | ending for passes 1 and 2. Put it on EVERY bar of a multi-bar ending. `\ae 1 2` silently means ending 1 only |
| endings "1., 3." / "2., 4." | the book closes a repeat on BOTH endings; alphaTab then plays the wrong order. Put `\rc` only on the last ending that repeats, check `play order` (1 2 1 3 1 2 1 3), and say the missing repeat dots are deliberate |
| `\section ("F" "New Verse")` | rehearsal letter + name |
| `\ac` | short bar: a pickup, a short final bar, or a short 1st ending. Plays at its real length instead of being padded with rests. alphaTab numbers a pickup as bar 1, so its bar numbers run one ahead of the book's |
| `\jump fine` | "Fine" (doesn't change the play order) |

Bars after the last ending need no `\ae`. Check the result with the
validator's `play order:` line. For 2 bars + 1st/2nd endings it reads
`1 2 3 1 2 4`.

## Reading the book

- **Tuning**: look for it in the section heading or the text, which may be
  on an earlier page. Confirm it from the shapes: a power chord written
  0-0-0 on strings 6-5-4 means drop D.
- **Strings**: find the TAB staff's 6 lines. Anchor on a known shape (A5 =
  0-2-2 on strings 5-4-3) when a digit's line is unclear.
- **Stacked digits**: staff lines running through a chord stack can look like
  extra digits ("3 x 2 1" for a three-note chord). Zoom with `crop.py
  --scale 3` and count: every digit sits centred ON a line.
- **Rhythm**: read it from the notation staff (or the rhythm stems on
  rhythm-tab). Check each beat group against its pick strokes: ⊓ V V over one
  beat = 16th-8th-16th.
  - A dot BESIDE a number or notehead = dotted rhythm.
  - A dot BELOW = staccato.
  - In rhythm-tab, a circled fret with a bare stem = half note. Circled with no
    stem = whole note.
  - **Count beams at full zoom.** Transcription-style books (Simon Pratt,
    Fundamental Changes) write exact rhythms, including 32nd notes. A short
    stub beam on one side of a stem adds a level: 8th beam + stub = 16th,
    16th beams + stub = 32nd. Rests count by hooks: 1 = 8th, 2 = 16th,
    3 = 32nd. Zoom with `crop.py --scale 1.5`. If a beat doesn't add up, a
    stub or hook was missed.
  - Don't try to settle a rhythm from the recording when it has a backing
    band: drums and bass put note onsets on every beat.
- **Arcs**: an arc between DIFFERENT frets on one string = hammer-on/pull-off.
  Put `{h}` on every note of the run except the last. An arc between the SAME
  fret = tie (`-`). H / P letters confirm it.
- **Stetina books**:
  - The CD track number is the number in a black DIAMOND (◆43) by a section
    heading; it equals `trackNumber` in tracks.tsv. Numbers in black CIRCLES
    beside systems (105, 106) are figure numbers, which become the tab names.
  - Small x's printed beside notes are fret-hand muting marks, not notes, so
    leave them out. An x ON a line is a dead note (`{x}`).
  - **Metal Lead Guitar Primer** has no diamonds: the circled number is the
    example number (tab name), and the tracks' markers already name them
    (`9@0.5 10@20.3`). Examples 1–43 and the solos print TAB only ("copy
    the timing by ear"), so rhythm and tempo come from the recording. Many
    of them are played in free time with no count-in.
  - **Metal Rhythm Guitar Vol. 1/2** (songs with a backing track): one tab
    per lettered section ("A - Intro"), saved on BOTH the full-mix and the
    backing track. Where the book writes two guitars, one tab per guitar:
    "A - Intro (Gtr 1)" / "A - Intro (Gtr 2)". A repeat or D.S. that spans
    sections can't live in one tab: leave it out and say so. Vol. 2's
    printed page = PDF page − 1; Vol. 1's are equal.
  - **Total Rock Guitar** (22 songs, all tabbed Dec 2026; printed page = PDF
    page + 1): only the full mixes (even CD tracks) are in the app, so every
    tab goes on that one track. One tab per lettered section
    (`B - Verse`, `D - Guitar Solo (Gtr 2)`); a section that only says
    "Gtr 1: w/ Rhy. Fig. 1" adds no tab for that guitar.
    - **Repeats can span sections.** A closing sign with no opening sign in a
      mid-song section may go back to the TOP of the song (Rockabillity B,
      Mindjammer B), and an opening sign may close several sections later
      (Death Match, Atlantis, Strummer). Check the song's form on the
      recording before putting `\ro` on a section's first bar; leave a
      spanning repeat out and say so.
    - The scans are blackened and warped along the binding: 5s there look
      like 6s, and repeat signs or whole bars can vanish. Check against the
      chord name, the notation and the recording.
    - Rhythm slashes: strum the voicings from the song's chord diagrams.
      A second, bracketed picking row is an optional alternative; tab the
      first row only. A guitar printed without TAB gives its frets as a
      circled string number plus "Nfr" above the notes.
    - "Half-Time Feel" / "Double Time Feel" without a new ♩ = N is a drum
      feel: keep the tempo, add `{txt}`. "Double Time ♩ = 166" is a real
      tempo change.
- **Beginner Metal Guitar** (LearnToPlayMusic): an **x below the TAB
  numbers is a right-hand (palm) mute** of that strum (book p.14), NOT a dead
  note: write `{pm}` on the chord's notes and leave the x out. "etc." after
  the first bar's marks (accents, x's) means the pattern carries on.
- **Progressive Guitar For Beginners** (LearnToPlayMusic, video-only):
  - A boxed rhythm (V V V 4) gives the strum pattern for chord parts. Here V
    is a DOWN strum (not an up-stroke): solid V = quarter, hollow V = half
    (or whole) strum, a grey number = a beat held, ∧ = up strum. Write the
    strums as `{bd}` (V) and `{bu}` (∧) chords; "2 + 3 + 4" under V∧V∧V means
    eighths on 2-+-3-+ and a quarter on 4.
  - Chord parts use the book's own diagrams, including which strings to
    strum: C 0 3 2 0 1 0 (all six), D7 x 0 0 2 1 2 (not the 6th), G7
    3 2 0 0 0 1, E7 0 2 0 1 0 0, A7 0 0 2 0 2 0 (all six). Find a new chord's
    diagram on the page where it is introduced.
  - "Song - Notes" and "Song - Chords" are separate videos: the melody tab
    goes on the Notes video, the strum tab on the Chords one. "Part 1" /
    "Part 2" videos are duets: guitar I and guitar II over the whole piece.
  - Tab names: the song title plus the video's suffix ("Molly Malone -
    Notes"); an untitled example, or a heading that only describes it
    ("12-Bar Blues in the Key of G"), is the video number ("14", "31 -
    Chords").
  - A dashed V (silent strum) keeps the chord ringing: write a tied chord
    `(-.1 -.2 …).8`, not a rest. Only when the chord changes on it is it a
    rest (the hand leaves the strings).
  - ♩ V ♩ V / ♩ V V boxes are bass-note patterns: the chord's root as a
    single note, then `{bd}` strums of the top three strings.
  - Flats: alphaTab spells black keys as sharps. Add `{acc b}` where the
    book prints a flat (`1.5{acc b}.4`), and only there.
  - One-bar patterns: the videos loop them; the tab keeps what the book
    prints (no repeat unless one is printed).
  - The videos often end with an extra strum after the last printed bar;
    leave it out.
- **Lead Guitar Method** (LearnToPlayMusic "Progressive Lead Guitar", video-only;
  printed page = PDF page − 2): the ▶ number ("7.") is the video number. Under
  the TAB: "Pick Motion" V = down stroke (`{sd}`), "Fingering" → `{lf N+1}`.
  Curves between scale notes 3–4 and 7–8 in the scale examples mark the
  semitones, not slurs. "%" repeat-bars are written out. Examples 90–110
  (Appendix 6) are chord charts with no notes and no videos.
- **Fundamental Changes books** (Chris Brooks, Rob Thorpe, Joseph Alexander,
  Levi Clay):
  - The audio starts with 4 count-in clicks, and often plays the example
    twice: once slowly, then (after more clicks) at full speed.
  - ⊓/V between the staves are pick strokes; "P" is a finger stroke in
    hybrid picking (`{txt "P"}`).
  - **Guided Practice Routines – Foundation Level** (Levi Clay; all 125 examples
    tabbed Dec 2026; readable text layer, captions print no tempo): one track
    per routine, its examples played back to back over a click and band with
    no silences between them. Each example loops at one tempo, or slow then fast
    (3d/3e 100→120, 6b–6d 120→160, 6k–6l 160→200, most of R8 120→160: tab the
    fast one). `estimate_tempo` reports false count-ins all along and halves or
    doubles the tempo (9l, 10b): take the tempo from one loop's length
    (beats ÷ seconds × 60). Markers are the user's style: one per example, named
    by its CAPITAL letter ("A" = 1a). Several examples print an opening repeat
    sign with no closing one: keep `\ro` only.
  - **100 Classic Metal Licks For Guitar** (Chris Zoupa; all 100 tabbed Dec
    2026; same engraving and readable text layer as Ultimate Shred Machine):
    each track is 4 clicks then one 4-bar lick; every lick in a chapter shares
    the chapter's tempo (measure the click spacing; `tempo ~` overshoots, e.g.
    165 for 160). The TAB hides tied notes: a bend's arrow running over a
    "(10)" or a parenthesised notehead is a bend held over a tie, so bend on the
    shown note and hold it with `-.N{b (4 4)}`. Straight arrow = pre-bend,
    curved = bend. X chords sit at open-string pitch (fret 0 `{x}`). The low
    T-A-B clef letters make string-2 digits look like string 1: find the six
    lines first. System boxes cut off high notes and labels: re-crop.
  - **Ultimate Shred Machine** (Chris Zoupa; all 116 examples tabbed Dec 2026):
    the PDF is engraved and its **text layer is readable**:
    `gs -q -dNOPAUSE -dBATCH -sDEVICE=txtwrite -sOutputFile=OUT/p%03d.txt <pdf>`
    gives every page's prose, and the captions ("Example 1a: … @ 80bpm") map
    examples to pages. Captions often sit at a page foot with the music
    overleaf. No time signature is printed: count each bar (many are 3/4,
    some 5/4 or 7/8). Some examples number their bars from 2; don't add a
    blank bar. The recordings count in for two bars and often play the
    example twice at the SAME tempo (not slow then fast). A caption's pulse
    or BPM can be wrong: take note values from the beams and the tempo from
    the recording (1c 85, 1f 70, 1z7 40, 3i 120). 3l prints straight 16ths
    but the recording plays 16th triplets at 100, so it is `\tempo 150`.
  - **Heavy Metal Rhythm Guitar** (Rob Thorpe; all 125 tracks tabbed Dec 2026):
    the BPM in a track title is the recording's tempo, but in 6/8 and 12/8 it
    counts dotted quarters (×1.5 for `\tempo`), and 5D, 5H, 5J, 7E titles are
    wrong (trust the count-in). Separate "Slow"/"Fast" tracks get the same
    tab at their own tempo; "3M N" is 3M and 3N played together (both tabs on
    it). Labels often sit at the foot of the page before the music.

## How the render differs from the book (expected)

- Tied notes are not repeated in the rendered TAB staff (they show in the
  notation staff, with the tie).
- `\ro` draws a repeat-open sign that the book may only imply.
- The tuning name ("Guitar Standard Tuning") and the tempo are printed above
  the score.
