/* eslint-disable @typescript-eslint/no-explicit-any --
 * alphaTab's api and model types are only reachable through namespaces that
 * cannot be imported as types across the bundle boundary. These `any`s are
 * the interop boundary with that untyped surface, not unexamined typing.
 */
import { useEffect, useMemo, useRef } from "react";
import {
  getAudioSinkPreference,
  routeAlphaTabOutput,
  routeContextToSink,
  shouldApplySink,
  subscribeToAudioSinkChanges,
} from "@/lib/audioSink";
import { clampPlaybackSpeed, speedToRate } from "@/lib/playbackSpeed";
import {
  advanceClicks,
  buildClickTrack,
  countInClicks,
  seekClicks,
  type Click,
  type ClickBar,
} from "@/lib/tabscore/clickTrack";
import { alphaTabLoops, breatherWaitMs } from "@/lib/tabscore/breather";
import { playedRange } from "@/lib/tabscore/playedRange";
import {
  nextPass,
  runState,
  startRun,
  type TrainerRun,
  type TrainerSettings,
  type TrainerState,
} from "@/lib/tabscore/speedTrainer";

/** One tone for every beat: see `playClick`. */
const CLICK_HZ = 800;
/** How much quieter the beats after the first are — roughly 7dB down. */
const OFFBEAT_GAIN = 0.45;
/**
 * A count-in volume for alphaTab that makes the phase run without being
 * heard: zero would make it skip the count-in entirely.
 */
const INAUDIBLE = 0.0001;

export interface BarRange {
  /** Zero-based, inclusive. */
  startBar: number;
  endBar: number;
}

export interface PlaybackOptions {
  /** Practice speed as a whole percentage, 10-200. */
  speed?: number;
  /** Repeat on finish. */
  looping?: boolean;
  /** Score playback volume, 0-1. */
  volume?: number;
  /** Metronome click volume, 0-1. Zero is off. */
  metronomeVolume?: number;
  /** Count-in tick volume, 0-1. Zero means no count-in. */
  countInVolume?: number;
  /**
   * Bars of pause between repeated passes (see `@/lib/tabscore/breather`).
   * Zero or left out: a repeat wraps instantly, as alphaTab does it.
   */
  breatherBars?: number;
  /** A breather started or ended — the transport should read as playing meanwhile. */
  onBreathingChange?: (breathing: boolean) => void;
  /** A speed-trainer run moved on to a new pass (its state), or ended (null). */
  onTrainerChange?: (state: TrainerState | null) => void;
  /** A bar range was dragged out, or dropped. */
  onLoopChange?: (range: BarRange | null) => void;
  /**
   * A press on the score ended as a plain click, not a drag. Called on
   * release, once a drag has been ruled out — which is what lets the tab
   * editor preview a clicked beat without ever previewing a loop drag.
   */
  onClick?: () => void;

  /**
   * A click while stopped also starts playback from the clicked beat,
   * Songsterr-style. Whatever this says, a plain click seeks the playhead to
   * the clicked beat; this only decides whether the transport follows the
   * seek. On for players, off for editors, where a click edits.
   */
  clickToPlay?: boolean;
}

export interface PlaybackHandle {
  /**
   * Wire playback into a freshly created api. Call once, from inside the
   * setup that created it, with the alphaTab module in scope. Returns the
   * detach function to call during teardown.
   */
  attach(api: any, alphaTab: any): () => void;
  /** Drop any drag-selected practice range. */
  clearLoop(): void;
  /** Loop a bar range directly, as clicking a saved section does. */
  applyLoop(range: BarRange): void;
  /**
   * Call the next pass off: a breather waiting to start one, or a whole
   * speed-trainer run (which is stopped and rewound to the range's start, at
   * the tab's own speed again). True when there was one — Pause, Stop and
   * Space then mean only that, and should not also reach alphaTab.
   */
  cancelBreather(): boolean;
  /**
   * Start a speed-trainer run around the current speed (see
   * `@/lib/tabscore/speedTrainer`): from the first bar of the current range,
   * a bar of click at `clickVolume` before every pass. Replaces a run already
   * going. Nothing it plays at reaches the caller's speed.
   */
  startTrainer(settings: TrainerSettings, clickVolume: number): void;
  /**
   * End a run: playback stops and rewinds to the range's start, at the tab's
   * own speed. True when there was one.
   */
  stopTrainer(): boolean;
}

/**
 * A breather's state. It runs from the end of one pass until alphaTab
 * REPORTS the next one playing — not until play() is called, which reaches
 * the player a few milliseconds later, or the transport would flash Play in
 * between. `pending` cancels the wait while it is still being waited out —
 * the silent bars, then alphaTab drawing the rewound cursor — and is null
 * once play() has been called.
 */
interface Breather {
  active: boolean;
  pending: (() => void) | null;
}

/**
 * Animation frames to let pass before playing straight after a jump.
 *
 * alphaTab draws the cursor for a position it reports two animation frames
 * later, and reads the player's state as it does (`_onPlayerPositionChanged`
 * → beginInvoke → `_cursorUpdateBeat` → beginInvoke →
 * `_internalCursorUpdateBeat`, verified against 1.8.1). A play() inside that
 * window — the next pass after a breather or a trainer pass, a click to play
 * — makes it read Playing and start the playing cursor's slide right at the
 * start of the count-in, which reports no positions to correct it. The
 * cursor then ran about a beat ahead through the count-in and the music
 * caught up with it (the user's "purple bar moves forward", 2026-12-27).
 * Three frames: the two it needs and one to spare.
 */
const CURSOR_FRAMES = 3;
/** Frames do not run in a hidden tab, where the cursor is not seen anyway. */
const CURSOR_BACKSTOP_MS = 250;

/**
 * Call `fn` once alphaTab has drawn the cursor for the position it last
 * reported (see CURSOR_FRAMES). Returns a cancel.
 */
function afterCursorDrawn(fn: () => void): () => void {
  let done = false;
  let frame = 0;
  const hasFrames = typeof requestAnimationFrame === "function";
  const finish = () => {
    if (done) return;
    done = true;
    clearTimeout(backstop);
    if (hasFrames) cancelAnimationFrame(frame);
    fn();
  };
  const backstop = setTimeout(finish, CURSOR_BACKSTOP_MS);
  const wait = (left: number) => {
    frame = requestAnimationFrame(() => (left > 1 ? wait(left - 1) : finish()));
  };
  if (hasFrames) wait(CURSOR_FRAMES);
  return () => {
    done = true;
    clearTimeout(backstop);
    if (hasFrames) cancelAnimationFrame(frame);
  };
}

/** The speed alphaTab should play at: a run's current pass, else the tab's own. */
function effectiveSpeedOf(run: TrainerRun | null, speed: number | undefined): number | undefined {
  return run ? run.speeds[run.index] : speed;
}

/**
 * How loud the count-in is: a run always has one — the bar of click before
 * each pass, whatever the Count-in toggle says — else the chosen level.
 */
function countInLevelOf(run: TrainerRun | null, countInVolume: number | undefined): number {
  return run ? run.clickVolume : countInVolume ?? 0;
}

/**
 * End a breather, if one is under way. Outside the hook so the property
 * effect and the long-lived handle can share it through the same refs.
 */
function endBreather(
  breatherRef: { current: Breather },
  notifyRef: { current: ((breathing: boolean) => void) | undefined },
): boolean {
  const b = breatherRef.current;
  if (!b.active) return false;
  b.pending?.();
  breatherRef.current = { active: false, pending: null };
  notifyRef.current?.(false);
  return true;
}

/**
 * Everything about playing an alphaTab score that is not about editing one:
 * the click and count-in, the output device, drag-across-bars to loop, and
 * the speed/volume/looping properties.
 *
 * Extracted from the tab editor's ScoreCanvas so the Guitar Pro player can
 * have the same transport without a second copy. What stayed behind is
 * everything editor-shaped — the caret, the AlphaTex model, the six-string
 * assumption — none of which a read-only multi-track score wants.
 *
 * Takes its options through refs internally, so the long-lived alphaTab
 * subscriptions never close over stale values.
 */
export function useAlphaTabPlayback(options: PlaybackOptions): PlaybackHandle {
  const apiRef = useRef<any>(null);

  const speedRef = useRef(options.speed);
  const loopingRef = useRef(options.looping);
  const volumeRef = useRef(options.volume);
  const metronomeVolumeRef = useRef(options.metronomeVolume);
  const countInVolumeRef = useRef(options.countInVolume);
  const breatherBarsRef = useRef(options.breatherBars);
  const onBreathingChangeRef = useRef(options.onBreathingChange);
  // The breather between repeated passes, while one is under way.
  const breatherRef = useRef<Breather>({ active: false, pending: null });
  const onTrainerChangeRef = useRef(options.onTrainerChange);
  // A speed-trainer run, while one is under way. It owns the rate, the
  // looping and the count-in until it ends; the caller's speed is untouched.
  const trainerRef = useRef<TrainerRun | null>(null);
  const onLoopChangeRef = useRef(options.onLoopChange);
  const onClickRef = useRef(options.onClick);
  const clickToPlayRef = useRef(options.clickToPlay);

  // Synced in an effect rather than during render: the long-lived alphaTab
  // subscriptions read these from handlers, which only ever fire long after
  // the commit.
  useEffect(() => {
    speedRef.current = options.speed;
    loopingRef.current = options.looping;
    volumeRef.current = options.volume;
    metronomeVolumeRef.current = options.metronomeVolume;
    countInVolumeRef.current = options.countInVolume;
    breatherBarsRef.current = options.breatherBars;
    onBreathingChangeRef.current = options.onBreathingChange;
    onTrainerChangeRef.current = options.onTrainerChange;
    onLoopChangeRef.current = options.onLoopChange;
    onClickRef.current = options.onClick;
    clickToPlayRef.current = options.clickToPlay;
  });

  // The properties alphaTab holds itself, pushed whenever they change.
  useEffect(() => {
    // A trainer run does its own repeating, and its waits between passes are
    // breathers too, so Repeat and the breather setting have no say over it.
    const run = trainerRef.current;
    // Repeat or the breather switched off while one was under way: there is
    // no next pass to wait for any more.
    if (!run && (!options.looping || !((options.breatherBars ?? 0) > 0))) {
      endBreather(breatherRef, onBreathingChangeRef);
    }
    const api = apiRef.current;
    if (!api) return;
    try {
      api.playbackSpeed = speedToRate(effectiveSpeedOf(run, options.speed));
      api.isLooping = !run && alphaTabLoops(options.looping, options.breatherBars);
      if (options.volume !== undefined) api.masterVolume = options.volume;
      api.metronomeVolume = 0;
      api.countInVolume = countInLevelOf(run, options.countInVolume) > 0 ? INAUDIBLE : 0;
    } catch {
      /* ignore — the api may be mid-teardown */
    }
  }, [options.speed, options.looping, options.breatherBars, options.volume, options.countInVolume]);

  // Which phase alphaTab is in: the two click volumes mean different things
  // during the count-in and during playback, and alphaTab exposes no flag.
  const countingInRef = useRef(false);
  const clickContextRef = useRef<AudioContext | null>(null);

  // The click grid, and how far through it playback has got. Rebuilt whenever
  // the score is re-rendered, because an edit moves every tick after it.
  const clickBarsRef = useRef<ClickBar[]>([]);
  const clickTrackRef = useRef<Click[]>([]);
  const clickCursorRef = useRef(0);
  const lastTickRef = useRef(0);
  // One count-in is scheduled in full from its first tick, so later ticks of
  // the same count-in are ignored.
  const countInScheduledRef = useRef(false);

  // Drag state. Refs, not state: these change many times per drag and must
  // not re-render the score underneath it.
  const dragStartBeatRef = useRef<any>(null);
  const draggedRef = useRef(false);
  const dragPreviewRef = useRef<BarRange | null>(null);
  const loopBarsRef = useRef<BarRange | null>(null);

  // Built once, inside a memo: every helper below reads its inputs through
  // refs, so nothing goes stale, and a fresh handle each render would be an
  // unstable dependency that forced the caller's setup effect to tear
  // alphaTab down and rebuild it on every render. Refs are exempt from
  // exhaustive-deps, so the empty dependency list is honest.
  const handle = useMemo<PlaybackHandle>(() => {
    /**
     * One click, every beat, with the downbeat louder — same tone, same decay,
     * only the gain differs, because two different tones are distracting to
     * play along to.
     *
     * `inSeconds` schedules it ahead on the audio clock instead of playing it
     * now, which is how the count-in stays even: its ticks are handed to us
     * all at the wrong moments (see `clickTrack`), but their spacing is known.
     */
    const playClick = (level: number, accent: boolean, inSeconds = 0) => {
      try {
        let ctx = clickContextRef.current;
        if (!ctx) {
          ctx = new AudioContext();
          clickContextRef.current = ctx;
          void routeContextToSink(ctx);
        }
        if (ctx.state === "suspended") void ctx.resume();

        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.frequency.value = CLICK_HZ;
        const at = ctx.currentTime + Math.max(0, inSeconds);
        gain.gain.setValueAtTime(level * (accent ? 1 : OFFBEAT_GAIN), at);
        gain.gain.exponentialRampToValueAtTime(0.001, at + 0.05);
        osc.start(at);
        osc.stop(at + 0.05);
      } catch {
        /* no audio output available — the score itself still plays */
      }
    };

    /**
     * What alphaTab itself gets, which is not what the user chose.
     *
     * Its metronome is silenced outright: every tick is played above instead.
     * The count-in cannot be silenced the same way, because a count-in volume
     * of zero makes alphaTab skip the count-in phase altogether rather than
     * run it quietly — so it gets a whisper, far below anything audible, which
     * is enough to make the phase happen and emit its ticks.
     */
    const applyClickVolumes = (api: any) => {
      api.metronomeVolume = 0;
      api.countInVolume = countInLevelOf(trainerRef.current, countInVolumeRef.current) > 0 ? INAUDIBLE : 0;
    };

    /**
     * Rebuild the click grid from alphaTab's tick cache — the order bars are
     * actually played in, repeats and all — and put the cursor back where
     * playback currently is, so a rebuild never replays what has been heard.
     */
    const rebuildClickTrack = () => {
      const lookups = apiRef.current?.tickCache?.masterBars ?? [];
      const bars: ClickBar[] = [];
      for (const mb of lookups) {
        const master = mb?.masterBar;
        if (!master || !Number.isFinite(mb.start) || !Number.isFinite(mb.end)) continue;
        bars.push({
          start: mb.start,
          end: mb.end,
          numerator: master.timeSignatureNumerator,
          denominator: master.timeSignatureDenominator,
        });
      }
      clickBarsRef.current = bars;
      clickTrackRef.current = buildClickTrack(bars);
      clickCursorRef.current = seekClicks(clickTrackRef.current, lastTickRef.current);
    };

    /** A click the playhead has just reached, at whatever volume is set now. */
    const emitClick = (click: Click) => {
      const level = metronomeVolumeRef.current ?? 0;
      if (level > 0) playClick(level, click.accent);
    };

    /**
     * The whole count-in, scheduled from its first tick.
     *
     * Only the first tick arrives at an honest moment — the start of the audio
     * — so the rest are laid out from it on the audio clock at the spacing the
     * event itself reports, divided by the practice speed. Waiting for each
     * tick to be delivered instead is what made the count-in uneven.
     */
    const scheduleCountIn = (midi: any) => {
      const level = countInLevelOf(trainerRef.current, countInVolumeRef.current);
      if (level <= 0) return;
      const rate = speedToRate(effectiveSpeedOf(trainerRef.current, speedRef.current));
      const spacing = (midi?.metronomeDurationInMilliseconds ?? 0) / 1000 / (rate || 1);
      const count = countInClicks(clickBarsRef.current, apiRef.current?.tickPosition ?? 0);
      for (let k = 0; k < count; k++) playClick(level, k === 0, k * spacing);
    };

    /**
     * Bars of the track currently DRAWN, not of the score's first track.
     *
     * The editor only ever renders one track so the two are the same there,
     * but the GP player draws whichever part you picked. Reading tracks[0]
     * would highlight beats belonging to a track that is not on screen, so a
     * drag over the Bass staff would select against the Lead's beats.
     * `api.tracks` is what renderTracks last drew.
     */
    const barsOf = () => {
      const api = apiRef.current;
      const rendered = api?.tracks?.[0] ?? api?.score?.tracks?.[0];
      return rendered?.staves?.[0]?.bars ?? [];
    };

    const highlightBars = (aIndex: number, bIndex: number): BarRange | null => {
      const bars = barsOf();
      const start = Math.min(aIndex, bIndex);
      const end = Math.max(aIndex, bIndex);
      const firstBeat = bars[start]?.voices?.[0]?.beats?.[0];
      const endBeats = bars[end]?.voices?.[0]?.beats;
      const lastBeat = endBeats?.[endBeats.length - 1];
      if (!firstBeat || !lastBeat) return null;
      try {
        apiRef.current?.highlightPlaybackRange(firstBeat, lastBeat);
      } catch {
        return null;
      }
      return { startBar: start, endBar: end };
    };

    /**
     * Make the range play its repeats as written.
     *
     * alphaTab has just built the range from the highlight, which takes the
     * FIRST time each bar is played — so a passage marked ×2 stopped after
     * its first time through. Replace it with the range worked out from the
     * order bars are actually played in (see playedRange). Left alone when
     * that gives the same ticks or none, so alphaTab's own range stands.
     */
    const applyPlayedRange = (range: BarRange) => {
      const api = apiRef.current;
      if (!api) return;
      const lookups: any[] = api.tickCache?.masterBars ?? [];
      const ticks = playedRange(
        lookups.map((mb) => ({ index: mb?.masterBar?.index ?? -1, start: mb.start, end: mb.end })),
        range,
      );
      const current = api.playbackRange;
      if (!ticks || (current && current.startTick === ticks.startTick && current.endTick === ticks.endTick)) return;
      try {
        api.playbackRange = ticks;
      } catch {
        /* alphaTab's own range stays */
      }
    };

    /**
     * Put the stored range back after a render.
     *
     * In the editor every edit re-parses and calls renderScore with a brand
     * new Score, whose Beats are different objects from the ones the range was
     * built from. The loop deliberately survives editing, so it is re-applied
     * from bar indices rather than left to alphaTab. The GP player re-renders
     * on every track switch, which is the same problem.
     */
    const reapplyLoop = () => {
      const wanted = loopBarsRef.current;
      if (!wanted) return;
      const bars = barsOf();
      if (wanted.startBar >= bars.length) {
        // The bars it covered are gone; drop it rather than guess.
        loopBarsRef.current = null;
        try {
          apiRef.current?.clearPlaybackRangeHighlight();
          if (apiRef.current) apiRef.current.playbackRange = null;
        } catch {
          /* ignore */
        }
        onLoopChangeRef.current?.(null);
        return;
      }
      const end = Math.min(wanted.endBar, bars.length - 1);
      if (!highlightBars(wanted.startBar, end)) return;
      try {
        apiRef.current?.applyPlaybackRangeFromHighlight();
      } catch {
        return;
      }
      applyPlayedRange({ startBar: wanted.startBar, endBar: end });
      if (end !== wanted.endBar) {
        loopBarsRef.current = { startBar: wanted.startBar, endBar: end };
        onLoopChangeRef.current?.(loopBarsRef.current);
      }
    };

    /**
     * The midi tick at which a plain bar click should land: the START of the
     * bar whose beat was clicked, in the same tick space `api.tickPosition`
     * seeks to (repeats resolved by alphaTab's own lookup, via the clicked
     * beat's own bar). Null for a release off any beat, or before midi
     * generation built the cache.
     *
     * It used to be the clicked BEAT's start, which made a click in the
     * middle of a bar land there — Jasper/friend's 'clicking a bar already
     * skips a few clicks into the bar' (2026-10-21): the count-in ran, then
     * playback resumed from beat 3 or 4 instead of the bar you aimed at. A
     * bar click means the bar.
     */
    const clickedBeatTick = (beat: any): number | null => {
      try {
        const bar = beat?.voice?.bar;
        const firstBeat = bar?.voices?.[0]?.beats?.[0] ?? beat;
        const tick = apiRef.current?.tickCache?.getBeatStart(firstBeat);
        return typeof tick === "number" && Number.isFinite(tick) ? tick : null;
      } catch {
        return null;
      }
    };

    /**
     * Hold for `wait` ms, reading as playing, then start the next pass —
     * once alphaTab has drawn the cursor back on the range's first bar (see
     * CURSOR_FRAMES). Cancelled by endBreather.
     */
    const breatheThenPlay = (wait: number) => {
      const api = apiRef.current;
      if (!api) return;
      endBreather(breatherRef, onBreathingChangeRef);
      onBreathingChangeRef.current?.(true);
      let cancelDraw: (() => void) | null = null;
      const timer = setTimeout(() => {
        cancelDraw = afterCursorDrawn(() => {
          if (apiRef.current !== api || breatherRef.current.pending !== cancel) return;
          // Still breathing until alphaTab says it is playing (state 1).
          breatherRef.current = { active: true, pending: null };
          try {
            api.play();
          } catch {
            endBreather(breatherRef, onBreathingChangeRef);
          }
        });
      }, wait);
      const cancel = () => {
        clearTimeout(timer);
        cancelDraw?.();
      };
      breatherRef.current = { active: true, pending: cancel };
    };

    /** The player as the tab has it again: its own speed, looping and count-in. */
    const restoreAfterRun = (api: any) => {
      try {
        api.playbackSpeed = speedToRate(speedRef.current);
        api.isLooping = alphaTabLoops(loopingRef.current, breatherBarsRef.current);
        applyClickVolumes(api);
      } catch {
        /* the api may be mid-teardown */
      }
    };

    /** Set alphaTab up for the pass a run is on, and say so. */
    const applyPass = (api: any, run: TrainerRun) => {
      try {
        api.playbackSpeed = speedToRate(run.speeds[run.index]);
        api.isLooping = false;
        applyClickVolumes(api);
      } catch {
        /* the api may be mid-teardown */
      }
      onTrainerChangeRef.current?.(runState(run));
    };

    const stopTrainer = (): boolean => {
      if (!trainerRef.current) return false;
      trainerRef.current = null;
      endBreather(breatherRef, onBreathingChangeRef);
      const api = apiRef.current;
      if (api) {
        try {
          // Back to the range's first bar (AlphaSynth.stop seeks there).
          api.stop();
        } catch {
          /* ignore */
        }
        restoreAfterRun(api);
      }
      onTrainerChangeRef.current?.(null);
      return true;
    };

    const startTrainer = (settings: TrainerSettings, clickVolume: number) => {
      const api = apiRef.current;
      if (!api) return;
      endBreather(breatherRef, onBreathingChangeRef);
      const run = startRun(clampPlaybackSpeed(speedRef.current), settings, clickVolume);
      trainerRef.current = run;
      try {
        // Whatever was playing, the run starts from the top of the range —
        // played like a pass after a breather, so the transport reads as
        // playing meanwhile and the cursor is drawn back there first.
        api.stop();
        applyPass(api, run);
        breatheThenPlay(0);
      } catch {
        trainerRef.current = null;
        restoreAfterRun(api);
        onTrainerChangeRef.current?.(null);
      }
    };

    /**
     * Ends a drag with whatever bars it last covered. Called from beatMouseUp
     * for a release over the score, and from the window listener for one that
     * lands anywhere else — alphaTab binds mouseup to its own canvas element,
     * so a release past the right edge of the last bar (the natural way to
     * select "to the end") never reaches it, and without this the drag would
     * hang: its own _isBeatMouseDown stays set, and plain hovering would then
     * keep extending the selection.
     */
    const commitDrag = () => {
      const range = dragPreviewRef.current;
      dragStartBeatRef.current = null;
      dragPreviewRef.current = null;
      if (!draggedRef.current) return false;
      draggedRef.current = false;
      if (!range || !highlightBars(range.startBar, range.endBar)) return false;
      try {
        apiRef.current?.applyPlaybackRangeFromHighlight();
      } catch {
        return false;
      }
      applyPlayedRange(range);
      loopBarsRef.current = range;
      // A new range is a new thing to practise: any run ends, back at its top.
      stopTrainer();
      onLoopChangeRef.current?.(range);
      return true;
    };

    /**
     * The bar the next pass starts on — the loop's first, or the song's —
     * whose length and tempo the breather is counted in.
     */
    const restartBar = (): any => {
      const api = apiRef.current;
      const lookups: any[] = api?.tickCache?.masterBars ?? [];
      const start = api?.playbackRange?.startTick ?? 0;
      return lookups.find((mb) => mb.start <= start && start < mb.end) ?? lookups[0] ?? null;
    };

    const attach = (api: any, alphaTab: any): (() => void) => {
      apiRef.current = api;
      let detached = false;

      try {
        api.playbackSpeed = speedToRate(speedRef.current);
        api.isLooping = alphaTabLoops(loopingRef.current, breatherBarsRef.current);
        // Applied at attach as well as in the effects the caller runs: those
        // run before an async setup finishes, so a value chosen before the api
        // existed would otherwise be silently dropped.
        if (volumeRef.current !== undefined) api.masterVolume = volumeRef.current;
        applyClickVolumes(api);
      } catch {
        /* ignore */
      }

      api.playerStateChanged.on((e: any) => {
        if (detached) return;
        // alphaTab runs the count-in first when countInVolume is above zero,
        // and emits the same metronome events for it. There is no public flag
        // for the phase, so track it here: it ends as soon as the position
        // starts moving.
        // Stopped mid-pass by something other than the run — an edit, whose
        // re-render reloads the midi, and alphaTab stops playback to do it.
        // The run ends there, as plain playback does, rather than staying lit
        // over a stopped player for the next Play to be swallowed by. A pass
        // ending stops too, and so does the run's own start, but both are
        // followed by a breather that is already under way.
        if (e.state === 0 && e.stopped && trainerRef.current && !breatherRef.current.active) {
          trainerRef.current = null;
          restoreAfterRun(api);
          onTrainerChangeRef.current?.(null);
        }
        if (e.state === 1) {
          // Play pressed during a breather: that is the next pass, now.
          endBreather(breatherRef, onBreathingChangeRef);
          countingInRef.current = countInLevelOf(trainerRef.current, countInVolumeRef.current) > 0;
          countInScheduledRef.current = false;
          // The grid only exists once alphaTab has generated the midi, which
          // it certainly has by the time it plays.
          lastTickRef.current = api.tickPosition ?? 0;
          rebuildClickTrack();
        }
      });

      // The breather: with one set, alphaTab's own loop is off (see
      // alphaTabLoops), so a pass ends here, back on the loop's first bar.
      // Wait out its silent bars, then press play again — which runs the
      // count-in by itself when that is on, the breather's last bar. Not on a
      // pass that ended with Repeat off: that is simply the end.
      api.playerFinished.on(() => {
        if (detached) return;
        // A trainer run: on to its next pass at that pass's speed — whose
        // count-in, always on during a run, is the bar of click between them
        // — or, after the last, back to the tab as it was. alphaTab has
        // already stopped and rewound to the range's start by itself.
        const run = trainerRef.current;
        if (run) {
          const next = nextPass(run);
          trainerRef.current = next;
          if (next) {
            applyPass(api, next);
            breatheThenPlay(0);
          } else {
            restoreAfterRun(api);
            onTrainerChangeRef.current?.(null);
          }
          return;
        }
        const bars = breatherBarsRef.current ?? 0;
        if (!loopingRef.current || bars <= 0) return;
        const bar = restartBar();
        breatheThenPlay(breatherWaitMs({
          barTicks: bar ? bar.end - bar.start : 0,
          tempo: bar?.tempoChanges?.[0]?.tempo ?? 0,
          bars,
          countIn: (countInVolumeRef.current ?? 0) > 0,
          speed: speedRef.current,
        }));
      });

      // The click, driven off the playhead rather than off alphaTab's own
      // metronome events: a tick position is correct in real time at every
      // practice speed, and those events are not (see `clickTrack`). alphaTab
      // reports a position roughly every 3ms, so a click lands within that of
      // its beat — the same accuracy the old path happened to get at 100%.
      api.playerPositionChanged.on((e: any) => {
        if (detached) return;
        if (e?.currentTime > 0) countingInRef.current = false;
        const tick = e?.currentTick ?? 0;
        // A seek, or a loop that has just wrapped, has not played the clicks
        // it skipped over.
        const jumped = !!e?.isSeek || tick < lastTickRef.current;
        lastTickRef.current = tick;
        // The cursor advances whether or not the click is audible, so turning
        // the metronome on mid-bar does not let off everything missed.
        clickCursorRef.current = advanceClicks(
          clickTrackRef.current,
          clickCursorRef.current,
          tick,
          jumped,
          emitClick,
        );
      });

      // Only the count-in is still taken from alphaTab's metronome events: it
      // is a phase of its own, with no position updates to drive it, and its
      // first tick is the one honest marker of where the audio actually began.
      // alphaTab plays all its own ticks at one fixed velocity and its
      // synthesiser ignores the beat number the event carries, so there is no
      // way to accent a downbeat through it — and a second, different tone
      // layered on top just sounds like two instruments. Its own click is
      // silenced (see applyClickVolumes) and every tick is played here
      // instead: one sound throughout, the downbeat simply louder.
      api.midiEventsPlayedFilter = [alphaTab.midi.MidiEventType.AlphaTabMetronome];
      api.midiEventsPlayed.on((e: any) => {
        if (detached || !countingInRef.current || countInScheduledRef.current) return;
        for (const midi of e?.events ?? []) {
          if (!midi?.isMetronome) continue;
          countInScheduledRef.current = true;
          scheduleCountIn(midi);
          return;
        }
      });

      // Respect the app-wide output device. Applied on playerReady (the output
      // does not exist before then) and again whenever it changes elsewhere —
      // but only when the output or the preference actually changed:
      // playerReady fires about four times per edit. Routed by setSinkId on the
      // output's own context; alphaTab's setOutputDevice leaks an AudioContext
      // on every call (see routeAlphaTabOutput). A pair is remembered as soon
      // as its switch starts, so the repeats of playerReady that arrive while
      // it is in flight do nothing, and forgotten if the switch fails (a
      // headset that is not connected yet), so the next playerReady or change
      // retries it.
      let lastSink: { output: unknown; pref: string } | null = null;
      const applySink = () => {
        if (detached) return;
        const output = api.player?.output;
        const pref = getAudioSinkPreference();
        if (!shouldApplySink(lastSink, output, pref)) return;
        const attempt = { output, pref };
        lastSink = attempt;
        void routeAlphaTabOutput(output, pref).then((applied) => {
          // Not if a newer switch has started since: lastSink describes that one.
          if (!applied && lastSink === attempt) lastSink = null;
        });
      };
      api.playerReady.on(applySink);
      const unsubscribeSink = subscribeToAudioSinkChanges(applySink);

      api.postRenderFinished.on(() => {
        if (detached) return;
        reapplyLoop();
        rebuildClickTrack();
      });

      api.beatMouseDown.on((beat: any) => {
        if (detached) return;
        dragStartBeatRef.current = beat;
        draggedRef.current = false;
      });

      api.beatMouseMove.on((beat: any) => {
        if (detached) return;
        const startBar = dragStartBeatRef.current?.voice?.bar;
        const overBar = beat?.voice?.bar;
        if (!startBar || !overBar) return;
        // Only a genuine drag — moving within the beat it started on is still
        // a click as far as the caller is concerned.
        if (overBar.index === startBar.index && beat === dragStartBeatRef.current) return;
        draggedRef.current = true;
        dragPreviewRef.current = highlightBars(startBar.index, overBar.index);
      });

      api.beatMouseUp.on((beat: any) => {
        if (detached) return;
        const startBar = dragStartBeatRef.current?.voice?.bar;
        const overBar = beat?.voice?.bar;
        // Prefer the bar actually released over; fall back to the last one the
        // drag passed through when the release was off a beat.
        if (draggedRef.current && startBar && overBar) {
          dragPreviewRef.current = { startBar: startBar.index, endBar: overBar.index };
          if (overBar.index < startBar.index) {
            dragPreviewRef.current = { startBar: overBar.index, endBar: startBar.index };
          }
        }
        if (commitDrag()) return;
        // A plain click. alphaTab's own handler has already run by now, and
        // for a click (its _selectionEnd is unset, or equals _selectionStart)
        // it sets playbackRange to null. Editing a note inside the section you
        // are drilling is exactly what you do while practising, so put the
        // section back — but then jump back to where the click actually was.
        // Without that second seek a click inside a practice loop lands on the
        // loop's start (reapplyLoop seeks there) and a click anywhere else
        // leaves the playhead where it was, which is why a click used to feel
        // like starting from the beginning unless bars were dragged. mainSeek
        // clamps to playbackRange, so this seek belongs after the loop
        // restore, and lands on the section edge for a click outside it.
        reapplyLoop();
        const beatTick = clickedBeatTick(beat);
        if (beatTick !== null) {
          try {
            api.tickPosition = beatTick;
          } catch {
            /* ignore */
          }
          // A click while stopped starts playing from where it landed, the way
          // Songsterr does. Players only: a click in the editor edits.
          // After the seek's cursor is drawn (see CURSOR_FRAMES), or it
          // slides ahead through the count-in.
          if (clickToPlayRef.current && api.playerState === 0) {
            afterCursorDrawn(() => {
              if (apiRef.current !== api || api.playerState !== 0) return; // synth.PlayerState.Paused
              try {
                api.play();
              } catch {
                /* ignore */
              }
            });
          }
        }
        onClickRef.current?.();
      });

      // Bubble phase, so alphaTab's capture-phase handler on its own canvas
      // has already committed the drag by the time this runs for a release
      // over the score; commitDrag then no-ops.
      const onWindowMouseUp = () => {
        if (!detached) commitDrag();
      };
      window.addEventListener("mouseup", onWindowMouseUp);

      return () => {
        detached = true;
        trainerRef.current = null;
        endBreather(breatherRef, onBreathingChangeRef);
        unsubscribeSink();
        window.removeEventListener("mouseup", onWindowMouseUp);
        // The click's own context is separate from alphaTab's output and would
        // otherwise outlive the player.
        void clickContextRef.current?.close().catch(() => {});
        clickContextRef.current = null;
        apiRef.current = null;
      };
    };

    return {
      attach,
      clearLoop: () => {
        stopTrainer();
        loopBarsRef.current = null;
        try {
          apiRef.current?.clearPlaybackRangeHighlight();
          if (apiRef.current) apiRef.current.playbackRange = null;
        } catch {
          /* ignore */
        }
        onLoopChangeRef.current?.(null);
      },
      applyLoop: (range: BarRange) => {
        stopTrainer();
        loopBarsRef.current = range;
        reapplyLoop();
      },
      startTrainer,
      stopTrainer,
      cancelBreather: () => {
        // During a run every pass is the trainer's: calling the next one off
        // ends the run, wherever it is.
        if (trainerRef.current) return stopTrainer();
        // The silent bars were already over and the next pass's play() is on
        // its way to the player: stop it arriving as playback.
        const inFlight = breatherRef.current.active && breatherRef.current.pending === null;
        const ended = endBreather(breatherRef, onBreathingChangeRef);
        if (inFlight) {
          try {
            apiRef.current?.stop();
          } catch {
            /* ignore */
          }
        }
        return ended;
      },
    };
  }, []);

  // A speed chosen during a run — the speed control, a riff's own — ends it.
  // The run's speeds never reach the caller, so any change here is theirs.
  useEffect(() => {
    const run = trainerRef.current;
    if (run && clampPlaybackSpeed(options.speed) !== run.baseSpeed) handle.stopTrainer();
  }, [options.speed, handle]);

  return handle;
}

/** Applied by both players so a score looks the same in either. */
export const SCORE_SURFACE_CSS = `
  .at-surface {
    width: 100% !important;
    margin: 0 !important;
    background: white !important;
    overflow: hidden;
  }
  .at-surface svg {
    display: block;
    width: 100% !important;
    height: auto;
  }
  /*
    The whole-bar cursor is not drawn: the beat cursor below (the needle)
    already shows where playback is, and the yellow block over the bar only
    hid the notes under it. alphaTab still positions the element; it is just
    left transparent.
  */
  .at-cursor-bar {
    background: transparent;
  }
  /*
    alphaTab names the in-bar playhead .at-cursor-beat (see its
    createCursors), not .at-beat-cursor. The old rule matched nothing, so
    the bar cursor was visible but the position inside the bar never was.
    alphaTab sizes and moves this element itself (a 3px-wide absolutely
    positioned div it scales and animates from beat to beat while playing);
    only its colour is left to CSS.
  */
  .at-cursors .at-cursor-beat {
    background: rgba(64, 64, 255, 0.9);
    width: 3px;
  }
  /*
    Songsterr-style note tint: while playing, alphaTab puts at-highlight
    on the notes and beats currently sounding (enableElementHighlighting,
    on by default). Without a rule for it the highlighting runs invisibly.
  */
  .at-highlight {
    background-color: rgba(59, 130, 246, 0.18);
  }
  /*
    The drag-selected practice range. alphaTab positions this overlay but
    gives it no background of its own, so without this rule a selected
    section looks identical to an unselected one.
  */
  .at-selection div {
    background: rgba(59, 130, 246, 0.22);
  }
`;
