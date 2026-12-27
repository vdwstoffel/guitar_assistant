import type { BreatherBars } from "./breather";
import { DEFAULT_TRAINER, readTrainerSettings, type TrainerSettings } from "./speedTrainer";

/**
 * The tab editor's listening preferences: how loud the score plays and
 * whether the metronome clicks.
 *
 * Kept in localStorage rather than on the tab in the database, unlike the
 * practice speed beside them. Speed is a property of how you are working
 * THIS exercise; these are a property of how you like to listen, and wanting
 * the click on does not change from one tab to the next. It also keeps a
 * migration off a database whose contents are hand-made and valuable.
 *
 * Every accessor is wrapped: localStorage throws in a private window and
 * with site data blocked, and returns nothing at all in a fresh profile. The
 * defaults are perfectly usable, so a failure here is not worth reporting.
 */
export interface MixPrefs {
  /** Score playback volume, 0-1, in alphaTab's own unit. */
  volume: number;
  /** Metronome click volume when it is on, 0-1. Never zero — see `on`. */
  metronome: number;
  /** alphaTab has no enable flag; off is written as a volume of zero. */
  metronomeOn: boolean;
  /**
   * Tick out a bar before playback starts. Independent of the metronome —
   * counting yourself in and then playing to silence is a normal way to
   * practise — but it borrows the same level, since both are the same click.
   */
  countIn: boolean;
  /**
   * Play the beat at the caret as you enter a note or move onto it (the note
   * preview). A listening preference like the others: on by default, and the
   * same for every tab.
   */
  previewNotes: boolean;
  /**
   * Bars of pause between repeated passes (see `breather.ts`): 1, the
   * default, or 0 to wrap instantly. How you like to practise rather than a
   * property of one tab, so it is the same in every tab player.
   *
   * Stored as `breather`, not the `breatherBars` of the first version, which
   * defaulted to off and wrote that 0 out whenever ANY listening setting was
   * saved. That stored 0 says nothing about a choice, so it is never read.
   */
  breather: BreatherBars;
  /**
   * The speed trainer's shape: the step either side of the tab's speed and
   * the passes at each (see `speedTrainer.ts`). One setting for every tab,
   * like the breather — how you like to drill, not a property of one tab.
   */
  trainer: TrainerSettings;
}

const KEY = "tabEditorMix";

export const DEFAULT_MIX: MixPrefs = {
  volume: 1,
  metronome: 0.7,
  metronomeOn: false,
  countIn: true,
  previewNotes: true,
  breather: 1,
  trainer: DEFAULT_TRAINER,
};

function clamp01(value: unknown, fallback: number): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(1, Math.max(0, n));
}

function loadMix(): MixPrefs {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return DEFAULT_MIX;
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) return DEFAULT_MIX;
    const p = parsed as Partial<Record<keyof MixPrefs, unknown>>;
    return {
      volume: clamp01(p.volume, DEFAULT_MIX.volume),
      // A stored zero would make the slider useless the moment the click is
      // switched back on, so the audible level never goes below a whisper.
      metronome: Math.max(0.05, clamp01(p.metronome, DEFAULT_MIX.metronome)),
      metronomeOn: p.metronomeOn === true,
      // `!== false`, not `=== true`: prefs written before the count-in
      // existed have no flag at all, and those should get the default rather
      // than the opposite of it.
      countIn: p.countIn !== false,
      // Same reasoning as countIn: prefs saved before the preview existed
      // carry no flag, and must come back as the default (on).
      previewNotes: p.previewNotes !== false,
      // Only a stored 0 is a deliberate No breather. Absent — including prefs
      // holding the first version's `breatherBars` — and junk are the default.
      breather: p.breather === 0 ? 0 : 1,
      trainer: readTrainerSettings(p.trainer),
    };
  } catch {
    return DEFAULT_MIX;
  }
}

function saveMix(mix: MixPrefs): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(mix));
  } catch {
    /* the choice just will not survive a reload */
  }
}

/*
 * Exposed as a `useSyncExternalStore` source rather than component state
 * seeded from an effect. localStorage cannot be read while rendering on the
 * server, and seeding it afterwards means rendering once with the defaults
 * and again with the stored values — the cascading render React warns about.
 * A store gives `getServerSnapshot` for the first pass and a stable cached
 * object for the rest, so the values are right from the client's first
 * render. The snapshot must stay referentially stable between writes or
 * React re-renders without end, which is what `cached` is for.
 */
let cached: MixPrefs | null = null;
let cachedExercise: MixPrefs | null = null;
const listeners = new Set<() => void>();

/**
 * Which tab player is asking. Songs keep the click off by default, which
 * suits a long take; an exercise from a book is played slowly against the
 * click, so there it starts on, with the count-in. Everything else (volume,
 * click level, preview, breather, trainer) is shared between the two scopes.
 */
export type MixScope = "song" | "exercise";

const EXERCISE_KEY = "exerciseTabMix";

/** What differs per scope: whether the click and the count-in are on. */
interface ExerciseFlags {
  metronomeOn: boolean;
  countIn: boolean;
}

const DEFAULT_EXERCISE_FLAGS: ExerciseFlags = { metronomeOn: true, countIn: true };

export const DEFAULT_EXERCISE_MIX: MixPrefs = { ...DEFAULT_MIX, ...DEFAULT_EXERCISE_FLAGS };

function loadExerciseFlags(): ExerciseFlags {
  try {
    const raw = localStorage.getItem(EXERCISE_KEY);
    if (!raw) return DEFAULT_EXERCISE_FLAGS;
    const p: unknown = JSON.parse(raw);
    if (typeof p !== "object" || p === null) return DEFAULT_EXERCISE_FLAGS;
    const f = p as Partial<Record<keyof ExerciseFlags, unknown>>;
    // Absent means the default (on); only a stored false is a choice.
    return { metronomeOn: f.metronomeOn !== false, countIn: f.countIn !== false };
  } catch {
    return DEFAULT_EXERCISE_FLAGS;
  }
}

function saveExerciseFlags(flags: ExerciseFlags): void {
  try {
    localStorage.setItem(EXERCISE_KEY, JSON.stringify(flags));
  } catch {
    /* the choice just will not survive a reload */
  }
}

export function subscribeMix(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getMix(scope: MixScope = "song"): MixPrefs {
  if (cached === null) cached = loadMix();
  if (scope === "song") return cached;
  if (cachedExercise === null) cachedExercise = { ...cached, ...loadExerciseFlags() };
  return cachedExercise;
}

/** The first render happens on the server, where nothing is stored yet. */
export function getServerMix(scope: MixScope = "song"): MixPrefs {
  return scope === "exercise" ? DEFAULT_EXERCISE_MIX : DEFAULT_MIX;
}

/** Fixed-arity forms for `useSyncExternalStore`, which needs one stable function per scope. */
export const getExerciseMix = (): MixPrefs => getMix("exercise");
export const getServerExerciseMix = (): MixPrefs => getServerMix("exercise");

export function setMix(next: MixPrefs, scope: MixScope = "song"): void {
  if (scope === "song") {
    cached = next;
    saveMix(next);
    // Rebuilt on next read from the new shared fields and the stored flags.
    cachedExercise = null;
  } else {
    const song = getMix("song");
    // The song's own click and count-in stay as they were.
    cached = {
      ...song,
      volume: next.volume,
      metronome: next.metronome,
      previewNotes: next.previewNotes,
      breather: next.breather,
      trainer: next.trainer,
    };
    saveMix(cached);
    saveExerciseFlags({ metronomeOn: next.metronomeOn, countIn: next.countIn });
    cachedExercise = next;
  }
  for (const listener of listeners) listener();
}

/** What alphaTab's `metronomeVolume` should be, given the toggle. */
export function metronomeVolumeOf(mix: MixPrefs): number {
  return mix.metronomeOn ? mix.metronome : 0;
}

/**
 * What alphaTab's `countInVolume` should be.
 *
 * Reads the level directly rather than going through `metronomeVolumeOf`:
 * a count-in with the metronome switched off still has to be audible, which
 * is the whole point of counting yourself in and then playing to silence.
 */
export function countInVolumeOf(mix: MixPrefs): number {
  return mix.countIn ? mix.metronome : 0;
}
