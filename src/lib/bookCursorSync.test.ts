import { describe, expect, it } from "vitest";
import type { CursorBook, CursorRef, CursorTrack, CursorVideo } from "./bookCursor";
import {
  advanceAfterCompletion,
  completeAndAdvance,
  ensureBookHasProgress,
  parseCursorRef,
  startItem,
  type BookCursorStore,
} from "./bookCursorSync";

type Over = { completed?: boolean; inProgress?: boolean };
const t = (id: string, n: number, over: Over = {}): CursorTrack => ({
  id, title: id, trackNumber: n, completed: over.completed ?? false, inProgress: over.inProgress ?? false, completedAt: null,
});
const v = (id: string, n: number, over: Over & { extractedTrackId?: string } = {}): CursorVideo => ({
  id, title: id, filename: `${id}.mp4`, trackNumber: n, sortOrder: n,
  completed: over.completed ?? false, inProgress: over.inProgress ?? false, completedAt: null,
  extractedTrackId: over.extractedTrackId ?? null,
});

/**
 * One book held in memory. The writers mutate it the way the Prisma store
 * does — a track and its source video move together — and record every
 * call so the tests can count writes.
 */
function fakeStore(book: CursorBook, opts: { bookId?: string; inProgress?: boolean } = {}) {
  const bookId = opts.bookId ?? "book1";
  const inProgress = opts.inProgress ?? true;
  const marked: CursorRef[] = [];
  const completed: CursorRef[] = [];
  const allTracks = () => [...book.tracks, ...book.chapters.flatMap((c) => c.tracks)];
  const allVideos = () => [...book.videos, ...book.chapters.flatMap((c) => c.videos)];
  const find = (ref: CursorRef) => (ref.kind === "track" ? allTracks() : allVideos()).find((x) => x.id === ref.id);
  const partners = (ref: CursorRef): (CursorTrack | CursorVideo)[] => {
    const self = find(ref);
    if (!self) return [];
    if (ref.kind === "track") return [self, ...allVideos().filter((x) => x.extractedTrackId === ref.id)];
    const video = self as CursorVideo;
    const track = video.extractedTrackId ? allTracks().find((x) => x.id === video.extractedTrackId) : undefined;
    return track ? [self, track] : [self];
  };
  const store: BookCursorStore = {
    async loadBookOf(ref) {
      return find(ref) ? { bookId, inProgress, book } : null;
    },
    async loadBook(id) {
      return id === bookId ? { inProgress, book } : null;
    },
    async markInProgress(ref) {
      marked.push(ref);
      for (const row of partners(ref)) Object.assign(row, { inProgress: true, completed: false });
    },
    async markCompleted(ref) {
      completed.push(ref);
      for (const row of partners(ref)) Object.assign(row, { completed: true, inProgress: false, completedAt: new Date() });
    },
  };
  return { store, marked, completed, book };
}

describe("parseCursorRef", () => {
  it("accepts a track or a video ref", () => {
    expect(parseCursorRef({ kind: "video", id: "x" })).toEqual({ kind: "video", id: "x" });
    expect(parseCursorRef({ kind: "track", id: "y", extra: 1 })).toEqual({ kind: "track", id: "y" });
  });

  it("rejects anything else", () => {
    expect(parseCursorRef(null)).toBeNull();
    expect(parseCursorRef({ kind: "track" })).toBeNull();
    expect(parseCursorRef({ kind: "track", id: "" })).toBeNull();
    expect(parseCursorRef({ kind: "jam", id: "x" })).toBeNull();
    expect(parseCursorRef({ kind: "track", id: 7 })).toBeNull();
  });
});

describe("completeAndAdvance", () => {
  it("completes Now and marks exactly the next item", async () => {
    const f = fakeStore({ chapters: [], tracks: [t("a", 1, { completed: true }), t("b", 2, { inProgress: true }), t("c", 3)], videos: [] });
    expect(await completeAndAdvance(f.store, { kind: "track", id: "b" })).toEqual([{ kind: "track", id: "c" }]);
    expect(f.completed).toEqual([{ kind: "track", id: "b" }]);
    expect(f.marked).toEqual([{ kind: "track", id: "c" }]);
  });

  it("marks only one new item when Done is clicked twice", async () => {
    const f = fakeStore({ chapters: [], tracks: [t("b", 2, { inProgress: true }), t("c", 3), t("d", 4)], videos: [] });
    await completeAndAdvance(f.store, { kind: "track", id: "b" });
    expect(await completeAndAdvance(f.store, { kind: "track", id: "b" })).toEqual([]);
    expect(f.marked).toEqual([{ kind: "track", id: "c" }]);
  });

  it("marks nothing new while another item of the book is still in progress", async () => {
    const f = fakeStore({ chapters: [], tracks: [], videos: [v("44", 44, { inProgress: true }), v("45", 45, { inProgress: true }), v("46", 46)] });
    expect(await completeAndAdvance(f.store, { kind: "video", id: "44" })).toEqual([]);
    expect(f.marked).toEqual([]);
  });

  it("returns null for an item that does not exist", async () => {
    const f = fakeStore({ chapters: [], tracks: [t("a", 1)], videos: [] });
    expect(await completeAndAdvance(f.store, { kind: "track", id: "nope" })).toBeNull();
    expect(f.completed).toEqual([]);
  });
});

describe("advanceAfterCompletion", () => {
  it("marks nothing in a book that is not in progress", async () => {
    const f = fakeStore({ chapters: [], tracks: [t("a", 1, { completed: true }), t("b", 2)], videos: [] }, { inProgress: false });
    expect(await advanceAfterCompletion(f.store, { kind: "track", id: "a" })).toEqual([]);
    expect(f.marked).toEqual([]);
  });

  it("plans from a video's extracted track when the video was completed", async () => {
    // V's audio is track T (number 2): the next item is the one after T, not
    // after V's own position at the end of the video list.
    const f = fakeStore({
      chapters: [],
      tracks: [t("T1", 1, { completed: true }), t("T", 2, { completed: true }), t("T3", 3)],
      videos: [v("V", 99, { extractedTrackId: "T", completed: true }), v("solo", 100)],
    });
    expect(await advanceAfterCompletion(f.store, { kind: "video", id: "V" })).toEqual([{ kind: "track", id: "T3" }]);
  });
});

describe("ensureBookHasProgress", () => {
  it("marks the first unfinished item of a started book with nothing in progress", async () => {
    const f = fakeStore({ chapters: [], tracks: [t("a", 1, { completed: true }), t("b", 2), t("c", 3)], videos: [] });
    expect(await ensureBookHasProgress(f.store, "book1")).toEqual([{ kind: "track", id: "b" }]);
    expect(f.marked).toEqual([{ kind: "track", id: "b" }]);
  });

  it("leaves a pair in progress alone", async () => {
    const f = fakeStore({ chapters: [], tracks: [t("a", 1, { inProgress: true }), t("b", 2, { inProgress: true })], videos: [] });
    expect(await ensureBookHasProgress(f.store, "book1")).toEqual([]);
    expect(f.marked).toEqual([]);
  });

  it("writes nothing for a book that is not in progress", async () => {
    const f = fakeStore({ chapters: [], tracks: [t("a", 1)], videos: [] }, { inProgress: false });
    expect(await ensureBookHasProgress(f.store, "book1")).toEqual([]);
    expect(f.marked).toEqual([]);
  });
});

describe("startItem", () => {
  it("marks the item in progress", async () => {
    const f = fakeStore({ chapters: [], tracks: [t("a", 1), t("b", 2)], videos: [] });
    expect(await startItem(f.store, { kind: "track", id: "b" })).toBe(true);
    expect(f.marked).toEqual([{ kind: "track", id: "b" }]);
  });

  it("starts a video through its extracted track", async () => {
    const f = fakeStore({ chapters: [], tracks: [t("T", 1)], videos: [v("V", 1, { extractedTrackId: "T" })] });
    expect(await startItem(f.store, { kind: "video", id: "V" })).toBe(true);
    expect(f.marked).toEqual([{ kind: "track", id: "T" }]);
  });

  it("returns false for an item that does not exist", async () => {
    const f = fakeStore({ chapters: [], tracks: [t("a", 1)], videos: [] });
    expect(await startItem(f.store, { kind: "video", id: "nope" })).toBe(false);
    expect(f.marked).toEqual([]);
  });
});
