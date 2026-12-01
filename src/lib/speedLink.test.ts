import { describe, expect, it } from "vitest";
import { linkedTrackSpeed } from "./speedLink";

describe("linkedTrackSpeed", () => {
  it("leaves the speed alone when the track has no tabs", () => {
    expect(linkedTrackSpeed([])).toBeNull();
  });

  it("follows the slowest tab", () => {
    expect(linkedTrackSpeed([85, 90, 100])).toBe(85);
  });

  it("stays on the slowest while only some of the tied tabs speed up", () => {
    expect(linkedTrackSpeed([90, 85, 85])).toBe(85);
  });

  it("reads a never-set tab as normal speed", () => {
    expect(linkedTrackSpeed([null, 85])).toBe(85);
    expect(linkedTrackSpeed([null, undefined])).toBe(100);
  });

  it("caps the recording at normal speed when every tab is over-speed", () => {
    expect(linkedTrackSpeed([110, 120])).toBe(100);
  });

  it("clamps and rounds like every other saved speed", () => {
    expect(linkedTrackSpeed([5])).toBe(10);
    expect(linkedTrackSpeed([85.6])).toBe(86);
  });
});
