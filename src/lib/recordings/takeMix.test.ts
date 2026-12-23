import { describe, it, expect } from "vitest";
import { scheduleParts, mixDuration, hasSignal, originalFileName } from "./takeMix";

describe("scheduleParts", () => {
  it("plays the take later in its own file by the offset when the take lags", () => {
    const p = scheduleParts(10, 30);
    expect(p.original).toEqual({ delay: 0, offset: 10 });
    expect(p.take.delay).toBe(0);
    expect(p.take.offset).toBeCloseTo(10.03, 6);
  });

  it("skips the lag at the very start", () => {
    expect(scheduleParts(0, 50).take).toEqual({ delay: 0, offset: 0.05 });
  });

  it("delays the take instead of using a negative offset", () => {
    const p = scheduleParts(0, -50);
    expect(p.take.delay).toBeCloseTo(0.05, 6);
    expect(p.take.offset).toBe(0);
  });

  it("uses a plain earlier offset once past the lead", () => {
    const p = scheduleParts(1, -50);
    expect(p.take.delay).toBe(0);
    expect(p.take.offset).toBeCloseTo(0.95, 6);
  });
});

describe("mixDuration", () => {
  it("is the longer of the original and the take shifted by the offset", () => {
    expect(mixDuration(60, 61, 1000)).toBe(60);
    expect(mixDuration(60, 62, 0)).toBe(62);
  });
});

describe("hasSignal", () => {
  it("is false for digital silence", () => {
    expect(hasSignal(new Float32Array(512))).toBe(false);
  });

  it("is true once any sample rises above the threshold", () => {
    const s = new Float32Array(512);
    s[100] = -0.01;
    expect(hasSignal(s)).toBe(true);
  });
});

describe("originalFileName", () => {
  it("puts .original before the extension", () => {
    expect(originalFileName("2026-12-21_10-00-00.webm")).toBe("2026-12-21_10-00-00.original.webm");
  });

  it("appends .original when there is no extension", () => {
    expect(originalFileName("a")).toBe("a.original");
  });
});
