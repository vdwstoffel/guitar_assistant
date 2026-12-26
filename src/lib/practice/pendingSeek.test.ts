import { describe, expect, it } from "vitest";
import { listen, NO_SEEK, pageFor, seekReady, trackChanged, type ListenTarget, type SeekState } from "./pendingSeek";

const at = (trackId: string, time: number, page: number | null = 18): ListenTarget => ({ trackId, time, page });
const ready = (trackId: string | null): SeekState => ({ ...NO_SEEK, readyTrackId: trackId });

describe("listen (a tab-book row's 🔊)", () => {
  it("plays from the marker now when the seek function in hand is that recording's", () => {
    const { state, seek } = listen(ready("right-hand"), at("right-hand", 258.8));
    expect(seek).toEqual({ time: 258.8, play: true });
    expect(state.readyTrackId).toBe("right-hand");
    expect(state.pending).toBeNull();
  });

  it("waits when the recording isn't the loaded one", () => {
    const target = at("right-hand", 149.2);
    const { state, seek } = listen(ready("left-hand"), target);
    expect(seek).toBeNull();
    expect(state.pending).toEqual(target);
  });

  it("never uses a seek function left over from another recording", () => {
    // Its row was clicked, so it is loading, but the function in hand is still the last recording's.
    const loading = trackChanged(ready("left-hand"), "right-hand");
    const { seek } = listen(loading, at("right-hand", 149.2));
    expect(seek).toBeNull();
  });

  it("waits with nothing loaded yet", () => {
    expect(listen(NO_SEEK, at("right-hand", 149.2)).seek).toBeNull();
  });

  it("a second 🔊 while still waiting replaces the first", () => {
    const first = listen(NO_SEEK, at("right-hand", 149.2)).state;
    const { state, seek } = listen(first, at("right-hand", 258.8));
    expect(seek).toBeNull();
    expect(state.pending?.time).toBe(258.8);
  });
});

describe("seekReady (the loaded recording reports its seek function)", () => {
  it("applies the wait for that recording, once: plays it from the marker", () => {
    const waiting = listen(NO_SEEK, at("right-hand", 149.2)).state;
    const { state, seek } = seekReady(waiting, "right-hand");
    expect(seek).toEqual({ time: 149.2, play: true });
    expect(state.readyTrackId).toBe("right-hand");
    expect(state.pending).toBeNull();
    expect(seekReady(state, "right-hand").seek).toBeNull();
  });

  it("does not apply a wait for another recording, and drops it", () => {
    const waiting = listen(NO_SEEK, at("right-hand", 149.2)).state;
    const { state, seek } = seekReady(waiting, "left-hand");
    expect(seek).toBeNull();
    expect(state.readyTrackId).toBe("left-hand");
    expect(state.pending).toBeNull();
  });

  it("records whose the seek function is, so a later 🔊 can seek at once", () => {
    const { state } = seekReady(NO_SEEK, "right-hand");
    expect(listen(state, at("right-hand", 30)).seek).toEqual({ time: 30, play: true });
  });

  it("a recording loaded by its own row (no 🔊 waiting) is neither moved nor played", () => {
    expect(seekReady(trackChanged(NO_SEEK, "right-hand"), "right-hand").seek).toBeNull();
  });

  it("a jam track or nothing: the function belongs to no recording", () => {
    expect(seekReady(NO_SEEK, null).state).toEqual(NO_SEEK);
  });
});

describe("trackChanged (another recording, a video, or nothing is loaded)", () => {
  it("keeps the wait for the recording now loading (🔊 sets it as it selects)", () => {
    const waiting = listen(ready("left-hand"), at("right-hand", 149.2)).state;
    const state = trackChanged(waiting, "right-hand");
    expect(state.pending).toEqual(at("right-hand", 149.2));
    expect(state.readyTrackId).toBeNull();
  });

  it("drops the wait when a different recording loads instead", () => {
    const waiting = listen(NO_SEEK, at("right-hand", 149.2)).state;
    const state = trackChanged(waiting, "left-hand");
    expect(state.pending).toBeNull();
    // The recording waited for, loaded later by its own row, starts where it would anyway.
    const later = trackChanged(state, "right-hand");
    expect(seekReady(later, "right-hand").seek).toBeNull();
  });

  it("drops the wait when nothing is loaded (a video picked)", () => {
    const waiting = listen(NO_SEEK, at("right-hand", 149.2)).state;
    expect(trackChanged(waiting, null).pending).toBeNull();
  });

  it("forgets whose the seek function in hand was", () => {
    expect(trackChanged(ready("left-hand"), "right-hand").readyTrackId).toBeNull();
  });
});

describe("pageFor (where the book opens when a recording is (re)applied)", () => {
  it("after a 🔊, the exercise's page rather than the recording's, while that recording is current", () => {
    const { state } = listen(NO_SEEK, at("right-hand", 149.2, 19));
    expect(pageFor(state, "right-hand", 18)).toBe(19);
    const loaded = seekReady(trackChanged(state, "right-hand"), "right-hand").state;
    expect(pageFor(loaded, "right-hand", 18)).toBe(19);
  });

  it("the recording's page for any other recording, and once another one is loaded", () => {
    const { state } = listen(NO_SEEK, at("right-hand", 149.2, 19));
    expect(pageFor(state, "left-hand", 11)).toBe(11);
    const moved = trackChanged(state, "left-hand");
    expect(pageFor(trackChanged(moved, "right-hand"), "right-hand", 18)).toBe(18);
  });

  it("an exercise without a page leaves the recording's", () => {
    const { state } = listen(NO_SEEK, at("right-hand", 149.2, null));
    expect(pageFor(state, "right-hand", 18)).toBe(18);
  });

  it("without any 🔊: the recording's page, or none", () => {
    expect(pageFor(NO_SEEK, "right-hand", 18)).toBe(18);
    expect(pageFor(NO_SEEK, "right-hand", null)).toBeNull();
  });
});
