// Clicking two frets on the Fretboard screen focuses on the range between
// them: the first click marks a fret, the second frames the range, and a third
// starts over with a new mark.

export interface FretFocus {
  /** The first fret of a range still being picked. */
  anchor: number | null;
  /** The framed range, inclusive. */
  range: { lowFret: number; highFret: number } | null;
}

export const NO_FOCUS: FretFocus = { anchor: null, range: null };

export function nextFocusRange(focus: FretFocus, fret: number): FretFocus {
  if (focus.anchor === null) return { anchor: fret, range: null };
  return {
    anchor: null,
    range: { lowFret: Math.min(focus.anchor, fret), highFret: Math.max(focus.anchor, fret) },
  };
}
