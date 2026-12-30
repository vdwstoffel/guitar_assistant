import { describe, it, expect } from "vitest";
import { clampPitch, pitchLabel, pitchedTracks, MIN_PITCH, MAX_PITCH } from "./pitchShift";

describe("clampPitch", () => {
  it("keeps a shift inside an octave either way", () => {
    expect(clampPitch(1)).toBe(1);
    expect(clampPitch(-3)).toBe(-3);
    expect(clampPitch(MAX_PITCH + 1)).toBe(MAX_PITCH);
    expect(clampPitch(MIN_PITCH - 1)).toBe(MIN_PITCH);
  });

  it("rounds to whole semitones", () => {
    expect(clampPitch(1.4)).toBe(1);
    expect(clampPitch(-1.6)).toBe(-2);
  });

  it("treats nonsense as no shift", () => {
    expect(clampPitch(NaN)).toBe(0);
  });
});

describe("pitchLabel", () => {
  it("signs a shift up and a shift down", () => {
    expect(pitchLabel(1)).toBe("+1");
    expect(pitchLabel(-2)).toBe("−2");
  });

  it("shows no shift as a plain 0", () => {
    expect(pitchLabel(0)).toBe("0");
  });
});

describe("pitchedTracks", () => {
  const guitar = { name: "Guitar", isPercussion: false };
  const bass = { name: "Bass", isPercussion: false };
  const drums = { name: "Drums", isPercussion: true };

  it("leaves the drums out, whose notes pick a drum rather than a pitch", () => {
    expect(pitchedTracks([guitar, drums, bass])).toEqual([guitar, bass]);
  });

  it("copes with a score that has not loaded", () => {
    expect(pitchedTracks(undefined)).toEqual([]);
  });
});
