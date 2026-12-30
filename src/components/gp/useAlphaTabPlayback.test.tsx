// @vitest-environment jsdom
/* eslint-disable @typescript-eslint/no-explicit-any -- a stand-in for alphaTab's untyped api */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, renderHook } from "@testing-library/react";
import { useAlphaTabPlayback, type PlaybackOptions } from "./useAlphaTabPlayback";
import type { TrainerState } from "@/lib/tabscore/speedTrainer";

/** One alphaTab event: `on` to subscribe, `fire` to raise it as the player would. */
function emitter() {
  const handlers: ((e?: any) => void)[] = [];
  return { on: (h: (e?: any) => void) => void handlers.push(h), fire: (e?: any) => handlers.forEach((h) => h(e)) };
}

/** Enough of alphaTab's api for the transport: events, the setters it pushes, and stop/play spies. */
function fakeApi() {
  return {
    playerStateChanged: emitter(),
    playerFinished: emitter(),
    playerPositionChanged: emitter(),
    midiEventsPlayed: emitter(),
    playerReady: emitter(),
    postRenderFinished: emitter(),
    beatMouseDown: emitter(),
    beatMouseMove: emitter(),
    beatMouseUp: emitter(),
    stop: vi.fn(),
    play: vi.fn(),
    pause: vi.fn(),
    playbackSpeed: 1,
    isLooping: false,
    countInVolume: 0,
    metronomeVolume: 0,
    masterVolume: 1,
    tickPosition: 0,
    tickCache: { masterBars: [], getBeatStart: () => 3840 },
    playbackRange: null,
    playerState: 0,
    clearPlaybackRangeHighlight: vi.fn(),
  };
}

const ALPHATAB = { midi: { MidiEventType: { AlphaTabMetronome: 11 } } };
const PLAYING = { state: 1, stopped: false };
const STOPPED = { state: 0, stopped: true };

function setup(options: Partial<PlaybackOptions> = {}) {
  const changes: (TrainerState | null)[] = [];
  const props: PlaybackOptions = {
    speed: 90,
    looping: true,
    countInVolume: 0,
    metronomeVolume: 0,
    breatherBars: 1,
    onTrainerChange: (state) => changes.push(state),
    ...options,
  };
  const hook = renderHook((p: PlaybackOptions) => useAlphaTabPlayback(p), { initialProps: props });
  const api = fakeApi();
  act(() => {
    hook.result.current.attach(api, ALPHATAB);
  });
  const last = () => changes[changes.length - 1];
  return { hook, api, props, changes, last };
}

beforeEach(() => vi.useFakeTimers());

/**
 * alphaTab draws the cursor for a position it reports two animation frames
 * later, reading the player's state as it does: a play() inside that window
 * makes it start the playing cursor's slide during the count-in. One frame
 * is not enough; 200ms is plenty.
 */
const ONE_FRAME_MS = 17;
const FRAMES_MS = 200;
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("a speed-trainer run", () => {
  it("starts from the top: stop, the first pass's speed with its own count-in, then play", () => {
    const { hook, api, last } = setup();
    act(() => hook.result.current.startTrainer({ step: 2, slower: 1, atSpeed: 1, faster: 1 }, 0.6));
    expect(api.stop).toHaveBeenCalledTimes(1);
    act(() => vi.advanceTimersByTime(FRAMES_MS));
    expect(api.play).toHaveBeenCalledTimes(1);
    expect(api.stop.mock.invocationCallOrder[0]).toBeLessThan(api.play.mock.invocationCallOrder[0]);
    expect(api.playbackSpeed).toBeCloseTo(0.88);
    expect(api.isLooping).toBe(false);
    // Count-in off in the mix, and still a count-in: the bar of click.
    expect(api.countInVolume).toBeGreaterThan(0);
    expect(last()).toEqual({ speed: 88, pass: 1, total: 3 });
  });

  it("moves on when a pass finishes: the next speed, then play after the gap", () => {
    const { hook, api, last } = setup();
    act(() => hook.result.current.startTrainer({ step: 2, slower: 1, atSpeed: 1, faster: 1 }, 0.6));
    act(() => api.playerStateChanged.fire(STOPPED)); // its own stop
    act(() => vi.advanceTimersByTime(FRAMES_MS)); // its play
    act(() => api.playerStateChanged.fire(PLAYING));
    act(() => api.playerFinished.fire());
    act(() => api.playerStateChanged.fire(STOPPED)); // alphaTab's own stop after a finish
    expect(api.playbackSpeed).toBeCloseTo(0.9);
    expect(last()).toEqual({ speed: 90, pass: 2, total: 3 });
    act(() => vi.runAllTimers());
    expect(api.play).toHaveBeenCalledTimes(2);
  });

  it("waits for the rewound cursor to be drawn before playing, at the start and between passes", () => {
    const { hook, api } = setup();
    act(() => hook.result.current.startTrainer({ step: 2, slower: 1, atSpeed: 1, faster: 1 }, 0.6));
    act(() => vi.advanceTimersByTime(ONE_FRAME_MS));
    expect(api.play).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(FRAMES_MS));
    expect(api.play).toHaveBeenCalledTimes(1);
    act(() => api.playerStateChanged.fire(PLAYING));
    act(() => api.playerFinished.fire());
    act(() => api.playerStateChanged.fire(STOPPED));
    act(() => vi.advanceTimersByTime(ONE_FRAME_MS));
    expect(api.play).toHaveBeenCalledTimes(1);
    act(() => vi.advanceTimersByTime(FRAMES_MS));
    expect(api.play).toHaveBeenCalledTimes(2);
  });

  it("puts the tab back after the last pass and reports the end", () => {
    const { hook, api, last } = setup();
    act(() => hook.result.current.startTrainer({ step: 2, slower: 1, atSpeed: 1, faster: 1 }, 0.6));
    act(() => vi.advanceTimersByTime(FRAMES_MS));
    for (let pass = 0; pass < 3; pass++) {
      act(() => api.playerStateChanged.fire(PLAYING));
      act(() => api.playerFinished.fire());
      act(() => api.playerStateChanged.fire(STOPPED));
      act(() => vi.runAllTimers());
    }
    expect(last()).toBeNull();
    expect(api.playbackSpeed).toBeCloseTo(0.9);
    // Loop on with a breather: alphaTab's own loop stays off, as before the run.
    expect(api.isLooping).toBe(false);
    expect(api.countInVolume).toBe(0);
    expect(api.play).toHaveBeenCalledTimes(3);
  });

  it("calls the next pass off when stopped during the gap", () => {
    const { hook, api, last } = setup();
    act(() => hook.result.current.startTrainer({ step: 2, slower: 1, atSpeed: 1, faster: 1 }, 0.6));
    act(() => vi.advanceTimersByTime(FRAMES_MS));
    act(() => api.playerStateChanged.fire(PLAYING));
    act(() => api.playerFinished.fire());
    act(() => {
      expect(hook.result.current.cancelBreather()).toBe(true);
    });
    act(() => vi.runAllTimers());
    expect(api.play).toHaveBeenCalledTimes(1);
    expect(last()).toBeNull();
  });

  it("ends when the speed is changed", () => {
    const { hook, api, props, last } = setup();
    act(() => hook.result.current.startTrainer({ step: 2, slower: 1, atSpeed: 1, faster: 1 }, 0.6));
    hook.rerender({ ...props, speed: 91 });
    expect(last()).toBeNull();
    expect(api.playbackSpeed).toBeCloseTo(0.91);
  });

  it("ends when playback is stopped from outside mid-pass — an edit reloading the score", () => {
    const { hook, api, last } = setup();
    act(() => hook.result.current.startTrainer({ step: 2, slower: 2, atSpeed: 2, faster: 2 }, 0.6));
    act(() => api.playerStateChanged.fire(STOPPED)); // its own stop
    act(() => vi.advanceTimersByTime(FRAMES_MS)); // its play
    act(() => api.playerStateChanged.fire(PLAYING));
    expect(last()).toEqual({ speed: 88, pass: 1, total: 6 });
    act(() => api.playerStateChanged.fire(STOPPED)); // loadMidiFile's stop
    expect(last()).toBeNull();
    expect(api.playbackSpeed).toBeCloseTo(0.9);
    expect(api.countInVolume).toBe(0);
    // Nothing left over to swallow the next Play.
    act(() => {
      expect(hook.result.current.cancelBreather()).toBe(false);
    });
  });
});

describe("the breather", () => {
  it("plays the next pass only once the rewound cursor is drawn, even with no silent bars to wait", () => {
    // Count-in on, 1-bar breather: the count-in is the whole breather, so
    // there is nothing to wait out — except alphaTab's cursor.
    const { api } = setup({ countInVolume: 0.6 });
    act(() => api.playerFinished.fire());
    act(() => api.playerStateChanged.fire(STOPPED));
    act(() => vi.advanceTimersByTime(ONE_FRAME_MS));
    expect(api.play).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(FRAMES_MS));
    expect(api.play).toHaveBeenCalledTimes(1);
  });
});

describe("click to play", () => {
  it("seeks to the clicked bar, then plays once its cursor is drawn", () => {
    const { api } = setup({ clickToPlay: true });
    const beat: any = { voice: { bar: { index: 1, voices: [] } } };
    beat.voice.bar.voices = [{ beats: [beat] }];
    act(() => api.beatMouseDown.fire(beat));
    act(() => api.beatMouseUp.fire(beat));
    expect(api.tickPosition).toBe(3840);
    act(() => vi.advanceTimersByTime(ONE_FRAME_MS));
    expect(api.play).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(FRAMES_MS));
    expect(api.play).toHaveBeenCalledTimes(1);
  });
});
