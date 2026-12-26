import { describe, expect, it } from "vitest";
import { compareTitles, compareTracksInBook, compareVideosInBook } from "./bookOrder";

const track = (trackNumber: number, title: string) => ({ trackNumber, title });
const video = (trackNumber: number | null, sortOrder: number, title: string | null, filename = `${title ?? "x"}.mp4`) => ({
  trackNumber, sortOrder, title, filename,
});
const titles = (rows: { title: string | null; filename?: string }[]) => rows.map((r) => r.title ?? r.filename);

describe("compareTitles", () => {
  it("reads numbers as numbers", () => {
    expect(["Part 10", "Part 2", "Part 1"].sort(compareTitles)).toEqual(["Part 1", "Part 2", "Part 10"]);
  });
});

describe("compareTracksInBook", () => {
  it("orders by track number", () => {
    const rows = [track(3, "C"), track(1, "A"), track(2, "B")];
    expect(titles([...rows].sort(compareTracksInBook))).toEqual(["A", "B", "C"]);
  });

  it("breaks a tie on the number by title, Part 1 before Part 2", () => {
    const rows = [track(75, "Example 75 - Part 2"), track(75, "Example 75 - Part 1")];
    expect(titles([...rows].sort(compareTracksInBook))).toEqual(["Example 75 - Part 1", "Example 75 - Part 2"]);
  });

  it("puts Part 2 before Part 10 on a tie", () => {
    const rows = [track(5, "Part 10"), track(5, "Part 2")];
    expect(titles([...rows].sort(compareTracksInBook))).toEqual(["Part 2", "Part 10"]);
  });

  it("uses plain title order for Fast and Slow takes of one example", () => {
    const rows = [track(42, "Example 3E Slow   100bpm"), track(42, "Example 3E Fast   140bpm")];
    expect(titles([...rows].sort(compareTracksInBook))).toEqual(["Example 3E Fast   140bpm", "Example 3E Slow   100bpm"]);
  });
});

describe("compareVideosInBook", () => {
  it("falls back to sortOrder when a video has no track number", () => {
    const rows = [video(null, 9, "Late"), video(4, 0, "Numbered"), video(null, 2, "Early")];
    expect(titles([...rows].sort(compareVideosInBook))).toEqual(["Early", "Numbered", "Late"]);
  });

  it("breaks a tie by title", () => {
    const rows = [video(56, 56, "Molly Malone - Notes"), video(56, 56, "Molly Malone - Chords")];
    expect(titles([...rows].sort(compareVideosInBook))).toEqual(["Molly Malone - Chords", "Molly Malone - Notes"]);
  });

  it("uses the filename when a video has no title", () => {
    const rows = [video(7, 7, "Zebra"), video(7, 7, null, "Apple.mp4")];
    expect(titles([...rows].sort(compareVideosInBook))).toEqual(["Apple.mp4", "Zebra"]);
  });
});
