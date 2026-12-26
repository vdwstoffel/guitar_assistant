import { describe, expect, it, vi } from "vitest";
import type { Book, Track } from "@/types";
import { createHomeSelector } from "./homeSelector";

const track = (id: string) => ({ id, title: id, pdfPage: 3, sourceVideoId: null }) as Track;
const book = (id: string, trackIds: string[]): Book => ({
  id, name: id, authorId: "a", pdfPath: `${id}.pdf`, inProgress: true, trackCount: 0,
  coverTrackPath: null, customCoverPath: null, tracks: trackIds.map(track), videos: [], chapters: [],
});
/** A tab book: one recording whose tabs are the book's exercises. */
const tabBook = (id: string, tabIds: string[]): Book => ({
  ...book(id, []),
  practiseFromTabs: true,
  tracks: [{ ...track(`${id}-rec`), tabs: tabIds.map((t) => ({ id: t, pdfPage: 7 })) } as unknown as Track],
});

/** A fetch whose answers are released by hand, to stage slow and fast responses. */
function deferredFetch() {
  const waiting = new Map<string, (b: Book) => void>();
  const fetchBook = vi.fn((bookId: string) => new Promise<Book>((resolve) => waiting.set(bookId, resolve)));
  return { fetchBook, release: (b: Book) => waiting.get(b.id)!(b) };
}

const deps = (fetchBook: (id: string) => Promise<Book>) => ({
  fetchBook, apply: vi.fn(), applyTab: vi.fn(), onMissing: vi.fn(), onError: vi.fn(),
});

describe("createHomeSelector", () => {
  it("applies the picked exercise with its book", async () => {
    const d = deps(async () => book("A", ["a1"]));
    await createHomeSelector(d).select("A", { kind: "track", id: "a1" });
    expect(d.apply).toHaveBeenCalledWith(expect.objectContaining({ track: expect.objectContaining({ id: "a1" }), pdfPath: "A.pdf" }), expect.objectContaining({ id: "A" }));
  });

  it("lets the later of two quick picks win, even when the first answers last", async () => {
    const f = deferredFetch();
    const d = deps(f.fetchBook);
    const selector = createHomeSelector(d);
    const first = selector.select("A", { kind: "track", id: "a1" });
    const second = selector.select("B", { kind: "track", id: "b1" });
    f.release(book("B", ["b1"]));
    await second;
    f.release(book("A", ["a1"]));
    await first;
    expect(d.apply).toHaveBeenCalledOnce();
    expect(d.apply.mock.calls[0][1].id).toBe("B");
  });

  it("closing cancels a pick that is still loading", async () => {
    const f = deferredFetch();
    const d = deps(f.fetchBook);
    const selector = createHomeSelector(d);
    const pick = selector.select("A", { kind: "track", id: "a1" });
    selector.close();
    f.release(book("A", ["a1"]));
    await pick;
    expect(d.apply).toHaveBeenCalledOnce();
    expect(d.apply).toHaveBeenCalledWith({ track: null, video: null, showVideo: false, pdfPath: null, pdfPage: 1 }, null);
  });

  it("reports an exercise that is gone from its book, so the list can refresh", async () => {
    const d = deps(async () => book("A", []));
    await createHomeSelector(d).select("A", { kind: "track", id: "deleted" });
    expect(d.apply).not.toHaveBeenCalled();
    expect(d.onMissing).toHaveBeenCalledOnce();
  });

  it("reports a failed load", async () => {
    const d = deps(async () => { throw new Error("HTTP 500"); });
    await createHomeSelector(d).select("A", { kind: "track", id: "a1" });
    expect(d.apply).not.toHaveBeenCalled();
    expect(d.onError).toHaveBeenCalledOnce();
  });

  describe("a tab book's tab item", () => {
    it("opens the tab with its book, at the tab's page, and loads no exercise", async () => {
      const d = deps(async () => tabBook("T", ["t1"]));
      await createHomeSelector(d).select("T", { kind: "tab", id: "t1" });
      expect(d.applyTab).toHaveBeenCalledOnce();
      expect(d.applyTab).toHaveBeenCalledWith(
        expect.objectContaining({ owner: expect.objectContaining({ id: "T-rec" }), tab: expect.objectContaining({ id: "t1" }), pdfPath: "T.pdf", pdfPage: 7 }),
        expect.objectContaining({ id: "T" }),
      );
      expect(d.apply).not.toHaveBeenCalled();
    });

    it("reports a tab that is gone from its book, so the list can refresh", async () => {
      const d = deps(async () => tabBook("T", []));
      await createHomeSelector(d).select("T", { kind: "tab", id: "deleted" });
      expect(d.applyTab).not.toHaveBeenCalled();
      expect(d.apply).not.toHaveBeenCalled();
      expect(d.onMissing).toHaveBeenCalledOnce();
    });

    it("never lands after a later pick, even when it answers last", async () => {
      const f = deferredFetch();
      const d = deps(f.fetchBook);
      const selector = createHomeSelector(d);
      const tab = selector.select("T", { kind: "tab", id: "t1" });
      const pick = selector.select("B", { kind: "track", id: "b1" });
      f.release(book("B", ["b1"]));
      await pick;
      f.release(tabBook("T", ["t1"]));
      await tab;
      expect(d.applyTab).not.toHaveBeenCalled();
      expect(d.apply).toHaveBeenCalledOnce();
    });

    it("is not replaced by an earlier pick that answers last", async () => {
      const f = deferredFetch();
      const d = deps(f.fetchBook);
      const selector = createHomeSelector(d);
      const pick = selector.select("B", { kind: "track", id: "b1" });
      const tab = selector.select("T", { kind: "tab", id: "t1" });
      f.release(tabBook("T", ["t1"]));
      await tab;
      f.release(book("B", ["b1"]));
      await pick;
      expect(d.apply).not.toHaveBeenCalled();
      expect(d.applyTab).toHaveBeenCalledOnce();
    });

    it("is cancelled by closing while it loads", async () => {
      const f = deferredFetch();
      const d = deps(f.fetchBook);
      const selector = createHomeSelector(d);
      const tab = selector.select("T", { kind: "tab", id: "t1" });
      selector.close();
      f.release(tabBook("T", ["t1"]));
      await tab;
      expect(d.applyTab).not.toHaveBeenCalled();
    });
  });
});
