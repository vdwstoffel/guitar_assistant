import { describe, it, expect } from "vitest";
import { displayRangeFor, normalizeBarRange, partForSection, sectionPartFromBody } from "./sections";

describe("normalizeBarRange", () => {
  it("passes a sane range through untouched", () => {
    expect(normalizeBarRange({ startBar: 8, endBar: 23 }, 351)).toEqual({ startBar: 8, endBar: 23 });
  });

  it("accepts a single bar", () => {
    expect(normalizeBarRange({ startBar: 4, endBar: 4 }, 351)).toEqual({ startBar: 4, endBar: 4 });
  });

  it("swaps a range dragged right to left", () => {
    // Dragging backwards is a normal gesture, not an error.
    expect(normalizeBarRange({ startBar: 20, endBar: 5 }, 351)).toEqual({ startBar: 5, endBar: 20 });
  });

  it("clamps a range that runs past the end of the song", () => {
    expect(normalizeBarRange({ startBar: 340, endBar: 999 }, 351)).toEqual({ startBar: 340, endBar: 350 });
  });

  it("clamps a negative start", () => {
    expect(normalizeBarRange({ startBar: -5, endBar: 10 }, 351)).toEqual({ startBar: 0, endBar: 10 });
  });

  it("refuses a range entirely outside the song", () => {
    expect(normalizeBarRange({ startBar: 400, endBar: 500 }, 351)).toBeNull();
  });

  it("refuses non-integers and non-numbers", () => {
    expect(normalizeBarRange({ startBar: 1.5, endBar: 4 }, 351)).toBeNull();
    expect(normalizeBarRange({ startBar: NaN, endBar: 4 }, 351)).toBeNull();
  });

  it("refuses anything when the song has no bars", () => {
    expect(normalizeBarRange({ startBar: 0, endBar: 0 }, 0)).toBeNull();
  });
});

describe("displayRangeFor", () => {
  it("draws every bar when no section is shown", () => {
    expect(displayRangeFor(null)).toEqual({ startBar: 1, barCount: -1 });
  });

  it("turns a stored 0-based range into alphaTab's 1-based start and a count", () => {
    // Main Riff, shown on the score as bars 9-20.
    expect(displayRangeFor({ startBar: 8, endBar: 19 })).toEqual({ startBar: 9, barCount: 12 });
  });

  it("draws a one-bar section as one bar", () => {
    expect(displayRangeFor({ startBar: 0, endBar: 0 })).toEqual({ startBar: 1, barCount: 1 });
  });
});

describe("sectionPartFromBody", () => {
  it("keeps a part that exists in the song", () => {
    // Rhythm Guitar, the second of four parts.
    expect(sectionPartFromBody(1, 4)).toBe(1);
    expect(sectionPartFromBody(0, 4)).toBe(0);
    expect(sectionPartFromBody(3, 4)).toBe(3);
  });

  it("stores no part for one the song does not have", () => {
    expect(sectionPartFromBody(4, 4)).toBeNull();
    expect(sectionPartFromBody(-1, 4)).toBeNull();
  });

  it("stores no part for anything that is not a whole number", () => {
    expect(sectionPartFromBody(undefined, 4)).toBeNull();
    expect(sectionPartFromBody(null, 4)).toBeNull();
    expect(sectionPartFromBody("1", 4)).toBeNull();
    expect(sectionPartFromBody(1.5, 4)).toBeNull();
    expect(sectionPartFromBody(NaN, 4)).toBeNull();
  });
});

describe("partForSection", () => {
  it("switches to the part the section was made on", () => {
    expect(partForSection({ trackIndex: 2 }, 0, 4)).toBe(2);
  });

  it("stays on the current part for a section made before sections kept one", () => {
    expect(partForSection({ trackIndex: null }, 3, 4)).toBe(3);
  });

  it("stays on the current part when the saved one is no longer in the song", () => {
    expect(partForSection({ trackIndex: 5 }, 1, 4)).toBe(1);
  });
});
