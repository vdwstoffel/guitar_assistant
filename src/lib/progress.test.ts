import { describe, it, expect } from "vitest";
import { resetProgressData, progressPatchData, PRESERVED_PROGRESS_FIELDS } from "./progress";

describe("resetProgressData", () => {
  it("clears the completed / in-progress state", () => {
    expect(resetProgressData()).toEqual({
      completed: false,
      completedAt: null,
      inProgress: false,
    });
  });

  it("does not touch fields that record listening history", () => {
    const data = resetProgressData();
    for (const field of PRESERVED_PROGRESS_FIELDS) {
      expect(data).not.toHaveProperty(field);
    }
  });

  it("preserves lastPlayedAt and favorite", () => {
    // Guard against a future edit widening the reset into play history.
    expect(PRESERVED_PROGRESS_FIELDS).toContain("lastPlayedAt");
    expect(PRESERVED_PROGRESS_FIELDS).toContain("favorite");
  });

  it("returns a fresh object each call so callers cannot mutate shared state", () => {
    const a = resetProgressData();
    const b = resetProgressData();
    expect(a).not.toBe(b);
  });
});

describe("progressPatchData", () => {
  const now = new Date("2026-12-26T10:00:00Z");

  it("progressPatchData completing sets completedAt and clears inProgress", () => {
    expect(progressPatchData({ completed: true }, now)).toEqual({
      completed: true,
      completedAt: now,
      inProgress: false,
    });
  });

  it("un-completing clears completedAt", () => {
    expect(progressPatchData({ completed: false }, now)).toEqual({
      completed: false,
      completedAt: null,
    });
  });

  it("marking in progress clears completed", () => {
    expect(progressPatchData({ inProgress: true }, now)).toEqual({
      inProgress: true,
      completed: false,
    });
  });

  it("an empty body writes nothing", () => {
    expect(progressPatchData({}, now)).toEqual({});
  });
});
