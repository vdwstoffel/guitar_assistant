import { describe, it, expect } from "vitest";
import { parseSyncOffset, estimateSyncOffsetMs } from "./syncOffset";

describe("parseSyncOffset", () => {
  it("reads whole milliseconds from a number or a numeric string", () => {
    expect(parseSyncOffset("35")).toBe(35);
    expect(parseSyncOffset(12.6)).toBe(13);
    expect(parseSyncOffset(-20)).toBe(-20);
  });

  it("clamps to one second either way", () => {
    expect(parseSyncOffset(5000)).toBe(1000);
    expect(parseSyncOffset(-5000)).toBe(-1000);
  });

  it("rejects anything that is not a finite number", () => {
    expect(parseSyncOffset("x")).toBeNull();
    expect(parseSyncOffset(null)).toBeNull();
    expect(parseSyncOffset(undefined)).toBeNull();
    expect(parseSyncOffset(NaN)).toBeNull();
    expect(parseSyncOffset("")).toBeNull();
  });
});

describe("estimateSyncOffsetMs", () => {
  it("adds the output, base and input latencies (seconds) into ms", () => {
    expect(
      estimateSyncOffsetMs({ outputLatency: 0.02, baseLatency: 0.01, inputLatency: 0.005 }),
    ).toBe(35);
  });

  it("counts missing or broken parts as zero", () => {
    expect(estimateSyncOffsetMs({})).toBe(0);
    expect(estimateSyncOffsetMs({ outputLatency: NaN, baseLatency: 0.012 })).toBe(12);
  });

  it("stays inside the offset range", () => {
    expect(estimateSyncOffsetMs({ outputLatency: 3 })).toBe(1000);
  });
});
