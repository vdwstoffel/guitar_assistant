import { speedToRate } from "@/lib/playbackSpeed";

/**
 * A pause between repeated passes in the tab players, to reset the hands
 * before the next go. Counted in bars, so it follows the music and the
 * practice speed rather than being a fixed number of seconds.
 *
 * Only the tab players have it: a score always knows its tempo, so its bars
 * — and its count-in — are exact. The recording and video players do not.
 */
export type BreatherBars = 0 | 1;

/** alphaTab's `MidiUtils.QuarterTime`: midi ticks per quarter note. */
const QUARTER_TICKS = 960;
/** Used when a bar reports no usable tempo, so the wait is never endless. */
const FALLBACK_TEMPO = 120;

/**
 * Whether alphaTab should wrap a repeat by itself.
 *
 * Only with no breather: its own loop jumps straight back to the start, so
 * while a breather is set the player stops at the end instead and the wait,
 * then the next play, is done by hand.
 */
export function alphaTabLoops(looping: boolean | undefined, bars: number | undefined): boolean {
  return !!looping && !((bars ?? 0) > 0);
}

/**
 * How long to hold before playing the next pass, in milliseconds.
 *
 * The breather's bars are bars of the one the loop starts on. With the
 * count-in on, its last bar IS the count-in — alphaTab plays that itself
 * when play is pressed again — so only the bars before it are silence to
 * wait out here: none for a 1-bar breather, one for a 2-bar one.
 */
export function breatherWaitMs(options: {
  /** Length of the bar the loop starts on, in midi ticks. */
  barTicks: number;
  /** Its tempo, in quarter notes per minute. */
  tempo: number;
  bars: number;
  countIn: boolean;
  /** Practice speed as a whole percentage; 100 when left out. */
  speed?: number;
}): number {
  const silentBars = Math.max(0, options.bars - (options.countIn ? 1 : 0));
  if (silentBars === 0 || !(options.barTicks > 0)) return 0;
  const tempo = Number.isFinite(options.tempo) && options.tempo > 0 ? options.tempo : FALLBACK_TEMPO;
  const barMs = (options.barTicks / QUARTER_TICKS) * (60000 / tempo);
  return (silentBars * barMs) / speedToRate(options.speed);
}
