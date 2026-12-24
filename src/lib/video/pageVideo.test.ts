import { describe, expect, it } from "vitest";
import { videoForPage, videosOnPage } from "./pageVideo";

const v = (id: string, pdfPage: number | null, sortOrder: number) => ({ id, pdfPage, sortOrder });
// A book: p.25 holds three exercises, p.27 one, p.40 two (Notes, Chords).
const BOOK = [
  v("44", 25, 43), v("42", 25, 41), v("43", 25, 42),
  v("14", 27, 13),
  v("notes", 40, 60), v("chords", 40, 61),
  v("unmapped", null, 99),
];

describe("videosOnPage", () => {
  it("lists a page's videos in book order", () => {
    expect(videosOnPage(BOOK, 25).map((x) => x.id)).toEqual(["42", "43", "44"]);
  });

  it("is empty for a page without videos, or no page", () => {
    expect(videosOnPage(BOOK, 26)).toEqual([]);
    expect(videosOnPage(BOOK, null)).toEqual([]);
  });
});

describe("videoForPage", () => {
  it("opens the page's only video", () => {
    expect(videoForPage(BOOK, 27, null)?.id).toBe("14");
  });

  it("opens the first of several, in book order", () => {
    expect(videoForPage(BOOK, 40, null)?.id).toBe("notes");
  });

  it("keeps the selected video when it is on this page", () => {
    expect(videoForPage(BOOK, 40, "chords")?.id).toBe("chords");
  });

  it("prefers this page's video over one selected elsewhere", () => {
    expect(videoForPage(BOOK, 27, "chords")?.id).toBe("14");
  });

  it("on a page without videos, stays on the selected video", () => {
    expect(videoForPage(BOOK, 33, "14")?.id).toBe("14");
  });

  it("on a page without videos and nothing selected, opens the last video before it", () => {
    // The exercise being read most likely started on an earlier page.
    expect(videoForPage(BOOK, 26, null)?.id).toBe("44");
    expect(videoForPage(BOOK, 33, null)?.id).toBe("14");
  });

  it("has nothing to open before the first mapped page", () => {
    expect(videoForPage(BOOK, 3, null)).toBeNull();
  });

  it("with no page known, opens the selected video or nothing", () => {
    expect(videoForPage(BOOK, null, "14")?.id).toBe("14");
    expect(videoForPage(BOOK, null, null)).toBeNull();
  });

  it("ignores a selected id that is not one of the book's videos", () => {
    expect(videoForPage(BOOK, 33, "gone")?.id).toBe("14");
  });
});
