import { describe, it, expect } from "vitest";
import { alphaTabLoops, breatherWaitMs } from "./breather";

/** One 4/4 bar on alphaTab's tick axis: four quarters of 960 ticks. */
const BAR_4_4 = 3840;

describe("breatherWaitMs", () => {
  it("waits nothing extra for a 1-bar breather with the count-in on — the count-in is the bar", () => {
    expect(breatherWaitMs({ barTicks: BAR_4_4, tempo: 120, bars: 1, countIn: true })).toBe(0);
  });

  it("waits one bar of silence when the count-in is off", () => {
    // 4 beats at 120 BPM.
    expect(breatherWaitMs({ barTicks: BAR_4_4, tempo: 120, bars: 1, countIn: false })).toBe(2000);
  });

  it("stretches with the practice speed, as the music does", () => {
    expect(breatherWaitMs({ barTicks: BAR_4_4, tempo: 120, bars: 1, countIn: false, speed: 70 })).toBeCloseTo(2857.14, 1);
  });

  it("waits one silent bar before the count-in for a 2-bar breather", () => {
    expect(breatherWaitMs({ barTicks: BAR_4_4, tempo: 120, bars: 2, countIn: true })).toBe(2000);
  });

  it("waits two silent bars when the count-in is off", () => {
    expect(breatherWaitMs({ barTicks: BAR_4_4, tempo: 120, bars: 2, countIn: false })).toBe(4000);
  });

  it("measures the bar the loop starts on, whatever its time signature", () => {
    // 3/4: three quarters.
    expect(breatherWaitMs({ barTicks: 2880, tempo: 120, bars: 1, countIn: false })).toBe(1500);
  });

  it("falls back to 120 BPM rather than waiting forever on a missing tempo", () => {
    expect(breatherWaitMs({ barTicks: BAR_4_4, tempo: 0, bars: 1, countIn: false })).toBe(2000);
    expect(breatherWaitMs({ barTicks: BAR_4_4, tempo: NaN, bars: 1, countIn: false })).toBe(2000);
  });

  it("waits nothing when the breather is off", () => {
    expect(breatherWaitMs({ barTicks: BAR_4_4, tempo: 120, bars: 0, countIn: false })).toBe(0);
  });
});

describe("alphaTabLoops", () => {
  it("lets alphaTab wrap by itself only with no breather — exactly as before", () => {
    expect(alphaTabLoops(true, 0)).toBe(true);
    expect(alphaTabLoops(true, undefined)).toBe(true);
  });

  it("takes the wrap over while a breather is set", () => {
    expect(alphaTabLoops(true, 1)).toBe(false);
    expect(alphaTabLoops(true, 2)).toBe(false);
  });

  it("never loops with Repeat off", () => {
    expect(alphaTabLoops(false, 0)).toBe(false);
    expect(alphaTabLoops(undefined, 2)).toBe(false);
  });
});
