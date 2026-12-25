import { describe, expect, it } from "vitest";
import {
  speedLinkOwnerOf,
  storesHandSetSpeed,
  syncLinkedSpeedWith,
  type SpeedLinkOwner,
  type SpeedLinkState,
  type SpeedLinkStore,
} from "./speedLinkSyncCore";

function fakeStore(state: SpeedLinkState | null) {
  const saved: [SpeedLinkOwner, number][] = [];
  const loaded: SpeedLinkOwner[] = [];
  const store: SpeedLinkStore = {
    load: async (owner) => {
      loaded.push(owner);
      return state;
    },
    saveSpeed: async (owner, speed) => {
      saved.push([owner, speed]);
    },
  };
  return { store, saved, loaded };
}

const VIDEO: SpeedLinkOwner = { kind: "video", id: "v" };

describe("speedLinkOwnerOf", () => {
  it("reads a track owner off a tab row", () => {
    expect(speedLinkOwnerOf({ trackId: "t" })).toEqual({ kind: "track", id: "t" });
  });

  it("reads a video owner off a tab row", () => {
    expect(speedLinkOwnerOf({ trackId: null, bookVideoId: "v" })).toEqual({ kind: "video", id: "v" });
  });

  it("is null for a row with no owner", () => {
    expect(speedLinkOwnerOf({})).toBeNull();
    expect(speedLinkOwnerOf({ trackId: null, bookVideoId: null })).toBeNull();
  });
});

describe("syncLinkedSpeedWith", () => {
  it("stores the slowest tab on a linked video", async () => {
    const { store, saved, loaded } = fakeStore({ linkSpeedToTabs: true, playbackSpeed: null, tabSpeeds: [70, null] });
    expect(await syncLinkedSpeedWith(store, VIDEO)).toBe(70);
    expect(loaded).toEqual([VIDEO]);
    expect(saved).toEqual([[VIDEO, 70]]);
  });

  it("does nothing when the link is off", async () => {
    const { store, saved } = fakeStore({ linkSpeedToTabs: false, playbackSpeed: 90, tabSpeeds: [70] });
    expect(await syncLinkedSpeedWith(store, VIDEO)).toBeNull();
    expect(saved).toEqual([]);
  });

  it("keeps the speed when the last tab is gone", async () => {
    const { store, saved } = fakeStore({ linkSpeedToTabs: true, playbackSpeed: 70, tabSpeeds: [] });
    expect(await syncLinkedSpeedWith(store, VIDEO)).toBeNull();
    expect(saved).toEqual([]);
  });

  it("skips the write when the speed already matches", async () => {
    const { store, saved } = fakeStore({ linkSpeedToTabs: true, playbackSpeed: 85, tabSpeeds: [85] });
    expect(await syncLinkedSpeedWith(store, { kind: "track", id: "t" })).toBe(85);
    expect(saved).toEqual([]);
  });

  it("does nothing for no owner, or an owner that is gone", async () => {
    const none = fakeStore({ linkSpeedToTabs: true, playbackSpeed: null, tabSpeeds: [70] });
    expect(await syncLinkedSpeedWith(none.store, null)).toBeNull();
    expect(none.loaded).toEqual([]);

    const gone = fakeStore(null);
    expect(await syncLinkedSpeedWith(gone.store, VIDEO)).toBeNull();
    expect(gone.saved).toEqual([]);
  });
});

describe("storesHandSetSpeed", () => {
  it("ignores a hand-set speed on a linked exercise with tabs", () => {
    expect(storesHandSetSpeed({ linkSpeedToTabs: true, tabSpeeds: [70, null] })).toBe(false);
  });

  it("stores a hand-set speed on a linked exercise with no tabs", () => {
    expect(storesHandSetSpeed({ linkSpeedToTabs: true, tabSpeeds: [] })).toBe(true);
  });

  it("stores a hand-set speed when the link is off", () => {
    expect(storesHandSetSpeed({ linkSpeedToTabs: false, tabSpeeds: [70] })).toBe(true);
  });
});
