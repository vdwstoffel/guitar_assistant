import { describe, it, expect } from "vitest";
import { showTabOnly, type DisplayStaff } from "./tabOnly";

function staff(overrides: Partial<DisplayStaff> = {}): DisplayStaff {
  return {
    isPercussion: false,
    tuning: [64, 59, 55, 50, 45, 40],
    showStandardNotation: true,
    showTablature: true,
    showSlash: false,
    showNumbered: false,
    ...overrides,
  };
}

describe("showTabOnly", () => {
  it("hides the notation above a guitar's tab", () => {
    const guitar = staff();
    showTabOnly([{ staves: [guitar] }]);
    expect(guitar.showStandardNotation).toBe(false);
    expect(guitar.showTablature).toBe(true);
  });

  it("turns the tab on for a part the file saved as notation only", () => {
    const bass = staff({ tuning: [43, 38, 33, 28], showTablature: false });
    showTabOnly([{ staves: [bass] }]);
    expect(bass.showTablature).toBe(true);
    expect(bass.showStandardNotation).toBe(false);
  });

  it("drops slash and numbered views too, leaving just the tab", () => {
    const rhythm = staff({ showSlash: true, showNumbered: true });
    showTabOnly([{ staves: [rhythm] }]);
    expect(rhythm.showSlash).toBe(false);
    expect(rhythm.showNumbered).toBe(false);
  });

  it("keeps the drums' notation: a kit has no strings to tab", () => {
    const drums = staff({ isPercussion: true, tuning: [], showTablature: false });
    showTabOnly([{ staves: [drums] }]);
    expect(drums.showStandardNotation).toBe(true);
  });

  it("keeps notation on any part without strings, so every staff still draws", () => {
    // A part saved with nothing shown would otherwise leave alphaTab no
    // renderer for it at all.
    const keys = staff({ tuning: [], showStandardNotation: false, showTablature: true });
    showTabOnly([{ staves: [keys] }]);
    expect(keys.showStandardNotation).toBe(true);
  });

  it("copes with a score that has not loaded", () => {
    expect(() => showTabOnly(undefined)).not.toThrow();
  });
});
