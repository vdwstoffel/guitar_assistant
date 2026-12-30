import { describe, expect, it } from "vitest";
import {
  entryLabel,
  shapePracticeBook,
  type PracticeEntry,
  type PracticeSourceBook,
  type PracticeSourceTab,
  type PracticeSourceTrack,
  type PracticeSourceVideo,
} from "./practiceBooks";

type Over = Partial<Omit<PracticeSourceTrack, "id" | "trackNumber">>;
const t = (id: string, n: number, over: Over = {}): PracticeSourceTrack => ({
  id, title: id, trackNumber: n, completed: false, inProgress: false, completedAt: null,
  pdfPage: null, playbackSpeed: null, lastPlayedAt: null, sourceVideoLastPlayedAt: null, tabs: [], gpTabs: [], ...over,
});
const v = (id: string, n: number, over: Partial<Omit<PracticeSourceVideo, "id">> = {}): PracticeSourceVideo => ({
  id, title: id, filename: `${id}.mp4`, trackNumber: n, sortOrder: n, completed: false, inProgress: false,
  completedAt: null, extractedTrackId: null, pdfPage: null, playbackSpeed: null, lastPlayedAt: null, tabs: [], gpTabs: [], ...over,
});
const tab = (id: string, n: number, over: Partial<Omit<PracticeSourceTab, "id" | "sortOrder">> = {}): PracticeSourceTab => ({
  id, name: id, sortOrder: n, completed: false, inProgress: false, completedAt: null,
  playbackSpeed: null, pdfPage: null, lastPlayedAt: null, ...over,
});
const src = (over: Partial<PracticeSourceBook> = {}): PracticeSourceBook => ({
  id: "b1", name: "Metal Rhythm Guitar Vol. 2", authorId: "a1", authorName: "Rob Thorpe",
  coverPath: null, firstTrackPath: "Rob Thorpe/x/001.mp3", chapters: [], tracks: [], videos: [], practiseFromTabs: false, ...over,
});

describe("shapePracticeBook", () => {
  it("gives Now and Revise with page, tabs and when they were last practised", () => {
    const card = shapePracticeBook(src({
      tracks: [
        t("demons", 45, { title: "Demon's Waltz", completed: true, pdfPage: 61 }),
        t("babylon", 46, {
          title: "Babylon", inProgress: true, pdfPage: 64,
          lastPlayedAt: new Date("2026-12-20T10:00:00Z"),
          sourceVideoLastPlayedAt: new Date("2026-12-24T10:00:00Z"),
          tabs: [tab("verse", 1, { name: "Verse", playbackSpeed: 80 }), tab("intro", 0, { name: "Intro" })],
          gpTabs: [{ id: "gp", title: "Full song", playbackSpeed: 70, createdAt: new Date("2026-12-01"), lastPlayedAt: null }],
        }),
      ],
    }));
    expect(card.now).toEqual({
      kind: "track", id: "babylon", title: "Babylon", pdfPage: 64, speed: 100,
      lastPracticed: "2026-12-24T10:00:00.000Z", trackId: null,
      tabs: [
        { id: "intro", name: "Intro", speed: 100, kind: "alphatex", lastPlayed: null },
        { id: "verse", name: "Verse", speed: 80, kind: "alphatex", lastPlayed: null },
        { id: "gp", name: "Full song", speed: 70, kind: "gp", lastPlayed: null },
      ],
    });
    expect(card.revise).toMatchObject({ kind: "track", id: "demons", title: "Demon's Waltz", pdfPage: 61 });
    expect(card).toMatchObject({ complete: false, startTarget: null, completedCount: 1, totalCount: 2 });
  });

  it("a tab played today shows on its chip, not on its row (outside a tab book)", () => {
    const card = shapePracticeBook(src({
      tracks: [
        t("babylon", 1, {
          inProgress: true,
          tabs: [tab("verse", 0, { lastPlayedAt: new Date("2026-12-29T09:00:00.000Z") })],
          gpTabs: [{ id: "gp", title: "Full song", playbackSpeed: null, createdAt: new Date("2026-12-01"), lastPlayedAt: "2026-12-29T10:00:00.000Z" }],
        }),
      ],
    }));
    expect(card.now?.lastPracticed).toBeNull();
    expect(card.now?.tabs.map((x) => x.lastPlayed)).toEqual(["2026-12-29T09:00:00.000Z", "2026-12-29T10:00:00.000Z"]);
  });

  it("gives each entry the speed its recording or video plays at: 100 when never set", () => {
    const card = shapePracticeBook(src({
      tracks: [t("done", 1, { completed: true, playbackSpeed: 85 }), t("now", 2, { inProgress: true })],
    }));
    expect(card.revise?.speed).toBe(85);
    expect(card.now?.speed).toBe(100);
    const vcard = shapePracticeBook(src({ videos: [v("45", 45, { inProgress: true, playbackSpeed: 70 })] }));
    expect(vcard.now?.speed).toBe(70);
  });

  it("carries the book's header fields", () => {
    const card = shapePracticeBook(src({ coverPath: "covers/b1.jpg" }));
    expect(card).toMatchObject({
      id: "b1", name: "Metal Rhythm Guitar Vol. 2", authorId: "a1", authorName: "Rob Thorpe",
      coverTrackPath: "Rob Thorpe/x/001.mp3", customCoverPath: "covers/b1.jpg",
    });
  });

  it("gives a video item kind video", () => {
    const card = shapePracticeBook(src({ videos: [v("44", 44, { title: "Triplet Rhythms 44", inProgress: true, pdfPage: 25 })] }));
    expect(card.now).toMatchObject({ kind: "video", id: "44", title: "Triplet Rhythms 44", pdfPage: 25 });
  });

  it("counts a video with extracted audio once, through its track", () => {
    const card = shapePracticeBook(src({
      tracks: [t("T", 1, { completed: true })],
      videos: [v("V", 1, { extractedTrackId: "T", completed: true }), v("solo", 2)],
    }));
    expect(card).toMatchObject({ completedCount: 1, totalCount: 2 });
  });

  it("is empty for a book with no items", () => {
    expect(shapePracticeBook(src())).toMatchObject({
      now: null, revise: null, startTarget: null, complete: false, completedCount: 0, totalCount: 0,
    });
  });

  it("offers a start target when nothing is in progress", () => {
    const card = shapePracticeBook(src({ tracks: [t("2h", 1, { completed: true }), t("2i", 2, { title: "Example 2i" })] }));
    expect(card.now).toBeNull();
    expect(card.startTarget).toEqual({ kind: "track", id: "2i", title: "Example 2i" });
  });

  it("is complete, with a Revise, when every item is done", () => {
    const card = shapePracticeBook(src({ tracks: [t("a", 1, { completed: true }), t("b", 2, { completed: true })] }));
    expect(card.complete).toBe(true);
    expect(card.revise?.id).toBe("b");
  });

  it("orders chapters before uncategorized items", () => {
    const card = shapePracticeBook(src({
      chapters: [{ sortOrder: 0, tracks: [t("in-chapter", 9, { inProgress: true })], videos: [] }],
      tracks: [t("loose", 1, { inProgress: true })],
    }));
    expect(card.now?.id).toBe("in-chapter");
  });

  describe("a tab book", () => {
    const book = () => src({
      practiseFromTabs: true,
      tracks: [
        t("babylon", 1, { pdfPage: 64, tabs: [tab("intro", 0, { name: "Intro", completed: true }), tab("verse", 1, { name: "Verse" })] }),
        t("demons", 2, { tabs: [tab("main", 0, { name: "Main riff" })] }),
      ],
    });

    it("has as Now its first in-progress tab, with the tab's page, speed and recording", () => {
      const b = book();
      b.tracks[0].tabs = [
        tab("intro", 0, { name: "Intro", completed: true }),
        tab("verse", 1, {
          name: "Verse", inProgress: true, pdfPage: 66, playbackSpeed: 80, lastPlayedAt: new Date("2026-12-25T10:00:00Z"),
        }),
      ];
      const card = shapePracticeBook(b);
      expect(card.now).toEqual({
        kind: "tab", id: "verse", title: "Verse", pdfPage: 66, speed: 80, tabs: [],
        lastPracticed: "2026-12-25T10:00:00.000Z", trackId: "babylon",
      });
      expect(card.revise).toMatchObject({ kind: "tab", id: "intro", trackId: "babylon" });
    });

    it("gives a tab without a page its recording's page", () => {
      const b = book();
      b.tracks[0].tabs = [tab("verse", 0, { name: "Verse", inProgress: true })];
      expect(shapePracticeBook(b).now).toMatchObject({ pdfPage: 64, speed: 100, lastPracticed: null });
    });

    it("counts tabs, not recordings", () => {
      expect(shapePracticeBook(book())).toMatchObject({ completedCount: 1, totalCount: 3 });
    });

    it("names a tab's chapter, and leaves it out for an uncategorized tab", () => {
      const inChapter = book();
      inChapter.chapters = [{ id: "c1", name: "The Left Hand", sortOrder: 0, tracks: [], videos: [] }];
      inChapter.tracks[0].tabs = [tab("verse", 0, { name: "Verse", inProgress: true, chapterId: "c1" })];
      expect(shapePracticeBook(inChapter).now?.chapter).toBe("The Left Hand");

      const loose = book();
      loose.chapters = [{ id: "c1", name: "The Left Hand", sortOrder: 0, tracks: [], videos: [] }];
      loose.tracks[0].tabs = [tab("verse", 0, { name: "Verse", inProgress: true, chapterId: null })];
      expect(shapePracticeBook(loose).now?.chapter).toBeUndefined();
    });
  });
});

describe("entryLabel", () => {
  const entry: PracticeEntry = { kind: "tab", id: "x", title: "3", pdfPage: null, speed: 100, tabs: [], lastPracticed: null, trackId: "r" };

  it("puts a tab's chapter before its name", () => {
    expect(entryLabel({ ...entry, chapter: "The Left Hand" })).toBe("The Left Hand · 3");
  });

  it("is just the title without a chapter", () => {
    expect(entryLabel(entry)).toBe("3");
  });
});
