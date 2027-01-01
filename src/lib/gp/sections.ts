export interface BarRange {
  /** Zero-based, inclusive. */
  startBar: number;
  endBar: number;
}

/**
 * Make a bar range storable, or refuse it.
 *
 * Swaps a backwards range rather than rejecting it: dragging right to left
 * across the score is an ordinary gesture and means the same section.
 * Clamps a range that overhangs the end, because the useful part of it is
 * real. Refuses one that lies entirely outside the song, where there is
 * nothing to clamp to and guessing would store a section pointing at music
 * that does not exist.
 */
export function normalizeBarRange(range: BarRange, barCount: number): BarRange | null {
  const { startBar, endBar } = range;
  if (!Number.isInteger(startBar) || !Number.isInteger(endBar)) return null;
  if (!Number.isInteger(barCount) || barCount <= 0) return null;

  const lo = Math.min(startBar, endBar);
  const hi = Math.max(startBar, endBar);
  if (lo > barCount - 1 || hi < 0) return null;

  return { startBar: Math.max(0, lo), endBar: Math.min(barCount - 1, hi) };
}

/**
 * Which bars alphaTab should draw: a shown section's, or all of them.
 *
 * alphaTab's `display.startBar` is the bar number printed on the score
 * (1-based) and `display.barCount` -1 means every bar — the one place a
 * stored 0-based inclusive range has to be turned into that.
 */
export function displayRangeFor(range: BarRange | null): { startBar: number; barCount: number } {
  if (!range) return { startBar: 1, barCount: -1 };
  return { startBar: range.startBar + 1, barCount: range.endBar - range.startBar + 1 };
}

/**
 * The part a new section is saved with, as the request body gave it: an
 * index into the song's trackNames. Anything that is not one of the song's
 * parts stores none, and the section then opens on whichever part is up.
 */
export function sectionPartFromBody(value: unknown, trackCount: number): number | null {
  if (typeof value !== "number" || !Number.isInteger(value)) return null;
  return value >= 0 && value < trackCount ? value : null;
}

/**
 * The part to show when a section is picked: the one it was made on. A
 * section made before sections kept a part stays on the current one.
 */
export function partForSection(
  section: { trackIndex: number | null },
  current: number,
  trackCount: number,
): number {
  const saved = section.trackIndex;
  return saved !== null && saved >= 0 && saved < trackCount ? saved : current;
}
