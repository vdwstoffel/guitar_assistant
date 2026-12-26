import { describe, expect, it } from "vitest";
import {
  bookPracticeState,
  firstUnfinished,
  nowOf,
  orderBookItems,
  planAfterComplete,
  planMarkBook,
  representativeRef,
  reviseOf,
  type CursorBook,
  type CursorItem,
  type CursorTrack,
  type CursorVideo,
} from "./bookCursor";

type Over = { completed?: boolean; inProgress?: boolean; completedAt?: string | null; title?: string };

const t = (id: string, n: number, over: Over = {}): CursorTrack => ({
  id, title: over.title ?? id, trackNumber: n,
  completed: over.completed ?? false, inProgress: over.inProgress ?? false, completedAt: over.completedAt ?? null,
});
const v = (id: string, n: number | null, over: Over & { sortOrder?: number; extractedTrackId?: string | null } = {}): CursorVideo => ({
  id, title: over.title ?? id, filename: `${id}.mp4`, trackNumber: n, sortOrder: over.sortOrder ?? 0,
  completed: over.completed ?? false, inProgress: over.inProgress ?? false, completedAt: over.completedAt ?? null,
  extractedTrackId: over.extractedTrackId ?? null,
});
const book = (tracks: CursorTrack[], videos: CursorVideo[] = [], chapters: CursorBook["chapters"] = []): CursorBook => ({
  chapters, tracks, videos,
});
const ids = (items: CursorItem[] | { id: string }[]) => items.map((i) => i.id);
const done = { completed: true };
const doing = { inProgress: true };

/** Items for a flat book of tracks, in order. */
const flat = (...tracks: CursorTrack[]) => orderBookItems(book(tracks));

describe("orderBookItems", () => {
  it("runs chapters by sortOrder, then the uncategorized items after them", () => {
    const b = book(
      [t("loose", 1)],
      [],
      [
        { sortOrder: 2, tracks: [t("c2", 1)], videos: [] },
        { sortOrder: 1, tracks: [t("c1", 9)], videos: [] },
      ],
    );
    expect(ids(orderBookItems(b))).toEqual(["c1", "c2", "loose"]);
  });

  it("puts a chapter's tracks before its videos", () => {
    const b = book([], [], [{ sortOrder: 0, tracks: [t("trk", 50)], videos: [v("vid", 1)] }]);
    expect(ids(orderBookItems(b))).toEqual(["trk", "vid"]);
  });

  it("puts uncategorized tracks before uncategorized videos", () => {
    expect(ids(orderBookItems(book([t("trk", 9)], [v("vid", 1)])))).toEqual(["trk", "vid"]);
  });

  it("leaves out a video whose audio was extracted: its track stands for it", () => {
    const b = book([t("T", 1)], [v("V", 1, { extractedTrackId: "T" }), v("solo", 2)]);
    expect(ids(orderBookItems(b))).toEqual(["T", "solo"]);
  });

  it("breaks ties on the number by title", () => {
    const b = book([t("p2", 75, { title: "Example 75 - Part 2" }), t("p1", 75, { title: "Example 75 - Part 1" })]);
    expect(ids(orderBookItems(b))).toEqual(["p1", "p2"]);
  });

  it("tags each item with its kind and turns completedAt into milliseconds", () => {
    const [trk, vid] = orderBookItems(book([t("a", 1, { completed: true, completedAt: "2026-12-01T00:00:00.000Z" })], [v("b", 2)]));
    expect(trk).toMatchObject({ kind: "track", id: "a", completed: true, completedAt: Date.parse("2026-12-01T00:00:00.000Z") });
    expect(vid).toMatchObject({ kind: "video", id: "b", completedAt: null });
  });
});

describe("representativeRef", () => {
  it("maps a video whose audio was extracted to its track", () => {
    const b = book([t("T", 1)], [v("V", 1, { extractedTrackId: "T" })]);
    expect(representativeRef(b, { kind: "video", id: "V" })).toEqual({ kind: "track", id: "T" });
  });

  it("leaves every other ref as it is", () => {
    const b = book([t("T", 1)], [v("solo", 2)]);
    expect(representativeRef(b, { kind: "video", id: "solo" })).toEqual({ kind: "video", id: "solo" });
    expect(representativeRef(b, { kind: "track", id: "T" })).toEqual({ kind: "track", id: "T" });
  });
});

describe("nowOf", () => {
  it("is the first in-progress item in book order, as with the Triplet Rhythms 44 + 45 pair", () => {
    const items = orderBookItems(book([], [v("45", 45, doing), v("44", 44, doing), v("43", 43, done)]));
    expect(nowOf(items)?.id).toBe("44");
  });

  it("is null when nothing is in progress", () => {
    expect(nowOf(flat(t("a", 1), t("b", 2, done)))).toBeNull();
  });
});

describe("firstUnfinished", () => {
  it("skips completed items", () => {
    expect(firstUnfinished(flat(t("a", 1, done), t("b", 2), t("c", 3)))?.id).toBe("b");
  });
});

describe("planMarkBook", () => {
  it("marks the first unfinished item when nothing is in progress", () => {
    expect(ids(planMarkBook(flat(t("a", 1, done), t("b", 2), t("c", 3))))).toEqual(["b"]);
  });

  it("leaves a book alone that already has one in progress", () => {
    expect(planMarkBook(flat(t("a", 1), t("b", 2, doing)))).toEqual([]);
  });

  it("leaves a pair in progress alone, clearing nothing", () => {
    expect(planMarkBook(flat(t("a", 1, doing), t("b", 2, doing), t("c", 3)))).toEqual([]);
  });

  it("marks nothing in a finished book", () => {
    expect(planMarkBook(flat(t("a", 1, done), t("b", 2, done)))).toEqual([]);
  });
});

describe("planAfterComplete", () => {
  // Items are given as they are after the completion was written.
  it("marks nothing while another item is still in progress", () => {
    const items = flat(t("44", 44, done), t("45", 45, doing), t("46", 46));
    expect(planAfterComplete(items, { kind: "track", id: "44" })).toEqual([]);
  });

  it("marks the next unfinished item after the completed one", () => {
    const items = flat(t("a", 1, done), t("b", 2, done), t("c", 3));
    expect(planAfterComplete(items, { kind: "track", id: "b" })).toEqual([{ kind: "track", id: "c" }]);
  });

  it("skips completed items between it and the next unfinished one", () => {
    const items = flat(t("2h", 1, done), t("2i", 2, done), t("2j", 3, done), t("2k", 4));
    expect(ids(planAfterComplete(items, { kind: "track", id: "2i" }))).toEqual(["2k"]);
  });

  it("wraps to the first unfinished item when nothing unfinished follows", () => {
    const items = flat(t("a", 1), t("b", 2, done), t("c", 3, done));
    expect(ids(planAfterComplete(items, { kind: "track", id: "c" }))).toEqual(["a"]);
  });

  it("marks nothing when the book is finished", () => {
    const items = flat(t("a", 1, done), t("b", 2, done));
    expect(planAfterComplete(items, { kind: "track", id: "b" })).toEqual([]);
  });

  it("falls back to the first unfinished item when the completed ref is not in the book", () => {
    const items = flat(t("a", 1, done), t("b", 2));
    expect(ids(planAfterComplete(items, { kind: "video", id: "elsewhere" }))).toEqual(["b"]);
  });

  it("finds the next item across chapters and into a video", () => {
    const items = orderBookItems(
      book([], [], [
        { sortOrder: 0, tracks: [t("ch1", 1, done)], videos: [] },
        { sortOrder: 1, tracks: [], videos: [v("ch2-vid", 2)] },
      ]),
    );
    expect(planAfterComplete(items, { kind: "track", id: "ch1" })).toEqual([{ kind: "video", id: "ch2-vid" }]);
  });
});

describe("reviseOf", () => {
  it("is the item completed most recently, wherever it sits in the book", () => {
    const items = flat(
      t("a", 1, { completed: true, completedAt: "2026-12-20T10:00:00Z" }),
      t("b", 2, { completed: true, completedAt: "2026-12-01T10:00:00Z" }),
      t("c", 3, doing),
    );
    expect(reviseOf(items)?.id).toBe("a");
  });

  it("takes the later item in book order when two share a completion time", () => {
    const at = "2026-12-20T10:00:00Z";
    expect(reviseOf(flat(t("a", 1, { completed: true, completedAt: at }), t("b", 2, { completed: true, completedAt: at })))?.id).toBe("b");
  });

  it("falls back to the nearest completed item before Now when nothing is dated", () => {
    const items = flat(t("a", 1, done), t("b", 2, done), t("c", 3), t("d", 4, doing));
    expect(reviseOf(items)?.id).toBe("b");
  });

  it("anchors on the first unfinished item when nothing is dated and nothing is in progress", () => {
    const items = flat(t("a", 1, done), t("b", 2), t("c", 3, done));
    expect(reviseOf(items)?.id).toBe("a");
  });

  it("is the last item of an undated finished book", () => {
    expect(reviseOf(flat(t("a", 1, done), t("b", 2, done)))?.id).toBe("b");
  });

  it("prefers a dated completion over undated ones", () => {
    const items = flat(t("a", 1, { completed: true, completedAt: "2026-12-25T09:00:00Z" }), t("b", 2, done), t("c", 3, doing));
    expect(reviseOf(items)?.id).toBe("a");
  });

  it("is null when nothing is completed", () => {
    expect(reviseOf(flat(t("a", 1, doing), t("b", 2)))).toBeNull();
  });

  it("is null when nothing completed comes before Now in an undated book", () => {
    expect(reviseOf(flat(t("a", 1, doing), t("b", 2, done)))).toBeNull();
  });
});

describe("bookPracticeState", () => {
  it("is empty for a book with no items", () => {
    expect(bookPracticeState([])).toEqual({ now: null, revise: null, startTarget: null, complete: false });
  });

  it("is complete, with a Revise, when every item is completed", () => {
    const state = bookPracticeState(flat(t("a", 1, done), t("b", 2, done)));
    expect(state.complete).toBe(true);
    expect(state.now).toBeNull();
    expect(state.startTarget).toBeNull();
    expect(state.revise?.id).toBe("b");
  });

  it("offers the first unfinished item to start when nothing is in progress", () => {
    const state = bookPracticeState(flat(t("2h", 1, done), t("2i", 2), t("2j", 3, done)));
    expect(state.now).toBeNull();
    expect(state.complete).toBe(false);
    expect(state.startTarget?.id).toBe("2i");
  });

  it("has Now and Revise and no start target while working through a book", () => {
    const state = bookPracticeState(flat(t("a", 1, done), t("b", 2, doing), t("c", 3)));
    expect(state).toMatchObject({ now: { id: "b" }, revise: { id: "a" }, startTarget: null, complete: false });
  });
});
