import { describe, expect, it } from "vitest";
import { practiceTabRefs, practiceTabRow, type PracticeTabRef } from "./practiceTabs";

describe("practiceTabRefs", () => {
  it("lists scored tabs by sortOrder, then imports by arrival", () => {
    const refs = practiceTabRefs(
      [
        { id: "s2", name: "Second", playbackSpeed: 90, sortOrder: 1 },
        { id: "s1", name: "First", playbackSpeed: 80, sortOrder: 0 },
      ],
      [
        { id: "g2", title: "Later import", playbackSpeed: 70, createdAt: "2026-12-02T00:00:00.000Z" },
        { id: "g1", title: "Earlier import", playbackSpeed: 75, createdAt: "2026-12-01T00:00:00.000Z" },
      ],
    );
    expect(refs.map((r) => r.id)).toEqual(["s1", "s2", "g1", "g2"]);
    expect(refs.map((r) => r.kind)).toEqual(["alphatex", "alphatex", "gp", "gp"]);
    expect(refs[2]).toEqual({ id: "g1", name: "Earlier import", speed: 75, kind: "gp" });
  });

  it("reads a never-set speed as 100%", () => {
    const [ref] = practiceTabRefs([{ id: "s", name: "S", playbackSpeed: null, sortOrder: 0 }], []);
    expect(ref.speed).toBe(100);
  });
});

const tab = (id: string, speed: number): PracticeTabRef => ({ id, name: id, speed, kind: "alphatex" });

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
      id: "g", name: "g", speed: 85, kind: "alphatex",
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
