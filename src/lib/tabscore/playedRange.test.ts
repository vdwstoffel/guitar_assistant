import { describe, it, expect } from "vitest";
import { playedRange, type PlayedBar } from "./playedRange";

const BAR = 3840;

/** Bars in the order they are played, each one bar long on the tick axis. */
function played(order: number[]): PlayedBar[] {
  return order.map((index, i) => ({ index, start: i * BAR, end: (i + 1) * BAR }));
}

/** alphaTab ends a range this far before the last beat's end. */
const END_MARGIN = 50;

describe("playedRange", () => {
  it("covers the bars once when nothing repeats", () => {
    expect(playedRange(played([0, 1, 2, 3, 4]), { startBar: 1, endBar: 3 })).toEqual({
      startTick: 1 * BAR,
      endTick: 4 * BAR - END_MARGIN,
    });
  });

  it("plays a repeated passage as many times as it is marked — Twist and Shout's four bars ×2", () => {
    // \ro bars 1-4 \rc 2: played 1 2 3 4 1 2 3 4.
    expect(playedRange(played([0, 1, 2, 3, 0, 1, 2, 3]), { startBar: 0, endBar: 3 })).toEqual({
      startTick: 0,
      endTick: 8 * BAR - END_MARGIN,
    });
  });

  it("does not wander back into bars outside the range to honour a repeat", () => {
    // Bars 1-4 ×2, then 5 and 6; picking bars 3-6 plays 3 4 5 6 — the last
    // time through the repeat — not 3 4 1 2 3 4 5 6.
    const order = played([0, 1, 2, 3, 0, 1, 2, 3, 4, 5]);
    expect(playedRange(order, { startBar: 2, endBar: 5 })).toEqual({
      startTick: 6 * BAR,
      endTick: 10 * BAR - END_MARGIN,
    });
  });

  it("plays part of a repeated passage once — there is no unbroken stretch of it twice", () => {
    expect(playedRange(played([0, 1, 2, 3, 0, 1, 2, 3]), { startBar: 1, endBar: 2 })).toEqual({
      startTick: 1 * BAR,
      endTick: 3 * BAR - END_MARGIN,
    });
  });

  it("plays a repeat that sits wholly inside the range", () => {
    // 1, then 2-3 ×2, then 4: picking 1-4 plays 1 2 3 2 3 4.
    expect(playedRange(played([0, 1, 2, 1, 2, 3]), { startBar: 0, endBar: 3 })).toEqual({
      startTick: 0,
      endTick: 6 * BAR - END_MARGIN,
    });
  });

  it("gives up on bars the played order does not have, leaving alphaTab's own range", () => {
    expect(playedRange(played([0, 1, 2]), { startBar: 5, endBar: 6 })).toBeNull();
    expect(playedRange([], { startBar: 0, endBar: 1 })).toBeNull();
  });
});
