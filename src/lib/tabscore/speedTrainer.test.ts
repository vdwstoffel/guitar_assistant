import { describe, it, expect } from "vitest";
import {
  readTrainerSettings,
  trainerSpeeds,
  trainerSummary,
  startRun,
  nextPass,
  runState,
  DEFAULT_TRAINER,
  type TrainerRun,
  type TrainerState,
} from "./speedTrainer";

const S = (step: number, slower: number, atSpeed: number, faster: number) => ({ step, slower, atSpeed, faster });

describe("trainerSpeeds", () => {
  it("plays slower, at speed, faster, each its own number of times — 1·3·2 by default", () => {
    expect(trainerSpeeds(90, DEFAULT_TRAINER)).toEqual([88, 90, 90, 90, 92, 92]);
  });

  it("takes the step in speed-dial points and any counts", () => {
    expect(trainerSpeeds(90, S(3, 2, 4, 2))).toEqual([87, 87, 90, 90, 90, 90, 93, 93]);
  });

  it("leaves out a speed with no passes", () => {
    expect(trainerSpeeds(90, S(2, 0, 3, 2))).toEqual([90, 90, 90, 92, 92]);
    expect(trainerSpeeds(90, S(2, 1, 1, 0))).toEqual([88, 90]);
  });

  it("clamps to the speed control's range but keeps every pass", () => {
    expect(trainerSpeeds(10, S(2, 1, 3, 2))).toEqual([10, 10, 10, 10, 12, 12]);
    expect(trainerSpeeds(199, S(3, 1, 1, 1))).toEqual([196, 199, 200]);
  });
});

describe("readTrainerSettings", () => {
  it("gives the defaults for nothing stored: step 2, then 1 slower, 3 at speed, 2 faster", () => {
    expect(readTrainerSettings(undefined)).toEqual(S(2, 1, 3, 2));
    expect(DEFAULT_TRAINER).toEqual(S(2, 1, 3, 2));
  });

  it("keeps whole numbers in range", () => {
    expect(readTrainerSettings(S(5, 6, 6, 6))).toEqual(S(5, 6, 6, 6));
    expect(readTrainerSettings(S(1, 0, 1, 0))).toEqual(S(1, 0, 1, 0));
  });

  it("defaults each field that is out of range or not a whole number", () => {
    expect(readTrainerSettings(S(0, 7, 0, -1))).toEqual(S(2, 1, 3, 2));
    expect(readTrainerSettings({ step: "3", slower: 1.5, atSpeed: 2, faster: 4 })).toEqual(S(2, 1, 2, 4));
    expect(readTrainerSettings("junk")).toEqual(S(2, 1, 3, 2));
  });

  it("a setting saved before the three counts keeps its step and gets 1·3·2", () => {
    expect(readTrainerSettings({ step: 3, passes: 4 })).toEqual(S(3, 1, 3, 2));
  });
});

describe("trainerSummary", () => {
  it("reads as the run, each speed with its passes", () => {
    expect(trainerSummary(90, DEFAULT_TRAINER)).toBe("88 ×1 → 90 ×3 → 92 ×2");
    expect(trainerSummary(80, S(1, 2, 2, 2))).toBe("79 ×2 → 80 ×2 → 81 ×2");
  });

  it("leaves out a speed with no passes", () => {
    expect(trainerSummary(90, S(2, 0, 3, 2))).toBe("90 ×3 → 92 ×2");
    expect(trainerSummary(90, S(2, 0, 4, 0))).toBe("90 ×4");
  });
});

describe("a run, pass by pass", () => {
  it("starts on the first pass at the slower speed, remembering the tab's own", () => {
    const run = startRun(90, DEFAULT_TRAINER, 0.7);
    expect(run).toEqual({ speeds: [88, 90, 90, 90, 92, 92], index: 0, baseSpeed: 90, clickVolume: 0.7 });
    expect(runState(run)).toEqual({ speed: 88, pass: 1, total: 6 });
  });

  it("moves on one pass at a time, and ends after the last", () => {
    let run: TrainerRun | null = startRun(90, S(2, 1, 1, 1), 0.7);
    const seen: TrainerState[] = [];
    while (run) {
      seen.push(runState(run));
      run = nextPass(run);
    }
    expect(seen).toEqual([
      { speed: 88, pass: 1, total: 3 },
      { speed: 90, pass: 2, total: 3 },
      { speed: 92, pass: 3, total: 3 },
    ]);
  });
});
