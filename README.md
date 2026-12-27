# Guitar Assistant

A web application for managing and practicing guitar exercises, method books, and play-along tracks. Features audio playback with waveform visualization, synchronized PDF sheet music viewing, markers, a metronome, and music theory tools.

## Features

### Library Management
- **Author / Book / Track hierarchy** - Organize exercises by author and book, with chapters for structure
- **Automatic metadata scanning** - Audio file metadata is parsed to populate titles, durations, and organization
- **File upload** - Upload audio files, PDFs, and videos through the application UI
- **Progress tracking** - Mark tracks and videos as completed; filter books by "In Progress" status
- **Practise from Home** - Home is a practice screen for the books you are working through. Each book marked In Progress shows a **Revise** row with the one you finished last, then its **Now** exercise (the first track or lesson video in progress, in book order) with a **Mark complete** button. Both rows carry their tabs as chips on the same line, lined up on the right in one column down the list (beside the page and Mark complete), wrapping onto more lines when there are many. On Home a chip's label is shortened (the row's title at the front is dropped, `A - Intro` reads **A** Intro, long names end in "…"), with the full name on hover; the tabs themselves keep their names. A row shows its recording's or video's speed beside the title, and a chip its tab's speed, only when not at 100%; ↗ opens the book in Lessons. Click either row (its title or any empty space on it) and it loads right there — the recording in the player under the list, the book at its page (or the lesson video) in the panel beside it, with a Book | Video | ♫ Tab switch and ✕ to put it away. A tab chip shows that tab in the same panel, with its own player, without loading the recording (a picker beside Tab chooses between an exercise's tabs; with none, Tab shows its Guitar Tabs list so one can be added). While a tab fills the panel the recording's player folds away, paused, and Book brings it back where it was; click the row to load the recording. Lessons keeps its docked tab window. So you can hop between books without leaving Home. **Mark complete** finishes Now and, when nothing else in that book is in progress, marks the next unfinished exercise for you (picking up skipped ones once you reach the end). A row whose recording or video you've played today is greyed out and struck through, as soon as the play is recorded. Every book's Revise and Now (and the Other group) make up the day: the header counts what's left (**3 left today**, or **All played today**), and **Next** loads the next row left after the one on screen, wrapping round; books with either row still to do sort first. With nothing loaded, the panel beside the list shows **Left today** — click one to load it. A tab book's exercises show their chapter ("The Left Hand · 3"). Marking a book In Progress with nothing picked starts its first unfinished exercise; a book left with nothing in progress offers a **Start** button. In Lessons you can still keep several exercises of a book in progress at once; Home shows the first. Jam tracks and YouTube videos in progress form an Other group that opens their own pages. Exercises sharing a number ("Part 1", "Part 2") sort by title everywhere.
- **Practise from tabs** - For books whose recordings are one long take of many exercises, switch on **Practise from tabs** in the book's Edit dialog (Lessons). The book's scored tabs then become its exercises: each is a row with its page and its own in-progress / complete state, and clicking one opens the tab with the click and count-in on, with the PDF turned to its page, without loading the recording. A small 🔊 on the row plays the recording from the exercise's marker (the one named like the tab), keeping the PDF at the exercise's page; a tab you have open stays open. The exercises list under the book's chapters, like songs: each chapter heading counts its exercises done and collapses; move an exercise by dragging it onto a chapter heading (or **Uncategorized**), with the row's **Move to…** menu, or in its Edit dialog. An exercise's chapter is its own, not its recording's. The recordings fold into a collapsed **Recordings (N)** section. Home's Now, Revise and Mark complete work on the exercises, and playing a tab counts as playing that exercise today. With the switch off a book behaves as before. The `book-tabs` skill sets each tab's page (`post_tab.py --page N`).
- **Per-video volume** - Lesson videos each remember their own volume level, saved to the database rather than shared across every video
- **Per-video playback speed** - Lesson videos have the same 10-200% speed control as tracks (presets, 1% steppers, direct entry), saved per video, and the same practice-speed pill on their row (click it to clear)
- **Tab chips in Lessons** - Every track and lesson video row in a book's list shows its tabs as chips lined up on the right beside its icons, with the same short labels as Home (the row's title at the front dropped, `A - Intro` as **A** Intro, the full name on hover). A track's chip loads the track (one already loaded keeps playing where it is) and opens that tab in the docked window beside the book's page; a video's chip opens the tab without selecting the video, as its ♫ does. The rest of the row still selects it. Books set to **Practise from tabs** show none: their tabs are their rows already.
- **Tabs on lesson videos** - A lesson video holds tabs just like an audio track: the **♫** button on the video's row in the lesson list (or beside the video's speed) opens its Guitar Tabs list (score one, or import a Guitar Pro file); hover it to jump straight into one tab. The row's ♫ leaves the book's PDF open, so the tab sits beside the page it came from, and **🔗 Link video speed to tabs** makes the video play at your slowest tab's speed — the same rules as audio. No audio copy of the video is needed. While a tab's practice dock is open, the keyboard belongs to the tab, so Space never starts the video as well. The `book-tabs` skill makes these tabs from the book's pages, taking the tempo from the video's own count-in when the book prints none
- **Book | Video switch** - In a book with lesson videos, a **Book | Video** switch sits in the top-left corner of the book pane. **Video** opens the video printed on the page you are reading (or the one you already picked; on a page without one, the last video before it), and when a page has several, a picker beside the switch lists them. **Book** goes back to the page. It replaces the View PDF / View Video button for those books
- **Extract audio from a video** - **Edit video info** (the pencil on a video's row) → **♪ Extract audio** makes a lesson audio track from the video's sound, linked to the video. It is offered only while the video has no audio copy yet
- **Reset book progress** - "Edit Book Info" → "Reset Progress" returns every track and video in a book to the default state (clears completed / in-progress); in a tab book its exercises (tabs) are cleared too. Last-played dates and favourites are preserved
- **Book covers** - Album art extracted from audio metadata

### Jam Tracks
Standalone play-along tracks (backing tracks, songs) that live outside the book hierarchy:
- **Master-detail layout** - Persistent track list on the left, the song's Guitar Pro score on the right, and a full-width waveform player at the bottom
- **YouTube import** - Paste a YouTube URL to download and import audio directly as a jam track
- **Markers** - Timestamp annotations shown directly on the waveform for quick navigation

### Audio Player
- **Waveform visualization** - Powered by WaveSurfer.js
- **Playback speed control** - Slow down or speed up for practice (saved per track)
- **Link audio speed to tabs** - On by default: a lesson track (or lesson video) with tabs plays at the speed of your slowest tab, never above 100%. Once every slow section is up to speed, the song is too: it follows live as a tab's speed changes, wherever it is changed. A 🔗 beside the speed control shows the link is on. Changing the speed yourself lasts until you reload the page; to keep a speed of your own, untick **🔗 Link audio speed to tabs** in the Tabs list (it keeps the speed you're playing at). Clearing the in-progress pill also switches the link off
- **Markers** - Timestamp annotations shown on the waveform and in a markers bar; click a marker to jump to it (with an optional lead-in and beat-based count-in). Any marker can be set as a **stop point** so playback halts there
- **A/B loop** - Set loop start/end points to repeat a section continuously, and **save named loops** per track to re-apply later
- **Per-track volume & LUFS normalization** - Consistent loudness across tracks
- **Audio output routing** - Route audio to any connected output device
- **Keyboard shortcuts** - Space (play/pause), `M` (add marker), `A` (cycle A/B loop), `P` (add page-flip automation at current position), `←` (restart), `+`/`-` (volume), `?` (shortcuts help)

### PDF Viewer
- Sheet music / tablature displayed alongside audio playback
- **Page-flip automations** - Press `P` during playback to record an automation point; the viewer advances to the next page automatically as the audio reaches each point. Lessons only — a jam track shows its Guitar Pro score instead of a PDF. An optional anticipation offset can flip the page slightly early so it's ready before the beat
- **Full-height page** - The page controls and Fit Page toggle float over the PDF instead of taking their own row, and fade in on hover (pinned on touch screens), so the page gets the viewer's entire height — worth about 6% more sheet music in fit-to-page mode

### Guitar Pro Import
- **One entry per song, two sources** - A song is a single entry in Jam Tracks that may have an audio recording, a Guitar Pro tab, or both. With both, an Audio / Tab switch picks which you hear; only one plays at a time, so there is nothing to keep in sync. **+ Add track** offers all three ways in (audio upload, YouTube, Guitar Pro), and a track that has only one source offers to add the other — including ones imported separately beforehand. **Add audio** on a tab-only song takes either a file or a YouTube link, and the recording keeps the song's existing name rather than the video's
- **Import a Guitar Pro file and practise against it** - Import a `.gp`, `.gp3`, `.gp4`, `.gp5` or `.gpx` file from the Jam Tracks section. The file plays itself — every instrument synthesised — so there is no audio recording and nothing to keep in sync, and slowing down is exact rather than time-stretched
- **Import straight from a Songsterr link** - A song with no tab offers **🎸 Import from Songsterr** beside the file picker: paste the tab's URL and the score arrives as a Guitar Pro file attached to that song, with no trip through a download site. Songsterr serves no Guitar Pro file to fetch, so the score is rebuilt from the data its own player reads — faithful, but not bit-identical, and the occasional effect Guitar Pro cannot spell is dropped. Parts the server withholds are skipped rather than failing the whole import
- **Mute your own part** - A per-track mixer with volume, mute and solo, so you can turn your own part down and play it while the rest of the band keeps going. This is the point of importing a tab rather than a recording. The balance is saved on the song, so the mix you set is the one you come back to; returning every track to full clears it again
- **One instrument at a time** - Read whichever part you are learning and switch between them; every part stays audible whichever is on screen
- **Named practice sections, each at its own speed** - Drag across the score to pick whole bars, name it ("Main riff", "the fast bit"), and it is there next time. Clicking one shows only its bars on the score (with their real bar numbers, and without the blue range fill, since everything on screen is the riff) and plays it once, stopping at its last bar, ready for the next go — turn **⟳ Repeat** on to loop it instead. Each section remembers its own speed: while one is picked, the speed control (and its −/+ 1% nudges) saves to that section, shown under its name, so every riff can be worked up from slow on its own. A new section starts at the speed it was named at. **Whole song** at the top of the list brings back the full score and plays everything at the song's own speed, which the sections never change. On the Jam Tracks page the Sections list sits beside the track list, above the recording, so the score gets the full width; picking a riff there still gives `Space` to the score
- **The same transport as the tab editor** - Play/pause with `Space`, stop, repeat, 10-200% speed saved per song, and the click and count-in with the accented downbeat
- **Two players, one keyboard** - With a song's tab showing in place of the PDF, the recording and the score are both on screen and both want `Space`. It goes to whichever you last clicked into — the waveform, a marker or the track list for the recording, anywhere in the score for the tab — and the panel that owns it is outlined so there is no guessing. A song without a tab is unchanged, and the tab editor opened over the page still takes the keyboard outright
- **Give either side more room** - The divider between the recording and the score is draggable, so the waveform can take the window while you are setting markers and the score can take it while you are reading. Double-click the divider to even them up again. The balance is remembered, and the staff re-flows to the width you leave it at rather than stretching
- **On lesson exercises too** - A book exercise's tabs list (Lessons → track → **Tabs**) holds both kinds: tabs you score yourself and Guitar Pro files you import. **🎼 Import Guitar Pro** adds one, and **Practice** opens it in the same side dock the editor uses, so the score reads beside the book's PDF while the band plays underneath. Imports keep their own named sections and instrument choice. Playing a tab does not count as playing the exercise — only its recording or video does. Hover the player's ♫ button to list the exercise's tabs with their speeds, and click one to open it straight away
- Read-only: writing and editing tabs is the tab editor's job

### Tab Editor
- **Write tabs on a canvas** - A tab lives on the track it belongs to: open it from the track (Lessons → track → Tabs → Practice) and you get a score you type notation into directly: click a beat to put the caret there, type a fret number, arrow around, and the tab redraws as you go. That same list also holds imported Guitar Pro files — see **Guitar Pro Import**
- **Side-by-side with the book** - Opened from a track, the editor docks to one side of the window rather than covering it, so the book PDF you are transcribing from stays readable and scrollable beside it. Drag the panel's inner edge to resize, flip it to the other side, or expand it to the whole window; the choice is remembered
- **AlphaTex source pane** - The score and its AlphaTex source are two views of one document, editable from either side. The source pane shows parse diagnostics inline; an unparseable draft is still saved rather than lost
- **Playback** - Play, pause, stop, **⟳ Loop** (off until you click it — dragging out a section does not switch it on, and it is never remembered, so every page load starts with it off), and `Space` to play or stop — stopping goes back to the start (or the start of the section you dragged out), so the next `Space` plays the passage from the top; and the same 10-200% practice speed control used elsewhere (under **Speed ▾**), saved per tab
- **Breather between passes** - While looping, playback waits one bar on the loop's first bar before the next pass, to reset your hands. With **⏱ Count-in** on that bar is the count-in, so every pass is counted in; with it off the bar is silent. It is the bar the loop starts on, at your practice speed. On by default; hover **⟳ Loop** (or the Guitar Pro player's **⟳ Repeat**) to switch between **1 bar breather** and **No breather**, which wraps straight round. The Loop button pulses during the breather, and Pause, Stop, `Space` or switching Loop off then calls the next pass off. Remembered in the browser, the same in every tab player
- **Speed trainer** - **🎯 Trainer**, beside Loop/Repeat in both tab players, drills the tab around its current speed: a step slower, at its speed, then a step faster, a few passes each, with a bar of click before every pass, then it stops. At 90% with the defaults it plays 88, 88, 90, 90, 92, 92. It plays the dragged section or picked riff if there is one, otherwise the whole tab, always from its first bar; Loop/Repeat is ignored meanwhile. The button shows the live speed and pass (`88% · 2/6`). Nothing is saved: the tab's speed stays as it was, and raising it after a clean run is yours to do by hand. Hover the button to set the **Step** (1–5%, default 2) and **Passes per speed** (1–6, default 2), remembered in the browser and the same for every tab. The bar of click sounds even with the click and Count-in off. Stop, Pause, `Space`, the button again, a speed change, picking a riff or dragging a new section ends the run, back at the top; so does an edit in the tab editor, which stops playback as it always has
- **Two-row toolbar** - The top row is playback and the settings around it: the transport, **Speed ▾**, **🔊 Mix ▾** (volume, click, count-in, ♪ Notes and the sound bank), and a chip that reads out the tab's tempo, tuning and guitar (`♩120 · Standard · Steel acoustic`) and opens to change them. The bottom row is for writing: undo/redo, beats and bars, tie, triplet, techniques, the **Bar ▾** menu and the note menu. These menus stay open while you use them; a click elsewhere or `Esc` closes them
- **Hear what you write** - The editor plays the beat at the caret as you enter a note or move onto it, so a transcription can be checked by ear without pressing Play. It plays the whole beat at the written tempo and the tab's volume, waits a moment so a two-digit fret sounds once, and stays quiet while the score is playing. Clicking a beat plays it; dragging out a practice section does not. Switch it off with **♪ Notes** under **🔊 Mix**; the choice is remembered in the browser
- **Metronome, count-in and volume** - A click track and a count-in bar (on by default), each switched on separately and sharing one level, plus a volume for the tab's own playback so you can balance the two. The first beat of each bar is accented — the same click as the others, just louder. Count-in works with the click off, for counting yourself in and then playing to silence. All remembered in the browser (a listening preference, not part of the tab)
- **Drag to pick a practice section** - Drag across the score to select bars to repeat, snapped to whole bars. The section survives clicking and editing inside it — the only way to clear it is the toolbar chip's `✕`. Repeat signs inside it are honoured: a section over bars marked ×2 plays them twice before it loops (or takes its breather), and one that starts after a repeat plays from that repeat's last time through rather than going back to bars outside it
- **Tempo and tuning** - Both are set from the toolbar's tempo · tuning · guitar chip and written into the tab itself (and are undoable). Tuning covers the usual six-string alternates: half-step, whole-step, C♯ and C standard, Drop D, Drop C♯, Drop C, DADGAD and open tunings. A four-string tab is a bass tab: it is edited the same way (the caret, arrows and clicks know it has four strings) and offers the matching bass tunings, from E standard down to C standard and Drop D to Drop C
- **Guitar type** - The **Guitar** list, in the same chip, picks what the tab plays as: nylon or steel acoustic, jazz, clean or muted electric, overdrive, or distortion. It is written into the tab (as `\instrument 30`) and undoable, so each tab keeps its own guitar; a tab that never set one plays as a steel acoustic. The **Sound** list under **🔊 Mix** still picks the sample set the guitar is drawn from — the electric tones have the most character on "Open SoundFont"
- **Time signature changes** - The **Time** list in the **Bar ▾** menu shows the time signature of the bar the caret is in, and picking another one changes it from that bar on, until the next change — so a tab can go from 4/4 to a bar of 2/4 and back, or into 6/8 for a section. It is written into the tab (as `\ts (3 4)`) and is undoable; setting a bar back to the time signature before it takes the change out again. The notes are left as they are, so a bar that no longer adds up is flagged by the bar check for you to fix
- **Alternate endings** - The **Ending** buttons in the **Bar ▾** menu put the "1., 2." / "3." brackets over the bars a repeat plays differently on each pass, written into the tab as `\ae (1 2)`. It offers endings 1 to 8 (alphaTab's limit, as in Guitar Pro); each one toggles on and off for the bar the caret is in, so a bar can take two. The Bar button then shows the numbers (`Bar 3 · 1. 2.`). For an ending longer than one bar, tick each of its bars the same way and they share one bracket. Playback follows them: with a repeat ×3, a "1., 2." ending plays on the first two passes and the third skips to "3."
- **Repeat bars** - Mark a section with real repeat barlines (`𝄆 … 𝄇 ×N`), written into the tab and played back that many times. Put the caret in the bar the section starts on and press `𝄆 Repeat start` in the **Bar ▾** menu, then in the bar it ends on and press `𝄇 Repeat end` — the bars in between need no selecting
- **Triplets** - Press `Triplet` (or `u`) to turn the caret's beat and the next two into one group; the bar grows if it needs to, and pressing again takes the whole group apart
- **Bars that add up** - Changing a note's length (`+`/`-`, `.`) changes that note and nothing after it: making it longer uses up the rests that follow it in the bar, and making it shorter leaves the gap for you to fill. Bars that don't add up are coloured in the score — red when too long, with the notes that don't fit, amber when too short — and a strip under the score says by how much. `Shift+B` fixes the bar at the caret (a short bar is filled with rests, a long one trimmed from its end), and **Fix all** in the strip fixes every bar in one undoable step. `r` turns the beat at the caret into a rest of the same length. New bars (`+ Bar`, `Ctrl+Enter`, `→` past the end) come full of rests in the note value you are writing
- **Select, copy, paste, duplicate** - `Shift+←/→` selects beat by beat and `Ctrl+Shift+←/→` to the bar's edge and on bar by bar; `Ctrl+A` selects the whole tab and `Shift`+click selects from the caret to the beat you click (a plain drag still picks a practice section). The selection shows in violet, and a screen reader hears its size once it settles. The keys that act on it are `Delete`, `Shift+Delete`, `Ctrl+C`/`X`/`V`, `d`, `Enter` (which opens the selection menu — see **Note menu**), the selecting keys themselves (`Shift+←/→`, `Ctrl+Shift+←/→`, `Ctrl+A`) and `Esc`, which closes the note menu if one is open and clears the selection otherwise; any other key clears it first and then does what it always does. A plain click anywhere on the score clears it too. `Delete` turns the selected beats into rests of the same length and `Shift+Delete` removes them — selected whole bars go as bars, unless a repeat sign, tempo, time signature or section is written on one. `Ctrl+C` and `Ctrl+X` copy and cut through the system clipboard as AlphaTex (a cut leaves rests), so a passage pastes into another tab or the Source pane too. `Ctrl+V` pastes over the music from the caret and the bar keeps its length; copied whole bars replace whole bars, adding bars at the end when the tab runs out. `Ctrl+Shift+V` puts the music in front instead. Only the keys paste: a middle-click on the score, which on Linux would paste whatever text was last selected, does nothing. `d` repeats the selection — or, with nothing selected, the caret's bar — right after itself. After a paste or a duplicate the new music is selected. A copy is notes and rests only: it takes the meter and tempo in force where it lands, and carries no repeat signs, endings or section names. A hammer-on or slide on the last note of what is copied or duplicated is dropped — on the original too, when duplicating — rather than silently joining a different note
- **Note menu** - Every command for a note, next to it: right-click a beat, click the note the caret is already on, press `Enter` (or the keyboard's Menu key, or `Shift+F10`), or press `⋯ Menu` in the toolbar. It offers the note's length (shorter, longer, dotted, triplet, rest), all thirteen techniques — the ones the note has show as pressed — the tie, cut, copy, paste and paste in front, duplicate bar, clear, delete beat or bar, fix bar when the bar doesn't add up, and insert beat, and greys out what can't run there, saying why. Right-click inside a selection for the selection's own menu: clear, remove, cut, copy, paste, paste in front, duplicate and clear selection. An item shows its key where the command has one — all but three of the bends (half, release and pre-bend) and clear selection. The toolbar's `− Beat` now does what `Shift+Delete` does: with a selection it removes the whole selection — after a paste or a duplicate, all of the new music. It stays open while you stack edits on one note, and closes when the caret moves, after a paste, a duplicate or an insert or delete, on `Esc` (a second `Esc` clears the selection), or on a click anywhere else. Opened with the mouse, the keys keep working as usual; opened from the keyboard, the arrows move through it and `Enter` runs an item. Its Copy and Paste use the system clipboard (Paste asks the browser once); over plain `http://` on the LAN, where the browser gives the page no clipboard, its Copy keeps the passage in the editor, and pastes here — the menu's Paste or `Ctrl+V` — use it until something is copied or cut in the page
- **Techniques** - Hammer-on/pull-off, slide, palm mute, vibrato, dead and ghost notes, tap, harmonic, let ring, bends (full, half, release, pre-bend), and ties
- **Keyboard-first** - Every command has a key; press `?` for the full list

### Songs
A place to brainstorm your own songs: pick a key, play along to whatever drums you like (EZdrummer, say, outside the app), record the riffs that come out of it, and tab them out before you forget them. Polished recording is left to your DAW.
- **Write** - Choose a key, a scale and a tuning (E standard down to C standard, and Drop D, Drop C♯ and Drop C)
- **Chord progression** - Build a row of chords, each lasting 1–8 bars; the key's own chords are offered first (as power chords and triads), and any root with any quality can be added. Click a chord to light it on the fretboard
- **Fretboard** - The scale on your tuning, frets 0–15, with every note labelled by its interval to the chord you clicked (`1`, `b3`, `5` …). That chord's notes are lit; one from outside the scale gets a dashed ring. A legend says what each interval sounds like ("b6 — dramatic, yearning, bittersweet"), and a switch shows note names instead. The whole setup is remembered in the browser
- **Record a riff** - One button records from your chosen input. Above it, set a tempo to record to — click **Tap** on the beat (stop for 2 seconds and it is set) or type it — and a time signature: with **Click** on, Record counts one bar in (the count shows big) once the mic is listening, then clicks on every beat until you stop, and the riff keeps that tempo and time signature. The click goes to your output device and is not recorded. With no tempo, or the click off, a recording is just audio and its tempo is tapped later on the riff's page. The tempo, time signature and click switch are remembered. Afterwards you drag two handles to keep just the riff — they start where the sound starts and stops, so the count-in's silence is left out, and the original take is kept — and save it. **Loop check** plays the kept part on repeat, with a line moving across the waveform to show where it is, so a bad trim is easy to hear and the end of the playing easy to find. **Pause** keeps your place (the line stays put, and Loop check carries on from there), and ⏮ goes back to the start of the kept part. Click or drag anywhere on the waveform to move the line (only the edges move the kept part), and scroll the mouse wheel over the waveform to zoom in around the pointer (up to 64×) to place an edge exactly — Shift+scroll moves along it, and zoomed in, the view follows the line while it plays. Drag the panel's bottom-right corner to make it bigger — the waveform takes the extra height — and the next trim panel opens at that size. Each riff keeps a copy of the key, scale, tuning and chords it was made over. Until you save it the take exists only in the browser, so nothing throws it away without asking: `Esc` in a box only undoes what you typed there, `Esc` anywhere else asks before discarding, and leaving the Write view or the page while recording or before saving asks first. A riff saved without a name is called "Riff N", one past the highest there is
- **Riffs** - Every riff you saved, newest first, also shown as a strip on the Write view. A riff's name, key, scale, tuning, tempo and time signature can be changed at any time; its take plays from the trimmed start
- **Tab it out** - A riff's page is in two halves, like the Jam Tracks view: its takes on one side (Play riff, the mixer and the parts) and its tab on the other, under the riff's name, key, scale, tuning, tempo, time signature and chords. The tempo is found here: play a take and click **Tap** beside Tempo on every beat; when you stop, that is the riff's tempo (or type one). Drag the line between them to resize, double-click it to even up; on a narrower screen the tab sits below the takes. The tab is the editor itself: loop a part's take, slowed down if you need (10–200%), and tab along beside it by ear. With several parts, the buttons above the tab (or a click on a part) pick whose tab is shown. Play riff, a take and the tab play one at a time. A new tab starts with four empty bars — add or remove bars in the editor — in the riff's time signature, tuning and tempo (once it has one), sounding like a distortion guitar; changing the tempo or tuning in the editor changes the riff's too, and changing them in the riff's header changes the tab on screen. The tab saves as you type. A strip above the tab lays the riff's chords over its bars, lights the bar the caret is in, and says how the note (or each note of a chord) at the caret sounds over that bar's chord — "C — 5 over F — open, powerful, stable" — and whether it is in the riff's scale; with no chords it measures from the key
- **Play riff** - Once the riff has a tempo, loops the whole riff: each part as its tab (played by the sound bank, in the riff's tuning, with its repeat signs and endings) or as its recording. Everything starts again together at the top of every loop, so nothing drifts; a loop is as long as the longest tab plays (a two-bar tab repeated twice is four bars) — or, with only recordings, as long as the longest one — and a recording plays from its trimmed start for one loop's length. The **mixer** sets each part's level, mute and solo (a take played on its own follows its level too), and a part with both a tab and a recording switches between them; changes are heard at once and saved with the riff
- **Parts** - A riff holds as many parts as you like: **+ Guitar part** adds "Guitar 2", "Guitar 3", …, **+ Bass part** adds "Bass" (then "Bass 2"). Each part has its own recording and its own tab, can be renamed in place, and can be deleted (a riff keeps at least one). **Record take** records that part while the other parts play round and round as a guide once the riff has a tempo (only one take records at a time); Stop opens the trim panel, where you drag the handles freely and **Loop check** plays the kept part on repeat; saving a new take on a part that has a tab switches that part to play the take. **Trim** reopens a saved take's handles. A bass part's tab is a four-string bass tab, tuned to match the riff's guitar tuning: its tuning control is locked, and changing the riff's tuning in the header retunes it. A take not yet saved is guarded like the Write view's: leaving the riff, deleting the part or the riff, or reloading asks first
- **Tab notes** - Every part's card has a **Notes** strip under its take for jotting down what you played when you don't want to work out note values: tab lines (four for a bass part) named after the riff's tuning, with the frets typed on them and kept lined up. Click a line or use the arrows (↑↓ change string, ←→ or Space move along), type the fret and any marks (`12`, `7p5`, `5b`), Enter starts a new row and `|` adds a bar line just to split things up. There is no timing, nothing plays, and the part's real tab is untouched. The notes save as you type, and **Copy as text** copies them as a plain text tab
- **Songs and Play song** - A song is a list of sections (Intro, Verse, Chorus …), each a riff played ×1–×16, with the lyrics below; a small note says where the key or tempo changes between two sections. **▶ Play song** plays the sections in order, each riff its number of times at its own tempo, with its mixer settings, highlights the section that is playing and stops by itself at the end; the ▶ on a section plays the song from there. A section without a riff is passed over, and so is one whose riff is gone or has no tempo yet when its turn comes (a note says so). Changing a section's riff, repeats or place stops the song; renaming one does not. The whole song plays as one score, each section at its own tempo, so there is no pause between sections

### Practice Tools
- **Metronome** - Adjustable BPM (20-300), time signature support (4/4, 3/4, 2/4, 6/8), visual beat indicator, volume control
- **Fretboard Visualizer** - Interactive guitar fretboard with scale/key overlays, note trainer and a Practice Exercise generator (auto-generated tabs):
  - **Focus on a range** - Click two frets (their numbers or anywhere in their columns) to frame that part of the neck and dim the rest — handy for working on one box of a scale. A third click starts a new range; "Show whole neck" or Esc clears it. From the keyboard: Tab to the fret numbers, ← → to move, Enter to mark a fret
  - **Backing-track mixer** - Docked at the bottom of the screen:
    - **Songs from YouTube or your books** - Add a YouTube URL (downloaded for offline play), or pick any track from one of your books (e.g. a method book's own backing tracks). Nothing is guessed: you choose the tracks and say which keys and scales they fit
    - **Several keys & scales per song** - Tag a song with every key + scale it suits (A Minor *and* A Minor Pentatonic, say); ✎ edits them later
    - **Grouped song picker** - A searchable dropdown of every song, under a divider per key + scale. The fretboard's current key + scale is listed first, and picking a song shows the key + scale you picked it under on the fretboard
    - **Waveform** - See where you are in the song and click or drag to jump; Space plays and pauses
    - **Per-song volume** - YouTube songs keep their own level; a book track shares its level with Lessons. `+`/`-` raise and lower it by 5
    - ✕ deletes a YouTube song's download, but only takes a book track off the fretboard — it stays in its book
- **Circle of Fifths** - Major/minor keys, key signatures, diatonic chords, scale notes
- **PDF Concatenation** - Append pages to existing book PDFs incrementally

### Videos Tab
- **Local download & offline playback** - Paste a YouTube URL; yt-dlp downloads the video to the server so it plays back fully offline with no streaming dependency
- **Markers** - Add timestamp annotations to any video for quick jump-to-section navigation; each marker supports a lead-in buffer so playback starts a few seconds before the mark
- **A/B loop** - Set loop start/end between any two markers to repeat a section continuously for focused practice
- **Playback speed control** - The same 10-200% control used for tracks, saved per video so it survives a reload
- **Per-video volume** - Each video remembers its own volume level, saved to the database so it persists across sessions and devices
- **Audio output routing** - Route video audio to any connected output device
- **Custom categories** - Organize videos into collapsible category sections (Warmup, Tutorial, etc.)
- **Drag-and-drop reordering** - Reorganize both categories and videos within categories

### Recordings
- Capture yourself playing guitar straight from the browser to review later
- Pick the input device (laptop mic, USB mic, audio interface) each time
- Live duration and input-level meter while recording
- Recordings are saved server-side under `music/Recordings/` and stream via the existing audio pipeline
- Rename, play back, and delete recordings from the **Recordings** tab
- The recorder panel in the top bar plays back your most recent take in one click, so you can review a run without leaving the page
- **Record with the original** - Record from the top bar while a lesson track or jam track plays and the song is kept too, as its own file beside your take: exactly as you heard it, at your practice speed, with your loops, pauses and player volume. Your playing is never mixed into it. Play the take back and both play together, locked in time; **Original** and **You** switch either one off, so you can hear just yourself. On the Recordings page (where such takes say *with original*) each part also has its own volume, and **Sync** shifts your playing against the song in 5 ms steps — your take always arrives a little late through the audio interface and browser. Each take keeps its own sync, and new takes on that computer start from the last one you set. If the song never played during a take, only your playing is saved, as before. The Guitar Pro score's playback, the Videos player and the metronome are not captured

## Getting Started

### Docker (Recommended)

```bash
docker compose up -d
```

This starts the full application with all dependencies (Ghostscript for PDF processing, ffmpeg for audio/video, yt-dlp for YouTube imports).

Open [http://localhost:3000](http://localhost:3000) in your browser.

### Local Development

Prerequisites: Node.js 20+, npm

```bash
npm install
npx prisma generate
npx prisma db push
npm run dev
```

Note: Some features (PDF conversion, YouTube import) require system dependencies only available in the Docker image.

### Adding Content

**All content should be uploaded through the application UI** rather than manually copying files.

#### Books & Exercises
1. Click "Upload Files" in the sidebar
2. Select audio files (MP3, FLAC, WAV, OGG, M4A, AAC)
3. Click "Scan Library" to process and organize files by metadata
4. Optionally add PDFs and videos to books
5. To add to a book you already have, open it, click **Upload** and choose **Audio** or **Video** (several files at once; videos upload one by one with a progress count). A video's number and title come from its filename (`012 - Tapping.mp4` → 12, "Tapping") and it lands in book order whatever order the files were picked in

#### Jam Tracks
1. Navigate to "Jam Tracks" in the sidebar
2. Click "Upload Files" to add local audio, or "YouTube" to import from a URL
3. Select a track in the list; its Guitar Pro score reads on the right while the recording plays. A song with no tab offers **🎼 Import a Guitar Pro file** or **🎸 Import from Songsterr**, which takes a tab URL directly

## Docker Deployment

```bash
# Using Docker Compose (v2)
docker compose up -d

# Or build manually
docker build -t guitar-assistant .
docker run -p 3000:3000 -v ./music:/app/music -v ./prisma:/app/prisma guitar-assistant
```

The Docker image includes:
- Ghostscript for PDF conversion/processing
- ffmpeg for audio/video processing
- yt-dlp + Python 3 for YouTube audio downloads

## HTTPS on the Local Network

Caddy serves the app over HTTPS at `https://192.168.129.153`, which is what makes
microphone recording work (browsers only expose `getUserMedia` on a secure
origin). It signs its certificates with its own private CA, so the first visit
from any machine shows:

> **Your connection is not private** — `NET::ERR_CERT_AUTHORITY_INVALID`

Nothing is wrong with the certificate. The machine simply does not know the
authority that signed it. Trust that authority once per machine and the warning
is gone for good — clicking "Advanced → Proceed" is not equivalent, because
browsers re-prompt and keep the origin flagged.

**The quickest route:** click through the warning once, open **Tools**, and copy
the command shown under "Trust this server's certificate". That card detects the
visitor's OS and fills in the live fingerprint, so there is nothing to look up.
The per-platform instructions below are the same thing written out.

### Windows

In an **elevated** PowerShell (right-click → Run as administrator):

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\install-ca.ps1
```

No admin rights? `-CurrentUser` installs it for your account only, which Chrome,
Edge and Brave all honour:

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\install-ca.ps1 -CurrentUser
```

Chrome, Edge and Brave share the Windows root store, so one run covers them all.
Firefox reads it too, because `security.enterprise_roots.enabled` defaults to
true on Windows.

If the Windows machine does not have this repository checked out, paste this
into an elevated PowerShell instead — it does the same thing, fingerprint check
included:

```powershell
$f = Join-Path $env:TEMP 'ga-ca.crt'
Invoke-WebRequest http://192.168.129.153/rootca.crt -OutFile $f -UseBasicParsing
$c = New-Object Security.Cryptography.X509Certificates.X509Certificate2 $f
$h = -join ([Security.Cryptography.SHA256]::Create().ComputeHash($c.RawData) | ForEach-Object { $_.ToString('X2') })
if ($h -ne '1AFC17066F2ECFD976D7866F36CAD7E413CF67EA727574D76A56639A48BE5367') { throw "FINGERPRINT MISMATCH: $h" }
$s = New-Object Security.Cryptography.X509Certificates.X509Store('Root','LocalMachine')
$s.Open('ReadWrite'); $s.Add($c); $s.Close()
"Installed. Fingerprint verified: $h"
```

Swap `'LocalMachine'` for `'CurrentUser'` to install without admin rights.

### Linux / macOS

```bash
./scripts/install-ca.sh                 # system store + every browser found
./scripts/install-ca.sh --skip-system   # browsers only, no root required
```

Browsers on Linux each keep a private NSS database and ignore the system store,
so the script walks them individually: Chrome, Chromium and Brave (deb, snap and
flatpak builds alike) plus every Firefox profile. It needs `certutil`:

```bash
sudo apt install libnss3-tools
```

Re-run it after installing a new browser or creating a new Firefox profile — it
is idempotent.

### Phones and tablets

Open `http://192.168.129.153/rootca.crt` in the device's browser. Android offers
to install it directly; on iOS, install the downloaded profile under
**Settings → General → VPN & Device Management**, then enable it under
**Settings → General → About → Certificate Trust Settings**.

### After installing

Fully quit and reopen the browser — closing the tab is not enough, since
browsers cache TLS failures for the life of a session.

### What invalidates it

Both scripts pin the CA's SHA-256 fingerprint, so the plain-HTTP download cannot
be swapped by anyone else on the network. Two things break every installed copy
at once and need every machine re-run:

- **Destroying the `caddy_data` volume.** Caddy mints a brand-new CA. A backup
  of the current one lives at `~/.local/share/guitar-assistant/caddy-ca/`, with
  restore instructions in the `README.txt` beside it — restoring it avoids the
  re-run entirely.
- **Changing the host's LAN IP.** Certificates are bound to it. Pin the address
  with a DHCP reservation on the router, and update `Caddyfile` plus the
  `$HostAddress`/`GUITAR_ASSISTANT_HOST` defaults in both scripts if it does move.

## Environment Variables

| Variable | Description | Default |
|----------|-------------|---------|
| `DATABASE_URL` | SQLite database path | `file:./prisma/guitar_assistant.db` |
| `MUSIC_DIR` | Music directory path | `./music` |

## Tech Stack

- **Framework**: Next.js 16 (App Router)
- **UI**: React 19, Tailwind CSS 4
- **Database**: SQLite with Prisma ORM
- **Audio**: WaveSurfer.js for waveform visualization
- **PDF**: react-pdf for document viewing
- **Metadata**: music-metadata for audio file parsing
- **YouTube**: yt-dlp for audio download and conversion

## Available Scripts

```bash
npm run dev      # Start development server
npm run build    # Production build
npm run start    # Start production server
npm run lint     # Run ESLint
```

## License

Private project.
