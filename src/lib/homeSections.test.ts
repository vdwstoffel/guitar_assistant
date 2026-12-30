import { describe, expect, it, vi } from "vitest";
import type { PracticeBookCard, PracticeEntry } from "./practiceBooks";
import type { PracticeTabRef } from "./practiceTabs";
import {
  daySections, hasRowsLeftToday, nextTodayStep, openTodayRow, openTodayStep, otherPracticeItems, rankHomeSections, rowTabs,
  todayRowLabel, todayRows, todayStepLabel, type PracticeItem, type TodayRow, type TodayStep,
} from "./homeSections";

const entry = (id: string, lastPracticed: string | null = null): PracticeEntry => ({
  kind: "track", id, title: id, pdfPage: null, speed: 100, tabs: [], lastPracticed, trackId: null,
});
const card = (id: string, over: Partial<PracticeBookCard> = {}): PracticeBookCard => ({
  id, name: id, authorId: "a", authorName: "A", coverTrackPath: null, customCoverPath: null,
  completedCount: 0, totalCount: 3, now: entry(`${id}-now`), revise: null, startTarget: null, complete: false, ...over,
});
const item = (id: string, over: Partial<PracticeItem> = {}): PracticeItem => ({
  trackId: null, jamTrackId: id, bookVideoId: null, videoId: null, title: id, bookName: null,
  authorId: null, bookId: null, lastPracticed: null, isRevisit: false, ...over,
});
const tab = (id: string, lastPlayed: string | null = null, name = id): PracticeTabRef => ({ id, name, speed: 100, kind: "alphatex", lastPlayed });
const TODAY = "today";
const isDoneToday = (d: string | null) => d === TODAY;
const labels = (books: PracticeBookCard[], other: PracticeItem[]) =>
  rankHomeSections(books, other, isDoneToday).map((s) => (s.kind === "book" ? s.book.id : "other"));

describe("rankHomeSections", () => {
  it("keeps the server's order for books still to practise today", () => {
    expect(labels([card("A"), card("B"), card("C")], [])).toEqual(["A", "B", "C"]);
  });

  it("puts books with no Now after those with one, and books done today last", () => {
    const books = [
      card("done", { now: entry("d", TODAY) }),
      card("start", { now: null, startTarget: { kind: "track", id: "s", title: "s" } }),
      card("todo"),
      card("complete", { now: null, complete: true }),
    ];
    expect(labels(books, [])).toEqual(["todo", "start", "complete", "done"]);
  });

  it("keeps a book whose Revise is still to do with the books that have work left", () => {
    const books = [
      card("done", { now: entry("d", TODAY), revise: entry("dr", TODAY) }),
      card("revise-left", { now: entry("n", TODAY), revise: entry("r") }),
      card("todo"),
    ];
    expect(labels(books, [])).toEqual(["revise-left", "todo", "done"]);
  });

  it("puts Other last among what is still to do, or at the end when all of it is done today", () => {
    expect(labels([card("A"), card("B", { now: entry("b", TODAY) })], [item("jam")])).toEqual(["A", "other", "B"]);
    expect(labels([card("A")], [item("jam", { lastPracticed: TODAY })])).toEqual(["A", "other"]);
    expect(labels([card("A", { now: entry("a", TODAY) })], [item("jam", { lastPracticed: TODAY })])).toEqual(["A", "other"]);
  });

  it("leaves out an empty Other", () => {
    expect(labels([card("A")], [])).toEqual(["A"]);
  });

  it("carries Other's items", () => {
    const sections = rankHomeSections([], [item("jam"), item("yt")], isDoneToday);
    expect(sections).toEqual([{ kind: "other", items: [item("jam"), item("yt")] }]);
  });
});

describe("otherPracticeItems", () => {
  it("keeps jam tracks and YouTube videos, not book items or revisit picks", () => {
    const items = [
      item("jam"),
      item("yt", { jamTrackId: null, videoId: "yt" }),
      item("book-track", { jamTrackId: null, trackId: "t", bookId: "b1" }),
      item("old", { isRevisit: true }),
    ];
    expect(otherPracticeItems(items).map((i) => i.title)).toEqual(["jam", "yt"]);
  });
});

describe("today's rows", () => {
  const sections = () =>
    rankHomeSections(
      [card("A", { revise: entry("ar", TODAY) }), card("S", { now: null, revise: entry("sr") })],
      [item("jam")],
      isDoneToday,
    );
  const shape = (r: TodayRow) =>
    r.kind === "book" ? { kind: r.kind, role: r.role, bookId: r.bookId, id: r.entry.id, played: r.played } : { kind: r.kind, title: r.item.title, played: r.played };

  it("are each book's Revise then Now, then Other, in the list's order; a book with no Now adds nothing", () => {
    expect(todayRows(sections(), isDoneToday).map(shape)).toEqual([
      { kind: "book", role: "revise", bookId: "A", id: "ar", played: true },
      { kind: "book", role: "now", bookId: "A", id: "A-now", played: false },
      { kind: "other", title: "jam", played: false },
    ]);
  });

  it("carry the book's name", () => {
    const first = todayRows(sections(), isDoneToday)[0];
    expect(first.kind === "book" && first.bookName).toBe("A");
  });

  describe("nextTodayStep (no tabs: one step per row)", () => {
    const rows = () => todayRows(sections(), isDoneToday);
    const next = (rs: TodayRow[], onScreen: (ref: { id: string }) => boolean) => nextTodayStep(rs, onScreen, null, isDoneToday);

    it("is the first row not played today", () => {
      const step = next(rows(), () => false)!;
      expect(shape(step.row)).toMatchObject({ id: "A-now" });
      expect(step.tab).toBeNull();
    });

    it("skips the row on screen", () => {
      expect(shape(next(rows(), (ref) => ref.id === "A-now")!.row)).toMatchObject({ kind: "other", title: "jam" });
    });

    it("moves on past the row on screen, wrapping round, so a row skipped once doesn't keep coming back", () => {
      const three = todayRows(rankHomeSections([card("A"), card("B"), card("C")], [], isDoneToday), isDoneToday);
      expect(shape(next(three, (ref) => ref.id === "B-now")!.row)).toMatchObject({ id: "C-now" });
      expect(shape(next(three, (ref) => ref.id === "C-now")!.row)).toMatchObject({ id: "A-now" });
    });

    it("is null when the only row left is the one on screen", () => {
      const onlyA = todayRows(rankHomeSections([card("A")], [], isDoneToday), isDoneToday);
      expect(next(onlyA, (ref) => ref.id === "A-now")).toBeNull();
    });
  });

  it("todayRowLabel names a book row by its entry (chapter first) and an Other row by its title", () => {
    const [, now, jam] = todayRows(sections(), isDoneToday);
    expect(todayRowLabel(now)).toBe("A-now");
    expect(todayRowLabel(jam)).toBe("jam");
    const tabRow: TodayRow = { kind: "book", role: "now", bookId: "B", bookName: "B", authorId: "a", played: false, done: false, entry: { ...entry("t"), kind: "tab", title: "3", chapter: "The Left Hand" } };
    expect(todayRowLabel(tabRow)).toBe("The Left Hand · 3");
  });

  it("openTodayRow opens a book row like its row in the list, and an Other row like its own", () => {
    const [, now, jam] = todayRows(sections(), isDoneToday);
    const open = { onSelect: vi.fn(), onGoToOther: vi.fn() };
    openTodayRow(now, open);
    expect(open.onSelect).toHaveBeenCalledWith("A", { kind: "track", id: "A-now" });
    openTodayRow(jam, open);
    expect(open.onGoToOther).toHaveBeenCalledWith(item("jam"));
  });
});

describe("daySections", () => {
  it("keeps the books in the server's order for the day, then Other — played books are not moved down", () => {
    const books = [card("A", { now: entry("a", TODAY) }), card("B"), card("S", { now: null })];
    expect(daySections(books, [item("jam")]).map((s) => (s.kind === "book" ? s.book.id : "other"))).toEqual(["A", "B", "S", "other"]);
    expect(daySections(books, [])).toHaveLength(3);
  });
});

describe("hasRowsLeftToday", () => {
  it("is true while the book's Revise or Now is still to play today", () => {
    expect(hasRowsLeftToday(card("A"), isDoneToday)).toBe(true);
    expect(hasRowsLeftToday(card("A", { now: entry("n", TODAY), revise: entry("r") }), isDoneToday)).toBe(true);
  });

  it("is false once both are played today, and for a book with no Now", () => {
    expect(hasRowsLeftToday(card("A", { now: entry("n", TODAY), revise: entry("r", TODAY) }), isDoneToday)).toBe(false);
    expect(hasRowsLeftToday(card("A", { now: null, revise: entry("r") }), isDoneToday)).toBe(false);
  });
});

describe("a row is done today only when its recording and every tab are played", () => {
  const withTabs = (id: string, lastPracticed: string | null, tabs: PracticeTabRef[]): PracticeEntry => ({ ...entry(id, lastPracticed), tabs });

  it("todayRows: played but a tab left → not done; everything played → done; no tabs → done = played", () => {
    const rows = todayRows(
      daySections(
        [
          card("A", { now: withTabs("a", TODAY, [tab("a1", TODAY), tab("a2")]) }),
          card("B", { now: withTabs("b", TODAY, [tab("b1", TODAY)]) }),
          card("C", { now: entry("c", TODAY) }),
          card("D", { now: withTabs("d", null, [tab("d1", TODAY)]) }),
        ],
        [],
      ),
      isDoneToday,
    );
    expect(rows.map((r) => [r.played, r.done])).toEqual([[true, false], [true, true], [true, true], [false, false]]);
  });

  it("book rows carry the book's author, for opening a tab from them", () => {
    const [row] = todayRows(daySections([card("A", { authorId: "rob" })], []), isDoneToday);
    expect(row.kind === "book" && row.authorId).toBe("rob");
  });

  it("an Other item with a tab not played today is not done", () => {
    const jam = item("jam", { lastPracticed: TODAY, tabs: [{ ...tab("g"), kind: "gp" }] });
    const [row] = todayRows(daySections([], [jam]), isDoneToday);
    expect(row).toMatchObject({ played: true, done: false });
    expect(rowTabs(row).map((t) => t.id)).toEqual(["g"]);
  });

  it("hasRowsLeftToday: both rows played but a tab left → still left", () => {
    const book = card("A", { revise: entry("r", TODAY), now: withTabs("n", TODAY, [tab("n1")]) });
    expect(hasRowsLeftToday(book, isDoneToday)).toBe(true);
  });

  it("rankHomeSections keeps a book with a tab left among the books still to do", () => {
    const done = card("Done", { now: entry("dn", TODAY) });
    const tabLeft = card("TabLeft", { now: withTabs("tn", TODAY, [tab("t1")]) });
    expect(labels([done, tabLeft], [])).toEqual(["TabLeft", "Done"]);
  });

  it("rankHomeSections keeps Other with a tab left among the things still to do", () => {
    const done = card("Done", { now: entry("dn", TODAY) });
    const jam = item("jam", { lastPracticed: TODAY, tabs: [tab("g")] });
    expect(labels([done], [jam])).toEqual(["other", "Done"]);
  });
});

describe("nextTodayStep walks each row's recording, then its tabs", () => {
  // A: recording played, a1 played, a2 not. B: recording not, b1 not.
  const rows = () =>
    todayRows(
      daySections(
        [
          card("A", { now: { ...entry("a", TODAY), tabs: [tab("a1", TODAY), tab("a2")] } }),
          card("B", { now: { ...entry("b"), tabs: [tab("b1")] } }),
        ],
        [],
      ),
      isDoneToday,
    );
  const at = (id: string) => (ref: { id: string }) => ref.id === id;
  const where = (step: TodayStep | null) => step && { row: step.row.kind === "book" ? step.row.entry.id : "other", tab: step.tab?.id ?? null };

  it("with nothing on screen, the first thing not played: A's tab a2", () => {
    expect(where(nextTodayStep(rows(), () => false, null, isDoneToday))).toEqual({ row: "a", tab: "a2" });
  });

  it("from A's tab a1, on to A's next tab a2 — the row's tabs before the next row", () => {
    expect(where(nextTodayStep(rows(), at("a"), "a1", isDoneToday))).toEqual({ row: "a", tab: "a2" });
  });

  it("with every tab played but the recording not, the recording", () => {
    const tabsDone = todayRows(daySections([card("C", { now: { ...entry("c"), tabs: [tab("c1", TODAY)] } })], []), isDoneToday);
    expect(where(nextTodayStep(tabsDone, () => false, null, isDoneToday))).toEqual({ row: "c", tab: null });
  });

  it("from A's tab a2, on to B's recording", () => {
    expect(where(nextTodayStep(rows(), at("a"), "a2", isDoneToday))).toEqual({ row: "b", tab: null });
  });

  it("from B's recording, on to B's own tab", () => {
    expect(where(nextTodayStep(rows(), at("b"), null, isDoneToday))).toEqual({ row: "b", tab: "b1" });
  });

  it("from B's tab b1, round to A's tab a2", () => {
    expect(where(nextTodayStep(rows(), at("b"), "b1", isDoneToday))).toEqual({ row: "a", tab: "a2" });
  });

  it("a tab id open from another row doesn't count: B on screen, a2 'open' → B's tab next", () => {
    expect(where(nextTodayStep(rows(), at("b"), "a2", isDoneToday))).toEqual({ row: "b", tab: "b1" });
  });

  it("is null when the only thing left is the tab open", () => {
    const one = todayRows(daySections([card("A", { now: { ...entry("a", TODAY), tabs: [tab("a1")] } })], []), isDoneToday);
    expect(nextTodayStep(one, at("a"), "a1", isDoneToday)).toBeNull();
  });

  it("a book with no tabs (a tab book's row) still steps row by row", () => {
    const plain = todayRows(daySections([card("A"), card("B")], []), isDoneToday);
    expect(where(nextTodayStep(plain, at("A-now"), null, isDoneToday))).toEqual({ row: "B-now", tab: null });
  });
});

describe("openTodayStep and todayStepLabel", () => {
  const open = () => ({ onSelect: vi.fn(), onGoToOther: vi.fn(), onGoToTab: vi.fn() });

  it("a recording step opens the row as before", () => {
    const [row] = todayRows(daySections([card("A")], []), isDoneToday);
    const o = open();
    openTodayStep({ row, tab: null }, o);
    expect(o.onSelect).toHaveBeenCalledWith("A", { kind: "track", id: "A-now" });
    expect(o.onGoToTab).not.toHaveBeenCalled();
  });

  it("a tab step on a track row opens that tab in its track", () => {
    const verse = tab("v", null, "B - Verse");
    const [row] = todayRows(daySections([card("A", { authorId: "rob", now: { ...entry("babylon"), title: "Babylon", tabs: [verse] } })], []), isDoneToday);
    const o = open();
    openTodayStep({ row, tab: verse }, o);
    expect(o.onGoToTab).toHaveBeenCalledWith(
      expect.objectContaining({ id: "v", trackId: "babylon", bookVideoId: null, jamTrackId: null, bookId: "A", authorId: "rob", songTitle: "Babylon" }),
    );
    expect(o.onSelect).not.toHaveBeenCalled();
  });

  it("a tab step on a video row opens it in the video", () => {
    const t1 = tab("t1");
    const [row] = todayRows(daySections([card("A", { now: { ...entry("vid"), kind: "video", tabs: [t1] } })], []), isDoneToday);
    const o = open();
    openTodayStep({ row, tab: t1 }, o);
    expect(o.onGoToTab).toHaveBeenCalledWith(expect.objectContaining({ id: "t1", trackId: null, bookVideoId: "vid" }));
  });

  it("a tab step on a jam track opens it from the jam track", () => {
    const g = { ...tab("g"), kind: "gp" as const };
    const [row] = todayRows(daySections([], [item("jam", { tabs: [g] })]), isDoneToday);
    const o = open();
    openTodayStep({ row, tab: g }, o);
    expect(o.onGoToTab).toHaveBeenCalledWith(expect.objectContaining({ id: "g", jamTrackId: "jam" }));
  });

  it("names a tab step by its row and the chip's short label", () => {
    const [row] = todayRows(daySections([card("A", { now: { ...entry("babylon"), title: "Babylon" } })], []), isDoneToday);
    expect(todayStepLabel({ row, tab: null })).toBe("Babylon");
    expect(todayStepLabel({ row, tab: tab("v", null, "B - Verse") })).toBe("Babylon · B Verse");
    expect(todayStepLabel({ row, tab: tab("w", null, "Babylon") })).toBe("Babylon · Tab");
  });
});
