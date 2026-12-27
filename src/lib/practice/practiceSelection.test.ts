import { describe, expect, it } from "vitest";
import type { Book, BookVideo, Chapter, Track } from "@/types";
import {
  chipSelection,
  closedSelection,
  isOnScreenRef,
  recordingShown,
  findTrackInBook,
  findVideoInBook,
  freshBookDetail,
  freshTrack,
  freshVideo,
  homeSelection,
  homeTabTarget,
  isSelectedRef,
  resolveHomeTab,
  tabsOpenInPanel,
  withHomeTabOwner,
  liveSpeedFor,
  panelControls,
  preferredVideoId,
  tabSelection,
  isTabBookRecording,
  panelTabOwner,
  pickedTabItem,
  tabItemPracticeSelection,
} from "./practiceSelection";

const track = (id: string, over: Partial<Track> = {}) => ({ id, title: id, pdfPage: null, sourceVideoId: null, ...over }) as Track;
const video = (id: string, over: Partial<BookVideo> = {}) => ({ id, title: id, pdfPage: null, extractedTrackId: null, ...over }) as BookVideo;
const book: Book = {
  id: "b1", name: "Beginner Metal Guitar", authorId: "a1", pdfPath: "books/bmg.pdf", inProgress: true,
  trackCount: 0, coverTrackPath: null, customCoverPath: null,
  tracks: [track("loose")],
  videos: [video("v-loose", { pdfPage: 25 })],
  chapters: [{ id: "c1", tracks: [track("babylon", { pdfPage: 64 })], videos: [video("v-ch")] } as unknown as Chapter],
};

describe("findTrackInBook / findVideoInBook", () => {
  it("finds items in chapters and outside them", () => {
    expect(findTrackInBook(book, "babylon")?.id).toBe("babylon");
    expect(findTrackInBook(book, "loose")?.id).toBe("loose");
    expect(findVideoInBook(book, "v-ch")?.id).toBe("v-ch");
    expect(findVideoInBook(book, "v-loose")?.id).toBe("v-loose");
    expect(findTrackInBook(book, "nope")).toBeUndefined();
  });
});

describe("homeSelection", () => {
  it("loads a track: the recording, and the book at its page", () => {
    expect(homeSelection(book, { kind: "track", id: "babylon" })).toEqual({
      track: book.chapters![0].tracks[0], video: null, showVideo: false, pdfPath: "books/bmg.pdf", pdfPage: 64,
    });
  });

  it("loads a video: the video on screen, the book behind it at its page", () => {
    expect(homeSelection(book, { kind: "video", id: "v-loose" })).toEqual({
      track: null, video: book.videos![0], showVideo: true, pdfPath: "books/bmg.pdf", pdfPage: 25,
    });
  });

  it("opens page 1 for an item with no page", () => {
    expect(homeSelection(book, { kind: "track", id: "loose" })?.pdfPage).toBe(1);
  });

  it("is null for an item the book does not have", () => {
    expect(homeSelection(book, { kind: "video", id: "gone" })).toBeNull();
  });
});

describe("preferredVideoId", () => {
  it("prefers the video on screen, then the video a track's audio came from", () => {
    expect(preferredVideoId(video("v"), track("t", { sourceVideoId: "src" }))).toBe("v");
    expect(preferredVideoId(null, track("t", { sourceVideoId: "src" }))).toBe("src");
    expect(preferredVideoId(null, track("t"))).toBeNull();
    expect(preferredVideoId(null, null)).toBeNull();
  });
});

describe("isSelectedRef", () => {
  it("matches the loaded track or video", () => {
    expect(isSelectedRef(track("t"), null, { kind: "track", id: "t" })).toBe(true);
    expect(isSelectedRef(null, video("v"), { kind: "video", id: "v" })).toBe(true);
    expect(isSelectedRef(track("t"), null, { kind: "video", id: "t" })).toBe(false);
    expect(isSelectedRef(null, null, { kind: "track", id: "t" })).toBe(false);
  });

  it("keeps a track's row selected while its source video is on screen", () => {
    expect(isSelectedRef(null, video("v", { extractedTrackId: "t" }), { kind: "track", id: "t" })).toBe(true);
  });
});

describe("chipSelection", () => {
  it("a track's chip loads no recording: the book opens at the track's page behind the tab", () => {
    expect(chipSelection(book, { kind: "track", id: "babylon" })).toEqual({
      track: null, video: null, showVideo: false, pdfPath: "books/bmg.pdf", pdfPage: 64,
    });
    expect(chipSelection(book, { kind: "track", id: "loose" })?.pdfPage).toBe(1);
  });

  it("a video's chip loads the video, as its row does (it waits under the tab)", () => {
    expect(chipSelection(book, { kind: "video", id: "v-loose" })).toEqual(homeSelection(book, { kind: "video", id: "v-loose" }));
  });

  it("is null for an item the book does not have", () => {
    expect(chipSelection(book, { kind: "track", id: "gone" })).toBeNull();
  });
});

describe("isOnScreenRef", () => {
  it("a loaded exercise is on screen, as isSelectedRef says", () => {
    expect(isOnScreenRef(track("t"), null, null, { kind: "track", id: "t" })).toBe(true);
    expect(isOnScreenRef(null, video("v"), null, { kind: "video", id: "v" })).toBe(true);
    expect(isOnScreenRef(null, null, null, { kind: "track", id: "t" })).toBe(false);
  });

  it("so is a track whose tab a chip opened, though its recording isn't loaded", () => {
    expect(isOnScreenRef(null, null, "t", { kind: "track", id: "t" })).toBe(true);
    expect(isOnScreenRef(null, null, "t", { kind: "track", id: "other" })).toBe(false);
    expect(isOnScreenRef(null, null, "t", { kind: "video", id: "t" })).toBe(false);
  });
});

describe("recordingShown", () => {
  it("shows a loaded recording's player", () => {
    expect(recordingShown(true, false)).toBe(true);
    expect(recordingShown(false, false)).toBe(false);
  });

  it("hides it while a tab fills Home's panel, even the same exercise's", () => {
    expect(recordingShown(true, true)).toBe(false);
  });
});

describe("closedSelection", () => {
  it("empties the practice frame", () => {
    expect(closedSelection()).toEqual({ track: null, video: null, showVideo: false, pdfPath: null, pdfPage: 1 });
  });
});

describe("panelControls", () => {
  it("shows the switch on Home whenever an exercise is loaded, with Tab and Close", () => {
    expect(panelControls("home", true, false)).toEqual({ showSwitch: true, showTabs: true, showClose: true });
  });

  it("hides everything on Home with nothing loaded", () => {
    expect(panelControls("home", false, true)).toEqual({ showSwitch: false, showTabs: false, showClose: false });
  });

  it("keeps Lessons' rule: the switch only for a book with a PDF and videos, never Tab or Close", () => {
    expect(panelControls("lessons", true, true)).toEqual({ showSwitch: true, showTabs: false, showClose: false });
    expect(panelControls("lessons", true, false)).toEqual({ showSwitch: false, showTabs: false, showClose: false });
  });
});

describe("fresh copies after the server changed a book", () => {
  const fresh = { ...book, tracks: [track("loose", { bookId: "b1", completed: true } as Partial<Track>)] } as Book;
  const other = { ...book, id: "other" } as Book;

  it("replaces the shown book only when it is still the one shown", () => {
    expect(freshBookDetail(book, fresh)).toBe(fresh);
    expect(freshBookDetail(other, fresh)).toBe(other);
    expect(freshBookDetail(null, fresh)).toBeNull();
  });

  it("swaps in the fresh copy of the loaded track only when it belongs to that book", () => {
    const mine = track("loose", { bookId: "b1" } as Partial<Track>);
    expect(freshTrack(mine, fresh)?.completed).toBe(true);
    const elsewhere = track("loose", { bookId: "other" } as Partial<Track>);
    expect(freshTrack(elsewhere, fresh)).toBe(elsewhere);
    expect(freshTrack(null, fresh)).toBeNull();
  });

  it("keeps a loaded video the fresh book no longer has", () => {
    const gone = video("gone", { bookId: "b1" } as Partial<BookVideo>);
    expect(freshVideo(gone, fresh)).toBe(gone);
    const kept = video("v-loose", { bookId: "b1" } as Partial<BookVideo>);
    expect(freshVideo(kept, { ...book } as Book)?.pdfPage).toBe(25);
  });
});

describe("liveSpeedFor", () => {
  it("gives the loaded track's or video's speed, 100 when never set", () => {
    expect(liveSpeedFor(track("t", { playbackSpeed: 80 } as Partial<Track>), null, { kind: "track", id: "t" })).toBe(80);
    expect(liveSpeedFor(track("t", { playbackSpeed: null } as Partial<Track>), null, { kind: "track", id: "t" })).toBe(100);
    expect(liveSpeedFor(null, video("v", { playbackSpeed: 70 } as Partial<BookVideo>), { kind: "video", id: "v" })).toBe(70);
  });

  it("is null for any exercise that isn't loaded", () => {
    expect(liveSpeedFor(track("t", { playbackSpeed: 80 } as Partial<Track>), null, { kind: "track", id: "other" })).toBeNull();
    expect(liveSpeedFor(track("t"), null, { kind: "video", id: "t" })).toBeNull();
    expect(liveSpeedFor(null, null, { kind: "track", id: "t" })).toBeNull();
  });
});

describe("homeTabTarget", () => {
  const rows = [{ id: "a" }, { id: "b" }];
  it("reopens the tab shown last for that exercise", () => {
    expect(homeTabTarget(rows, "b")).toBe("b");
  });
  it("falls back to the first tab when there is no last one, or it is gone", () => {
    expect(homeTabTarget(rows, null)).toBe("a");
    expect(homeTabTarget(rows, "deleted")).toBe("a");
  });
  it("is null for an exercise with no tabs (the list shows instead)", () => {
    expect(homeTabTarget([], "a")).toBeNull();
  });
});

describe("resolveHomeTab", () => {
  const rows = [{ id: "a" }, { id: "b" }];
  it("opens the Guitar Tabs list for the player's ♫ (add, import, delete, speed link)", () => {
    expect(resolveHomeTab(rows, "b", { kind: "list" })).toBeNull();
  });
  it("opens the tab shown last, else the first, for the Tab segment", () => {
    expect(resolveHomeTab(rows, "b", { kind: "target" })).toBe("b");
    expect(resolveHomeTab(rows, null, { kind: "target" })).toBe("a");
  });
  it("opens the very tab picked", () => {
    expect(resolveHomeTab(rows, "a", { kind: "tab", id: "b" })).toBe("b");
  });
});

describe("tabsOpenInPanel", () => {
  it("puts tabs in the panel on Home when the panel is on screen", () => {
    expect(tabsOpenInPanel("home", true)).toBe(true);
  });
  it("falls back to the docked window on a narrow screen, where the panel is hidden", () => {
    expect(tabsOpenInPanel("home", false)).toBe(false);
  });
  it("never in Lessons", () => {
    expect(tabsOpenInPanel("lessons", true)).toBe(false);
  });
});

describe("withHomeTabOwner", () => {
  const owner = track("t", { linkSpeedToTabs: false } as Partial<Track>);
  const link = (o: Track | BookVideo) => ({ ...o, linkSpeedToTabs: true });
  it("updates the open tab's exercise, so its link switch follows", () => {
    const next = withHomeTabOwner({ owner, tabId: "a" }, "t", link);
    expect(next?.owner.linkSpeedToTabs).toBe(true);
    expect(next?.tabId).toBe("a");
  });
  it("leaves another exercise's tab, or none, alone", () => {
    const tab = { owner, tabId: "a" };
    expect(withHomeTabOwner(tab, "other", link)).toBe(tab);
    expect(withHomeTabOwner(null, "t", link)).toBeNull();
  });
});

describe("tabSelection", () => {
  const tb = {
    ...book,
    tracks: [track("loose", { pdfPage: 12, tabs: [{ id: "t1", pdfPage: 30 }, { id: "t2", pdfPage: null }] as never })],
    chapters: [{ id: "c1", tracks: [track("nopage", { tabs: [{ id: "t3" }] as never })], videos: [] } as unknown as Chapter],
  } as Book;

  it("falls back to the track's page, then to 1", () => {
    expect(tabSelection(tb, "t1")?.pdfPage).toBe(30);
    expect(tabSelection(tb, "t2")).toMatchObject({ pdfPage: 12, pdfPath: "books/bmg.pdf", owner: { id: "loose" } });
    expect(tabSelection(tb, "t3")?.pdfPage).toBe(1);
  });

  it("is null for an unknown tab", () => {
    expect(tabSelection(tb, "nope")).toBeNull();
  });
});

describe("tab book items on Home's panel", () => {
  const rec = track("rec", { bookId: "tb", pdfPage: 12, tabs: [{ id: "t1", pdfPage: 30 }, { id: "t2", pdfPage: null }] as never });
  // A filename is what makes a tab owner a video (lib/tabOwner).
  const tbVideo = video("v-tb", { bookId: "tb", filename: "v.mp4" } as never);
  const tb = { ...book, id: "tb", practiseFromTabs: true, tracks: [rec], videos: [tbVideo], chapters: [] } as Book;
  const off = { ...tb, practiseFromTabs: false } as Book;
  const elsewhere = track("x", { bookId: "other" });
  const loadedVideo = video("v-other");

  it("a tab book's recording owns its exercises; a video, another book's track, or the switch off never does", () => {
    expect(isTabBookRecording(tb, rec)).toBe(true);
    expect(isTabBookRecording(tb, tbVideo)).toBe(false);
    expect(isTabBookRecording(tb, elsewhere)).toBe(false);
    expect(isTabBookRecording(off, rec)).toBe(false);
    expect(isTabBookRecording(null, rec)).toBe(false);
  });

  it("opening an item loads nothing and leaves the book at the tab's page", () => {
    expect(tabItemPracticeSelection(tabSelection(tb, "t1")!)).toEqual({
      track: null, video: null, showVideo: false, pdfPath: "books/bmg.pdf", pdfPage: 30,
    });
  });

  describe("panelTabOwner", () => {
    it("follows the tab item opened last: its recording, though it isn't loaded", () => {
      expect(panelTabOwner(tb, "t2", null)?.id).toBe("rec");
      expect(panelTabOwner(tb, "t2", loadedVideo)?.id).toBe("rec");
    });

    it("else the exercise loaded", () => {
      expect(panelTabOwner(tb, null, loadedVideo)).toBe(loadedVideo);
      expect(panelTabOwner(tb, "gone", elsewhere)).toBe(elsewhere);
      expect(panelTabOwner(off, "t1", elsewhere)).toBe(elsewhere);
      expect(panelTabOwner(null, "t1", null)).toBeNull();
    });
  });

  describe("pickedTabItem", () => {
    it("a scored tab of a tab book's recording is an item: its page and row follow", () => {
      expect(pickedTabItem(tb, rec, "t2")).toMatchObject({ owner: { id: "rec" }, tab: { id: "t2" }, pdfPage: 12 });
    });

    it("anything else is just a tab", () => {
      expect(pickedTabItem(tb, rec, "a-gp-import")).toBeNull();
      expect(pickedTabItem(off, rec, "t1")).toBeNull();
      expect(pickedTabItem(tb, elsewhere, "t1")).toBeNull();
      expect(pickedTabItem(null, rec, "t1")).toBeNull();
    });
  });
});
