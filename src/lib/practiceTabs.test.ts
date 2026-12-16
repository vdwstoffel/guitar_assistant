import { describe, expect, it } from "vitest";
import { practiceTabRefs, practiceTabRows, type PracticeTabRef, type PracticeTabSource } from "./practiceTabs";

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

function song(over: Partial<PracticeTabSource>): PracticeTabSource {
  return {
    trackId: "t", jamTrackId: null, title: "Song", bookName: "Book", authorId: "a", bookId: "b",
    lastPracticed: "2026-12-10T00:00:00.000Z", isRevisit: false, tabs: [], ...over,
  };
}

describe("practiceTabRows", () => {
  it("puts the slowest tab first, across songs", () => {
    const rows = practiceTabRows([
      song({ trackId: "x", tabs: [tab("x95", 95), tab("x60", 60)] }),
      song({ trackId: "y", tabs: [tab("y84", 84)] }),
    ]);
    expect(rows.map((r) => r.id)).toEqual(["x60", "y84", "x95"]);
  });

  it("breaks a speed tie by the song played longest ago", () => {
    const rows = practiceTabRows([
      song({ trackId: "recent", lastPracticed: "2026-12-16T00:00:00.000Z", tabs: [tab("recent", 90)] }),
      song({ trackId: "old", lastPracticed: "2026-11-03T00:00:00.000Z", tabs: [tab("old", 90)] }),
    ]);
    expect(rows.map((r) => r.id)).toEqual(["old", "recent"]);
  });

  it("puts a never-played song ahead of a played one at the same speed", () => {
    const rows = practiceTabRows([
      song({ trackId: "played", tabs: [tab("played", 90)] }),
      song({ trackId: "never", lastPracticed: null, tabs: [tab("never", 90)] }),
    ]);
    expect(rows.map((r) => r.id)).toEqual(["never", "played"]);
  });

  it("keeps input order between two never-played songs at the same speed", () => {
    const rows = practiceTabRows([
      song({ trackId: "p", lastPracticed: null, tabs: [tab("p1", 90), tab("p2", 90)] }),
      song({ trackId: "q", lastPracticed: null, tabs: [tab("q1", 90)] }),
      song({ trackId: "r", lastPracticed: null, tabs: [tab("r1", 90), tab("r2", 90)] }),
    ]);
    expect(rows.map((r) => r.id)).toEqual(["p1", "p2", "q1", "r1", "r2"]);
  });

  it("keeps a song's own tab order when speeds tie", () => {
    const rows = practiceTabRows([song({ tabs: [tab("a", 100), tab("b", 100), tab("c", 100)] })]);
    expect(rows.map((r) => r.id)).toEqual(["a", "b", "c"]);
  });

  it("leaves out revisit picks, which are finished songs", () => {
    const rows = practiceTabRows([song({ isRevisit: true, tabs: [tab("done", 50)] })]);
    expect(rows).toEqual([]);
  });

  it("skips items that carry no tabs field", () => {
    const rows = practiceTabRows([song({ tabs: undefined })]);
    expect(rows).toEqual([]);
  });

  it("copies the song onto each row", () => {
    const [row] = practiceTabRows([
      song({ trackId: null, jamTrackId: "j", title: "Paranoid", bookName: null, authorId: null, bookId: null, tabs: [tab("g", 85)] }),
    ]);
    expect(row).toEqual({
      id: "g", name: "g", speed: 85, kind: "alphatex",
      songTitle: "Paranoid", bookName: null, trackId: null, jamTrackId: "j",
      authorId: null, bookId: null, lastPracticed: "2026-12-10T00:00:00.000Z",
    });
  });
});
