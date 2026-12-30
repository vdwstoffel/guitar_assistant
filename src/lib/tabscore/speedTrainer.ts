import { clampPlaybackSpeed } from "@/lib/playbackSpeed";

/**
 * The speed trainer: one click plays the tab a little slower, at its own
 * speed, then a little faster — by default once slower (a warm-up), three
 * times at speed (where the work is) and twice faster (to push the ceiling)
 * — with a bar of click before every pass, and stops. A practice run only: nothing it plays at is saved.
 * When the passes feel clean the player raises the tab's speed by hand and
 * runs it again around the new number.
 *
 * The run itself is played by `useAlphaTabPlayback`; this is what it plays.
 */

/** How a run is shaped. One global setting, the same for every tab. */
export interface TrainerSettings {
  /** Speed-dial points either side of the tab's speed. */
  step: number;
  /** Passes a step slower, first; 0 skips it. */
  slower: number;
  /** Passes at the tab's own speed; at least one. */
  atSpeed: number;
  /** Passes a step faster, last; 0 skips it. */
  faster: number;
}

/** 1 · 3 · 2: little time slow, most at speed, a push faster (user, 2026-12-29). */
export const DEFAULT_TRAINER: TrainerSettings = { step: 2, slower: 1, atSpeed: 3, faster: 2 };

export const TRAINER_STEP = { min: 1, max: 5 } as const;
/** Slower and faster passes: none up to six. */
export const TRAINER_SIDE_PASSES = { min: 0, max: 6 } as const;
/** Passes at speed: at least one, so a run is never empty. */
export const TRAINER_AT_SPEED_PASSES = { min: 1, max: 6 } as const;

/** Where a run is, for the button: `pass` counts from 1. */
export interface TrainerState {
  speed: number;
  pass: number;
  total: number;
}

function wholeIn(value: unknown, range: { min: number; max: number }, fallback: number): number {
  return typeof value === "number" && Number.isInteger(value) && value >= range.min && value <= range.max
    ? value
    : fallback;
}

/**
 * Settings read back from storage. Each field stands on its own: one that is
 * missing, out of range or not a whole number falls back to its default
 * without taking the others with it. A setting saved before the three counts
 * (a single `passes`) keeps its step and gets the default counts.
 */
export function readTrainerSettings(raw: unknown): TrainerSettings {
  const p = typeof raw === "object" && raw !== null ? (raw as Record<string, unknown>) : {};
  return {
    step: wholeIn(p.step, TRAINER_STEP, DEFAULT_TRAINER.step),
    slower: wholeIn(p.slower, TRAINER_SIDE_PASSES, DEFAULT_TRAINER.slower),
    atSpeed: wholeIn(p.atSpeed, TRAINER_AT_SPEED_PASSES, DEFAULT_TRAINER.atSpeed),
    faster: wholeIn(p.faster, TRAINER_SIDE_PASSES, DEFAULT_TRAINER.faster),
  };
}

/**
 * A run's speeds with their passes: slower, the tab's own, faster — clamped
 * to the speed control's range. A speed with no passes is left out.
 */
function legs(baseSpeed: number, settings: TrainerSettings): { speed: number; passes: number }[] {
  const base = clampPlaybackSpeed(baseSpeed);
  return [
    { speed: clampPlaybackSpeed(base - settings.step), passes: settings.slower },
    { speed: base, passes: settings.atSpeed },
    { speed: clampPlaybackSpeed(base + settings.step), passes: settings.faster },
  ].filter((leg) => leg.passes > 0);
}

/**
 * Every pass of a run, in order: slower, at speed, faster, each its own
 * number of times. Near the ends of the speed range a clamped speed simply
 * repeats; no pass is dropped.
 */
export function trainerSpeeds(baseSpeed: number, settings: TrainerSettings): number[] {
  return legs(baseSpeed, settings).flatMap(({ speed, passes }) => Array<number>(passes).fill(speed));
}

/** The run in a line, for the settings menu: "88 ×1 → 90 ×3 → 92 ×2". */
export function trainerSummary(baseSpeed: number, settings: TrainerSettings): string {
  return legs(baseSpeed, settings).map(({ speed, passes }) => `${speed} ×${passes}`).join(" → ");
}

/**
 * A run under way: every pass's speed, which one is playing, and what to put
 * back afterwards. `baseSpeed` is the tab's own speed when the run started —
 * a different speed arriving later means the player changed it, which ends
 * the run. `clickVolume` is the level of the bar of click before each pass,
 * which sounds even with the count-in switched off.
 */
export interface TrainerRun {
  speeds: number[];
  index: number;
  baseSpeed: number;
  clickVolume: number;
}

export function startRun(baseSpeed: number, settings: TrainerSettings, clickVolume: number): TrainerRun {
  return { speeds: trainerSpeeds(baseSpeed, settings), index: 0, baseSpeed, clickVolume };
}

/** The run moved on to its next pass, or null when that was the last. */
export function nextPass(run: TrainerRun): TrainerRun | null {
  return run.index + 1 < run.speeds.length ? { ...run, index: run.index + 1 } : null;
}

export function runState(run: TrainerRun): TrainerState {
  return { speed: run.speeds[run.index], pass: run.index + 1, total: run.speeds.length };
}
