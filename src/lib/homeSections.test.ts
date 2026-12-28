import { describe, expect, it, vi } from "vitest";
import type { PracticeBookCard, PracticeEntry } from "./practiceBooks";
import { daySections, hasRowsLeftToday, nextTodayRow, openTodayRow, otherPracticeItems, rankHomeSections, todayRowLabel, todayRows, type PracticeItem, type TodayRow } from "./homeSections";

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

  describe("nextTodayRow", () => {
    const rows = () => todayRows(sections(), isDoneToday);

    it("is the first row not played today", () => {
      expect(shape(nextTodayRow(rows(), () => false)!)).toMatchObject({ id: "A-now" });
    });

    it("skips the row on screen", () => {
      expect(shape(nextTodayRow(rows(), (ref) => ref.id === "A-now")!)).toMatchObject({ kind: "other", title: "jam" });
    });

    it("moves on past the row on screen, wrapping round, so a row skipped once doesn't keep coming back", () => {
      const three = todayRows(rankHomeSections([card("A"), card("B"), card("C")], [], isDoneToday), isDoneToday);
      expect(shape(nextTodayRow(three, (ref) => ref.id === "B-now")!)).toMatchObject({ id: "C-now" });
      expect(shape(nextTodayRow(three, (ref) => ref.id === "C-now")!)).toMatchObject({ id: "A-now" });
    });

    it("is null when the only row left is the one on screen", () => {
      const onlyA = todayRows(rankHomeSections([card("A")], [], isDoneToday), isDoneToday);
      expect(nextTodayRow(onlyA, (ref) => ref.id === "A-now")).toBeNull();
    });
  });

  it("todayRowLabel names a book row by its entry (chapter first) and an Other row by its title", () => {
    const [, now, jam] = todayRows(sections(), isDoneToday);
    expect(todayRowLabel(now)).toBe("A-now");
    expect(todayRowLabel(jam)).toBe("jam");
    const tabRow: TodayRow = { kind: "book", role: "now", bookId: "B", bookName: "B", played: false, entry: { ...entry("t"), kind: "tab", title: "3", chapter: "The Left Hand" } };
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
