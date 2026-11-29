import { describe, it, expect } from "vitest";
import { NO_FOCUS, nextFocusRange } from "./fretFocus";

describe("nextFocusRange", () => {
  it("marks the first fret clicked", () => {
    expect(nextFocusRange(NO_FOCUS, 5)).toEqual({ anchor: 5, range: null });
  });

  it("frames the range on the second click", () => {
    const marked = nextFocusRange(NO_FOCUS, 5);
    expect(nextFocusRange(marked, 8)).toEqual({ anchor: null, range: { lowFret: 5, highFret: 8 } });
  });

  it("accepts the frets in either order", () => {
    const marked = nextFocusRange(NO_FOCUS, 8);
    expect(nextFocusRange(marked, 5)).toEqual({ anchor: null, range: { lowFret: 5, highFret: 8 } });
  });

  it("makes a one-fret range when the same fret is clicked twice", () => {
    const marked = nextFocusRange(NO_FOCUS, 7);
    expect(nextFocusRange(marked, 7)).toEqual({ anchor: null, range: { lowFret: 7, highFret: 7 } });
  });

  it("starts a new range on a third click", () => {
    const framed = { anchor: null, range: { lowFret: 5, highFret: 8 } };
    expect(nextFocusRange(framed, 12)).toEqual({ anchor: 12, range: null });
  });
});
