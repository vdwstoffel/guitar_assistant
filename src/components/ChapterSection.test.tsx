// @vitest-environment jsdom
/* eslint-disable @typescript-eslint/no-explicit-any -- partial Track / BookVideo records */
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { Book, BookVideo, Chapter, Track, TrackTab } from "@/types";
import type { TrackTabRow } from "@/lib/gp/trackTabRows";
import ChapterSection from "./ChapterSection";

afterEach(cleanup);

const row = (id: string, name: string): TrackTabRow => ({ kind: "alphatex", id, name, subtitle: "", speed: 100, tab: {} as TrackTab });

const babylon = {
  id: "babylon", title: "Babylon", trackNumber: 46, sourceVideoId: null, completed: false, inProgress: true,
  favorite: false, playbackSpeed: null, pdfPage: 64, duration: 200, tabs: [],
} as any as Track;
const plain = { ...babylon, id: "plain", title: "Triplets", trackNumber: 40 } as any as Track;
const lessonVideo = {
  id: "v1", filename: "power-chords.mp4", title: "Power Chords 1", trackNumber: 3, pdfPage: 12,
  completed: false, inProgress: false, duration: 90, sortOrder: 0, tabs: [],
} as any as BookVideo;

const chapter = { id: "c11", name: "Chapter 11", bookId: "b1", sortOrder: 0, tracks: [babylon, plain], videos: [lessonVideo] } as any as Chapter;
const book = { id: "b1", name: "Metal Rhythm Guitar Vol. 2", authorId: "a1", pdfPath: "book.pdf" } as any as Book;

function renderChapter(over: Record<string, unknown> = {}) {
  const props = {
    chapter,
    author: { id: "a1", name: "Troy Stetina" } as any,
    book,
    currentTrack: null,
    selectedVideo: null,
    bookHasPdf: true,
    isExpanded: true,
    onToggleExpanded: vi.fn(),
    onTrackSelect: vi.fn(),
    onVideoSelect: vi.fn(),
    tabChips: true,
    trackTabRows: (t: Track) => (t.id === "babylon" ? [row("a", "A - Intro"), row("b", "B - Verse")] : []),
    onTrackTab: vi.fn(),
    videoTabRows: () => [row("vt", "Power Chords 1 - Riff")],
    onVideoTabs: vi.fn(),
    ...over,
  };
  render(<ChapterSection {...(props as any)} />);
  return props;
}

describe("ChapterSection — tab chips on Lessons rows", () => {
  it("shows a track's tabs as chips on its row, short labels and all", () => {
    renderChapter();
    const chip = screen.getByRole("button", { name: "A - Intro" });
    expect(chip.textContent).toBe("A Intro");
    expect(chip.closest("[role='button'][tabindex]")?.textContent).toContain("Babylon");
  });

  it("opens a track's tab from its chip, without the row's own select", () => {
    const props = renderChapter();
    fireEvent.click(screen.getByRole("button", { name: "B - Verse" }));
    expect(props.onTrackTab).toHaveBeenCalledWith(babylon, "b");
    expect(props.onTrackSelect).not.toHaveBeenCalled();
  });

  it("opens a lesson video's tab from its chip, without selecting the video", () => {
    const props = renderChapter();
    fireEvent.click(screen.getByRole("button", { name: "Power Chords 1 - Riff" }));
    expect(props.onVideoTabs).toHaveBeenCalledWith(lessonVideo, "vt");
    expect(props.onVideoSelect).not.toHaveBeenCalled();
  });

  it("still selects a track from its row", () => {
    const props = renderChapter();
    fireEvent.click(screen.getByText("Babylon"));
    expect(props.onTrackSelect).toHaveBeenCalledWith(babylon, expect.anything(), book);
  });

  it("shows a slowed track's and video's speed beside the title, not among the icons", () => {
    const slowed = { ...chapter, tracks: [{ ...babylon, playbackSpeed: 88 }], videos: [{ ...lessonVideo, playbackSpeed: 80 }] } as any as Chapter;
    renderChapter({ chapter: slowed });
    const before = (a: Element, b: Element) => !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
    const trackSpeed = screen.getByTitle(/Practicing at 88%/);
    expect(before(screen.getByText("Babylon"), trackSpeed)).toBe(true);
    expect(before(trackSpeed, screen.getByRole("button", { name: "A - Intro" }))).toBe(true);
    const videoSpeed = screen.getByTitle(/Practicing at 80%/);
    expect(before(screen.getByText("Power Chords 1"), videoSpeed)).toBe(true);
    expect(before(videoSpeed, screen.getByRole("button", { name: "Power Chords 1 - Riff" }))).toBe(true);
    expect(before(videoSpeed, screen.getByRole("button", { name: "Open guitar tabs, 1 available" }))).toBe(true);
  });

  it("shows no chips when they're off (a tab book's recordings)", () => {
    renderChapter({ tabChips: false });
    expect(screen.queryByRole("button", { name: "A - Intro" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Power Chords 1 - Riff" })).toBeNull();
    // The video keeps its ♫.
    expect(screen.getByRole("button", { name: "Open guitar tabs, 1 available" })).toBeTruthy();
  });
});
