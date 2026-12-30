// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import type { PracticeItem, TodayRow } from "@/lib/homeSections";
import type { PracticeEntry } from "@/lib/practiceBooks";
import LeftToday from "./LeftToday";

afterEach(cleanup);

const entry = (id: string, over: Partial<PracticeEntry> = {}): PracticeEntry => ({
  kind: "track", id, title: id, pdfPage: null, speed: 100, tabs: [], lastPracticed: null, trackId: null, ...over,
});
const jam: PracticeItem = {
  trackId: null, jamTrackId: "j1", bookVideoId: null, videoId: null, title: "Painkiller backing", bookName: null,
  authorId: null, bookId: null, lastPracticed: null, isRevisit: false,
};
const played: TodayRow = { kind: "book", role: "revise", bookId: "b1", bookName: "Metal Lead Guitar Primer", authorId: "a1", entry: entry("Vibrato"), played: true, done: true };
const riffs: TodayRow = { kind: "book", role: "now", bookId: "b1", bookName: "Metal Lead Guitar Primer", authorId: "a1", entry: entry("Metal Riffs"), played: false, done: false };
const four: TodayRow = {
  kind: "book", role: "now", bookId: "b2", bookName: "Speed Mechanics for Lead Guitar", authorId: "a2", played: false, done: false,
  entry: entry("t4", { kind: "tab", title: "4", chapter: "The Left Hand" }),
};
const other: TodayRow = { kind: "other", item: jam, played: false, done: false };
const today = (d: string | null) => d === "today";
const base = { isDoneToday: today, onOpen: vi.fn(), onOpenTab: vi.fn() };

describe("LeftToday", () => {
  it("lists the rows left today, in order, each with its book; played rows are left out", () => {
    const { container } = render(<LeftToday {...base} rows={[played, riffs, four, other]} />);
    expect(screen.getByRole("heading", { name: "Left today" })).toBeTruthy();
    const lines = [...container.querySelectorAll("[data-row]")];
    expect(lines.map((line) => line.textContent)).toEqual([
      "NowMetal RiffsMetal Lead Guitar Primer",
      "NowThe Left Hand · 4Speed Mechanics for Lead Guitar",
      "Painkiller backing",
    ]);
    expect(screen.queryByText("Vibrato")).toBeNull();
  });

  it("opens a row when it is clicked", () => {
    const onOpen = vi.fn();
    render(<LeftToday {...base} rows={[riffs, four]} onOpen={onOpen} />);
    fireEvent.click(within(screen.getAllByRole("button")[1]).getByText("The Left Hand · 4"));
    expect(onOpen).toHaveBeenCalledWith(four);
  });

  it("says so when everything is played", () => {
    render(<LeftToday {...base} rows={[played, { ...riffs, played: true, done: true }]} />);
    expect(screen.getByText("All played today")).toBeTruthy();
    expect(screen.queryAllByRole("button")).toHaveLength(0);
  });
});

describe("LeftToday — a row's tabs", () => {
  const intro = { id: "intro", name: "A - Intro", speed: 100, kind: "alphatex" as const, lastPlayed: "today" };
  const verse = { id: "verse", name: "B - Verse", speed: 100, kind: "alphatex" as const, lastPlayed: null };
  const babylon: TodayRow = {
    kind: "book", role: "now", bookId: "b3", bookName: "Metal Rhythm Guitar Vol. 2", authorId: "a3", played: true, done: false,
    entry: entry("babylon", { title: "Babylon", tabs: [intro, verse] }),
  };

  it("keeps a played row while a tab is left: title struck, every chip under it, played ones struck", () => {
    render(<LeftToday {...base} rows={[babylon]} />);
    expect(screen.getByText("Babylon").className).toContain("line-through");
    const introChip = screen.getByRole("button", { name: "A - Intro, played today" });
    expect(within(introChip).getByText("Intro").className).toContain("line-through");
    const verseChip = screen.getByRole("button", { name: "B - Verse" });
    expect(within(verseChip).getByText("Verse").className).not.toContain("line-through");
  });

  it("a row not played yet keeps its title plain", () => {
    render(<LeftToday {...base} rows={[{ ...babylon, played: false }]} />);
    expect(screen.getByText("Babylon").className).not.toContain("line-through");
  });

  it("a chip opens that tab, not the row", () => {
    const onOpen = vi.fn();
    const onOpenTab = vi.fn();
    render(<LeftToday {...base} rows={[babylon]} onOpen={onOpen} onOpenTab={onOpenTab} />);
    fireEvent.click(screen.getByRole("button", { name: "B - Verse" }));
    expect(onOpenTab).toHaveBeenCalledWith(babylon, verse);
    expect(onOpen).not.toHaveBeenCalled();
  });

  it("puts a row's chips on its title line: title, then chips, then the book", () => {
    render(<LeftToday {...base} rows={[babylon]} />);
    const title = screen.getByText("Babylon");
    const line = title.closest("[data-row]")!;
    const chip = screen.getByRole("button", { name: "B - Verse" });
    const book = within(line as HTMLElement).getByText("Metal Rhythm Guitar Vol. 2");
    expect(line.contains(chip)).toBe(true);
    expect(title.compareDocumentPosition(chip) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(chip.compareDocumentPosition(book) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("a click on a row's empty space opens it", () => {
    const onOpen = vi.fn();
    render(<LeftToday {...base} rows={[babylon]} onOpen={onOpen} />);
    fireEvent.click(screen.getByText("Babylon").closest("[data-row]")!);
    expect(onOpen).toHaveBeenCalledWith(babylon);
  });

  it("drops the row once it and all its tabs are done", () => {
    render(<LeftToday {...base} rows={[{ ...babylon, done: true }, riffs]} />);
    expect(screen.queryByText("Babylon")).toBeNull();
    expect(screen.getByText("Metal Riffs")).toBeTruthy();
  });
});
