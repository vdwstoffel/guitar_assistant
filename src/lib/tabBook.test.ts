import { describe, expect, it } from "vitest";
import type { Book, Chapter, Marker, Track, TrackTab } from "@/types";
import { exerciseKey, markerForTab, tabBookCounts, tabBookGroups, tabBookProgress, tabBookRows } from "./tabBook";

const marker = (name: string, timestamp: number): Marker => ({ id: `m-${name}`, name, timestamp, trackId: "t" });
const tab = (id: string, name: string, sortOrder: number, over: Partial<TrackTab> = {}) =>
  ({ id, name, sortOrder, ...over }) as TrackTab;
const track = (id: string, over: Partial<Track> = {}) =>
  ({ id, title: id, trackNumber: 1, sortOrder: 0, pdfPage: null, markers: [], tabs: [], chapterId: null, ...over }) as Track;

describe("exerciseKey", () => {
  it("'25' and 'Ex 25' and 'Example 025' match; 'two' and '2' do not; 'Section 1' stays 'section 1'", () => {
    expect(exerciseKey("25")).toBe("25");
    expect(exerciseKey("Ex 25")).toBe("25");
    expect(exerciseKey("Ex. 25")).toBe("25");
    expect(exerciseKey("Example 025")).toBe("25");
    expect(exerciseKey("Fig. 106")).toBe("106");
    expect(exerciseKey("Figure 3")).toBe("3");
    expect(exerciseKey("two")).not.toBe(exerciseKey("2"));
    expect(exerciseKey("Section 1")).toBe("section 1");
  });
});

describe("markerForTab", () => {
  it("finds the marker of the same exercise and null when none", () => {
    const markers = [marker("Ex 3", 30), marker("Ex 2", 20), marker("Example 2", 10)];
    expect(markerForTab("2", markers)?.timestamp).toBe(10);
    expect(markerForTab("9", markers)).toBeNull();
  });
});

describe("tabBookRows", () => {
  it("chapter tracks first, tabs by sortOrder, page falls back to the track", () => {
    const inChapter = track("c-tr", { pdfPage: 7, tabs: [tab("b", "Ex 2", 1, { chapterId: "c" }), tab("a", "Ex 1", 0, { pdfPage: 8, chapterId: "c" })], markers: [marker("Example 2", 5)] });
    const loose = track("l-tr", { tabs: [tab("z", "Z", 0)] });
    const book = {
      id: "b", tracks: [loose],
      chapters: [{ id: "c", sortOrder: 0, tracks: [inChapter], videos: [] } as unknown as Chapter],
    } as unknown as Book;
    const rows = tabBookRows(book);
    expect(rows.map((r) => r.tab.id)).toEqual(["a", "b", "z"]);
    expect(rows.map((r) => r.page)).toEqual([8, 7, null]);
    expect(rows[1].marker?.timestamp).toBe(5);
    expect(rows[0].marker).toBeNull();
    expect(rows[1].track).toBe(inChapter);
  });
});

describe("tabBookGroups", () => {
  const chapter = (id: string, sortOrder: number, tracks: Track[] = []) =>
    ({ id, name: `Chapter ${id}`, sortOrder, tracks, videos: [] }) as unknown as Chapter;
  const bookOf = (tracks: Track[], chapters: Chapter[]) => ({ id: "b", tracks, chapters }) as unknown as Book;

  it("tabBookGroups lists every chapter, empty ones included, then uncategorized", () => {
    const rec = track("rec", { tabs: [tab("t2", "2", 1, { chapterId: "B" }), tab("t1", "1", 0, { chapterId: "B" }), tab("t3", "3", 2)] });
    const groups = tabBookGroups(bookOf([rec], [chapter("B", 1), chapter("A", 0)]));
    expect(groups.map((g) => g.chapter?.id ?? null)).toEqual(["A", "B", null]);
    expect(groups.map((g) => g.rows.map((r) => r.tab.id))).toEqual([[], ["t1", "t2"], ["t3"]]);
  });

  it("no uncategorized group when every tab has a chapter", () => {
    const rec = track("rec", { tabs: [tab("t1", "1", 0, { chapterId: "A" })] });
    const groups = tabBookGroups(bookOf([rec], [chapter("A", 0)]));
    expect(groups.map((g) => g.chapter?.id)).toEqual(["A"]);
  });

  it("flattened groups equal tabBookRows", () => {
    const r1 = track("r1", { trackNumber: 1, tabs: [tab("a", "a", 0, { chapterId: "B" }), tab("b", "b", 1)] });
    const r2 = track("r2", { trackNumber: 2, tabs: [tab("c", "c", 0, { chapterId: "A" }), tab("d", "d", 1, { chapterId: "zzz" })] });
    const book = bookOf([r1], [chapter("B", 1, [r2]), chapter("A", 0)]);
    expect(tabBookGroups(book).flatMap((g) => g.rows)).toEqual(tabBookRows(book));
    expect(tabBookRows(book).map((r) => r.tab.id)).toEqual(["c", "a", "b", "d"]);
  });
});

describe("tabBookProgress", () => {
  it("counts the book's tab items, not its recordings", () => {
    const done = track("done-rec", { completed: true, tabs: [tab("t1", "1", 0, { completed: true }), tab("t2", "2", 1)] });
    const open = track("open-rec", { tabs: [tab("t3", "3", 0, { completed: true }), tab("t4", "4", 1, { inProgress: true })] });
    const noTabs = track("tuning", { completed: true });
    const book = { id: "b", tracks: [done, open, noTabs], chapters: [] } as unknown as Book;
    expect(tabBookProgress(tabBookRows(book))).toEqual({ completedItems: 2, totalItems: 4 });
  });

  it("a book without tabs has nothing to count", () => {
    expect(tabBookProgress([])).toEqual({ completedItems: 0, totalItems: 0 });
  });
});

describe("tabBookCounts (the library grid)", () => {
  it("counts every scored tab on the book's tracks, completed out of all, as the Lessons header does", () => {
    const done = track("done-rec", { completed: true, tabs: [tab("t1", "1", 0, { completed: true }), tab("t2", "2", 1)] });
    const open = track("open-rec", { tabs: [tab("t3", "3", 0, { completed: true }), tab("t4", "4", 1, { inProgress: true })] });
    const noTabs = track("tuning", { completed: true });
    const tracks = [done, open, noTabs].map((t) => ({ tabs: (t.tabs ?? []).map((x) => ({ completed: x.completed ?? false })) }));
    expect(tabBookCounts(tracks)).toEqual({ completedCount: 2, totalCount: 4 });
    const book = { id: "b", tracks: [done, open, noTabs], chapters: [] } as unknown as Book;
    const header = tabBookProgress(tabBookRows(book));
    expect(tabBookCounts(tracks)).toEqual({ completedCount: header.completedItems, totalCount: header.totalItems });
  });

  it("a book without tabs counts nothing", () => {
    expect(tabBookCounts([{ tabs: [] }, { tabs: [] }])).toEqual({ completedCount: 0, totalCount: 0 });
    expect(tabBookCounts([])).toEqual({ completedCount: 0, totalCount: 0 });
  });
});
