import { describe, expect, it } from "vitest";
import { chipLabel, practiceTabRefs, practiceTabRow, type PracticeTabRef } from "./practiceTabs";

describe("practiceTabRefs", () => {
  it("lists scored tabs by sortOrder, then imports by arrival", () => {
    const refs = practiceTabRefs(
      [
        { id: "s2", name: "Second", playbackSpeed: 90, sortOrder: 1, lastPlayedAt: null },
        { id: "s1", name: "First", playbackSpeed: 80, sortOrder: 0, lastPlayedAt: null },
      ],
      [
        { id: "g2", title: "Later import", playbackSpeed: 70, createdAt: "2026-12-02T00:00:00.000Z", lastPlayedAt: null },
        { id: "g1", title: "Earlier import", playbackSpeed: 75, createdAt: "2026-12-01T00:00:00.000Z", lastPlayedAt: null },
      ],
    );
    expect(refs.map((r) => r.id)).toEqual(["s1", "s2", "g1", "g2"]);
    expect(refs.map((r) => r.kind)).toEqual(["alphatex", "alphatex", "gp", "gp"]);
    expect(refs[2]).toEqual({ id: "g1", name: "Earlier import", speed: 75, kind: "gp", lastPlayed: null });
  });

  it("reads a never-set speed as 100%", () => {
    const [ref] = practiceTabRefs([{ id: "s", name: "S", playbackSpeed: null, sortOrder: 0, lastPlayedAt: null }], []);
    expect(ref.speed).toBe(100);
  });

  it("carries each tab's own last play as an ISO string, null when never played", () => {
    const refs = practiceTabRefs(
      [{ id: "s", name: "S", playbackSpeed: null, sortOrder: 0, lastPlayedAt: new Date("2026-12-29T09:00:00.000Z") }],
      [
        { id: "g", title: "G", playbackSpeed: null, createdAt: "2026-12-01T00:00:00.000Z", lastPlayedAt: null },
        { id: "h", title: "H", playbackSpeed: null, createdAt: "2026-12-02T00:00:00.000Z", lastPlayedAt: "2026-12-28T20:00:00.000Z" },
      ],
    );
    expect(refs.map((r) => r.lastPlayed)).toEqual(["2026-12-29T09:00:00.000Z", null, "2026-12-28T20:00:00.000Z"]);
  });

  it("writes a play time given as a string the same way as a row's: UTC ISO", () => {
    const [ref] = practiceTabRefs(
      [{ id: "s", name: "S", playbackSpeed: null, sortOrder: 0, lastPlayedAt: "2026-12-29T10:00:00+01:00" }],
      [],
    );
    expect(ref.lastPlayed).toBe("2026-12-29T09:00:00.000Z");
  });
});

const tab = (id: string, speed: number): PracticeTabRef => ({ id, name: id, speed, kind: "alphatex", lastPlayed: null });

describe("practiceTabRow", () => {
  it("copies the song onto the tab, so the tab opens into it", () => {
    const row = practiceTabRow(
      {
        trackId: null, jamTrackId: "j", bookVideoId: null, title: "Paranoid", bookName: null,
        authorId: null, bookId: null, lastPracticed: "2026-12-10T00:00:00.000Z",
      },
      tab("g", 85),
    );
    expect(row).toEqual({
      id: "g", name: "g", speed: 85, kind: "alphatex", lastPlayed: null,
      songTitle: "Paranoid", bookName: null, trackId: null, jamTrackId: "j", bookVideoId: null,
      authorId: null, bookId: null, lastPracticed: "2026-12-10T00:00:00.000Z",
    });
  });

  it("carries the lesson video a tab opens into", () => {
    const row = practiceTabRow(
      {
        trackId: null, jamTrackId: null, bookVideoId: "v", title: "12 Bar Blues", bookName: "Progressive",
        authorId: "a", bookId: "b", lastPracticed: null,
      },
      tab("t", 70),
    );
    expect(row.bookVideoId).toBe("v");
    expect(row.trackId).toBeNull();
    expect(row.bookId).toBe("b");
  });
});

describe("chipLabel — a tab's short label on Home", () => {
  it("shows a book's figure letter on its own: A - Intro → A, Intro", () => {
    expect(chipLabel("A - Intro", "Babylon")).toEqual({ letter: "A", text: "Intro" });
    expect(chipLabel("C - Chorus (1st time)", "Babylon")).toEqual({ letter: "C", text: "Chorus (1st time)" });
  });

  it("drops the row's title from the front of the name", () => {
    expect(chipLabel("House of the Rising Sun (Am) - Chords", "House of the Rising Sun (Am)")).toEqual({ letter: null, text: "Chords" });
    expect(chipLabel("James Bond Theme (Gtr 1)", "James Bond Theme")).toEqual({ letter: null, text: "(Gtr 1)" });
    expect(chipLabel("babylon - solo", "Babylon")).toEqual({ letter: null, text: "solo" });
  });

  it("says Tab for a tab named exactly like its row", () => {
    expect(chipLabel("Aura Lee - Notes", "Aura Lee - Notes")).toEqual({ letter: null, text: "Tab" });
  });

  it("drops the title only at a word boundary", () => {
    expect(chipLabel("Rocking riff", "Rock")).toEqual({ letter: null, text: "Rocking riff" });
  });

  it("leaves other names whole", () => {
    expect(chipLabel("B (Gtr 2)", "In The Spirit")).toEqual({ letter: null, text: "B (Gtr 2)" });
    expect(chipLabel("28", "Sixteenth Note Rhythms 28")).toEqual({ letter: null, text: "28" });
    expect(chipLabel("Intro", "Babylon")).toEqual({ letter: null, text: "Intro" });
  });
});
