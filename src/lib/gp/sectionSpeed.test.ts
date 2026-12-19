import { describe, it, expect } from "vitest";
import { sectionSpeedFromBody, speedOwner, speedForSection } from "./sectionSpeed";

describe("sectionSpeedFromBody", () => {
  it("stores a whole percentage as given", () => {
    expect(sectionSpeedFromBody(65)).toBe(65);
  });

  it("clamps and rounds like every other saved speed", () => {
    expect(sectionSpeedFromBody(250)).toBe(200);
    expect(sectionSpeedFromBody(3)).toBe(10);
    expect(sectionSpeedFromBody(64.6)).toBe(65);
  });

  it("treats null as clearing the section's own speed", () => {
    expect(sectionSpeedFromBody(null)).toBeNull();
  });

  it("leaves the column alone for anything else", () => {
    expect(sectionSpeedFromBody(undefined)).toBeUndefined();
    expect(sectionSpeedFromBody("fast")).toBeUndefined();
    expect(sectionSpeedFromBody(NaN)).toBeUndefined();
  });
});

describe("speedForSection", () => {
  it("plays a section at its own speed", () => {
    expect(speedForSection({ playbackSpeed: 65 }, 80)).toBe(65);
  });

  it("plays a section that never had one at the song's speed", () => {
    expect(speedForSection({ playbackSpeed: null }, 80)).toBe(80);
  });
});

describe("speedOwner", () => {
  it("gives a speed change to the section being practised", () => {
    expect(speedOwner("s1", null)).toEqual({ kind: "section", id: "s1" });
  });

  it("keeps it off the song while an unsaved range is picked", () => {
    // The range is a riff about to be named; its speed is saved with it.
    expect(speedOwner(null, { startBar: 3, endBar: 4 })).toEqual({ kind: "selection" });
  });

  it("gives it to the song when the whole song is playing", () => {
    expect(speedOwner(null, null)).toEqual({ kind: "song" });
  });
});
