import type { BarRange } from "@/lib/gp/sections";

/** One pass of a bar, as alphaTab plays it (`tickCache.masterBars`). */
export interface PlayedBar {
  /** The bar's index in the score, 0-based. */
  index: number;
  /** Midi ticks of this pass of the bar. */
  start: number;
  end: number;
}

/**
 * How far before the last beat's end a range stops — alphaTab's own margin
 * in `applyPlaybackRangeFromHighlight`, which keeps the highlight on the last
 * beat rather than spilling onto the next bar's first.
 */
const END_MARGIN_TICKS = 50;

/**
 * The ticks a bar range should play, repeats and all.
 *
 * alphaTab builds a range from the FIRST time each bar is played, so a range
 * over a passage marked to repeat stops at the end of its first time through
 * — Twist and Shout's four bars ×2 played once, then looped. This walks the
 * bars in the order they are actually played instead, and takes the first
 * unbroken stretch that stays inside the range: from the first pass of its
 * start bar to the last pass of its end bar in that stretch. A repeat the
 * range covers is then played as written; one that would lead back out of
 * the range (picking bars 3-6 after a repeat of 1-4) is entered at its last
 * time through, so playback never wanders into bars that were not picked.
 *
 * Null when the played order does not contain the range, so the caller can
 * leave alphaTab's own range in place.
 */
export function playedRange(
  bars: PlayedBar[],
  range: BarRange,
): { startTick: number; endTick: number } | null {
  const inside = (bar: PlayedBar) => bar.index >= range.startBar && bar.index <= range.endBar;

  let i = 0;
  while (i < bars.length) {
    if (!inside(bars[i])) {
      i++;
      continue;
    }
    // One unbroken stretch of the range: bars[i .. j - 1].
    let j = i;
    while (j < bars.length && inside(bars[j])) j++;

    let first = -1;
    let last = -1;
    for (let k = i; k < j; k++) {
      if (first < 0 && bars[k].index === range.startBar) first = k;
      if (bars[k].index === range.endBar) last = k;
    }
    if (first >= 0 && last >= first) {
      return { startTick: bars[first].start, endTick: bars[last].end - END_MARGIN_TICKS };
    }
    i = j;
  }
  return null;
}
