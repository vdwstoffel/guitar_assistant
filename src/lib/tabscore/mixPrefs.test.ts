import { describe, it, expect, beforeEach, vi } from "vitest";
import {
  getMix,
  setMix,
  getServerMix,
  subscribeMix,
  metronomeVolumeOf,
  countInVolumeOf,
  DEFAULT_MIX,
} from "./mixPrefs";

const KEY = "tabEditorMix";

/** A localStorage that can be made to misbehave the way real ones do. */
function installStorage(impl: Partial<Storage> = {}) {
  const data = new Map<string, string>();
  const store: Storage = {
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
    clear: () => data.clear(),
    key: () => null,
    get length() {
      return data.size;
    },
    ...impl,
  } as Storage;
  vi.stubGlobal("localStorage", store);
  return data;
}

/**
 * A module instance whose cached snapshot has not been taken yet, so it
 * reads the localStorage the test just installed. The module caches on
 * purpose (useSyncExternalStore needs a stable snapshot), which is exactly
 * what has to be defeated here.
 */
async function freshModule() {
  vi.resetModules();
  return import("./mixPrefs");
}

beforeEach(() => {
  installStorage();
  // The module caches its snapshot; a write resets it, which is how each
  // test starts from a known state without reloading the module.
  setMix(DEFAULT_MIX);
});

describe("the snapshot", () => {
  it("is referentially stable between writes", () => {
    // useSyncExternalStore re-renders forever if this is not true.
    expect(getMix()).toBe(getMix());
  });

  it("changes identity on a write, so React sees it", () => {
    const before = getMix();
    setMix({ ...before, volume: 0.5 });
    expect(getMix()).not.toBe(before);
    expect(getMix().volume).toBe(0.5);
  });

  it("gives the defaults on the server, where nothing is stored", () => {
    expect(getServerMix()).toEqual(DEFAULT_MIX);
  });
});

describe("subscribers", () => {
  it("are told about a write and can unsubscribe", () => {
    const seen = vi.fn();
    const off = subscribeMix(seen);
    setMix({ ...getMix(), volume: 0.2 });
    expect(seen).toHaveBeenCalledTimes(1);
    off();
    setMix({ ...getMix(), volume: 0.3 });
    expect(seen).toHaveBeenCalledTimes(1);
  });
});

describe("reading back what was stored", () => {
  it("round-trips through localStorage", async () => {
    setMix({
      volume: 0.4,
      metronome: 0.8,
      metronomeOn: true,
      countIn: true,
      previewNotes: false,
      breather: 0,
      trainer: { step: 3, slower: 2, atSpeed: 4, faster: 1 },
    });
    const raw = localStorage.getItem(KEY)!;
    expect(JSON.parse(raw)).toEqual({
      volume: 0.4,
      metronome: 0.8,
      metronomeOn: true,
      countIn: true,
      previewNotes: false,
      breather: 0,
      trainer: { step: 3, slower: 2, atSpeed: 4, faster: 1 },
    });
  });

  it("clamps a stored volume that is out of range", async () => {
    installStorage();
    localStorage.setItem(KEY, JSON.stringify({ volume: 9, metronome: -1, metronomeOn: true }));
    const mod = await freshModule();
    expect(mod.getMix().volume).toBe(1);
    // Never zero: the toggle owns off, and a zero would leave the slider
    // with nothing to restore.
    expect(mod.getMix().metronome).toBe(0.05);
  });

  it("falls back to the defaults on junk", async () => {
    installStorage();
    localStorage.setItem(KEY, "not json at all");
    const mod = await freshModule();
    expect(mod.getMix()).toEqual(DEFAULT_MIX);
  });

  it("survives a localStorage that throws, as a private window's does", async () => {
    installStorage({
      getItem: () => {
        throw new DOMException("denied");
      },
      setItem: () => {
        throw new DOMException("denied");
      },
    });
    const mod = await freshModule();
    expect(mod.getMix()).toEqual(DEFAULT_MIX);
    // A write must not take the editor down with it.
    expect(() => mod.setMix({ ...DEFAULT_MIX, volume: 0.1 })).not.toThrow();
    expect(mod.getMix().volume).toBe(0.1);
  });
});

const mix = (patch: Partial<typeof DEFAULT_MIX> = {}) => ({ ...DEFAULT_MIX, ...patch });

describe("metronomeVolumeOf", () => {
  it("is zero when off — alphaTab has no separate enable", () => {
    expect(metronomeVolumeOf(mix({ metronome: 0.7, metronomeOn: false }))).toBe(0);
  });

  it("is the chosen level when on", () => {
    expect(metronomeVolumeOf(mix({ metronome: 0.7, metronomeOn: true }))).toBe(0.7);
  });
});

describe("countInVolumeOf", () => {
  it("is zero when off", () => {
    expect(countInVolumeOf(mix({ metronome: 0.7, countIn: false }))).toBe(0);
  });

  it("is audible even with the metronome switched off", () => {
    // Counting yourself in and then playing to silence is a normal way to
    // practise, so this must not read through metronomeVolumeOf.
    expect(countInVolumeOf(mix({ metronome: 0.7, metronomeOn: false, countIn: true }))).toBe(0.7);
  });

  it("shares the metronome's level — one click, one slider", () => {
    expect(countInVolumeOf(mix({ metronome: 0.3, metronomeOn: true, countIn: true }))).toBe(0.3);
  });
});

describe("the stored shape", () => {
  it("gives an absent count-in the default rather than the opposite of it", () => {
    // Prefs written before the count-in existed are still in people's
    // browsers. A missing flag must not reach alphaTab as undefined, and
    // must not silently come out as off when the default is on.
    installStorage();
    localStorage.setItem(KEY, JSON.stringify({ volume: 0.5, metronome: 0.6, metronomeOn: true }));
    return freshModule().then((mod) => {
      expect(mod.getMix().countIn).toBe(DEFAULT_MIX.countIn);
      expect(mod.getMix().countIn).toBe(true);
    });
  });

  it("still honours a count-in that was deliberately switched off", () => {
    installStorage();
    localStorage.setItem(KEY, JSON.stringify({ ...DEFAULT_MIX, countIn: false }));
    return freshModule().then((mod) => {
      expect(mod.getMix().countIn).toBe(false);
      expect(mod.countInVolumeOf(mod.getMix())).toBe(0);
    });
  });

  it("gives an absent note preview the default — on", () => {
    // Prefs written before the preview existed have no flag at all.
    installStorage();
    localStorage.setItem(KEY, JSON.stringify({ volume: 0.5, metronome: 0.6, metronomeOn: true, countIn: true }));
    return freshModule().then((mod) => {
      expect(mod.getMix().previewNotes).toBe(true);
      expect(mod.DEFAULT_MIX.previewNotes).toBe(true);
    });
  });

  it("still honours a note preview that was switched off", () => {
    installStorage();
    localStorage.setItem(KEY, JSON.stringify({ ...DEFAULT_MIX, previewNotes: false }));
    return freshModule().then((mod) => {
      expect(mod.getMix().previewNotes).toBe(false);
    });
  });

  it("reads a note preview that is not a real boolean as the default — on, like the count-in", () => {
    // Only a stored `false` is a deliberate off; the string "false" is junk.
    installStorage();
    localStorage.setItem(KEY, JSON.stringify({ ...DEFAULT_MIX, previewNotes: "false" }));
    return freshModule().then((mod) => {
      expect(mod.getMix().previewNotes).toBe(true);
    });
  });
});

describe("the breather", () => {
  it("is one bar by default, and for prefs saved before it existed", () => {
    expect(DEFAULT_MIX.breather).toBe(1);
    installStorage();
    localStorage.setItem(KEY, JSON.stringify({ volume: 0.5, metronome: 0.6, metronomeOn: true, countIn: true }));
    return freshModule().then((mod) => {
      expect(mod.getMix().breather).toBe(1);
    });
  });

  it("ignores the off the first version saved as its default, whenever any listening setting changed", () => {
    // That build stored `breatherBars: 0` alongside Click and Count-in, so a
    // stored 0 there says nothing about what the player chose.
    installStorage();
    localStorage.setItem(KEY, JSON.stringify({ ...DEFAULT_MIX, breather: undefined, breatherBars: 0 }));
    return freshModule().then((mod) => {
      expect(mod.getMix().breather).toBe(1);
    });
  });

  it("honours No breather once it is picked", () => {
    installStorage();
    localStorage.setItem(KEY, JSON.stringify({ ...DEFAULT_MIX, breather: 0 }));
    return freshModule().then((mod) => {
      expect(mod.getMix().breather).toBe(0);
    });
  });

  it("reads anything else as the default one bar", () => {
    installStorage();
    localStorage.setItem(KEY, JSON.stringify({ ...DEFAULT_MIX, breather: "0" }));
    return freshModule().then(async (mod) => {
      expect(mod.getMix().breather).toBe(1);
      installStorage();
      localStorage.setItem(KEY, JSON.stringify({ ...DEFAULT_MIX, breather: 2 }));
      const again = await freshModule();
      expect(again.getMix().breather).toBe(1);
    });
  });
});

describe("the speed trainer", () => {
  it("steps 2% with 1 slower, 3 at speed and 2 faster passes by default, and for prefs saved before it existed", () => {
    expect(DEFAULT_MIX.trainer).toEqual({ step: 2, slower: 1, atSpeed: 3, faster: 2 });
    installStorage();
    localStorage.setItem(KEY, JSON.stringify({ volume: 0.5, metronome: 0.6, metronomeOn: true, countIn: true }));
    return freshModule().then((mod) => {
      expect(mod.getMix().trainer).toEqual({ step: 2, slower: 1, atSpeed: 3, faster: 2 });
    });
  });

  it("reads back what was chosen", () => {
    installStorage();
    localStorage.setItem(KEY, JSON.stringify({ ...DEFAULT_MIX, trainer: { step: 3, slower: 0, atSpeed: 4, faster: 2 } }));
    return freshModule().then((mod) => {
      expect(mod.getMix().trainer).toEqual({ step: 3, slower: 0, atSpeed: 4, faster: 2 });
    });
  });

  it("a trainer saved with the old single pass count keeps its step and gets 1·3·2", () => {
    installStorage();
    localStorage.setItem(KEY, JSON.stringify({ ...DEFAULT_MIX, trainer: { step: 3, passes: 4 } }));
    return freshModule().then((mod) => {
      expect(mod.getMix().trainer).toEqual({ step: 3, slower: 1, atSpeed: 3, faster: 2 });
    });
  });

  it("reads junk as the defaults", () => {
    installStorage();
    localStorage.setItem(KEY, JSON.stringify({ ...DEFAULT_MIX, trainer: "junk" }));
    return freshModule().then((mod) => {
      expect(mod.getMix().trainer).toEqual({ step: 2, slower: 1, atSpeed: 3, faster: 2 });
    });
  });

  it("is one setting for every tab: set in the exercise scope, songs get it too", async () => {
    installStorage();
    const m = await freshModule();
    m.setMix({ ...m.getMix("exercise"), trainer: { step: 1, slower: 0, atSpeed: 5, faster: 1 } }, "exercise");
    expect(m.getMix("song").trainer).toEqual({ step: 1, slower: 0, atSpeed: 5, faster: 1 });
    const again = await freshModule();
    expect(again.getMix("exercise").trainer).toEqual({ step: 1, slower: 0, atSpeed: 5, faster: 1 });
  });
});

describe("the exercise scope", () => {
  it("the exercise scope defaults to click and count-in on", async () => {
    installStorage();
    const m = await freshModule();
    expect(m.getMix("exercise").metronomeOn).toBe(true);
    expect(m.getMix("exercise").countIn).toBe(true);
    expect(m.getMix("song").metronomeOn).toBe(false);
  });

  it("turning the click off for exercises leaves songs alone", async () => {
    const data = installStorage();
    const m = await freshModule();
    m.setMix({ ...m.getMix("exercise"), metronomeOn: false, countIn: false }, "exercise");
    expect(m.getMix("exercise").metronomeOn).toBe(false);
    expect(m.getMix("song").metronomeOn).toBe(false);
    expect(m.getMix("song").countIn).toBe(true);
    expect(JSON.parse(data.get("exerciseTabMix")!)).toEqual({ metronomeOn: false, countIn: false });
    // and survives a reload
    const again = await freshModule();
    expect(again.getMix("exercise").metronomeOn).toBe(false);
    expect(again.getMix("exercise").countIn).toBe(false);
  });

  it("volume set in the exercise scope is shared with songs", async () => {
    installStorage();
    const m = await freshModule();
    m.setMix({ ...m.getMix("exercise"), volume: 0.3 }, "exercise");
    expect(m.getMix("song").volume).toBe(0.3);
    m.setMix({ ...m.getMix("song"), volume: 0.6 });
    expect(m.getMix("exercise").volume).toBe(0.6);
    expect(m.getMix("exercise").metronomeOn).toBe(true);
  });

  it("getMix returns the same object until a write, per scope", async () => {
    installStorage();
    const m = await freshModule();
    expect(m.getMix("exercise")).toBe(m.getMix("exercise"));
    expect(m.getMix()).toBe(m.getMix("song"));
    const before = m.getMix("exercise");
    m.setMix({ ...m.getMix("song"), volume: 0.5 });
    expect(m.getMix("exercise")).not.toBe(before);
    expect(m.getMix("exercise")).toBe(m.getMix("exercise"));
  });
});
