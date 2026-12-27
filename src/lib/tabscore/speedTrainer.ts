import { clampPlaybackSpeed } from "@/lib/playbackSpeed";

/**
 * The speed trainer: one click plays the tab a little slower, at its own
 * speed, then a little faster, each a few times, with a bar of click before
 * every pass — and stops. A practice run only: nothing it plays at is saved.
 * When the passes feel clean the player raises the tab's speed by hand and
 * runs it again around the new number.
 *
 * The run itself is played by `useAlphaTabPlayback`; this is what it plays.
 */

/** How a run is shaped. One global setting, the same for every tab. */
export interface TrainerSettings {
  /** Speed-dial points either side of the tab's speed. */
  step: number;
  /** How many passes at each of the three speeds. */
  passes: number;
}

export const DEFAULT_TRAINER: TrainerSettings = { step: 2, passes: 2 };

export const TRAINER_STEP = { min: 1, max: 5 } as const;
export const TRAINER_PASSES = { min: 1, max: 6 } as const;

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
 * without taking the other with it.
 */
export function readTrainerSettings(raw: unknown): TrainerSettings {
  const p = typeof raw === "object" && raw !== null ? (raw as Record<string, unknown>) : {};
  return {
    step: wholeIn(p.step, TRAINER_STEP, DEFAULT_TRAINER.step),
    passes: wholeIn(p.passes, TRAINER_PASSES, DEFAULT_TRAINER.passes),
  };
}

/** The three speeds of a run: slower, the tab's own, faster — clamped to the speed control's range. */
function threeSpeeds(baseSpeed: number, settings: TrainerSettings): [number, number, number] {
  const base = clampPlaybackSpeed(baseSpeed);
  return [
    clampPlaybackSpeed(base - settings.step),
    base,
    clampPlaybackSpeed(base + settings.step),
  ];
}

/**
 * Every pass of a run, in order. Always three speeds × `passes` long — near
 * the ends of the speed range a clamped speed simply repeats.
 */
export function trainerSpeeds(baseSpeed: number, settings: TrainerSettings): number[] {
  return threeSpeeds(baseSpeed, settings).flatMap((speed) => Array<number>(settings.passes).fill(speed));
}

/** The run in a line, for the settings menu: "88 → 90 → 92, 2× each". */
export function trainerSummary(baseSpeed: number, settings: TrainerSettings): string {
  const times = settings.passes === 1 ? "once each" : `${settings.passes}× each`;
  return `${threeSpeeds(baseSpeed, settings).join(" → ")}, ${times}`;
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
