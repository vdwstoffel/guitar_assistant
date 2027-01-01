/* eslint-disable @typescript-eslint/no-explicit-any --
 * alphaTab's api and model types are only reachable through namespaces that
 * cannot be imported as types across the bundle boundary. These `any`s are
 * the interop boundary with that untyped surface, not unexamined typing.
 */
"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import type { GpSong } from "@/types";
import { useAlphaTabPlayback, SCORE_SURFACE_CSS } from "./useAlphaTabPlayback";
import GpTrackPicker from "./GpTrackPicker";
import GpSectionsPanel from "./GpSectionsPanel";
import GpTrackMixer from "./GpTrackMixer";
import PitchControl from "./PitchControl";
import { pitchedTracks } from "@/lib/gp/pitchShift";
import { showTabOnly } from "@/lib/gp/tabOnly";
import { gpFileUrl } from "@/lib/gp/fileUrl";
import { channelsOf, toTrackMix } from "@/lib/gp/trackMix";
import type { BarRange } from "./useAlphaTabPlayback";
import type { GpSongSection } from "@/types";
import PlaybackSpeedControl from "@/components/PlaybackSpeedControl";
import PlaybackMixControl from "@/components/tabs/PlaybackMixControl";
import SoundBankControl from "@/components/SoundBankControl";
import LoopButton from "@/components/tabs/LoopButton";
import TrainerButton from "@/components/tabs/TrainerButton";
import type { TrainerState } from "@/lib/tabscore/speedTrainer";
import {
  subscribeToSoundBankChanges,
  getSoundBankPreference,
  getServerSoundBank,
  setSoundBankPreference,
  soundBankById,
} from "@/lib/soundBank";
import { clampPlaybackSpeed } from "@/lib/playbackSpeed";
import { speedForSection, speedOwner } from "@/lib/gp/sectionSpeed";
import { displayRangeFor, partForSection } from "@/lib/gp/sections";
import { trackLabels } from "@/lib/gp/trackLabel";
import { claimGlobalShortcuts } from "@/lib/globalShortcuts";
import { createPlaybackScrollHandler } from "@/lib/tabscore/playbackScroll";
import { focusPlayer, focusedPlayer } from "@/lib/playerFocus";
import { useFocusedPlayer, useRegisterPlayer } from "@/lib/usePlayerFocus";
import {
  subscribeMix, getMix, getServerMix, setMix,
  metronomeVolumeOf, countInVolumeOf, type MixPrefs,
} from "@/lib/tabscore/mixPrefs";

export interface GpSongPlayerProps {
  song: GpSong;
  /** Persist a change to the song row (track choice, speed, practice state). */
  onUpdate: (patch: Partial<GpSong>) => void;
  /**
   * Playback started or stopped. Used where the thing being practised is
   * something OTHER than this song — on a lesson track, playing one of its
   * imported tabs counts toward the exercise, exactly as playing a scored
   * tab does.
   */
  onPlayingChange?: (playing: boolean) => void;
  /**
   * How this player gets the window-level keyboard shortcuts.
   *
   * `"exclusive"` (the default) is for opening OVER the page — the lessons
   * tab modal — where Space belongs to the thing in front and the audio
   * player behind stands down for as long as it is open.
   *
   * `"shared"` is for sitting BESIDE an audio player, as a jam track's tab
   * does in place of the PDF. Neither is in front, so the keys follow
   * whichever was last clicked into; see `@/lib/playerFocus`.
   */
  keyboard?: "exclusive" | "shared";
  /**
   * The saved sections changed — one added, renamed, removed or given a new
   * speed. The player saves each change itself; this only lets the caller
   * keep its own copy of the song current, since that copy is what this
   * player is handed the next time the song is opened.
   */
  onSectionsChange?: (sections: GpSongSection[]) => void;
  /**
   * Where the Sections panel goes when the page has room for it elsewhere —
   * the Jam Tracks page puts it beside the track list, giving the score the
   * width. Left out, the panel sits right of the score. Null means the page
   * has that place but has not mounted it yet, and the panel waits for it
   * rather than showing up beside the score for one frame.
   *
   * A portal: clicks in it bubble through this component, not through the
   * element it is drawn in, so picking a riff there gives the keyboard to
   * this score even when that element is in the recording's pane.
   */
  sectionsHost?: HTMLElement | null;
}

/**
 * Practise against a Guitar Pro file.
 *
 * The file plays itself: alphaTab synthesises every instrument in it, so
 * there is no audio recording and nothing to keep in sync. One part is drawn
 * at a time for readability while all of them stay audible — the point being
 * that the rest of the band carries on while you play yours.
 *
 * Read-only by design. Editing is the tab editor's job, and the two share
 * their playback through `useAlphaTabPlayback` rather than a second copy.
 */
export default function GpSongPlayer({
  song,
  onUpdate,
  onPlayingChange,
  keyboard = "exclusive",
  onSectionsChange,
  sectionsHost,
}: GpSongPlayerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  // The element that actually scrolls. alphaTab needs it by reference: left
  // to itself it scrolls `html,body`, and this score sits inside an
  // overflow-auto panel, so the page never moves and the cursor simply
  // walks off the bottom.
  const scrollRef = useRef<HTMLDivElement>(null);
  const apiRef = useRef<any>(null);
  // Which sound bank the synth right now holds (see soundBank.ts). The swap
  // effect compares against it; alphaTab's own load of the init bank is async,
  // so a swap parked in pendingBankUrlRef waits for the first soundFontLoaded
  // rather than racing that fetch, and only the newest fetch (soundFontSwapId)
  // may hand its bytes to the synth.
  const bankUrlRef = useRef(soundBankById(getSoundBankPreference()).url);
  const initialBankLoadedRef = useRef(false);
  const pendingBankUrlRef = useRef<string | null>(null);
  const resumeAfterBankRef = useRef(false);
  const soundFontSwapIdRef = useRef(0);

  const [error, setError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [trackIndex, setTrackIndex] = useState(() =>
    Math.min(Math.max(song.lastTrackIndex, 0), Math.max(song.trackNames.length - 1, 0)),
  );
  // For the alphaTab setup, registered once, which draws whichever part is
  // up when the score arrives — a section may have switched it meanwhile.
  const trackIndexRef = useRef(trackIndex);
  // Make a part the one on screen, and remember it for next time. Drawing it
  // is the caller's: a Part switch draws just the part, a section pick draws
  // the part cropped to its bars in one go.
  const choosePart = useCallback(
    (index: number) => {
      trackIndexRef.current = index;
      setTrackIndex(index);
      onUpdate({ lastTrackIndex: index });
    },
    [onUpdate],
  );

  const [isPlaying, setIsPlaying] = useState(false);
  // A latest-value ref: the alphaTab subscription below is registered once,
  // inside an async setup, and would otherwise close over the first callback
  // it ever saw.
  const onPlayingChangeRef = useRef(onPlayingChange);
  useEffect(() => {
    onPlayingChangeRef.current = onPlayingChange;
  });
  // Read by the teardown below, which must know whether a play was still in
  // flight after `destroyed` has muted the state handler.
  const isPlayingRef = useRef(false);
  const [looping, setLooping] = useState(false);
  // Two speeds: the song's own, saved on the song, and the one playing now,
  // which is a saved section's own speed while that section is picked.
  const [songSpeed, setSongSpeed] = useState(() => clampPlaybackSpeed(song.playbackSpeed));
  const [speed, setSpeed] = useState(songSpeed);

  // The same listening preferences as the tab editor: wanting the click on
  // does not change between one surface and the other.
  const mix = useSyncExternalStore(subscribeMix, getMix, getServerMix);
  const updateMix = useCallback((patch: Partial<MixPrefs>) => {
    setMix({ ...getMix(), ...patch });
  }, []);

  // Which sound bank playback uses — shared with the tab editor through
  // src/lib/soundBank.ts, so both surfaces play songs with the same samples.
  const soundBankId = useSyncExternalStore(
    subscribeToSoundBankChanges,
    getSoundBankPreference,
    getServerSoundBank,
  );

  // Fetch a bank's bytes and hand them to the live synth (append=false
  // replaces what it holds). Only the newest fetch may land: picker clicks
  // faster than 14 MB arrives, and an old bank's download must not finish
  // after a new one's. A fetch failure leaves the old bank loaded — say so
  // rather than pretend the picker took effect.
  const applySoundBankSwap = useCallback((url: string) => {
    const id = ++soundFontSwapIdRef.current;
    void fetch(url)
      .then(async (response) => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const bytes = new Uint8Array(await response.arrayBuffer());
        const api = apiRef.current;
        if (!api || id !== soundFontSwapIdRef.current) return;
        resumeAfterBankRef.current = isPlayingRef.current;
        api.loadSoundFont(bytes, false);
      })
      .catch((err) => {
        if (id !== soundFontSwapIdRef.current) return;
        console.warn("Could not load the selected sound bank", err);
      });
  }, []);

  // Apply a bank change to an api that already exists. Before the api exists,
  // or while alphaTab's own load of the init bank is still in flight, the
  // choice is parked (bankUrlRef for init's settings line, pendingBankUrlRef
  // for the first soundFontLoaded to replay) rather than raced against that
  // fetch.
  useEffect(() => {
    const url = soundBankById(soundBankId).url;
    if (url === bankUrlRef.current) return;
    const api = apiRef.current;
    if (!api) {
      bankUrlRef.current = url;
      return;
    }
    if (!initialBankLoadedRef.current) {
      pendingBankUrlRef.current = url;
      return;
    }
    bankUrlRef.current = url;
    applySoundBankSwap(url);
  }, [soundBankId, applySoundBankSwap]);

  // Open state is remembered: someone who works with the mixer open wants it
  // open next time, and someone who never touches it should never see it.
  // In localStorage rather than on the row, because it is about this person
  // at this screen, not about the song.
  const [mixerOpen, setMixerOpen] = useState(false);
  useEffect(() => {
    try {
      setMixerOpen(localStorage.getItem("gpMixerOpen") === "1");
    } catch {
      /* the default is fine */
    }
  }, []);
  const toggleMixer = useCallback(() => {
    setMixerOpen((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("gpMixerOpen", next ? "1" : "0");
      } catch {
        /* the choice just will not survive a reload */
      }
      return next;
    });
  }, []);

  /*
    The mix belongs to the song. Which part you turn down is a decision about
    this arrangement — your own instrument, a doubled guitar, a click you
    cannot stand — and it is still the right decision the next time you open
    it, so it is restored from the row rather than reset.

    Three parallel arrays rather than one list of channels: each control sets
    only its own, which keeps a fader drag from rewriting mute and solo
    state it never touched. `toTrackMix` gathers them when it is time to save.
  */
  const [levels, setLevels] = useState<number[]>(() =>
    channelsOf(song.trackMix, song.trackNames.length).map((c) => c.level),
  );
  const [muted, setMuted] = useState<boolean[]>(() =>
    channelsOf(song.trackMix, song.trackNames.length).map((c) => c.muted),
  );
  const [soloed, setSoloed] = useState<boolean[]>(() =>
    channelsOf(song.trackMix, song.trackNames.length).map((c) => c.soloed),
  );

  // Read by the scoreLoaded handler, which was created before these existed,
  // and by the save below, which must see the mix as it stands when its
  // timer fires rather than as it stood when the fader moved.
  const mixRef = useRef({ levels, muted, soloed });
  useEffect(() => {
    mixRef.current = { levels, muted, soloed };
  });

  // Latest-value ref for the same reason: a save outlives the render that
  // scheduled it, and on a song switch this player is unmounted before the
  // new prop ever reaches it.
  const onUpdateRef = useRef(onUpdate);
  useEffect(() => {
    onUpdateRef.current = onUpdate;
  });

  const mixSaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const saveMixNow = useCallback(() => {
    const current = mixRef.current;
    onUpdateRef.current({
      trackMix: toTrackMix(current.levels, current.muted, current.soloed),
    });
  }, []);

  /*
    Debounced. A fader drag fires onChange for every pixel the handle moves,
    and each one would be its own PATCH — a few hundred writes to set one
    track's level. Half a second after the hand stops still reads as instant
    and is a single write.
  */
  const scheduleMixSave = useCallback(() => {
    if (mixSaveTimer.current) clearTimeout(mixSaveTimer.current);
    mixSaveTimer.current = setTimeout(() => {
      mixSaveTimer.current = null;
      saveMixNow();
    }, 500);
  }, [saveMixNow]);

  // A change made and the song left straight away — muting a part and
  // moving on to the next song — would otherwise die with the timer. This
  // covers leaving within the app, which is how a song is left; closing the
  // tab outright is not covered, because the browser tears the page down
  // without running cleanups.
  useEffect(
    () => () => {
      if (!mixSaveTimer.current) return;
      clearTimeout(mixSaveTimer.current);
      mixSaveTimer.current = null;
      saveMixNow();
    },
    [saveMixNow],
  );

  const trackAt = useCallback((index: number) => apiRef.current?.score?.tracks?.[index] ?? null, []);

  const setLevel = useCallback(
    (index: number, level: number) => {
      setLevels((prev) => prev.map((v, i) => (i === index ? level : v)));
      const track = trackAt(index);
      if (track) {
        try {
          apiRef.current.changeTrackVolume([track], level);
        } catch {
          /* ignore */
        }
      }
      scheduleMixSave();
    },
    [trackAt, scheduleMixSave],
  );

  const toggleMute = useCallback(
    (index: number) => {
      setMuted((prev) => {
        const next = prev.map((v, i) => (i === index ? !v : v));
        const track = trackAt(index);
        if (track) {
          try {
            apiRef.current.changeTrackMute([track], next[index]);
          } catch {
            /* ignore */
          }
        }
        return next;
      });
      scheduleMixSave();
    },
    [trackAt, scheduleMixSave],
  );

  const toggleSolo = useCallback(
    (index: number) => {
      setSoloed((prev) => {
        const next = prev.map((v, i) => (i === index ? !v : v));
        const track = trackAt(index);
        if (track) {
          try {
            apiRef.current.changeTrackSolo([track], next[index]);
          } catch {
            /* ignore */
          }
        }
        return next;
      });
      scheduleMixSave();
    },
    [trackAt, scheduleMixSave],
  );

  /*
    Playback pitch in semitones, for a song in another tuning played on a
    guitar left in yours. Not saved: it depends on how you are playing today
    (unplugged, or through a pitch pedal), not on the song — a reload goes
    back to the file's pitch. The ref is for scoreLoaded, which applies a
    shift picked before the score had loaded.
  */
  const [pitch, setPitch] = useState(0);
  const pitchRef = useRef(0);
  const applyPitch = useCallback((semitones: number) => {
    pitchRef.current = semitones;
    const api = apiRef.current;
    const tracks = pitchedTracks(api?.score?.tracks);
    if (tracks.length === 0) return;
    try {
      api.changeTrackTranspositionPitch(tracks, semitones);
    } catch {
      /* the api may be mid-teardown */
    }
  }, []);
  const changePitch = useCallback(
    (semitones: number) => {
      setPitch(semitones);
      applyPitch(semitones);
    },
    [applyPitch],
  );

  const [sections, setSections] = useState<GpSongSection[]>(song.sections);
  const [activeSectionId, setActiveSectionId] = useState<string | null>(null);
  const [draggedRange, setDraggedRange] = useState<BarRange | null>(null);

  // Hand every change to the sections up to the caller's copy of the song.
  // Without it, leaving the song and coming back reopens it with the list as
  // it was first loaded: a new section missing, a riff's speed reverted.
  // Skips the first run, which is the list the caller already has.
  const onSectionsChangeRef = useRef(onSectionsChange);
  useEffect(() => {
    onSectionsChangeRef.current = onSectionsChange;
  });
  const sectionsLoadedRef = useRef(false);
  useEffect(() => {
    if (!sectionsLoadedRef.current) {
      sectionsLoadedRef.current = true;
      return;
    }
    onSectionsChangeRef.current?.(sections);
  }, [sections]);

  // A breather between repeated passes is under way: alphaTab is stopped,
  // but the practice loop is still running, so the transport reads as playing.
  const [breathing, setBreathing] = useState(false);
  // A speed-trainer run, while one is under way. The song's and the riff's
  // own speeds (`speed`) never change during one.
  const [trainer, setTrainer] = useState<TrainerState | null>(null);

  const playback = useAlphaTabPlayback({
    speed,
    looping,
    volume: mix.volume,
    metronomeVolume: metronomeVolumeOf(mix),
    countInVolume: countInVolumeOf(mix),
    breatherBars: mix.breather,
    onBreathingChange: setBreathing,
    onTrainerChange: setTrainer,
    clickToPlay: true,
    onLoopChange: (range) => {
      setDraggedRange(range);
      // A fresh drag replaces whichever saved section was looping.
      if (range) setActiveSectionId(null);
    },
  });

  // The bars drawn on the score: a picked section's alone, or null for all
  // of them. Only picking a section or Whole song changes it — a drag inside
  // a shown riff, to mark a smaller one, keeps the riff on screen around it.
  // The ref is for the setup below, which reads it when a section was picked
  // before the score had loaded.
  const [shownRange, setShownRange] = useState<BarRange | null>(null);
  const shownRangeRef = useRef<BarRange | null>(null);
  // `part`, when given, is drawn instead of the one already on screen, in the
  // same render as the crop.
  const showBars = useCallback((range: BarRange | null, part?: number) => {
    const current = shownRangeRef.current;
    const unchanged =
      range === current ||
      (!!range && !!current && range.startBar === current.startBar && range.endBar === current.endBar);
    shownRangeRef.current = range;
    setShownRange(range);
    const api = apiRef.current;
    // Re-picking what is already drawn only goes back to its top: a full
    // re-render of a long score is a visible pause for nothing.
    const partTrack = part === undefined ? undefined : api?.score?.tracks?.[part];
    if (!api || (unchanged && !partTrack)) {
      scrollRef.current?.scrollTo({ top: 0 });
      return;
    }
    try {
      // alphaTab's own display range. updateSettings only rebuilds the
      // player when the player mode changes, which this never touches; a
      // Part switch's renderTracks reuses these settings, so the crop
      // survives it. The loop is re-highlighted on postRenderFinished.
      Object.assign(api.settings.display, displayRangeFor(range));
      api.updateSettings();
      if (partTrack) api.renderTracks([partTrack]);
      else api.render();
    } catch {
      /* the api may be mid-teardown */
    }
    scrollRef.current?.scrollTo({ top: 0 });
  }, []);

  // Picking a riff draws only its bars, on the part it was made on, and
  // plays it once, at its own speed, stopping at its last bar: Repeat goes
  // off and alphaTab's playback range does the stopping, leaving the playhead
  // back on the riff's first bar for the next go. Turn Repeat on to drill it
  // instead.
  const playSection = useCallback(
    (section: GpSongSection) => {
      const range = { startBar: section.startBar, endBar: section.endBar };
      setActiveSectionId(section.id);
      setDraggedRange(null);
      setLooping(false);
      setSpeed(speedForSection(section, songSpeed));
      playback.applyLoop(range);
      const part = partForSection(section, trackIndexRef.current, song.trackNames.length);
      if (part === trackIndexRef.current) {
        showBars(range);
      } else {
        choosePart(part);
        showBars(range, part);
      }
    },
    [playback, songSpeed, showBars, choosePart, song.trackNames.length],
  );

  // Back to the whole song: every bar, at the song's own speed.
  const playWholeSong = useCallback(() => {
    setActiveSectionId(null);
    setSpeed(songSpeed);
    playback.clearLoop();
    showBars(null);
  }, [playback, songSpeed, showBars]);

  const saveSection = useCallback(
    async (name: string) => {
      if (!draggedRange) return;
      const res = await fetch(`/api/gpsongs/${song.id}/sections`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        // Named at the speed it was being played at, which is where its own
        // speed starts.
        // Same for the part: the one on screen is the one it opens on.
        body: JSON.stringify({
          name,
          ...draggedRange,
          playbackSpeed: speed,
          trackIndex: trackIndexRef.current,
        }),
      });
      if (!res.ok) return;
      const created: GpSongSection = await res.json();
      setSections((prev) => [...prev, created]);
      setDraggedRange(null);
      setActiveSectionId(created.id);
    },
    [draggedRange, song.id, speed],
  );

  const renameSection = useCallback(
    async (id: string, name: string) => {
      if (!name.trim()) return;
      setSections((prev) => prev.map((s) => (s.id === id ? { ...s, name: name.trim() } : s)));
      await fetch(`/api/gpsongs/${song.id}/sections/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name.trim() }),
      }).catch(() => {});
    },
    [song.id],
  );

  const deleteSection = useCallback(
    async (id: string) => {
      setSections((prev) => prev.filter((s) => s.id !== id));
      if (activeSectionId === id) playWholeSong();
      await fetch(`/api/gpsongs/${song.id}/sections/${id}`, { method: "DELETE" }).catch(() => {});
    },
    [song.id, activeSectionId, playWholeSong],
  );

  const handlePlayPause = useCallback(() => {
    const api = apiRef.current;
    if (!api) return;
    // Pausing during a breather means: no next pass.
    if (playback.cancelBreather()) return;
    try {
      if (isPlaying) api.pause();
      else api.play();
    } catch {
      /* ignore */
    }
  }, [isPlaying, playback]);

  // A speed change is saved to whatever is being played (see speedOwner):
  // the picked section, nothing yet for an unsaved range, else the song.
  const handleSpeedChange = useCallback(
    (next: number) => {
      setSpeed(next);
      const owner = speedOwner(activeSectionId, draggedRange);
      if (owner.kind === "song") {
        setSongSpeed(next);
        onUpdate({ playbackSpeed: next });
      } else if (owner.kind === "section") {
        setSections((prev) =>
          prev.map((s) => (s.id === owner.id ? { ...s, playbackSpeed: next } : s)),
        );
        void fetch(`/api/gpsongs/${song.id}/sections/${owner.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ playbackSpeed: next }),
        }).catch(() => {});
      }
    },
    [activeSectionId, draggedRange, onUpdate, song.id],
  );

  // Record that this song was practised.
  //
  // Not usePracticeSessionTracker: its PlayedRef has slots for a track, jam
  // track, book video and video, and adding a fifth means reshaping
  // TrackableItem, playedRefForItem, PlayedRef and the metrics route — four
  // files of shared plumbing for one column. Same four-second threshold as
  // that hook, kept local.
  const markedPlayedRef = useRef(false);
  useEffect(() => {
    if (!isPlaying) return;
    if (markedPlayedRef.current) return;
    const timer = setTimeout(() => {
      markedPlayedRef.current = true;
      onUpdate({ lastPlayedAt: new Date().toISOString() });
    }, 4000);
    return () => clearTimeout(timer);
  }, [isPlaying, onUpdate]);

  // Opened over the page, this player owns the window-level shortcuts that
  // BottomPlayer binds — Space above all, which would otherwise start an
  // audio jam track playing behind it. Beside one, it takes its turn
  // instead: it says it is here, and the two share by last click.
  const shared = keyboard === "shared";
  useEffect(() => {
    if (shared) return;
    return claimGlobalShortcuts();
  }, [shared]);
  useRegisterPlayer("tab", shared);

  // The mirror of BottomPlayer's: clicking into the recording beside this
  // score pauses the score, keeping its position.
  const focusedSidePlayer = useFocusedPlayer();
  useEffect(() => {
    if (!shared || focusedSidePlayer !== "audio") return;
    // No next pass either: a breather or a trainer run is called off.
    if (playback.cancelBreather()) return;
    try {
      apiRef.current?.pause();
    } catch {
      /* the api may be mid-teardown */
    }
  }, [shared, focusedSidePlayer, playback]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.code !== "Space") return;
      // Beside an audio player, Space is only ours while this is the panel
      // being worked in. Read live, as BottomPlayer reads it.
      if (shared && focusedPlayer() !== "tab") return;
      const el = event.target as HTMLElement | null;
      if (el?.closest("input, textarea, [contenteditable]")) return;
      event.preventDefault();
      handlePlayPause();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  // Names come from the row so the picker can render before the file has
  // loaded. A corrupt trackNames column leaves it empty, so fall back to
  // numbered parts rather than showing nothing.
  const trackNames =
    song.trackNames.length > 0
      ? song.trackNames
      : Array.from({ length: 1 }, (_, i) => `Track ${i + 1}`);

  const selectTrack = useCallback(
    (index: number) => {
      choosePart(index);
      const api = apiRef.current;
      const track = api?.score?.tracks?.[index];
      if (track) {
        try {
          api.renderTracks([track]);
        } catch {
          /* ignore — a re-render will follow anyway */
        }
      }
    },
    [choosePart],
  );

  useEffect(() => {
    if (!containerRef.current || typeof window === "undefined") return;
    let destroyed = false;
    let detachPlayback: (() => void) | null = null;

    const init = async () => {
      try {
        setError(null);
        setReady(false);
        const alphaTab = await import("@coderline/alphatab");
        const { AlphaTabApi, Settings, Environment } = alphaTab;
        if (destroyed || !containerRef.current) return;

        // Worker/worklet URLs must be explicit — alphaTab otherwise
        // auto-detects from import.meta.url, which points at the bundled
        // chunk and breaks.
        if (!Environment.isRunningInWorker) {
          Environment.initializeMain(
            () => new Worker("/alphaTab.worker.mjs", { type: "module" }),
            (ctx: AudioContext) => ctx.audioWorklet.addModule("/alphaTab.worklet.mjs"),
          );
        }

        const settings = new Settings();
        settings.core.fontDirectory = "/font/";
        // No `core.tex`: this loads Guitar Pro bytes, not AlphaTex.
        settings.player.playerMode = alphaTab.PlayerMode.EnabledSynthesizer;
        settings.player.soundFont = bankUrlRef.current;
        settings.player.enableCursor = true;
        // Continuous, gated by createPlaybackScrollHandler: scroll only when
        // a new line starts playing — one glide per line boundary at
        // alphaTab's own speed — and never past the line's pinned top.
        settings.player.scrollMode = alphaTab.ScrollMode.Continuous;
        settings.player.scrollElement = scrollRef.current!;
        // Keep a little music above the active bar rather than pinning it to
        // the very top edge, so you can see what you have just played.
        settings.player.scrollOffsetY = -40;
        // A section picked while the score was still loading.
        Object.assign(settings.display, displayRangeFor(shownRangeRef.current));

        const api = new AlphaTabApi(containerRef.current, settings);
        api.customScrollHandler = createPlaybackScrollHandler(api);
        apiRef.current = api;
        detachPlayback = playback.attach(api, alphaTab);

        api.playerStateChanged.on((e: any) => {
          if (destroyed) return;
          const playing = e.state === 1; // synth.PlayerState.Playing
          isPlayingRef.current = playing;
          setIsPlaying(playing);
          onPlayingChangeRef.current?.(playing);
        });

        // alphaTab reports far more than "cannot read this file" here — a
        // failed soundfont fetch and any caught render exception come through
        // the same channel. Replacing the score with the message would throw
        // away notation you were reading, with no way back short of
        // reselecting the song, so once it has drawn the error becomes a
        // banner beneath it instead. ScoreCanvas does the same.
        api.error.on((e: any) => {
          if (destroyed) return;
          const inner = e?.error || e?.innerError;
          setError(inner?.message || e?.message || "alphaTab could not read this file");
        });

        // Sound bank bookkeeping (see the swap effect below): alphaTab's own
        // load of the init bank fires soundFontLoaded; a swap's bytes land
        // later and their load fires it again, then readyForPlayback once the
        // presets are in. A swap stopped playback (loadSoundFont stops the
        // synth), so resume from the sequencer's kept position.
        api.soundFontLoaded.on(() => {
          if (destroyed) return;
          initialBankLoadedRef.current = true;
          const pending = pendingBankUrlRef.current;
          if (pending && pending !== bankUrlRef.current) {
            pendingBankUrlRef.current = null;
            bankUrlRef.current = pending;
            applySoundBankSwap(pending);
          }
        });
        api.player?.readyForPlayback.on(() => {
          if (destroyed || !resumeAfterBankRef.current) return;
          resumeAfterBankRef.current = false;
          try {
            api.play();
          } catch {
            /* the transport already reflects the stop */
          }
        });
        api.player?.soundFontLoadFailed.on((e: any) => {
          if (destroyed) return;
          resumeAfterBankRef.current = false;
          const inner = e?.error || e?.innerError;
          setError(inner?.message || e?.message || "Could not load the selected sound bank");
        });

        // Draw one part only. Done on scoreLoaded rather than after load()
        // resolves, because the tracks do not exist until then.
        api.scoreLoaded.on((score: any) => {
          if (destroyed) return;
          // Tab only, whatever the file chose; before the first draw, and
          // every Part switch's renderTracks reuses the same staves.
          showTabOnly(score.tracks);
          const index = Math.min(Math.max(trackIndexRef.current, 0), (score.tracks?.length ?? 1) - 1);
          const track = score.tracks?.[index];
          if (track) {
            try {
              api.renderTracks([track]);
            } catch {
              /* the default render stands */
            }
          }
          // Push whatever the mixer is already holding. Its state can be
          // changed before the score exists, and without this the buttons
          // would sit lit while the part played at full volume.
          try {
            (score.tracks ?? []).forEach((t: any, i: number) => {
              api.changeTrackVolume([t], mixRef.current.levels[i] ?? 1);
              api.changeTrackMute([t], mixRef.current.muted[i] ?? false);
              api.changeTrackSolo([t], mixRef.current.soloed[i] ?? false);
            });
          } catch {
            /* ignore */
          }
          if (pitchRef.current !== 0) applyPitch(pitchRef.current);
          setReady(true);
        });

        const response = await fetch(gpFileUrl(song.filePath));
        if (!response.ok) {
          // The row outlived its file. Say so and stay mounted, so the song
          // can still be deleted — do not retry in a loop.
          throw new Error(
            response.status === 404
              ? "This song's file is missing from disk."
              : `Could not load this song (${response.status}).`,
          );
        }
        const bytes = new Uint8Array(await response.arrayBuffer());
        if (destroyed) return;
        api.load(bytes);
      } catch (err) {
        if (!destroyed) {
          setError(err instanceof Error ? err.message : "Could not open this song");
        }
      }
    };

    init();

    return () => {
      // Before `destroyed`, which mutes the state handler: closing the dock
      // mid-playback would otherwise never report the stop, leaving the
      // caller's practice tracker counting from the moment play began — so
      // a second of playback plus a minute of idling reads as a minute of
      // practice.
      if (isPlayingRef.current) {
        isPlayingRef.current = false;
        onPlayingChangeRef.current?.(false);
      }
      destroyed = true;
      detachPlayback?.();
      detachPlayback = null;
      try {
        apiRef.current?.stop();
        apiRef.current?.destroy();
      } catch {
        /* ignore */
      }
      apiRef.current = null;
    };
    // Re-initialises only when the file changes; the track choice is applied
    // through renderTracks, not by rebuilding alphaTab.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [song.filePath, playback]);

  const partLabels = trackLabels(song.trackNames);
  const sectionsPanel = (fill: boolean) => (
    <GpSectionsPanel
      sections={sections}
      activeId={activeSectionId}
      draggedRange={draggedRange}
      songSpeed={songSpeed}
      partLabels={partLabels}
      currentPart={trackIndex}
      onPlay={playSection}
      onWholeSong={playWholeSong}
      onSave={saveSection}
      onRename={renameSection}
      onDelete={deleteSection}
      fill={fill}
    />
  );

  return (
    <div
      className="flex flex-col h-full min-h-0 gap-2"
      // Clicking anywhere in here — the score, the transport, the mixer — is
      // how this panel takes the keyboard from the audio player beside it.
      // Capture, so it still counts when a child stops the event.
      onPointerDownCapture={shared ? () => focusPlayer("tab") : undefined}
    >
      <style jsx global>{`
        .gp-song-host {
          ${SCORE_SURFACE_CSS}
        }
        /*
          With a riff shown alone every bar on screen is the riff, so its
          range fill would only tint the whole page. The needle still shows
          where playback is.
        */
        .gp-song-host.riff-only .at-selection div {
          background: transparent;
        }
      `}</style>

      <div className="flex flex-wrap items-center gap-2 shrink-0">
        <button
          type="button"
          disabled={!ready}
          onClick={handlePlayPause}
          title={isPlaying || breathing ? "Pause (Space)" : "Play (Space)"}
          aria-label={isPlaying || breathing ? "Pause" : "Play"}
          className="px-2 py-1 text-xs rounded bg-gray-600 border border-gray-500 text-gray-300 hover:bg-gray-500 hover:text-white focus:outline-none focus:border-blue-500 disabled:opacity-40 disabled:cursor-not-allowed"
        >
          {isPlaying || breathing ? "⏸ Pause" : "▶ Play"}
        </button>
        <button
          type="button"
          disabled={!ready}
          onClick={() => {
            playback.cancelBreather();
            try {
              apiRef.current?.stop();
            } catch {
              /* ignore */
            }
          }}
          aria-label="Stop"
          className="px-2 py-1 text-xs rounded bg-gray-600 border border-gray-500 text-gray-300 hover:bg-gray-500 hover:text-white focus:outline-none focus:border-blue-500 disabled:opacity-40 disabled:cursor-not-allowed"
        >
          ⏹ Stop
        </button>
        <LoopButton
          label="⟳ Repeat"
          name="Repeat"
          looping={looping}
          onToggle={() => setLooping((prev) => !prev)}
          breatherBars={mix.breather}
          onBreatherChange={(breather) => updateMix({ breather })}
          // A run's waits between passes are breathers too; they are the
          // trainer's, not Repeat's.
          breathing={breathing && !trainer}
        />
        <TrainerButton
          speed={speed}
          settings={mix.trainer}
          onSettingsChange={(next) => updateMix({ trainer: next })}
          running={trainer}
          onToggle={() => {
            if (trainer) playback.stopTrainer();
            else playback.startTrainer(mix.trainer, mix.metronome);
          }}
          disabled={!ready}
        />
        <PlaybackSpeedControl speed={speed} onChange={handleSpeedChange} />
        <PitchControl semitones={pitch} onChange={changePitch} disabled={!ready} />
        <SoundBankControl
          bankId={soundBankId}
          onChange={(id) => {
            setSoundBankPreference(id);
          }}
        />
        <PlaybackMixControl
          volume={mix.volume}
          onVolumeChange={(volume) => updateMix({ volume })}
          metronome={mix.metronome}
          metronomeOn={mix.metronomeOn}
          onMetronomeToggle={() => updateMix({ metronomeOn: !mix.metronomeOn })}
          onMetronomeChange={(metronome) => updateMix({ metronome: Math.max(0.05, metronome) })}
          countIn={mix.countIn}
          onCountInToggle={() => updateMix({ countIn: !mix.countIn })}
        />
        <GpTrackPicker
          trackNames={trackNames}
          activeIndex={trackIndex}
          onSelect={selectTrack}
          disabled={!ready}
        />
        <GpTrackMixer
          disabled={!ready}
          open={mixerOpen}
          onToggleOpen={toggleMixer}
          trackNames={trackNames}
          levels={levels}
          muted={muted}
          soloed={soloed}
          onLevelChange={setLevel}
          onMuteToggle={toggleMute}
          onSoloToggle={toggleSolo}
        />
        <span className="text-xs text-gray-400">
          {song.artist ? `${song.artist} · ` : ""}
          {song.barCount} bars
          {song.tempo ? ` · ${song.tempo} BPM` : ""}
        </span>
      </div>

      <div className="flex-1 min-h-0 flex gap-2">
        <div
          ref={scrollRef}
          className="relative flex-1 min-w-0 overflow-auto bg-gray-600 rounded border border-gray-500"
        >
          {/*
            The host always stays mounted AND always laid out. Unmounting it
            on an error would take alphaTab's canvas with it, so an error
            raised after the score drew would wipe readable notation — but
            hiding it with `display: none` was worse: alphaTab measured a
            zero-width container, laid out into nothing, and the score never
            appeared at all until a track switch forced a re-render. Anything
            shown over it is positioned absolutely for the same reason.
          */}
          <div className={`gp-song-host relative${shownRange ? " riff-only" : ""}`}>
            <div ref={containerRef} className="w-full" />
          </div>
          {!ready && !error && (
            <div className="absolute inset-0 flex items-center justify-center text-sm text-gray-400 pointer-events-none">
              Loading the score…
            </div>
          )}
          {error && !ready && (
            <div className="absolute inset-0 p-4 text-sm text-red-400">{error}</div>
          )}
          {error && ready && (
            <div className="sticky bottom-0 left-0 right-0 bg-gray-900/90 text-red-400 text-xs px-2 py-1 border-t border-gray-500">
              {error}
            </div>
          )}
        </div>
        {sectionsHost === undefined && sectionsPanel(false)}
      </div>
      {sectionsHost && createPortal(sectionsPanel(true), sectionsHost)}
    </div>
  );
}
