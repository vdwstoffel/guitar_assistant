import { describe, expect, it } from "vitest";
import type { PracticeBookCard, PracticeEntry } from "./practiceBooks";
import { otherPracticeItems, rankHomeSections, type PracticeItem } from "./homeSections";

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
