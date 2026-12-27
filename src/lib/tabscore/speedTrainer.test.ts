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

describe("trainerSpeeds", () => {
  it("plays slower, current, faster, each `passes` times", () => {
    expect(trainerSpeeds(90, { step: 2, passes: 2 })).toEqual([88, 88, 90, 90, 92, 92]);
  });

  it("takes the step in speed-dial points", () => {
    expect(trainerSpeeds(90, { step: 3, passes: 4 })).toEqual([87, 87, 87, 87, 90, 90, 90, 90, 93, 93, 93, 93]);
  });

  it("clamps to the speed control's range but keeps every pass", () => {
    expect(trainerSpeeds(10, { step: 2, passes: 2 })).toEqual([10, 10, 10, 10, 12, 12]);
    expect(trainerSpeeds(199, { step: 3, passes: 1 })).toEqual([196, 199, 200]);
  });
});

describe("readTrainerSettings", () => {
  it("gives the defaults for nothing stored", () => {
    expect(readTrainerSettings(undefined)).toEqual({ step: 2, passes: 2 });
    expect(DEFAULT_TRAINER).toEqual({ step: 2, passes: 2 });
  });

  it("keeps whole numbers in range", () => {
    expect(readTrainerSettings({ step: 5, passes: 6 })).toEqual({ step: 5, passes: 6 });
    expect(readTrainerSettings({ step: 1, passes: 1 })).toEqual({ step: 1, passes: 1 });
  });

  it("defaults each field that is out of range or not a whole number", () => {
    expect(readTrainerSettings({ step: 0, passes: 7 })).toEqual({ step: 2, passes: 2 });
    expect(readTrainerSettings({ step: "3", passes: 1.5 })).toEqual({ step: 2, passes: 2 });
    expect(readTrainerSettings({ step: 3 })).toEqual({ step: 3, passes: 2 });
    expect(readTrainerSettings("junk")).toEqual({ step: 2, passes: 2 });
  });
});

describe("trainerSummary", () => {
  it("reads as the run", () => {
    expect(trainerSummary(90, { step: 2, passes: 2 })).toBe("88 → 90 → 92, 2× each");
    expect(trainerSummary(80, { step: 1, passes: 1 })).toBe("79 → 80 → 81, once each");
  });
});

describe("a run, pass by pass", () => {
  it("starts on the first pass at the slower speed, remembering the tab's own", () => {
    const run = startRun(90, { step: 2, passes: 2 }, 0.7);
    expect(run).toEqual({ speeds: [88, 88, 90, 90, 92, 92], index: 0, baseSpeed: 90, clickVolume: 0.7 });
    expect(runState(run)).toEqual({ speed: 88, pass: 1, total: 6 });
  });

  it("moves on one pass at a time, and ends after the last", () => {
    let run: TrainerRun | null = startRun(90, { step: 2, passes: 1 }, 0.7);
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
